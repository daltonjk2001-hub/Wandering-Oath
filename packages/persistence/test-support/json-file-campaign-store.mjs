import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { applyCommandRecord, commandFingerprint } from "../src/persistence-core.mjs";

const lockTails = new Map();
async function withPathLock(key, callback) {
  const previous = lockTails.get(key) ?? Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  lockTails.set(key, current);
  await previous;
  try { return await callback(); }
  finally {
    release();
    if (lockTails.get(key) === current) lockTails.delete(key);
  }
}

/** Node-only durable store used for reload/crash-recovery integration tests. */
export class JsonFileCampaignStore {
  constructor(directory) {
    if (!directory) throw new TypeError("A persistence directory is required.");
    this.directory = directory;
  }

  pathFor(campaignId) {
    const safe = Buffer.from(campaignId, "utf8").toString("hex");
    return join(this.directory, `${safe}.campaign.json`);
  }

  async readRecord(campaignId) {
    try { return JSON.parse(await readFile(this.pathFor(campaignId), "utf8")); }
    catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  async load(campaignId) {
    const record = await this.readRecord(campaignId);
    return record ? { campaignId, revision: record.revision, state: record.state } : null;
  }


  outboxPathFor(campaignId, commandId) {
    const safeCampaign = Buffer.from(campaignId, "utf8").toString("hex");
    const safeCommand = Buffer.from(commandId, "utf8").toString("hex");
    return join(this.directory, "outbox", `${safeCampaign}.${safeCommand}.pending.json`);
  }

  async enqueuePendingCommand(command) {
    const path = this.outboxPathFor(command.campaignId, command.commandId);
    return withPathLock(path, async () => {
      await mkdir(dirname(path), { recursive: true });
      const fingerprint = commandFingerprint(command);
      try {
        const existing = JSON.parse(await readFile(path, "utf8"));
        if (existing.fingerprint !== fingerprint) throw new Error("pending-command-id-conflict");
        return { queued: true, duplicate: true };
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      const item = { campaignId: command.campaignId, commandId: command.commandId, command, fingerprint, createdAt: new Date().toISOString() };
      const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(temp, JSON.stringify(item, null, 2), { encoding: "utf8", flag: "wx" });
      await rename(temp, path);
      return { queued: true, duplicate: false };
    });
  }

  async listPendingCommands(campaignId) {
    const folder = join(this.directory, "outbox");
    let entries;
    try { entries = await (await import("node:fs/promises")).readdir(folder); }
    catch (error) { if (error.code === "ENOENT") return []; throw error; }
    const safeCampaign = Buffer.from(campaignId, "utf8").toString("hex");
    const matches = entries.filter(name => name.startsWith(`${safeCampaign}.`) && name.endsWith(".pending.json"));
    const rows = await Promise.all(matches.map(async name => JSON.parse(await readFile(join(folder, name), "utf8"))));
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(row => row.command);
  }

  async acknowledgePendingCommand(campaignId, commandId) {
    const path = this.outboxPathFor(campaignId, commandId);
    return withPathLock(path, async () => {
      const { unlink } = await import("node:fs/promises");
      try { await unlink(path); return true; }
      catch (error) { if (error.code === "ENOENT") return false; throw error; }
    });
  }

  async executeCommand(command, initialStateFactory, handler) {
    const path = this.pathFor(command.campaignId);
    return withPathLock(path, async () => {
      await mkdir(dirname(path), { recursive: true });
      const current = await this.readRecord(command.campaignId);
      const applied = applyCommandRecord(current, command, initialStateFactory, handler);
      if (applied.changed) {
        const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
        await writeFile(temp, JSON.stringify(applied.record, null, 2), { encoding: "utf8", flag: "wx" });
        await rename(temp, path);
      }
      return applied.response;
    });
  }
}
