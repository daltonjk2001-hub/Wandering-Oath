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
} from "./ability-engine.mjs";

export const EXECUTABLE_ABILITY_IDS = Object.freeze([
  "combatReadiness", "battlefieldReader", "coordinatedAssault", "formationCommander", "battlefieldMaestro",
  "packProtocol", "expeditionRoutine", "expeditionLogistics", "remoteOutfitter", "unchartedPassage",
  "etiquette", "negotiationPivot", "networkedContact", "brokerNetwork", "coalitionArchitect",
  "improviser", "diagnosticMind", "fieldEngineer", "masterworkPlanner", "grandInnovator",
  "spellShaping", "magicalWard", "counterweave", "ritualAuthority", "arcaneArchitect",
]);

const WEAPON_PROFILES = Object.freeze({
  light: { impact:1, damageType:"physical", range:"melee", attribute:"Agility", skill:"Melee Weapons" },
  standard: { impact:2, damageType:"physical", range:"melee", attribute:"Might", skill:"Melee Weapons" },
  heavy: { impact:3, damageType:"physical", range:"melee", attribute:"Might", skill:"Melee Weapons" },
  bow: { impact:2, damageType:"physical", range:"ranged", attribute:"Agility", skill:"Ranged Weapons" },
});
const SUPPLY_TYPES = Object.freeze(["food", "water", "fuel", "medicine"]);
const no = (code, message, extra = {}) => ({ allowed:false, code, message, ...extra });
const ok = (code, message, extra = {}) => ({ allowed:true, code, message, ...extra });
const safeText = (value, max = 300) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const clean = value => value.trim();
const listOfText = (value, min = 1, max = 8, itemMax = 240) =>
  Array.isArray(value) && value.length >= min && value.length <= max &&
  value.every(item => safeText(item, itemMax));

function abilityState(campaign) {
  campaign.abilityState ??= {};
  const state = campaign.abilityState;
  state.ownedAbilities = [...(campaign.activeCharacter?.ownedAbilities ?? [])];
  state.sessionId = campaign.chapter?.id ?? state.sessionId ?? null;
  state.useLedger ??= { encounter:{}, travelLeg:{}, ritual:{}, session:{} };
  state.characterAbilityUses ??= {};
  return state;
}

function inventoryFor(campaign, ownerId = campaign.activeCharacter.id) {
  const resources = campaign.resourceState ?? {};
  resources.inventories ??= {};
  resources.inventories[ownerId] ??= { ownerId, ownerName:ownerId === campaign.activeCharacter.id ? campaign.activeCharacter.name : ownerId, items:[], currency:0 };
  resources.inventories[ownerId].items ??= [];
  campaign.resourceState = resources;
  return resources.inventories[ownerId];
}

function nextId(campaign, kind, length) {
  return (campaign.campaignId || "campaign") + ":ability:" + kind + ":" + (length + 1);
}

function appendRecord(campaign, field, kind, value) {
  campaign[field] ??= [];
  const record = { id:nextId(campaign, kind, campaign[field].length), createdAt:new Date().toISOString(), ...value };
  campaign[field].push(record);
  return record;
}

function sceneId(campaign) {
  return campaign.scene?.status === "active" ? campaign.scene.id : null;
}

function sessionId(campaign) {
  return campaign.chapter?.active === true ? campaign.chapter.id : null;
}

function claimUse(campaign, abilityId, scope, token) {
  if (!safeText(token, 160)) return no("ability-scope-unavailable", "The required scene, session, project, or campaign-arc boundary is not active or identified.");
  const state = abilityState(campaign);
  const ledger = state.characterAbilityUses;
  ledger[abilityId] ??= {};
  const key = scope + ":" + token;
  if (ledger[abilityId][key]) return no("ability-use-already-spent", "This ability's use for the current " + scope + " has already been spent.", { priorUse:ledger[abilityId][key] });
  ledger[abilityId][key] = { scope, token, usedAt:new Date().toISOString() };
  return null;
}

function event(campaign, type, summary, data = {}) {
  campaign.eventSequence = (campaign.eventSequence ?? 0) + 1;
  const row = {
    id:campaign.campaignId + ":event:" + campaign.eventSequence,
    sequence:campaign.eventSequence, type, summary,
    data:structuredClone(data), at:new Date().toISOString(),
  };
  campaign.domainEvents ??= [];
  campaign.domainEvents.push(row);
  if (campaign.meta) campaign.meta.updatedAt = row.at;
  return row;
}

function journal(campaign, kind, text, details = {}) {
  campaign.journal ??= [];
  const row = {
    id:campaign.campaignId + ":journal:" + (campaign.journal.length + 1),
    kind, text, details:structuredClone(details), at:new Date().toISOString(),
    sceneId:campaign.scene?.id ?? null, chapterId:campaign.chapter?.id ?? null,
  };
  campaign.journal.push(row);
  if (campaign.journal.length > 1000) campaign.journal.splice(0, campaign.journal.length - 1000);
  return row;
}

function npcById(campaign, id) {
  return (campaign.npcRoster ?? []).find(npc => npc.id === id && npc.present !== false) ?? null;
}
function relationshipById(campaign, id) {
  return (campaign.relationships ?? []).find(row => row.id === id && row.subjectId === campaign.activeCharacter.id) ?? null;
}
function factionById(campaign, id) {
  return (campaign.factions ?? []).find(row => row.id === id) ?? null;
}
function useSession(campaign, abilityId) {
  return claimUse(campaign, abilityId, "session", sessionId(campaign));
}
function useScene(campaign, abilityId) {
  return claimUse(campaign, abilityId, "scene", sceneId(campaign));
}
function useArc(campaign, abilityId, request) {
  const token = campaign.currentArcId ?? campaign.meta?.currentArcId ?? ("campaign:" + campaign.campaignId);
  if (request.arcId && request.arcId !== token) return no("campaign-arc-mismatch", "Use the campaign's active arc ID; a caller-supplied ID cannot create another use window.");
  return claimUse(campaign, abilityId, "campaign arc", token);
}

