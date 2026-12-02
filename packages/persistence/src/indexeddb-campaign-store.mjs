import { applyCommandRecord, commandFingerprint } from "./persistence-core.mjs";

/**
 * Browser production store. IndexedDB readwrite transactions serialize writes
 * to the same object store across tabs in the same browser profile. The command
 * handler is synchronous and executes inside the transaction's get-success turn.
 */
export class IndexedDbCampaignStore {
  constructor({ databaseName = "ai-dungeon-master-campaigns", storeName = "campaigns", version = 2, indexedDBImpl = globalThis.indexedDB } = {}) {
    if (!indexedDBImpl) throw new Error("IndexedDB is unavailable in this environment.");
    this.databaseName = databaseName;
    this.storeName = storeName;
    this.version = version;
    this.indexedDB = indexedDBImpl;
    this.dbPromise = null;
  }

  open() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = this.indexedDB.open(this.databaseName, this.version);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(this.storeName)) db.createObjectStore(this.storeName, { keyPath: "campaignId" });
        if (!db.objectStoreNames.contains("pendingCommands")) {
          const outbox = db.createObjectStore("pendingCommands", { keyPath: ["campaignId", "commandId"] });
          outbox.createIndex("byCampaign", "campaignId", { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error("Unable to open campaign IndexedDB."));
      request.onblocked = () => reject(new Error("Campaign database upgrade is blocked by another open tab."));
    });
    return this.dbPromise;
  }

  async load(campaignId) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, "readonly");
      const request = tx.objectStore(this.storeName).get(campaignId);
      let result = null;
      request.onsuccess = () => {
        const record = request.result;
        result = record ? { campaignId, revision: record.revision, state: record.state } : null;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error("Campaign read failed."));
      tx.onabort = () => reject(tx.error ?? new Error("Campaign read aborted."));
    });
  }

  async listCampaigns() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, "readonly");
      const request = tx.objectStore(this.storeName).getAll();
      let rows = [];
      request.onsuccess = () => {
        rows = (request.result ?? []).map(record => ({
          campaignId: record.campaignId,
          revision: record.revision,
          name: record.state?.meta?.name ?? record.campaignId,
          characterName: record.state?.activeCharacter?.name ?? "Unknown character",
          archetype: record.state?.activeCharacter?.archetype ?? "unknown",
          updatedAt: record.state?.meta?.updatedAt ?? record.updatedAt ?? null,
          status: record.state?.meta?.status ?? "unknown",
        })).sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
      };
      tx.oncomplete = () => resolve(rows);
      tx.onerror = () => reject(tx.error ?? new Error("Campaign listing failed."));
      tx.onabort = () => reject(tx.error ?? new Error("Campaign listing aborted."));
    });
  }

  async executeCommand(command, initialStateFactory, handler) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, "readwrite");
      const objectStore = tx.objectStore(this.storeName);
      const request = objectStore.get(command.campaignId);
      let response;
      let applyError;
      request.onsuccess = () => {
        try {
          const applied = applyCommandRecord(request.result ?? null, command, initialStateFactory, handler);
          response = applied.response;
          if (applied.changed) objectStore.put(applied.record);
        } catch (error) {
          applyError = error;
          try { tx.abort(); } catch { /* transaction may already be inactive */ }
        }
      };
      request.onerror = () => { applyError = request.error ?? new Error("Campaign command read failed."); };
      tx.oncomplete = () => applyError ? reject(applyError) : resolve(response);
      tx.onerror = () => reject(applyError ?? tx.error ?? new Error("Campaign command transaction failed."));
      tx.onabort = () => reject(applyError ?? tx.error ?? new Error("Campaign command transaction aborted."));
    });
  }


  async enqueuePendingCommand(command) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("pendingCommands", "readwrite");
      const store = tx.objectStore("pendingCommands");
      const request = store.get([command.campaignId, command.commandId]);
      let result;
      let error;
      request.onsuccess = () => {
        const existing = request.result;
        const fingerprint = commandFingerprint(command);
        if (existing) {
          if (existing.fingerprint !== fingerprint) {
            error = new Error("pending-command-id-conflict");
            try { tx.abort(); } catch { /* no-op */ }
            return;
          }
          result = { queued: true, duplicate: true };
          return;
        }
        store.add({ campaignId: command.campaignId, commandId: command.commandId, command, fingerprint, createdAt: new Date().toISOString() });
        result = { queued: true, duplicate: false };
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(error ?? tx.error ?? new Error("Unable to queue campaign command."));
      tx.onabort = () => reject(error ?? tx.error ?? new Error("Campaign command queue transaction aborted."));
    });
  }

  async listPendingCommands(campaignId) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("pendingCommands", "readonly");
      const request = tx.objectStore("pendingCommands").index("byCampaign").getAll(campaignId);
      let commands = [];
      request.onsuccess = () => {
        commands = (request.result ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(item => item.command);
      };
      tx.oncomplete = () => resolve(commands);
      tx.onerror = () => reject(tx.error ?? new Error("Unable to read pending campaign commands."));
      tx.onabort = () => reject(tx.error ?? new Error("Pending campaign command read aborted."));
    });
  }

  async acknowledgePendingCommand(campaignId, commandId) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("pendingCommands", "readwrite");
      tx.objectStore("pendingCommands").delete([campaignId, commandId]);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error("Unable to acknowledge campaign command."));
      tx.onabort = () => reject(tx.error ?? new Error("Campaign command acknowledgement aborted."));
    });
  }

  async close() {
    if (!this.dbPromise) return;
    const db = await this.dbPromise;
    db.close();
    this.dbPromise = null;
  }
}
