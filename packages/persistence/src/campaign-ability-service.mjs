import {
  activateCoordinatedAssault,
  activateFormationCommander,
  activateBattlefieldMaestro,
  reallocateGroupSupply,
  designateSoloContingency,
  executeSoloContingency,
  beginGroupRitual,
  resolveGroupRitualContribution,
  beginSoloRitual,
  recordCompletedRitualStage,
  beginNextRitualStage,
  protectRitualCheckpoint,
  applyRitualInterruption,
  endRitualInstance,
  recordPurchaseDisclosureShown,
  commitAbilityPurchase,
} from "./ability-engine.mjs";

const no = (code, message, extra = {}) => ({ allowed: false, code, message, ...extra });

const MAGIC_ABILITY_COMMANDS = new Set([
  "beginGroupRitual", "resolveGroupRitualContribution", "beginSoloRitual",
  "recordCompletedRitualStage", "beginNextRitualStage", "protectRitualCheckpoint",
  "applyRitualInterruption", "endRitualInstance",
]);
const MAGIC_REQUIRED_ABILITY_IDS = new Set(["ritualAuthority"]);

export const REQUIRED_ABILITY_BY_COMMAND = Object.freeze({
  activateCoordinatedAssault: "coordinatedAssault",
  activateFormationCommander: "formationCommander",
  activateBattlefieldMaestro: "battlefieldMaestro",
  reallocateGroupSupply: "expeditionLogistics",
  designateSoloContingency: "expeditionLogistics",
  executeSoloContingency: "expeditionLogistics",
  beginGroupRitual: "ritualAuthority",
  resolveGroupRitualContribution: "ritualAuthority",
  beginSoloRitual: "ritualAuthority",
  recordCompletedRitualStage: "ritualAuthority",
  beginNextRitualStage: "ritualAuthority",
  protectRitualCheckpoint: "ritualAuthority",
  applyRitualInterruption: "ritualAuthority",
  endRitualInstance: "ritualAuthority"
});
export function requiredAbilityForCommand(commandType) {
  return REQUIRED_ABILITY_BY_COMMAND[commandType] ?? null;
}

function abilityState(campaign) {
  if (campaign.abilityState && typeof campaign.abilityState === "object") return campaign.abilityState;
  return campaign;
}

function activeCharacter(campaign) {
  if (campaign.activeCharacter && typeof campaign.activeCharacter === "object") return campaign.activeCharacter;
  if (campaign.character && typeof campaign.character === "object") return campaign.character;
  return campaign;
}

/**
 * Synchronous command dispatcher used inside a single persistence transaction.
 * Async handlers are deliberately unsupported: IndexedDB transactions can close
 * while an awaited promise is pending, breaking atomicity.
 */