function legacyAbility(campaign, abilityId, request) {
  const state = abilityState(campaign);
  state.encounterId = campaign.encounter?.active ? campaign.encounter.id : null;
  state.travelLegId = campaign.travel?.activeLeg?.id ?? null;
  state.travelLegStarted = campaign.travel?.activeLeg?.started === true || campaign.travel?.activeLeg?.status === "in-progress";
  const encounter = campaign.encounter?.active ? campaign.encounter : null;
  const order = encounter?.turnOrder ?? [];
  const pcIndex = order.indexOf(campaign.activeCharacter.id);
  const travelParticipants = abilityId === "expeditionLogistics" && Array.isArray(campaign.travel?.activeLeg?.travelerIds)
    ? new Set(campaign.travel.activeLeg.travelerIds) : null;
  state.actors = (campaign.npcRoster ?? []).filter(npc =>
    npc.present !== false && (!travelParticipants || travelParticipants.has(npc.id))
  ).map(npc => {
    const participant = encounter?.participants?.find(row => row.id === npc.id);
    const npcIndex = order.indexOf(npc.id);
    const canActInWindow = Boolean(
      participant && encounter?.activeActorId === campaign.activeCharacter.id &&
      pcIndex >= 0 && npcIndex > pcIndex && npc.canActBeforeOpeningExpires !== false
    );
    return {
      id:npc.id, willing:npc.willing === true, capable:npc.capable === true,
      canActBeforeOpeningExpires:canActInWindow,
      actionAvailable:participant?.actions?.mainActionAvailable === true,
      canParticipate:npc.canParticipate !== false,
      followingPlan:npc.followingPlan === true,
      qualifications:Array.isArray(npc.qualifications) ? [...npc.qualifications] : [],
    };
  });
  if (abilityId === "expeditionLogistics") {
    state.supplyUnits = structuredClone(campaign.travel?.activeLeg?.supplyUnits ?? state.supplyUnits ?? []);
  }
  if (["coordinatedAssault","formationCommander"].includes(abilityId) && !encounter) {
    return no("active-encounter-required", "This ability requires the current active structured encounter.");
  }
  switch (abilityId) {
    case "coordinatedAssault":
      return activateCoordinatedAssault(state, request);
    case "formationCommander":
      return activateFormationCommander(state, request);
    case "battlefieldMaestro": {
      campaign.abilityState.tacticalPlans ??= [];
      if (request.action === "preparePlan") {
        const mode = request.mode;
        if (!["solo","group"].includes(mode) || !safeText(request.objectiveId, 160) ||
            !Array.isArray(request.establishedSequence) || request.establishedSequence.length < 1 ||
            request.establishedSequence.length > 12 || !request.establishedSequence.every(step => safeText(step, 200)) ||
            !Array.isArray(request.anticipatedObstacleIds) || request.anticipatedObstacleIds.length < 1 ||
            request.anticipatedObstacleIds.length > 8 ||
            !request.anticipatedObstacleIds.every(id => safeText(id, 100)) ||
            new Set(request.anticipatedObstacleIds).size !== request.anticipatedObstacleIds.length ||
            !request.contingencies || typeof request.contingencies !== "object") {
          return no("battlefield-plan-incomplete", "Prepare a solo or group plan with an objective, ordered steps, anticipated obstacle IDs, and a contingency for each obstacle.");
        }
        const contingencies = {};
        for (const obstacleId of request.anticipatedObstacleIds) {
          const description = request.contingencies[obstacleId]?.description;
          if (!safeText(description, 300)) return no("battlefield-contingency-missing", "Every anticipated obstacle needs a specific recorded contingency.");
          contingencies[obstacleId] = { description:clean(description) };
        }
        const plan = {
          id:nextId(campaign,"tactical-plan",campaign.abilityState.tacticalPlans.length),
          abilityId:"battlefieldMaestro", mode,
          objectiveId:clean(request.objectiveId),
          establishedSequence:request.establishedSequence.map(clean),
          anticipatedObstacleIds:[...request.anticipatedObstacleIds],
          contingencies,
          pcHelpedPrepare:mode === "group", preparedByPc:mode === "solo",
          preparedBeforeObstacle:true, sceneId:campaign.scene?.id ?? null,
          sessionId:campaign.chapter?.id ?? null,
          journalCountAtPreparation:(campaign.journal ?? []).length,
          preparedAtEventSequence:campaign.eventSequence ?? 0,
          createdAt:new Date().toISOString(), status:"prepared",
        };
        campaign.abilityState.tacticalPlans.push(plan);
        return ok("battlefield-plan-prepared", "A pre-obstacle plan and bounded contingencies are recorded. The ability remains unused until an anticipated obstacle is actually recorded in the scene.", { plan:structuredClone(plan) });
      }
      if (request.action === "declareContingency") {
        const plan = campaign.abilityState.tacticalPlans.find(row => row.id === request.planId && row.status === "prepared");
        if (!plan || plan.sceneId !== campaign.scene?.id || plan.sessionId !== campaign.chapter?.id) return no("prepared-battlefield-plan-required", "Choose a prepared plan from this scene and session.");
        const obstacleId = request.obstacleId;
        if (!plan.anticipatedObstacleIds.includes(obstacleId) || !safeText(request.obstacleEvidence, 240)) return no("obstacle-not-preidentified", "The obstacle must have been listed in the plan and identified with matching evidence.");
        const evidence = (campaign.journal ?? []).slice(plan.journalCountAtPreparation + 1).find(row =>
          row.kind === "player" && row.sceneId === plan.sceneId &&
          (row.text ?? "").toLowerCase().includes(clean(request.obstacleEvidence).toLowerCase())
        );
        if (!evidence) return no("obstacle-not-recorded-after-plan", "Record the obstacle in a later player action in this scene; an obstacle entered before plan preparation cannot trigger Battlefield Maestro.");
        const enginePlan = {
          definedObjective:true, objectiveId:plan.objectiveId,
          establishedSequence:[...plan.establishedSequence],
          preparedBeforeObstacle:true,
          anticipatedObstacleIds:[...plan.anticipatedObstacleIds],
          contingencies:structuredClone(plan.contingencies),
          pcHelpedPrepare:plan.pcHelpedPrepare, preparedByPc:plan.preparedByPc,
        };
        const result = activateBattlefieldMaestro(state, {
          mode:plan.mode, plan:enginePlan, obstacleId,
          obstacleOccurred:true, allyIds:request.allyIds,
        });
        if (result.allowed) {
          plan.status = "contingency-declared";
          plan.declaredObstacleId = obstacleId;
          plan.obstacleEvidence = clean(request.obstacleEvidence);
          plan.observedActionId = evidence.id ?? null;
          plan.declaredAt = new Date().toISOString();
        }
        return result;
      }
      return no("ability-action-invalid", "Battlefield Maestro action must be preparePlan or declareContingency.");
    }
    case "expeditionLogistics": {
      if (!campaign.travel?.activeLeg || !["prepared","in-progress"].includes(campaign.travel.activeLeg.status)) {
        return no("active-travel-leg-required", "Expedition Logistics requires a prepared or active recorded travel leg.");
      }
      let result;
      if (request.action === "groupReallocation") result = reallocateGroupSupply(state, request);
      else if (request.action === "designateSoloContingency") result = designateSoloContingency(state, request);
      else if (request.action === "executeSoloContingency") {
        const lastWatch = campaign.travel.activeLeg.watchLog?.at(-1);
        const atRecordedTransition = Boolean(
          lastWatch && lastWatch.to?.elapsedHours === campaign.worldTime?.elapsedHours &&
          campaign.travel.activeLeg.status === "in-progress"
        );
        result = executeSoloContingency(state, { ...request, atTravelWatchTransition:atRecordedTransition });
      }
      else return no("ability-action-invalid", "Expedition Logistics action must be groupReallocation, designateSoloContingency, or executeSoloContingency.");
      if (result.allowed) campaign.travel.activeLeg.supplyUnits = structuredClone(state.supplyUnits ?? []);
      return result;
    }
    case "ritualAuthority": {
      const ritualId = request.ritualId ?? request.ritual?.id;
      const ritual = (campaign.magicState?.ritualCatalogue ?? []).find(row => row.id === ritualId);
      if (["beginGroupRitual","resolveGroupContribution","beginSoloRitual","protectCheckpoint","applyInterruption"].includes(request.action) && !ritual) {
        return no("ritual-not-in-campaign-catalogue", "Ritual Authority can only operate on an existing ritual-catalogue entry; request-supplied definitions are not accepted.");
      }
      const participants = [
        { id:campaign.activeCharacter.id, willing:true, capable:campaign.activeCharacter.incapacitated !== true,
          qualifications:[...(campaign.activeCharacter.ritualQualifications ?? [])] },
        ...(campaign.npcRoster ?? []).filter(npc => npc.present !== false).map(npc => ({
          id:npc.id, willing:npc.willing === true, capable:npc.capable === true,
          qualifications:Array.isArray(npc.qualifications) ? [...npc.qualifications] : [],
        })),
      ];
      switch (request.action) {
        case "beginGroupRitual": return beginGroupRitual(state, ritual, participants, request.assignments);
        case "resolveGroupContribution": return resolveGroupRitualContribution(state, ritual, request.contribution);
        case "beginSoloRitual": return beginSoloRitual(state, ritual);
        case "completeStage": return recordCompletedRitualStage(state, request.ritualId, request.stageId);
        case "beginNextStage": return beginNextRitualStage(state, request.ritualId);
        case "protectCheckpoint": return protectRitualCheckpoint(state, ritual, request.checkpoint);
        case "applyInterruption": return applyRitualInterruption(state, ritual, request.interruption);
        case "endRitual": return endRitualInstance(state, request.ritualId);
        default: return no("ability-action-invalid", "Ritual Authority action is not a supported ritual lifecycle operation.");
      }
    }
    default:
      return null;
  }
}

function activateCombatReadiness(campaign, request) {
  if (campaign.encounter?.active) return no("combat-already-started", "Combat Readiness must be completed before the structured encounter begins.");
  const inventory = inventoryFor(campaign);
  const weapon = inventory.items.find(item => item.id === request.weaponItemId);
  if (!weapon || weapon.category !== "weapon" || weapon.quantity < 1 || weapon.condition === "broken" || weapon.accessible === false) {
    return no("carried-weapon-unavailable", "Choose an accessible, intact weapon with at least one carried unit.");
  }
  if (!Object.hasOwn(WEAPON_PROFILES, request.weaponProfile)) return no("weapon-profile-required", "Choose a supported Light, Standard, Heavy, or Bow weapon profile for the carried weapon.");
  if (!safeText(request.stance, 80)) return no("ordinary-stance-required", "Record the ordinary prepared stance being adopted.");
  const profile = WEAPON_PROFILES[request.weaponProfile];
  campaign.activeCharacter.combatProfile ??= {};
  campaign.activeCharacter.combatProfile.weapon = { ...profile, name:weapon.name, itemId:weapon.id };
  campaign.activeCharacter.combatProfile.preparedStance = clean(request.stance);
  campaign.activeCharacter.combatProfile.preparedWeaponItemId = weapon.id;
  weapon.equipped = true;
  const state = abilityState(campaign);
  state.preparedCombat = {
    sceneId:campaign.scene?.id ?? null, weaponItemId:weapon.id, weaponName:weapon.name,
    weaponProfile:request.weaponProfile, stance:clean(request.stance),
  };
  return ok("combat-readiness-prepared", "The recorded carried weapon is readied and the ordinary stance is saved for the next encounter. No attack, bonus, or extra action is granted.", { preparedCombat:structuredClone(state.preparedCombat), weapon:structuredClone(campaign.activeCharacter.combatProfile.weapon) });
}

