import { CampaignAbilityService, dispatchCampaignAbilityCommand, requiredAbilityForCommand } from "../../persistence/src/campaign-ability-service.mjs";
import { reduceCampaignCommand } from "./campaign-reducer.mjs";
import { evaluateCharacterAbilityMonitors } from "../../abilities/src/character-abilities.mjs";

const MAGIC_ABILITY_COMMANDS = new Set([
  "beginGroupRitual", "resolveGroupRitualContribution", "beginSoloRitual",
  "recordCompletedRitualStage", "beginNextRitualStage", "protectRitualCheckpoint",
  "applyRitualInterruption", "endRitualInstance",
]);
const MAGIC_REQUIRED_ABILITY_IDS = new Set(["ritualAuthority"]);

const ABILITY_COMMANDS = new Set([
  "activateCoordinatedAssault", "activateFormationCommander", "activateBattlefieldMaestro",
  "reallocateGroupSupply", "designateSoloContingency", "executeSoloContingency",
  "beginGroupRitual", "resolveGroupRitualContribution", "beginSoloRitual",
  "recordCompletedRitualStage", "beginNextRitualStage", "protectRitualCheckpoint",
  "applyRitualInterruption", "endRitualInstance", "recordPurchaseDisclosureShown",
  "commitAbilityPurchase", "markTravelLegStarted",
]);

function syncAbilityContext(campaign) {
  campaign.abilityState ??= {};
  campaign.abilityState.ownedAbilities = [...(campaign.activeCharacter?.ownedAbilities ?? [])];
  campaign.abilityState.sessionId = campaign.chapter?.id ?? campaign.abilityState.sessionId ?? null;
}

export function dispatchRpgCommand(campaign, command) {
  if (!campaign || campaign.campaignId !== command.campaignId) {
    return { allowed: false, code: "campaign-scope-mismatch", message: "Command campaign does not match canonical state." };
  }
  if (ABILITY_COMMANDS.has(command.type)) {
    const payload = command.payload ?? {};
    if (campaign.campaignSpecification?.settings?.magicLevel === "none" &&
        (MAGIC_ABILITY_COMMANDS.has(command.type) ||
         (command.type === "commitAbilityPurchase" && MAGIC_REQUIRED_ABILITY_IDS.has(payload.abilityId)))) {
      return { allowed:false, code:"magic-prohibited-by-setting", message:"This campaign's Magic: None setting prohibits Ritual Authority and all ritual lifecycle commands." };
    }
    const owned = new Set(campaign.activeCharacter?.ownedAbilities ?? []);
    const requiredAbility = requiredAbilityForCommand(command.type);
    if (requiredAbility && !owned.has(requiredAbility)) {
      return { allowed:false, code:"ability-not-owned", message:`${requiredAbility} must be purchased before this ability mode can be used.` };
    }
    syncAbilityContext(campaign);
    const result = dispatchCampaignAbilityCommand(campaign, command);
    if (result.allowed) {
      campaign.eventSequence = (campaign.eventSequence ?? 0) + 1;
      const at = new Date().toISOString();
      campaign.meta.updatedAt = at;
      campaign.domainEvents ??= [];
      campaign.domainEvents.push({
        id: `${campaign.campaignId}:event:${campaign.eventSequence}`,
        sequence: campaign.eventSequence,
        type: "AbilityCommandCommitted", summary: result.message,
        data: { commandType: command.type, code: result.code, details: result }, at,
      });
    }
    if (result.allowed) evaluateCharacterAbilityMonitors(campaign, command.type);
    return result;
  }
  const result = reduceCampaignCommand(campaign, command);
  if (result.allowed) evaluateCharacterAbilityMonitors(campaign, command.type);
  return result;
}

function commandId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `cmd-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** One application command boundary for UI, rules and persistence. */
export class RpgCommandService {
  constructor(store, { initialStateFactory } = {}) {
    if (!initialStateFactory) throw new TypeError("initialStateFactory is required.");
    this.seeds = new Map();
    this.service = new CampaignAbilityService(store, {
      initialStateFactory: id => this.seeds.get(id) ?? initialStateFactory(id),
      handler: dispatchRpgCommand,
    });
    this.store = store;
  }

  async createCampaign(state) {
    this.seeds.set(state.campaignId, state);
    try {
      const command = { campaignId: state.campaignId, commandId: commandId(), type: "initializeCampaign", payload: {}, expectedRevision: 0 };
      return await this.service.executeWithOutbox(command);
    } finally {
      this.seeds.delete(state.campaignId);
    }
  }

  async dispatch(campaignId, type, payload = {}, expectedRevision) {
    const command = { campaignId, commandId: commandId(), type, payload };
    if (Number.isInteger(expectedRevision)) command.expectedRevision = expectedRevision;
    return this.service.executeWithOutbox(command);
  }

  load(campaignId) { return this.service.load(campaignId); }
  replayPending(campaignId) { return this.service.replayPending(campaignId); }
  listCampaigns() {
    if (typeof this.store.listCampaigns !== "function") return Promise.resolve([]);
    return this.store.listCampaigns();
  }
  close() { return this.store.close?.(); }
}
