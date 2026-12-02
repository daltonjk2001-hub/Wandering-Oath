export const CAMPAIGN_RECORD_SCHEMA_VERSION = 1;

export function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

// Deterministic non-cryptographic fingerprint. This detects accidental commandId
// reuse with a different payload; it is not an authentication or security hash.
export function commandFingerprint(command) {
  const source = `${command.type}\n${canonical(command.payload ?? {})}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function createCampaignRecord(campaignId, initialState) {
  return {
    schemaVersion: CAMPAIGN_RECORD_SCHEMA_VERSION,
    campaignId,
    revision: 0,
    state: cloneJson(initialState),
    commandReceipts: {},
    updatedAt: new Date().toISOString(),
  };
}

/** Apply one command to a record. This function is storage-engine independent. */
export function applyCommandRecord(record, command, initialStateFactory, handler) {
  const workingRecord = record ?? createCampaignRecord(command.campaignId, initialStateFactory(command.campaignId));
  if (workingRecord.schemaVersion !== CAMPAIGN_RECORD_SCHEMA_VERSION) {
    throw new Error(`Unsupported campaign record schema ${workingRecord.schemaVersion}.`);
  }

  const fingerprint = commandFingerprint(command);
  const prior = workingRecord.commandReceipts[command.commandId];
  if (prior) {
    if (prior.fingerprint !== fingerprint) {
      return {
        record: workingRecord,
        changed: false,
        response: {
          allowed: false, code: "command-id-conflict",
          message: "This commandId was already used with a different command payload.",
          commandId: command.commandId, revision: workingRecord.revision,
        },
      };
    }
    return {
      record: workingRecord,
      changed: false,
      response: {
        ...cloneJson(prior.result), duplicate: true, commandId: command.commandId,
        revision: workingRecord.revision, originalRevision: prior.revision,
      },
    };
  }

  if (command.expectedRevision !== undefined && command.expectedRevision !== workingRecord.revision) {
    return {
      record: workingRecord,
      changed: false,
      response: {
        allowed: false, code: "stale-campaign-revision",
        message: `Expected campaign revision ${command.expectedRevision}, current revision is ${workingRecord.revision}.`,
        commandId: command.commandId, revision: workingRecord.revision,
      },
    };
  }

  const draft = cloneJson(workingRecord.state);
  const result = handler(draft, command);
  if (!result || typeof result !== "object" || typeof result.allowed !== "boolean") {
    throw new TypeError("Campaign command handlers must return an object with an allowed boolean.");
  }
  if (typeof result.then === "function") throw new TypeError("Campaign command handlers must be synchronous to preserve transaction atomicity.");

  const committed = result.allowed === true;
  const nextRevision = committed ? workingRecord.revision + 1 : workingRecord.revision;
  const nextRecord = {
    ...workingRecord,
    revision: nextRevision,
    state: committed ? draft : workingRecord.state,
    commandReceipts: {
      ...workingRecord.commandReceipts,
      [command.commandId]: {
        fingerprint,
        result: cloneJson(result),
        revision: nextRevision,
        recordedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
  return {
    record: nextRecord,
    changed: true,
    response: {
      ...cloneJson(result), duplicate: false, commandId: command.commandId,
      revision: nextRevision,
    },
  };
}