function activateBattlefieldReader(campaign, request) {
  const encounter = campaign.encounter;
  if (!encounter?.active) return no("encounter-required", "Battlefield Reader requires an active structured encounter.");
  const target = (encounter.participants ?? []).find(actor => actor.id === request.targetId && actor.kind === "npc");
  if (!target) return no("observed-opponent-required", "Choose a present opponent in the current encounter.");
  const log = encounter.combatLog ?? [];
  const targetActions = log.filter(row => row.attackerId === target.id || row.casterId === target.id);
  const pcActions = log.filter(row => row.attackerId === campaign.activeCharacter.id || row.casterId === campaign.activeCharacter.id);
  if (targetActions.length < 1 || pcActions.length < 1) return no("exchange-not-observed", "Observe at least one resolved opponent action and one resolved PC action before asking for a tactical tendency.");
  const ranges = targetActions.map(row => row.weapon?.range ?? (row.type === "spell" ? "magical" : null)).filter(Boolean);
  const rangeCounts = ranges.reduce((all, range) => ({ ...all, [range]:(all[range] ?? 0) + 1 }), {});
  const repeatedRange = Object.entries(rangeCounts).sort((a,b) => b[1] - a[1])[0];
  const targets = targetActions.map(row => row.targetName).filter(Boolean);
  const repeatedTarget = targets.reduce((all, name) => ({ ...all, [name]:(all[name] ?? 0) + 1 }), {});
  const focus = Object.entries(repeatedTarget).sort((a,b) => b[1] - a[1])[0];
  let observation;
  if (targetActions.length >= 2 && repeatedRange && repeatedRange[1] >= 2) {
    observation = "Observed repeated " + repeatedRange[0] + " actions (" + repeatedRange[1] + " recorded instances).";
  } else if (targetActions.length >= 2 && focus && focus[1] >= 2) {
    observation = "Observed repeated pressure against " + focus[0] + " (" + focus[1] + " recorded instances).";
  } else {
    const latest = targetActions[targetActions.length - 1];
    observation = latest.weapon?.name
      ? "Most recent visible commitment: " + latest.weapon.name + (latest.weapon.range ? " (" + latest.weapon.range + ")" : "") + "."
      : "Most recent visible commitment: " + (latest.spellName ?? latest.actionCost ?? "a resolved action") + ".";
  }
  const question = safeText(request.question, 240) ? clean(request.question) : "What visible tactical tendency or commitment is supported by these actions?";
  const record = appendRecord(campaign, "battlefieldReadings", "battlefield-reading", {
    abilityId:"battlefieldReader", encounterId:encounter.id, targetId:target.id, targetName:target.name,
    observation, question, evidence:targetActions.map(row => ({
      attackerId:row.attackerId ?? row.casterId, targetId:row.targetId ?? null,
      weapon:row.weapon?.name ?? null, range:row.weapon?.range ?? null, spellName:row.spellName ?? null,
    })),
  });
  return ok("battlefield-reading-recorded", observation, { reading:record, hiddenMotivesRevealed:false, exactStatisticsRevealed:false, futureActionsPredicted:false });
}

function activatePackProtocol(campaign, request) {
  const state = abilityState(campaign);
  const inventory = inventoryFor(campaign);
  if (request.action === "prepare") {
    if (campaign.encounter?.active) return no("loadout-change-during-encounter", "Prepare or revise the quick-access loadout before structured combat.");
    if (!Array.isArray(request.itemIds) || request.itemIds.length < 1 || request.itemIds.length > 10 || new Set(request.itemIds).size !== request.itemIds.length) {
      return no("quick-access-loadout-invalid", "Choose one to ten unique item IDs for the documented quick-access loadout.");
    }
    const items = request.itemIds.map(id => inventory.items.find(item => item.id === id));
    if (items.some(item => !item || item.quantity < 1 || item.condition === "broken" || item.accessible === false)) {
      return no("quick-access-item-unavailable", "Every loadout item must be carried, accessible, and usable.");
    }
    state.quickAccessLoadout = { ownerId:campaign.activeCharacter.id, itemIds:[...request.itemIds], preparedAt:new Date().toISOString() };
    return ok("quick-access-loadout-prepared", "The carried items are recorded in a quick-access loadout. Inventory, Bulk, and capacity are unchanged.", { loadout:structuredClone(state.quickAccessLoadout) });
  }
  if (request.action === "retrieve") {
    const loadout = state.quickAccessLoadout;
    if (loadout?.ownerId !== campaign.activeCharacter.id || !loadout.itemIds?.includes(request.itemId)) return no("item-not-in-quick-access-loadout", "Prepare the item in your Pack Protocol loadout before retrieving it.");
    const item = inventory.items.find(row => row.id === request.itemId);
    if (!item || item.quantity - (item.reservedQuantity ?? 0) < 1 || item.condition === "broken" || item.accessible === false) return no("quick-access-item-unavailable", "The selected item is lost, inaccessible, reserved, or unusable.");
    const used = useScene(campaign, "packProtocol");
    if (used) return used;
    state.lastQuickAccessRetrieval = { itemId:item.id, itemName:item.name, sceneId:campaign.scene.id, retrievedAt:new Date().toISOString() };
    return ok("quick-access-item-retrieved", item.name + " is retrieved from the prepared loadout without a separate search step.", { item:structuredClone(item), inventoryChanged:false });
  }
  return no("ability-action-invalid", "Pack Protocol action must be prepare or retrieve.");
}

function metricValue(campaign, metric) {
  const resources = campaign.resourceState ?? {};
  const supplies = resources.expeditionSupplies ?? {};
  if (SUPPLY_TYPES.includes(metric)) return Number.isFinite(supplies[metric]) ? supplies[metric] : 0;
  if (metric === "equipmentWear") {
    const inventory = resources.inventories?.[campaign.activeCharacter.id]?.items ?? [];
    return inventory.reduce((sum,item) => sum + (item.condition === "broken" ? 2 : item.condition === "damaged" ? 1 : 0), 0);
  }
  if (metric === "exposure") {
    if (Number.isFinite(resources.exposureScore)) return resources.exposureScore;
    const hazards = campaign.travel?.activeLeg?.hazards ?? [];
    return hazards.filter(row => row.status === "open").reduce((sum,row) => sum + (row.severity === "major" ? 2 : 1), 0);
  }
  return null;
}

function activateExpeditionRoutine(campaign, request) {
  const state = abilityState(campaign);
  const metrics = [...SUPPLY_TYPES, "equipmentWear", "exposure"];
  if (!metrics.includes(request.metric)) return no("expedition-risk-unsupported", "Track one supported risk: food, water, fuel, medicine, equipmentWear, or recorded travel exposure.");
  if (campaign.encounter?.active || campaign.travel?.activeLeg?.status === "in-progress") return no("unsafe-expedition-pause", "A routine cannot be established during structured combat or while a Travel Watch is underway.");
  if (request.context === "safeRest") {
    const rest = campaign.resourceState?.restLedger?.[request.restId];
    const sameTime = rest?.worldTime?.elapsedHours === campaign.worldTime?.elapsedHours;
    if (!rest || !sameTime) return no("safe-rest-not-recorded", "Reference a completed safe rest from the current campaign time; an unchecked form declaration is not enough.");
  } else if (request.context === "travelPause") {
    if (campaign.travel?.activeLeg?.status !== "paused" || campaign.travel.activeLeg.id !== request.travelLegId) return no("travel-pause-not-recorded", "Reference the currently paused travel leg.");
  } else return no("safe-expedition-pause-required", "Establish the routine only during a completed safe rest or a recorded travel pause.");
  if (!Number.isInteger(request.threshold) || request.threshold < 0 || request.threshold > 10000) return no("expedition-threshold-invalid", "Set a whole-number threshold from 0 to 10000.");
  const value = metricValue(campaign, request.metric);
  if (value === null) return no("expedition-risk-not-recorded", "This campaign has no recorded value for the selected expedition risk yet.");
  if (request.metric === "equipmentWear" || request.metric === "exposure") {
    if (request.threshold < 1) return no("expedition-threshold-invalid", "Equipment wear and exposure thresholds must be at least one.");
  }
  state.expeditionRoutine = {
    metric:request.metric, threshold:request.threshold,
    direction:["equipmentWear","exposure"].includes(request.metric) ? "at-or-above" : "at-or-below",
    establishedAt:new Date().toISOString(), warningActive:false, sourceSceneId:campaign.scene?.id ?? null,
    context:request.context,
  };
  return ok("expedition-routine-established", "The selected expedition risk is now monitored against its recorded threshold. The routine warns; it does not prevent the risk or replace checks.", { routine:structuredClone(state.expeditionRoutine), currentValue:value });
}