export function dispatchCampaignAbilityCommand(campaign, command) {
  const state = abilityState(campaign);
  const p = command.payload ?? {};
  if (campaign.campaignSpecification?.settings?.magicLevel === "none" &&
      (MAGIC_ABILITY_COMMANDS.has(command.type) ||
       (command.type === "commitAbilityPurchase" && MAGIC_REQUIRED_ABILITY_IDS.has(p.abilityId)))) {
    return no("magic-prohibited-by-setting", "This campaign's Magic: None setting prohibits Ritual Authority and all ritual lifecycle commands.");
  }
  const requiredAbility = requiredAbilityForCommand(command.type);
  if (requiredAbility && !(activeCharacter(campaign).ownedAbilities ?? []).includes(requiredAbility)) {
    return no("ability-not-owned", requiredAbility + " must be purchased before this ability mode can be used.");
  }
  switch (command.type) {
    case "activateCoordinatedAssault": return activateCoordinatedAssault(state, p.request ?? p);
    case "activateFormationCommander": return activateFormationCommander(state, p.request ?? p);
    case "activateBattlefieldMaestro": return activateBattlefieldMaestro(state, p.request ?? p);
    case "reallocateGroupSupply": return reallocateGroupSupply(state, p.request ?? p);
    case "designateSoloContingency": return designateSoloContingency(state, p.request ?? p);
    case "executeSoloContingency": return executeSoloContingency(state, p.request ?? p);
    case "beginGroupRitual": return beginGroupRitual(state, p.ritual, p.participants, p.assignments);
    case "resolveGroupRitualContribution": return resolveGroupRitualContribution(state, p.ritual, p.request);
    case "beginSoloRitual": return beginSoloRitual(state, p.ritual);
    case "recordCompletedRitualStage": return recordCompletedRitualStage(state, p.ritualId, p.stageId);
    case "beginNextRitualStage": return beginNextRitualStage(state, p.ritualId);
    case "protectRitualCheckpoint": return protectRitualCheckpoint(state, p.ritual, p.request);
    case "applyRitualInterruption": return applyRitualInterruption(state, p.ritual, p.request);
    case "endRitualInstance": return endRitualInstance(state, p.ritualId);
    case "recordPurchaseDisclosureShown":
      return recordPurchaseDisclosureShown(activeCharacter(campaign), p.abilityId, p.disclosure);
    case "commitAbilityPurchase":
      return commitAbilityPurchase(activeCharacter(campaign), p.abilityId);
    // Ordinary campaign lifecycle event: the main campaign engine remains the
    // authority for travel departure. This bridge only persists that state change.
    case "markTravelLegStarted": {
      if (!state.travelLegId) return no("missing-travel-leg", "A travel leg must exist before departure.");
      if (state.travelLegStarted === true) return no("travel-leg-already-started", "This travel leg has already started.");
      state.travelLegStarted = true;
      return { allowed: true, code: "travel-leg-started", message: "The main campaign engine recorded travel departure." };
    }
    default: return no("unknown-command", `Unsupported campaign ability command: ${String(command.type)}`);
  }
}

export class CampaignAbilityService {
  constructor(store, { initialStateFactory = campaignId => ({ campaignId, abilityState: {} }), handler = dispatchCampaignAbilityCommand } = {}) {
    if (!store || typeof store.executeCommand !== "function" || typeof store.load !== "function") {
      throw new TypeError("A campaign store implementing load() and executeCommand() is required.");
    }
    this.store = store;
    this.initialStateFactory = initialStateFactory;
    this.handler = handler;
  }

  execute(command) {
    validateCommand(command);
    return this.store.executeCommand(command, this.initialStateFactory, this.handler);
  }

  load(campaignId) {
    return this.store.load(campaignId);
  }

  /** Persist the exact command envelope before dispatch; retain it if execution throws. */
  async executeWithOutbox(command) {
    if (typeof this.store.enqueuePendingCommand !== "function" || typeof this.store.acknowledgePendingCommand !== "function") {
      throw new Error("The selected campaign store does not implement a persistent command outbox.");
    }
    await this.store.enqueuePendingCommand(command);
    const response = await this.execute(command);
    await this.store.acknowledgePendingCommand(command.campaignId, command.commandId);
    return response;
  }

  /** Replay outbox commands with their original IDs after app startup or reload. */
  async replayPending(campaignId) {
    if (typeof this.store.listPendingCommands !== "function" || typeof this.store.acknowledgePendingCommand !== "function") {
      throw new Error("The selected campaign store does not implement a persistent command outbox.");
    }
    const pending = await this.store.listPendingCommands(campaignId);
    const results = [];
    for (const command of pending) {
      const response = await this.execute(command);
      await this.store.acknowledgePendingCommand(campaignId, command.commandId);
      results.push(response);
    }
    return results;
  }
}

export function validateCommand(command) {
  if (!command || typeof command !== "object") throw new TypeError("Command object is required.");
  if (typeof command.campaignId !== "string" || !command.campaignId.trim()) throw new TypeError("campaignId is required.");
  if (typeof command.commandId !== "string" || !command.commandId.trim()) throw new TypeError("A stable commandId is required for idempotency.");
  if (typeof command.type !== "string" || !command.type.trim()) throw new TypeError("Command type is required.");
  if (command.expectedRevision !== undefined && (!Number.isInteger(command.expectedRevision) || command.expectedRevision < 0)) {
    throw new TypeError("expectedRevision must be a non-negative integer.");
  }
}