function activateRemoteOutfitter(campaign, request) {
  if (request.settledRegion !== true || request.supplyNetworkKnown !== true || !safeText(request.settledPlace, 120)) return no("supply-network-unavailable", "Remote Outfitter requires a named settled region and an established ordinary supply network.");
  const place = clean(request.settledPlace).toLowerCase();
  const scenePlace = (campaign.scene?.location ?? "").toLowerCase();
  const placeRecorded = scenePlace === place || (campaign.journal ?? []).some(row => (row.text ?? "").toLowerCase().includes(place)) || (campaign.factions ?? []).some(row => (row.name ?? "").toLowerCase() === place);
  if (!placeRecorded) return no("settled-place-not-recorded", "The settled place must match the current scene, a campaign journal record, or a known faction location.");
  if (!safeText(request.sourceName, 120) || !safeText(request.accessBasis, 240)) return no("supply-source-context-required", "Identify a plausible local source and the recorded basis for access.");
  if (!Array.isArray(request.supplyTypes) || request.supplyTypes.length < 1 || request.supplyTypes.some(type => !SUPPLY_TYPES.includes(type)) || new Set(request.supplyTypes).size !== request.supplyTypes.length) {
    return no("ordinary-supply-types-invalid", "Choose one or more unique ordinary supply types: food, water, fuel, or medicine.");
  }
  let contact = null;
  if (request.sourceType === "contact") {
    const relationship = relationshipById(campaign, request.relationshipId);
    if (!relationship?.contact || relationship.contact.willingness === "unwilling" || !npcById(campaign, relationship.npcId)) return no("outfitter-contact-unavailable", "A contact source must be a present NPC with an existing relationship, recorded access, and no explicit refusal.");
    contact = { relationshipId:relationship.id, npcId:relationship.npcId, npcName:relationship.npcName, access:relationship.contact.access, willingness:relationship.contact.willingness };
  } else if (!["market","exchange"].includes(request.sourceType)) {
    return no("supply-source-type-invalid", "Choose a market, contact, or exchange source.");
  }
  const sourceName = clean(request.sourceName).toLowerCase();
  const sourceRecorded = (campaign.journal ?? []).some(row => (row.text ?? "").toLowerCase().includes(sourceName)) ||
    (campaign.factions ?? []).some(row => (row.name ?? "").toLowerCase() === sourceName) ||
    (campaign.npcRoster ?? []).some(row => row.present !== false && (row.name ?? "").toLowerCase() === sourceName);
  if (request.sourceType === "exchange" && !safeText(request.exchangeTerms, 240)) return no("exchange-terms-required", "Record the plausible goods, service, or obligation expected in exchange.");
  if (request.sourceType === "market" && (!safeText(request.localAvailabilityBasis, 120) || !sourceRecorded)) return no("market-evidence-required", "A market or supplier must already be recorded in the campaign journal, faction roster, or present NPC roster.");
  if (request.sourceType === "exchange" && !sourceRecorded) return no("exchange-source-not-recorded", "The exchange party must already be present as an NPC, faction, or journal-recorded source.");
  const record = appendRecord(campaign, "outfitterLeads", "outfitter-lead", {
    abilityId:"remoteOutfitter", settledPlace:clean(request.settledPlace), sourceName:clean(request.sourceName), sourceType:request.sourceType,
    accessBasis:clean(request.accessBasis), supplyTypes:[...request.supplyTypes], contact,
    exchangeTerms:safeText(request.exchangeTerms, 240) ? clean(request.exchangeTerms) : null,
    availabilityBasis:safeText(request.localAvailabilityBasis, 120) ? clean(request.localAvailabilityBasis) : null,
    status:"access-lead-recorded", purchaseCompleted:false, suppliesCreated:0,
  });
  return ok("outfitter-access-arranged", "A plausible ordinary-supply access lead is recorded. No stock, currency, rare goods, or free supplies are created; any purchase or exchange must still be resolved normally.", { lead:record });
}

function activateUnchartedPassage(campaign, request) {
  const clues = request.clues;
  if (!listOfText(clues, 1, 8, 240) || !safeText(request.approach, 300) || !safeText(request.uncertainty, 240)) {
    return no("route-assessment-context-required", "Provide at least one meaningful recorded clue, one plausible approach, and the most important uncertainty to investigate.");
  }
  const recordedClues = clues.filter(clue => (campaign.journal ?? []).some(row => (row.text ?? "").toLowerCase().includes(clean(clue).toLowerCase())));
  if (!recordedClues.length) return no("route-clue-not-recorded", "At least one route clue must be present in the campaign journal before it can support this assessment.");
  const used = useSession(campaign, "unchartedPassage");
  if (used) return used;
  const record = appendRecord(campaign, "routeAssessments", "route-assessment", {
    abilityId:"unchartedPassage", clues:clues.map(clean), recordedClueCount:recordedClues.length, approach:clean(request.approach),
    uncertainty:clean(request.uncertainty), status:"provisional-approach",
    mapRevealed:false, safetyGuaranteed:false, hazardsNegated:false,
  });
  return ok("route-assessment-recorded", "One clue-grounded route approach and its main uncertainty are recorded for this session.", { assessment:record });
}

function activateEtiquette(campaign, request) {
  if (!safeText(request.cultureOrInstitution, 160) || !safeText(request.protocol, 300) || !safeText(request.evidence, 300)) {
    return no("etiquette-evidence-required", "Identify the encountered culture or institution, the protocol to observe, and the evidence already recorded in this campaign.");
  }
  const evidence = clean(request.evidence).toLowerCase();
  const culture = clean(request.cultureOrInstitution).toLowerCase();
  const journalEvidence = (campaign.journal ?? []).some(row => {
    const text = (row.text ?? "").toLowerCase();
    return text.includes(evidence) && text.includes(culture);
  });
  const factionEvidence = (campaign.factions ?? []).some(row => {
    const name = (row.name ?? "").toLowerCase();
    const facts = [row.identity,row.goals,row.description].filter(Boolean).join(" ").toLowerCase();
    return name === culture && facts.includes(evidence);
  });
  if (!journalEvidence && !factionEvidence) return no("etiquette-evidence-not-recorded", "The institution or culture and its protocol evidence must appear together in an existing journal or faction record; this ability does not invent cultural facts.");
  const record = appendRecord(campaign, "socialProtocols", "social-protocol", {
    abilityId:"etiquette", cultureOrInstitution:clean(request.cultureOrInstitution),
    protocol:clean(request.protocol), evidence:clean(request.evidence),
  });
  return ok("social-protocol-recorded", "A basic form of address, audience protocol, or obvious breach is recorded from encountered evidence. Welcome and attitude remain unchanged.", { protocolRecord:record });
}

function activateNegotiationPivot(campaign, request) {
  const check = (campaign.socialChecks ?? []).find(row => row.id === request.socialCheckId);
  if (!check) return no("negotiation-objection-not-found", "Choose a recorded social check that states the other party's objection or concern.");
  if (!safeText(request.alternativeTerm, 300) || !safeText(request.coreRequest, 300)) return no("alternative-term-required", "State one alternative term and the core request it preserves.");
  if (check.outcome === "success") return no("negotiation-pivot-unneeded", "The recorded negotiation did not leave an unresolved objection; this ability requires a stated objection.");
  if (!check.otherSideWants && !check.otherSideFears) return no("negotiation-objection-not-recorded", "The recorded check has no stated want or fear to address.");
  const used = claimUse(campaign, "negotiationPivot", "social check", check.id);
  if (used) return used;
  const record = appendRecord(campaign, "negotiationPivots", "negotiation-pivot", {
    abilityId:"negotiationPivot", socialCheckId:check.id, npcId:check.npcId,
    objection:{ wants:check.otherSideWants, fears:check.otherSideFears },
    coreRequest:clean(request.coreRequest), alternativeTerm:clean(request.alternativeTerm),
    evaluation:"awaiting-normal-NPC-response",
  });
  return ok("negotiation-pivot-proposed", "One alternative term addressing the recorded objection is proposed. The NPC evaluates it normally; no concession or attitude change is automatic.", { pivot:record });
}

function activateNetworkedContact(campaign, request) {
  if (!safeText(request.purpose, 240)) return no("contact-purpose-required", "State the concrete purpose for the contact lead.");
  const relationship = relationshipById(campaign, request.relationshipId);
  if (!relationship?.contact || relationship.contact.willingness === "unwilling" || !npcById(campaign, relationship.npcId)) return no("network-contact-not-established", "Choose an existing relationship to a present NPC with a contact role and access that is not explicitly unwilling.");
  const used = useSession(campaign, "networkedContact");
  if (used) return used;
  const record = appendRecord(campaign, "contactLeads", "contact-lead", {
    abilityId:"networkedContact", purpose:clean(request.purpose),
    relationshipId:relationship.id, npcId:relationship.npcId, npcName:relationship.npcName,
    role:relationship.contact.role, access:relationship.contact.access,
    willingness:relationship.contact.willingness, cost:relationship.contact.cost,
    cooperationGuaranteed:false, informationGuaranteed:false,
  });
  return ok("network-contact-identified", relationship.npcName + " is recorded as a plausible intermediary for the stated purpose, within their existing access and limits.", { contactLead:record });
}

function activateBrokerNetwork(campaign, request) {
  if (!Array.isArray(request.relationshipIds) || request.relationshipIds.length !== 2 || new Set(request.relationshipIds).size !== 2) {
    return no("broker-parties-required", "Choose exactly two distinct recorded NPC relationships.");
  }
  if (!safeText(request.purpose, 240) || !safeText(request.sharedTerms, 300) || !safeText(request.firstPartyTerms, 240) || !safeText(request.secondPartyTerms, 240)) {
    return no("broker-terms-required", "Record the purpose, common terms, and separate terms each party would need to consider the meeting or exchange.");
  }
  const relationships = request.relationshipIds.map(relationshipById.bind(null, campaign));
  if (relationships.some(row => !row || !row.contact || row.contact.willingness === "unwilling" || !npcById(campaign, row.npcId))) {
    return no("broker-party-not-receptive", "Both parties need an existing contact relationship and must be willing, cautious, or potentially receptive rather than explicitly unwilling.");
  }
  if (relationships[0].npcId === relationships[1].npcId) return no("broker-parties-not-distinct", "The two parties must be different NPCs.");
  const used = useSession(campaign, "brokerNetwork");
  if (used) return used;
  const record = appendRecord(campaign, "brokeredMeetings", "brokered-meeting", {
    abilityId:"brokerNetwork", purpose:clean(request.purpose), sharedTerms:clean(request.sharedTerms),
    parties:relationships.map((row,index) => ({
      relationshipId:row.id, npcId:row.npcId, npcName:row.npcName,
      contactRole:row.contact.role, access:row.contact.access, willingness:row.contact.willingness,
      termsNeeded:index === 0 ? clean(request.firstPartyTerms) : clean(request.secondPartyTerms),
    })),
    status:"terms-proposed", attendanceConfirmed:false, agreementConfirmed:false,
  });
  return ok("brokered-meeting-arranged", "A meeting or exchange proposal and each party's terms are recorded. Attendance, trust, agreement, and disclosure remain each party's choice.", { meeting:record });
}

function activateCoalitionArchitect(campaign, request) {
  if (!Array.isArray(request.factionIds) || request.factionIds.length < 2 || request.factionIds.length > 3 || new Set(request.factionIds).size !== request.factionIds.length) {
    return no("coalition-factions-invalid", "Choose two or three distinct recorded factions.");
  }
  if (!safeText(request.sharedObjective, 240) || !Array.isArray(request.evidenceByFaction) || request.evidenceByFaction.length !== request.factionIds.length) {
    return no("coalition-objective-evidence-required", "Supply the shared objective and one recorded goal excerpt for each selected faction.");
  }
  const factions = request.factionIds.map(factionById.bind(null, campaign));
  if (factions.some(row => !row)) return no("coalition-faction-not-found", "Every coalition member must be an existing campaign faction.");
  for (const faction of factions) {
    const evidence = request.evidenceByFaction.find(row => row.factionId === faction.id)?.evidence;
    if (!safeText(evidence, 240) || !faction.goals.toLowerCase().includes(clean(evidence).toLowerCase())) {
      return no("coalition-shared-goal-not-demonstrated", "Each faction needs an evidence excerpt that appears in its recorded goals; do not assume a shared objective.");
    }
  }
  const activeArcId = campaign.currentArcId ?? campaign.meta?.currentArcId ?? ("campaign:" + campaign.campaignId);
  const used = useArc(campaign, "coalitionArchitect", request);
  if (used) return used;
  const conflicts = [];
  for (const faction of factions) {
    for (const rival of faction.rivalries ?? []) {
      const other = factions.find(row => row.id !== faction.id && (rival.toLowerCase().includes(row.name.toLowerCase()) || rival.toLowerCase().includes(row.id.toLowerCase())));
      if (other) conflicts.push({ factionId:faction.id, otherFactionId:other.id, recordedRivalry:rival });
    }
  }
  const record = appendRecord(campaign, "coalitionProposals", "coalition-proposal", {
    abilityId:"coalitionArchitect", arcId:activeArcId,
    sharedObjective:clean(request.sharedObjective),
    factions:factions.map(row => ({ factionId:row.id, name:row.name, evidence:clean(request.evidenceByFaction.find(item => item.factionId === row.id).evidence), constraints:[...(row.constraints ?? [])] })),
    recordedConflicts:conflicts, status:"proposed-awaiting-faction-consent", consentByFaction:{},
    factionResourcesGranted:false, standingChanged:false,
  });
  return ok("coalition-proposed", "A coalition proposal is recorded around evidence of shared goals. Each faction retains its own constraints, rivalry, resources, and consent.", { coalition:record });
}

function activateImproviser(campaign, request) {
  if (!sceneId(campaign)) return no("active-scene-required", "Improviser is used in an active scene with nearby materials.");
  if (!safeText(request.name, 100) || !safeText(request.function, 240) || !safeText(request.description, 300)) {
    return no("improvised-aid-description-required", "Describe the simple temporary aid, its limited function, and how it is constructed.");
  }
  if (!Array.isArray(request.materials) || request.materials.length < 1 || request.materials.length > 4) return no("improvised-materials-required", "Select one to four recorded ordinary material or gear stacks.");
  const inventory = inventoryFor(campaign);
  const plan = [];
  let bulk = 0;
  for (const row of request.materials) {
    if (!safeText(row.itemId, 120) || !Number.isInteger(row.quantity) || row.quantity < 1) return no("improvised-material-invalid", "Each material needs a valid item ID and positive whole quantity.");
    const item = inventory.items.find(entry => entry.id === row.itemId);
    const ordinary = item && ["material","gear"].includes(item.category) &&
      (item.materialGrade === null || item.materialGrade === undefined || item.materialGrade === "Common") &&
      ["Basic","Common",undefined,null].includes(item.quality) &&
      item.condition !== "broken" && item.accessible !== false;
    if (!ordinary || item.quantity - (item.reservedQuantity ?? 0) < row.quantity) return no("ordinary-material-unavailable", "Only available, ordinary, non-broken material, gear, or other items can be repurposed.");
    plan.push({ item, quantity:row.quantity });
    bulk += item.bulk * row.quantity;
  }
  const use = useScene(campaign, "improviser");
  if (use) return use;
  const spent = [];
  for (const row of plan) {
    row.item.quantity -= row.quantity;
    spent.push({ itemId:row.item.id, name:row.item.name, quantity:row.quantity });
  }
  const createdId = nextId(campaign, "improvised-aid", (inventory.items ?? []).length);
  const aid = {
    id:createdId, name:clean(request.name), category:"gear", bulk, quantity:1, reservedQuantity:0,
    equipped:false, quality:"Temporary", description:clean(request.description),
    materialType:null, materialGrade:null, toolKind:null,
    tags:["temporary","improvised",campaign.scene.id], condition:"intact",
    temporaryFunction:clean(request.function), temporaryUntilSceneId:campaign.scene.id,
    createdAt:new Date().toISOString(),
  };
  inventory.items.push(aid);
  const record = appendRecord(campaign, "improvisedAids", "improvised-aid-record", {
    abilityId:"improviser", sceneId:campaign.scene.id, itemId:aid.id, name:aid.name,
    function:aid.temporaryFunction, materials:spent, expiresWithScene:true,
    permanentUpgrade:false, newWeaponStatistics:false,
  });
  return ok("temporary-aid-created", "Ordinary carried materials are consumed and repurposed into one simple temporary aid. It has no weapon statistics or permanent upgrade.", { aid, record });
}

function resolveDiagnosticTarget(campaign, request) {
  if (request.targetType === "item") return inventoryFor(campaign).items.find(row => row.id === request.targetId) ?? null;
  if (request.targetType === "project") return (campaign.projects ?? []).find(row => row.id === request.targetId) ?? null;
  if (request.targetType === "npc") return npcById(campaign, request.targetId);
  if (request.targetType === "scene") return campaign.scene?.id === request.targetId ? campaign.scene : null;
  return null;
}

function activateDiagnosticMind(campaign, request) {
  const target = resolveDiagnosticTarget(campaign, request);
  if (!target) return no("diagnostic-target-not-recorded", "Choose a recorded inventory item, project, present NPC, or current scene as the examination target.");
  if (!listOfText(request.evidence, 1, 6, 240) || !safeText(request.question, 240)) {
    return no("diagnostic-evidence-required", "Record one to six examined facts and one focused question about a likely failure point or next diagnostic step.");
  }
  const scene = sceneId(campaign);
  if (!scene) return no("active-scene-required", "Examine the target in an active scene before using Diagnostic Mind.");
  const used = claimUse(campaign, "diagnosticMind", "scene target", scene + ":" + request.targetType + ":" + request.targetId);
  if (used) return used;
  const evidence = request.evidence.map(clean);
  const symptom = evidence.find(row => /\b(catch(?:es|ing)?|drop(?:s|ping)?|leak(?:s|ing)?|crack(?:s|ed)?|rattl(?:e|es|ing)|fail(?:s|ed|ing)?|stop(?:s|ped|ping)?|jam(?:s|med|ming)?|overheat(?:s|ed|ing)?|spark(?:s|ed|ing)?)\b/i.test(row)) ?? evidence[0];
  const nextStep = "Start by reproducing and isolating the condition recorded as: " + symptom +
    " Observe the same component or circumstance under the same conditions before replacing, repairing, or assuming a cause.";
  const record = appendRecord(campaign, "diagnosticRequests", "diagnostic-request", {
    abilityId:"diagnosticMind", targetType:request.targetType, targetId:request.targetId,
    targetName:target.name ?? target.title ?? target.id, evidence,
    question:clean(request.question), nextStep,
    answerStatus:"answered-from-recorded-evidence",
    hiddenFactsRevealed:false, causeDeclared:false, repairGuaranteed:false,
  });
  return ok("diagnostic-question-answered", nextStep, { diagnostic:record, answerMustUseEvidenceOnly:true, hiddenFactsRevealed:false, repairGuaranteed:false });
}

function activateFieldEngineer(campaign, request) {
  if (!sceneId(campaign)) return no("active-scene-required", "Field Engineer requires an active scene.");
  if (campaign.encounter?.active || campaign.travel?.activeLeg?.status === "in-progress" || campaign.magicState?.pendingCast || campaign.magicState?.pendingRitualId) {
    return no("engineering-work-time-unavailable", "Field engineering requires a safe pause outside structured combat, active travel, and pending magic.");
  }
  if (request.magical === true || request.simpleNonmagical !== true) return no("nonmagical-simple-system-required", "Field Engineer only adapts a simple, known, nonmagical mechanism or practical system.");
  if (!safeText(request.adaptation, 300) || !safeText(request.limit, 240)) return no("engineering-scope-required", "Describe the temporary bypass/adaptation and its explicit limit.");
  const target = resolveDiagnosticTarget(campaign, request);
  if (!target) return no("engineering-target-not-recorded", "Choose a recorded carried item, project, present NPC, or current scene as the target.");
  if (!Number.isInteger(request.timeWatches) || request.timeWatches < 1 || request.timeWatches > 3) return no("engineering-time-required", "Record one to three actual four-hour Watches of work.");
  if (!Array.isArray(request.toolItemIds) || request.toolItemIds.length < 1 || request.toolItemIds.length > 4) return no("engineering-tools-required", "Select one to four carried tools used for the work.");
  const inventory = inventoryFor(campaign);
  const tools = request.toolItemIds.map(id => inventory.items.find(item => item.id === id));
  if (tools.some(item => !item || item.category !== "tool" || item.quantity < 1 || item.condition === "broken" || item.accessible === false)) return no("engineering-tool-unavailable", "Every selected tool must be carried, accessible, intact, and recorded as a tool.");
  const record = appendRecord(campaign, "fieldAdaptations", "field-adaptation", {
    abilityId:"fieldEngineer", targetType:request.targetType, targetId:request.targetId,
    targetName:target.name ?? target.title ?? target.id,
    adaptation:clean(request.adaptation), limit:clean(request.limit),
    toolItemIds:[...request.toolItemIds], timeWatches:request.timeWatches,
    sceneId:campaign.scene.id, status:"temporary-adaptation", magical:false, securityBypass:false,
  });
  target.fieldAdaptations ??= [];
  target.fieldAdaptations.push({ recordId:record.id, adaptation:record.adaptation, limit:record.limit, status:"temporary" });
  return ok("field-adaptation-created", "The temporary nonmagical adaptation is attached to the recorded target. The required four-hour Watches must now elapse; this does not bypass complex security or create a permanent upgrade.", { adaptation:record, timeWatchesToAdvance:request.timeWatches });
}

function activateMasterworkPlanner(campaign, request) {
  const project = (campaign.projects ?? []).find(row => row.id === request.projectId && row.ownerId === campaign.activeCharacter.id);
  if (!project || !["prepared","in-progress"].includes(project.status) || project.projectClass !== "Complex") return no("complex-project-required", "Choose one of your prepared or active Complex projects.");
  if (!listOfText(request.stages, 2, 12, 160) || !listOfText(request.criticalMaterials, 1, 12, 160) ||
      !listOfText(request.failurePoints, 1, 10, 240) || !Array.isArray(request.dependencies) || request.dependencies.length > 20 ||
      !request.dependencies.every(row => row && Number.isInteger(row.fromStage) && Number.isInteger(row.toStage) && row.fromStage >= 1 && row.toStage <= request.stages.length && row.fromStage < row.toStage && safeText(row.reason, 200))) {
    return no("masterwork-plan-incomplete", "Provide ordered stages, explicit dependencies, critical materials, and likely failure points.");
  }
  if (project.masterworkPlan) return no("masterwork-plan-already-recorded", "This project already has a Masterwork Planner record; revise the existing plan through normal project notes.");
  const plan = {
    abilityId:"masterworkPlanner", stages:request.stages.map(clean),
    dependencies:structuredClone(request.dependencies),
    criticalMaterials:request.criticalMaterials.map(clean),
    failurePoints:request.failurePoints.map(clean), createdAt:new Date().toISOString(),
    followed:false, materialCostsUnchanged:true, qualityNotGuaranteed:true,
  };
  project.masterworkPlan = plan;
  return ok("masterwork-plan-recorded", "The complex project now has a staged plan, dependencies, critical materials, and failure points. Fixed costs and quality requirements are unchanged.", { projectId:project.id, plan:structuredClone(plan) });
}

function activateGrandInnovator(campaign, request) {
  if (request.action === "propose") {
    if (!safeText(request.name, 120) || !safeText(request.function, 300) ||
        !listOfText(request.materials, 1, 12, 160) || !listOfText(request.limits, 1, 10, 240) ||
        !listOfText(request.risks, 1, 10, 240) || !listOfText(request.productionPath, 1, 12, 200)) {
      return no("innovation-proposal-incomplete", "A proposal needs a design name, intended function, materials, limits, risks, and a bounded production path.");
    }
    const record = appendRecord(campaign, "innovationProposals", "innovation-proposal", {
      abilityId:"grandInnovator", name:clean(request.name), intendedFunction:clean(request.function),
      materials:request.materials.map(clean), limits:request.limits.map(clean),
      risks:request.risks.map(clean), productionPath:request.productionPath.map(clean),
      status:"proposed-awaiting-validation", validated:false, itemCreated:false, usable:false,
    });
    return ok("innovation-proposed", "The mundane design is recorded for rules and Director review. It is not an item, recipe, upgrade, or usable effect until separately validated and authored into crafting content.", { proposal:record });
  }
  if (request.action === "validate") {
    const proposal = (campaign.innovationProposals ?? []).find(row => row.id === request.proposalId);
    const review = request.review;
    if (!proposal || proposal.status !== "proposed-awaiting-validation") return no("innovation-proposal-not-pending", "Choose an existing proposal that is awaiting validation.");
    if (!review || review.materialsReviewed !== true || review.limitsReviewed !== true || review.risksReviewed !== true || review.productionPathReviewed !== true || !safeText(review.reviewerNote, 300)) {
      return no("innovation-validation-incomplete", "A review must explicitly validate materials, limits, risks, production path, and include a reviewer note.");
    }
    proposal.status = "validated-pending-crafting-authoring";
    proposal.validation = { ...structuredClone(review), validatedAt:new Date().toISOString() };
    proposal.validated = true;
    proposal.usable = false;
    return ok("innovation-validated", "The proposal passes its recorded scope review but remains unusable until a bounded recipe is authored and added to the crafting catalogue.", { proposal:structuredClone(proposal) });
  }
  return no("ability-action-invalid", "Grand Innovator action must be propose or validate.");
}

function activateSpellShaping(campaign, request) {
  const library = campaign.magicState?.spellLibrary ?? [];
  const spell = library.find(row => row.id === request.spellId && (campaign.activeCharacter.knownSpells ?? []).includes(row.id));
  if (!spell) return no("known-spell-required", "Spell Shaping only applies to a spell already recorded as known.");
  if (!safeText(request.presentation, 200)) return no("spell-presentation-required", "Describe one cosmetic or presentation detail to customize.");
  const forbidden = ["range","area","duration","target","damage","cost","strain","components","outcome","successes","difficulty","effect","grade"];
  const requestedField = request.field ?? "presentation";
  if (requestedField !== "presentation" || forbidden.includes(String(requestedField).toLowerCase())) return no("mechanical-spell-change-forbidden", "Spell Shaping can only change a cosmetic presentation detail; spell mechanics are immutable.");
  const pc = campaign.activeCharacter;
  pc.spellPresentations ??= {};
  pc.spellPresentations[spell.id] ??= [];
  if (pc.spellPresentations[spell.id].length > 0) return no("spell-presentation-already-shaped", "Spell Shaping sets one cosmetic presentation detail per known spell.");
  const record = { detail:clean(request.presentation), createdAt:new Date().toISOString(), mechanicalImpact:false };
  pc.spellPresentations[spell.id].push(record);
  return ok("spell-presentation-shaped", "A cosmetic presentation detail is saved for the known spell. Its range, area, duration, target, damage, cost, components, and outcome are unchanged.", { spellId:spell.id, presentation:record, spellMechanicsChanged:false });
}

function magicalDispatch(campaign, request, abilityId) {
  const library = campaign.magicState?.spellLibrary ?? [];
  if (abilityId === "magicalWard") {
    const spell = library.find(row => row.id === request.spellId && (campaign.activeCharacter.knownSpells ?? []).includes(row.id));
    if (!spell || spell.effect?.type !== "ward") return no("known-ward-spell-required", "Choose a known spell whose authored effect is a ward. Magical Ward does not create a free or custom spell.");
    return ok("magical-ward-delegated", "The known ward spell is sent through the standard spell-casting procedure; its normal Strain, components, time, duration, and counter rules apply.", {
      magicDispatch:{ type:"beginSpellCast", payload:{
        casterId:campaign.activeCharacter.id, spellId:spell.id, targetId:request.targetId ?? campaign.activeCharacter.id,
        injuryId:request.injuryId, defenseMode:request.defenseMode, availableComponents:request.availableComponents ?? [],
        stakes:request.stakes, authorizationConfirmed:request.authorizationConfirmed === true,
        exceptionConfirmed:request.exceptionConfirmed === true, authorityRecord:request.authorityRecord,
      }},
    });
  }
  const pending = campaign.magicState?.pendingCast;
  const counterSpell = library.find(row => row.id === request.counterSpellId && (campaign.activeCharacter.knownSpells ?? []).includes(row.id));
  if (!pending || !counterSpell || counterSpell.effect?.type !== "counter") return no("counterweave-target-required", "Counterweave requires a visible pending spell and a known authored counter-magic spell.");
  return ok("counterweave-delegated", "The proposed counter is sent through the standard Counterspell reaction, range, component, tradition, and resolution checks.", {
    magicDispatch:{ type:"counterSpell", payload:{
      countererId:campaign.activeCharacter.id, spellId:counterSpell.id,
      availableComponents:request.availableComponents ?? [],
      authorizationConfirmed:request.authorizationConfirmed === true,
      exceptionConfirmed:request.exceptionConfirmed === true, authorityRecord:request.authorityRecord,
    }},
  });
}

function activateArcaneArchitect(campaign, request) {
  if (request.action === "propose") {
    const stages = request.stages;
    const roles = request.roles;
    const tags = request.interruptionTags;
    if (!safeText(request.name, 120) || !safeText(request.scope, 300) ||
        !listOfText(request.components, 1, 12, 160) ||
        !Number.isInteger(request.durationHours) || request.durationHours < 1 || request.durationHours > 240 ||
        !Number.isInteger(request.strain) || request.strain < 0 || request.strain > 20 ||
        !Number.isInteger(request.materialCosts) || request.materialCosts < 0 || request.materialCosts > 1000 ||
        !Number.isInteger(request.targetSuccesses) || request.targetSuccesses < 1 || request.targetSuccesses > 10 ||
        !["Easy","Moderate","Difficult","Very Difficult","Extreme","Legendary"].includes(request.difficulty) ||
        !safeText(request.effect, 300) ||
        !listOfText(request.risks, 1, 10, 240) ||
        !listOfText(request.participantRequirements, 1, 10, 200) ||
        !listOfText(stages, 2, 12, 200) ||
        !Array.isArray(roles) || roles.length < 2 || roles.length > 5 ||
        !listOfText(tags, 1, 10, 80) ||
        !request.stageLossByTag || typeof request.stageLossByTag !== "object" ||
        !listOfText(request.counters, 1, 10, 200)) {
      return no("ritual-framework-incomplete", "A ritual framework needs scope, components, time, Strain, material costs, target, difficulty, effect, risks, participants, ordered stages, distinct roles, interruption tags, stage-loss metadata, and counters.");
    }
    const stageIds = stages.map((_, index) => "stage-" + (index + 1));
    const roleIds = new Set();
    const normalizedRoles = [];
    for (const role of roles) {
      if (!role || !safeText(role.id, 80) || roleIds.has(clean(role.id)) ||
          !safeText(role.requiredContribution, 200) ||
          !Array.isArray(role.stageOrder) || role.stageOrder.length < 1 ||
          !role.stageOrder.every(id => stageIds.includes(id)) ||
          (role.qualification !== undefined && !safeText(role.qualification, 100))) {
        return no("ritual-role-definition-invalid", "Every ritual role needs a unique ID, contribution, qualification, and one or more valid stage IDs.");
      }
      roleIds.add(clean(role.id));
      normalizedRoles.push({
        id:clean(role.id), mandatory:role.mandatory !== false,
        qualification:role.qualification ? clean(role.qualification) : null,
        requiredContribution:clean(role.requiredContribution),
        stageOrder:[...role.stageOrder],
        handoffTiming:safeText(role.handoffTiming, 160) ? clean(role.handoffTiming) : null,
        handoffAfterRoles:Array.isArray(role.handoffAfterRoles) ? [...role.handoffAfterRoles] : [],
      });
    }
    if (normalizedRoles.filter(role => role.mandatory).length < 2) {
      return no("ritual-needs-distinct-roles", "At least two mandatory participant roles are required; solo-caster eligibility cannot be inferred.");
    }
    for (const role of normalizedRoles) {
      if (role.handoffAfterRoles.some(id => !roleIds.has(id) || id === role.id)) {
        return no("ritual-handoff-invalid", "Every handoff must reference a different role declared in this framework.");
      }
    }
    const lossMap = {};
    for (const tag of tags) {
      const lost = request.stageLossByTag[tag];
      if (!Array.isArray(lost) || !lost.every(id => stageIds.includes(id))) {
        return no("ritual-stage-loss-map-invalid", "Each interruption tag must map only to declared stage IDs.");
      }
      lossMap[tag] = [...lost];
    }
    const record = appendRecord(campaign, "ritualFrameworkProposals", "ritual-framework-proposal", {
      abilityId:"arcaneArchitect", name:clean(request.name), scope:clean(request.scope),
      components:request.components.map(clean), durationHours:request.durationHours,
      strain:request.strain, materialCosts:request.materialCosts,
      targetSuccesses:request.targetSuccesses, difficulty:request.difficulty,
      effect:clean(request.effect),
      risks:request.risks.map(clean),
      participantRequirements:request.participantRequirements.map(clean),
      stages:stages.map(clean), stageIds,
      roles:normalizedRoles,
      interruptionTags:tags.map(clean), stageLossByTag:lossMap,
      counters:request.counters.map(clean),
      status:"proposed-awaiting-validation", validated:false,
      operational:false, ritualContinuityEligible:false,
    });
    return ok("ritual-framework-proposed", "A bounded, multi-participant ritual framework is recorded for review. It cannot be used or qualify for Solo Ritual Continuity before validation and catalogue entry.", { proposal:record });
  }
  if (request.action === "validate") {
    const proposal = (campaign.ritualFrameworkProposals ?? []).find(row => row.id === request.proposalId);
    const review = request.review;
    if (!proposal || proposal.status !== "proposed-awaiting-validation") return no("ritual-framework-not-pending", "Choose an existing ritual framework awaiting validation.");
    if (!review || review.scopeApproved !== true || review.costsApproved !== true ||
        review.componentsApproved !== true || review.risksApproved !== true ||
        review.countersApproved !== true || !safeText(review.reviewerNote, 300)) {
      return no("ritual-framework-validation-incomplete", "Review must explicitly approve scope, costs, components, risks, counters, and include a reviewer note.");
    }
    proposal.status = "validated-awaiting-catalogue-entry";
    proposal.validation = { ...structuredClone(review), validatedAt:new Date().toISOString() };
    proposal.validated = true;
    return ok("ritual-framework-validated", "The framework has passed its recorded review and is eligible for an explicit ritual-catalogue entry. Catalogue entry enables only the listed group lifecycle; Solo Ritual Continuity remains unavailable.", { proposal:structuredClone(proposal) });
  }
  if (request.action === "enterCatalogue") {
    const proposal = (campaign.ritualFrameworkProposals ?? []).find(row => row.id === request.proposalId);
    if (!proposal || proposal.status !== "validated-awaiting-catalogue-entry" || request.confirmCatalogueEntry !== true) {
      return no("ritual-catalogue-entry-not-authorized", "Only a validated framework can be entered, and the player must explicitly confirm the catalogue entry.");
    }
    const catalogue = campaign.magicState?.ritualCatalogue ?? (campaign.magicState.ritualCatalogue = []);
    if (catalogue.some(row => row.sourceProposalId === proposal.id)) return no("ritual-already-in-catalogue", "This proposal already has a catalogue entry.");
    const entry = {
      id:proposal.id, sourceProposalId:proposal.id,
      name:proposal.name, scope:proposal.scope,
      stages:[...proposal.stageIds], stageDescriptions:[...proposal.stages],
      multiParticipantRoles:structuredClone(proposal.roles),
      minimumParticipants:proposal.roles.filter(role => role.mandatory).length,
      handoffConditions:proposal.roles.filter(role => role.handoffAfterRoles.length)
        .map(role => role.id + " waits for " + role.handoffAfterRoles.join(", ")),
      qualifyingInterruptionTags:[...proposal.interruptionTags],
      stageLossByTag:structuredClone(proposal.stageLossByTag),
      singleCasterEligible:false,
      durationHours:proposal.durationHours, strain:proposal.strain,
      components:[...proposal.components], materialCosts:proposal.materialCosts,
      targetSuccesses:proposal.targetSuccesses, difficulty:proposal.difficulty,
      effect:proposal.effect, risks:[...proposal.risks],
      participantRequirements:[...proposal.participantRequirements],
      counters:[...proposal.counters],
      catalogueStatus:"approved-framework",
      operational:true,
      effectRequiresNormalSceneAdjudication:true,
      createdAt:new Date().toISOString(),
    };
    catalogue.push(entry);
    proposal.status = "catalogued-framework";
    proposal.operational = true;
    proposal.ritualContinuityEligible = false;
    return ok("ritual-framework-catalogued", "The reviewed multi-participant framework is in the campaign ritual catalogue and can use Ritual Authority's existing group setup, role assignment, stage, and handoff procedure. Its effect still requires ordinary scene adjudication; solo continuity is not granted.", { entry:structuredClone(entry) });
  }
  return no("ability-action-invalid", "Arcane Architect action must be propose, validate, or enterCatalogue.");
}

/**
 * The single execution boundary for all twenty-five purchased character abilities.
 * It records only bounded permissions and delegates all rolls, time, magic, inventory,
 * crafting, social, encounter, and ritual mechanics to their established subsystem.
 */
export function activateCharacterAbility(campaign, payload = {}) {
  if (!campaign?.activeCharacter) return no("campaign-character-missing", "A canonical active character is required.");
  const abilityId = payload.abilityId;
  const request = payload.request ?? {};
  if (!EXECUTABLE_ABILITY_IDS.includes(abilityId)) return no("unknown-ability", "Choose an ability from the authoritative twenty-five-ability catalogue.");
  if (!(campaign.activeCharacter.ownedAbilities ?? []).includes(abilityId)) return no("ability-not-owned", "This character must purchase the ability before activating it.");
  const state = abilityState(campaign);
  const delegated = legacyAbility(campaign, abilityId, request);
  if (delegated) return delegated;
  switch (abilityId) {
    case "combatReadiness": return activateCombatReadiness(campaign, request);
    case "battlefieldReader": return activateBattlefieldReader(campaign, request);
    case "packProtocol": return activatePackProtocol(campaign, request);
    case "expeditionRoutine": return activateExpeditionRoutine(campaign, request);
    case "remoteOutfitter": return activateRemoteOutfitter(campaign, request);
    case "unchartedPassage": return activateUnchartedPassage(campaign, request);
    case "etiquette": return activateEtiquette(campaign, request);
    case "negotiationPivot": return activateNegotiationPivot(campaign, request);
    case "networkedContact": return activateNetworkedContact(campaign, request);
    case "brokerNetwork": return activateBrokerNetwork(campaign, request);
    case "coalitionArchitect": return activateCoalitionArchitect(campaign, request);
    case "improviser": return activateImproviser(campaign, request);
    case "diagnosticMind": return activateDiagnosticMind(campaign, request);
    case "fieldEngineer": return activateFieldEngineer(campaign, request);
    case "masterworkPlanner": return activateMasterworkPlanner(campaign, request);
    case "grandInnovator": return activateGrandInnovator(campaign, request);
    case "spellShaping": return activateSpellShaping(campaign, request);
    case "magicalWard": return magicalDispatch(campaign, request, abilityId);
    case "counterweave": return magicalDispatch(campaign, request, abilityId);
    case "arcaneArchitect": return activateArcaneArchitect(campaign, request);
    case "coordinatedAssault":
    case "formationCommander":
    case "battlefieldMaestro":
    case "expeditionLogistics":
    case "ritualAuthority":
      return no("ability-dispatch-failed", "The existing subsystem did not accept this ability action.");
    default: return no("ability-dispatch-failed", "No executable effect is registered for this ability.");
  }
}

function currentMetricWarning(campaign, routine) {
  const current = metricValue(campaign, routine.metric);
  if (current === null) return null;
  const crossed = routine.direction === "at-or-above" ? current >= routine.threshold : current <= routine.threshold;
  return crossed ? { current, crossed:true } : { current, crossed:false };
}

/** Called after successful campaign commands so an established Expedition Routine can warn on real ledger changes. */
export function evaluateCharacterAbilityMonitors(campaign, cause = "campaign-change") {
  const expiredAids = [];
  const ownerId = campaign?.activeCharacter?.id;
  const inventory = ownerId ? campaign.resourceState?.inventories?.[ownerId] : null;
  if (inventory?.items && Array.isArray(inventory.items)) {
    const activeSceneId = sceneId(campaign);
    const remaining = [];
    for (const item of inventory.items) {
      if (item.temporaryUntilSceneId && item.temporaryUntilSceneId !== activeSceneId) {
        expiredAids.push(item);
        const record = (campaign.improvisedAids ?? []).find(row => row.itemId === item.id);
        if (record) {
          record.status = "expired";
          record.expiredAt = new Date().toISOString();
        }
      } else remaining.push(item);
    }
    inventory.items = remaining;
  }
  for (const aid of expiredAids) {
    const details = { itemId:aid.id, itemName:aid.name, sourceSceneId:aid.temporaryUntilSceneId, cause };
    const eventRow = event(campaign, "ImprovisedAidExpired", aid.name + " expires when its scene ends.", details);
    journal(campaign, "system", aid.name + " is no longer available; the temporary aid expired with its scene.", { ...details, eventId:eventRow.id });
  }
  const routine = campaign?.abilityState?.expeditionRoutine;
  if (!routine) return expiredAids.length ? { expiredAids:expiredAids.map(row=>row.id) } : null;
  const result = currentMetricWarning(campaign, routine);
  if (!result) return null;
  if (!result.crossed) {
    routine.warningActive = false;
    routine.lastObservedValue = result.current;
    return null;
  }
  if (routine.warningActive) {
    routine.lastObservedValue = result.current;
    return null;
  }
  routine.warningActive = true;
  routine.lastObservedValue = result.current;
  const warning = {
    metric:routine.metric, threshold:routine.threshold, currentValue:result.current,
    cause, at:new Date().toISOString(), actionRequired:"Review supplies, equipment, or the recorded exposure; the ability does not prevent the risk.",
  };
  const eventRow = event(campaign, "ExpeditionRoutineWarning", "Expedition Routine warning: " + routine.metric + " reached its threshold.", warning);
  journal(campaign, "system", "Expedition Routine warning: " + routine.metric + " is " + result.current + " (threshold " + routine.threshold + "). Review the recorded risk.", { ...warning, eventId:eventRow.id });
  return warning;
}
