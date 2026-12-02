import { resolvePoolCheck } from "./dice.mjs";
import { ARCHETYPES } from "./campaign-state.mjs";
import { createEncounterState, createTravelState } from "../../abilities/src/ability-engine.mjs";
import { ATTRIBUTE_ADVANCEMENT_COST, SKILL_ADVANCEMENT_COST, commitGeneralAbilityPurchase } from "./progression.mjs";

const ok = (code, message, extra = {}) => ({ allowed: true, code, message, ...extra });
const no = (code, message, extra = {}) => ({ allowed: false, code, message, ...extra });
const safeText = (value, max = 2000) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

function pushEvent(state, type, summary, data = {}) {
  state.eventSequence = (state.eventSequence ?? 0) + 1;
  const event = { id: `${state.campaignId}:event:${state.eventSequence}`, sequence: state.eventSequence, type, summary, data: structuredClone(data), at: new Date().toISOString() };
  state.domainEvents ??= [];
  state.domainEvents.push(event);
  state.meta.updatedAt = event.at;
  return event;
}

function appendJournal(state, kind, text, details = {}) {
  const row = { id: `${state.campaignId}:journal:${(state.journal?.length ?? 0) + 1}`, kind, text, details: structuredClone(details), at: new Date().toISOString(), sceneId: state.scene?.id ?? null, chapterId: state.chapter?.id ?? null };
  state.journal ??= [];
  state.journal.push(row);
  if (state.journal.length > 1000) state.journal.splice(0, state.journal.length - 1000);
  return row;
}

function startSession(state) {
  if (state.chapter.active) return no("session-already-active", "The current chapter is already active.");
  if (state.chapter.endedAt) {
    state.chapter.number += 1;
    state.chapter.id = `chapter-${state.campaignId}-${state.chapter.number}`;
    state.chapter.title = `Chapter ${state.chapter.number}`;
  }
  state.chapter.active = true;
  if (state.scene && state.scene.status === "ready") { state.scene.status = "active"; state.scene.startedAt = new Date().toISOString(); }
  state.chapter.startedAt = new Date().toISOString();
  state.chapter.endedAt = null;
  state.abilityState.sessionId = state.chapter.id;
  pushEvent(state, "SessionStarted", `Chapter ${state.chapter.number} begins.`);
  appendJournal(state, "system", `Chapter ${state.chapter.number}: ${state.chapter.title} begins.`);
  return ok("session-started", "The narrative chapter has started.");
}

function endSession(state) {
  if (!state.chapter.active) return no("no-active-session", "There is no active chapter to end.");
  state.chapter.active = false;
  state.chapter.endedAt = new Date().toISOString();
  pushEvent(state, "SessionEnded", `Chapter ${state.chapter.number} ends.`);
  appendJournal(state, "system", `Chapter ${state.chapter.number} ends. Closing the app alone never creates this boundary.`);
  return ok("session-ended", "The narrative chapter ended. Once-per-session uses may refresh only at the next genuine chapter.");
}

function beginScene(state, payload) {
  if (!state.chapter.active) return no("session-not-active", "Start a narrative chapter before beginning a new scene.");
  if (!safeText(payload.title, 140) || !safeText(payload.objective, 500)) return no("invalid-scene", "A scene needs a title and immediate objective.");
  if (state.scene?.status === "active" && !payload.confirmTransition) return no("scene-still-active", "Resolve or explicitly transition the current scene before starting another.");
  if (state.scene) state.scene.endedAt = new Date().toISOString();
  const number = (state.scene?.number ?? 0) + 1;
  state.scene = { id: `${state.campaignId}:scene:${number}`, number, title: payload.title.trim(), location: (payload.location ?? "Unspecified location").trim(), objective: payload.objective.trim(), pressure: (payload.pressure ?? "").trim(), status: "active", startedAt: new Date().toISOString(), endedAt: null };
  pushEvent(state, "SceneStarted", `Scene ${number}: ${state.scene.title}`, { scene: state.scene });
  appendJournal(state, "system", `New scene: ${state.scene.title}. Objective: ${state.scene.objective}`);
  return ok("scene-started", "A genuine new scene has begun.", { sceneId: state.scene.id });
}

function resolveAction(state, payload) {
  if (!state.chapter.active) return no("session-not-active", "Start a narrative chapter before taking campaign actions.");
  if (!state.scene || state.scene.status === "ready" || state.scene.status === "resolved") return no("scene-not-active", "Start or continue an active scene before acting.");
  if (!safeText(payload.action, 3000)) return no("action-required", "Describe what your character attempts.");
  const action = payload.action.trim();
  if (payload.check && !safeText(payload.stakes, 600)) return no("stakes-required", "State what is at risk before rolling; no check can be resolved without declared stakes.");
  const playerEntry = appendJournal(state, "player", action, { actionType: "declared-action", stakes: payload.stakes ?? null });
  pushEvent(state, "PlayerActionDeclared", action, { journalId: playerEntry.id });
  if (!payload.check) {
    const response = "Action recorded. The next step depends on the situation and its consequences; no roll was made because no check was requested.";
    appendJournal(state, "director", response, { mode: "local-fallback" });
    return ok("action-recorded", response, { check: null });
  }
  const { attribute, skill, difficulty = "moderate", partialAllowed = false } = payload.check;
  const character = state.activeCharacter;
  const attributeRank = character.attributes?.[attribute];
  const skillRank = character.skills?.[skill];
  if (!Number.isInteger(attributeRank) || !Number.isInteger(skillRank)) return no("unknown-check-trait", "Choose an existing Attribute and Skill for this check.");
  const result = resolvePoolCheck({ attributeRank, skillRank, difficulty, partialAllowed, rngState: state.rng.state });
  if (result.possible && result.outcome !== "automatic") {
    state.rng.state = result.rngState;
    state.rng.drawCount += result.rolls.length;
  }
  if (state.encounter?.active && ["success", "automatic"].includes(result.outcome)) {
    state.abilityState.lastResolvedPcAction = { actionId: playerEntry.id, round: state.encounter.round, usedForOpening: false };
    state.abilityState.mainActionSpent = true;
  }
  const checkRecord = {
    action, stakes: payload.stakes.trim(), attribute, skill, attributeRank, skillRank, difficulty, partialAllowed,
    targetSuccesses: result.targetSuccesses, possible: result.possible, outcome: result.outcome,
    successes: result.successes, surgePoints: result.surgePoints, dice: result.dice, rolls: result.rolls,
    maximumPossibleSuccesses: result.maximumPossibleSuccesses,
  };
  pushEvent(state, "MixedDiceCheckResolved", `${skill} check: ${result.outcome}.`, checkRecord);
  appendJournal(state, "roll", `${skill} (${attribute}) — ${result.outcome.toUpperCase()}: ${result.successes}/${result.targetSuccesses} successes${result.surgePoints ? `, ${result.surgePoints} Surge Point(s)` : ""}.`, checkRecord);
  const directorText = localDirectorResponse(result, state.scene);
  appendJournal(state, "director", directorText, { mode: "local-fallback", outcome: result.outcome });
  return ok("action-resolved", directorText, { check: checkRecord, journalId: playerEntry.id });
}

function localDirectorResponse(result, scene) {
  if (!result.possible) return `The target exceeds this pool's theoretical maximum. No dice were rolled. Reframe the approach, gain leverage, or change the circumstances.`;
  if (result.outcome === "automatic") return `No meaningful uncertainty remains for this task in ${scene.location}; it succeeds without a roll.`;
  if (result.outcome === "success") return `Your approach works. You achieve the immediate objective in a way that fits the established situation. The scene still follows its remaining pressures and consequences.`;
  if (result.outcome === "partial") return `You make progress, but the declared risk remains relevant. Take the useful part of the result and carry forward a proportionate cost, delay, exposure, or complication.`;
  return `The attempt does not achieve its intended objective. The failure changes the situation only according to the stakes declared before the roll; it does not automatically mean the worst possible outcome.`;
}

function advanceWatch(state, payload) {
  const count = payload.watches ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > 6) return no("invalid-watch-count", "Advance between one and six four-hour Watches.");
  const from = structuredClone(state.worldTime);
  state.worldTime.elapsedHours += count * 4;
  state.worldTime.hour += count * 4;
  while (state.worldTime.hour >= 24) { state.worldTime.hour -= 24; state.worldTime.day += 1; }
  state.worldTime.watch = Math.floor(state.worldTime.hour / 4) + 1;
  pushEvent(state, "WorldTimeAdvanced", `World time advances ${count * 4} hours.`, { from, to: state.worldTime });
  appendJournal(state, "system", `Time advances ${count * 4} hours. Day ${state.worldTime.day}, approximately ${String(state.worldTime.hour).padStart(2,"0")}:00.`);
  return ok("world-time-advanced", "In-world time advanced. App reloads do not advance time or refresh abilities.", { worldTime: state.worldTime });
}

function startEncounter(state, payload) {
  if (state.encounter?.active) return no("encounter-already-active", "An encounter is already active.");
  const encounterId = payload.encounterId || `${state.campaignId}:encounter:${(state.eventSequence ?? 0) + 1}`;
  const actors = state.npcRoster.filter(npc => npc.present !== false).map(npc => ({ id: npc.id, willing: npc.willing === true, capable: npc.capable === true, canActBeforeOpeningExpires: npc.canActBeforeOpeningExpires !== false, actionAvailable: true, followingPlan: npc.followingPlan === true }));
  const next = createEncounterState({ encounterId, round: 1, opening: null, quickInteractionAvailable: true, mainActionSpent: false, actors, ownedAbilities: [...state.activeCharacter.ownedAbilities] });
  state.abilityState = { ...state.abilityState, ...next, useLedger: { ...(state.abilityState.useLedger ?? {}), encounter: state.abilityState.useLedger?.encounter ?? {}, travelLeg: state.abilityState.useLedger?.travelLeg ?? {}, ritual: state.abilityState.useLedger?.ritual ?? {}, session: state.abilityState.useLedger?.session ?? {} } };
  state.encounter = { id: encounterId, active: true, round: 1, status: "active" };
  pushEvent(state, "EncounterStarted", `Encounter ${encounterId} begins.`, { encounterId });
  appendJournal(state, "system", "Structured encounter begins. Your PC remains the only player character; present NPCs act as independent NPCs.");
  return ok("encounter-started", "Encounter state initialized.", { encounterId });
}

function createOpening(state, payload) {
  if (!state.encounter?.active) return no("no-active-encounter", "A clear opening can only be recorded during an active encounter.");
  const priorAction = state.abilityState.lastResolvedPcAction;
  if (!safeText(payload.description, 400) || !priorAction || priorAction.round !== state.encounter.round || priorAction.usedForOpening === true) return no("opening-not-earned", "A clear opening requires a successful resolved PC action in this encounter round; the same action cannot create multiple openings.");
  priorAction.usedForOpening = true;
  state.abilityState.opening = { id: `${state.encounter.id}:opening:${state.encounter.round}`, active: true, createdByResolvedPcAction: true, createdRound: state.encounter.round, expiresAtRound: state.encounter.round, description: payload.description.trim() };
  pushEvent(state, "OpeningCreated", "A clear opening is established.", { description: payload.description });
  return ok("opening-created", "A clear opening was recorded for this round.");
}

function endEncounter(state) {
  if (!state.encounter?.active) return no("no-active-encounter", "There is no active encounter.");
  state.encounter.active = false; state.encounter.status = "ended";
  if (state.abilityState.opening) state.abilityState.opening.active = false;
  pushEvent(state, "EncounterEnded", "The encounter ends; encounter-limited abilities can refresh in a genuinely new encounter.");
  appendJournal(state, "system", "The encounter ends. Encounter-limited uses remain in their historical ledger.");
  return ok("encounter-ended", "Encounter closed.");
}

function prepareTravelLeg(state, payload) {
  if (state.abilityState.travelLegStarted === true) return no("travel-leg-already-started", "A travel leg is already underway.");
  const legId = payload.travelLegId || `${state.campaignId}:travel:${(state.eventSequence ?? 0) + 1}`;
  const supplyUnits = Array.isArray(payload.supplyUnits) ? structuredClone(payload.supplyUnits) : [];
  const actors = state.npcRoster.filter(npc => npc.present !== false).map(npc => ({ id: npc.id, willing: npc.willing === true }));
  const travel = createTravelState({ pcId: state.activeCharacter.id, travelLegId: legId, travelLegStarted: false, actors, supplyUnits, useLedger: state.abilityState.useLedger });
  state.abilityState = { ...state.abilityState, ...travel, encounterId: state.encounter?.id ?? null, sessionId: state.chapter.id, ritualInstances: state.abilityState.ritualInstances ?? {} };
  state.travel.activeLeg = { id: legId, started: false, supplyUnits };
  pushEvent(state, "TravelLegPrepared", `Travel leg ${legId} is prepared.`, { legId, supplyUnits });
  return ok("travel-leg-prepared", "Travel leg and supply ledger prepared.", { travelLegId: legId });
}

export function reduceCampaignCommand(state, command) {
  const payload = command.payload ?? {};
  switch (command.type) {
    case "initializeCampaign":
      if (state.initialized) return no("campaign-already-initialized", "Campaign initialization has already been recorded.");
      state.initialized = true;
      pushEvent(state, "CampaignCreated", `Campaign ${state.meta.name} created.`, { characterId: state.activeCharacter.id, archetype: state.activeCharacter.archetype });
      appendJournal(state, "system", `Your chronicle begins. ${state.activeCharacter.name} is the sole player character.`);
      return ok("campaign-created", "Campaign created.");
    case "startSession": return startSession(state);
    case "endSession": return endSession(state);
    case "beginScene": return beginScene(state, payload);
    case "submitPlayerAction": return resolveAction(state, payload);
    case "advanceWatch": return advanceWatch(state, payload);
    case "startEncounter": return startEncounter(state, payload);
    case "createOpening": return createOpening(state, payload);
    case "endEncounter": return endEncounter(state);
    case "prepareTravelLeg": return prepareTravelLeg(state, payload);
    case "markMilestone":
      if (payload.confirmed !== true) return no("milestone-confirmation-required", "A major milestone must be explicitly confirmed in the fiction.");
      state.activeCharacter.majorCampaignMilestone = true;
      pushEvent(state, "MajorMilestoneRecorded", safeText(payload.description,500) ? payload.description.trim() : "Major campaign milestone", {});
      appendJournal(state, "system", `Major milestone recorded: ${payload.description ?? "Campaign milestone"}.`);
      return ok("milestone-recorded", "Major campaign milestone recorded.");
    case "advanceAttribute": {
      const name = payload.attribute;
      const current = state.activeCharacter.attributes?.[name];
      const cost = ATTRIBUTE_ADVANCEMENT_COST[current];
      if (!Number.isInteger(current) || !cost || current >= 5) return no("attribute-at-maximum", "The Attribute is invalid or already at Rank 5.");
      if (current + 1 >= 3 && !safeText(payload.featureChoice, 160)) return no("attribute-feature-required", `Choose the Attribute's Rank ${current + 1} feature before spending AP.`);
      if (state.activeCharacter.ap < cost) return no("insufficient-ap", `This Attribute increase costs ${cost} AP.`);
      state.activeCharacter.ap -= cost;
      state.activeCharacter.attributes[name] = current + 1;
      state.activeCharacter.ranks.attributes[name.replaceAll(" ", "")] = current + 1;
      if (current + 1 >= 3) {
        state.activeCharacter.attributeFeatures ??= {};
        state.activeCharacter.attributeFeatures[name] ??= {};
        state.activeCharacter.attributeFeatures[name][current + 1] = payload.featureChoice.trim();
      }
      const selectedFeature = safeText(payload.featureChoice, 160) ? payload.featureChoice.trim() : null;
      pushEvent(state, "AttributeAdvanced", `${name} advances to Rank ${current + 1}.`, { name, from:current, to:current+1, costAP:cost, feature:selectedFeature });
      appendJournal(state, "system", `${name} advances to Rank ${current + 1}${selectedFeature ? `; selected feature: ${selectedFeature}` : ""}. ${cost} AP spent.`);
      return ok("attribute-advanced", `${name} is now Rank ${current + 1}.`, { remainingAP:state.activeCharacter.ap });
    }
    case "advanceSkill": {
      const name = payload.skill;
      const current = state.activeCharacter.skills?.[name];
      const cost = SKILL_ADVANCEMENT_COST[current];
      if (!Number.isInteger(current) || cost === undefined || current >= 6) return no("skill-at-maximum", "The Skill is invalid or already at Rank 6.");
      const nextRank = current + 1;
      if ((nextRank === 4 || nextRank === 6) && !safeText(payload.techniqueChoice, 160)) return no("skill-technique-required", `Choose the Skill's ${nextRank === 4 ? "Expert" : "Master"} Technique before spending AP.`);
      if (state.activeCharacter.ap < cost) return no("insufficient-ap", `This Skill increase costs ${cost} AP.`);
      state.activeCharacter.ap -= cost;
      state.activeCharacter.skills[name] = nextRank;
      state.activeCharacter.ranks.skills[name.replaceAll(" ", "")] = nextRank;
      if (payload.techniqueChoice) {
        state.activeCharacter.skillTechniques ??= {};
        state.activeCharacter.skillTechniques[name] ??= {};
        state.activeCharacter.skillTechniques[name][nextRank] = payload.techniqueChoice.trim();
      }
      pushEvent(state, "SkillAdvanced", `${name} advances to Rank ${nextRank}.`, { name, from:current, to:nextRank, costAP:cost, technique:payload.techniqueChoice ?? null });
      appendJournal(state, "system", `${name} advances to Rank ${nextRank}${payload.techniqueChoice ? `; selected technique: ${payload.techniqueChoice.trim()}` : ""}. ${cost} AP spent.`);
      return ok("skill-advanced", `${name} is now Rank ${nextRank}.`, { remainingAP:state.activeCharacter.ap });
    }
    case "purchaseGeneralAbility": {
      const result = commitGeneralAbilityPurchase(state.activeCharacter, payload.abilityId);
      if (!result.allowed) return result;
      state.abilityState.ownedAbilities = [...state.activeCharacter.ownedAbilities];
      pushEvent(state, "GeneralAbilityPurchased", result.message, { abilityId:payload.abilityId, costAP:result.costAP });
      appendJournal(state, "system", `${result.message} Remaining AP: ${result.remainingAP}.`);
      return result;
    }
    case "awardAP": {
      const amount = payload.amount;
      if (!Number.isInteger(amount) || amount < 1 || amount > 3 || !safeText(payload.reason, 400)) return no("invalid-ap-award", "Award 1–3 AP with a specific meaningful-progress reason.");
      state.activeCharacter.ap += amount;
      state.activeCharacter.earnedAP += amount;
      pushEvent(state, "AdvancementAwarded", `${amount} AP awarded.`, { amount, reason: payload.reason.trim() });
      appendJournal(state, "system", `${amount} AP awarded: ${payload.reason.trim()}.`);
      return ok("ap-awarded", `${amount} AP awarded.`, { ap: state.activeCharacter.ap });
    }
    case "addNpc": {
      if (!safeText(payload.name,120)) return no("npc-name-required", "NPC name is required.");
      const npc = { id: payload.id || `${state.campaignId}:npc:${state.npcRoster.length+1}`, name: payload.name.trim(), role: payload.role ?? "NPC", present: payload.present !== false, willing: payload.willing === true, capable: payload.capable === true, canActBeforeOpeningExpires: payload.canActBeforeOpeningExpires !== false, followingPlan: payload.followingPlan === true, qualifications: Array.isArray(payload.qualifications) ? payload.qualifications : [] };
      state.npcRoster.push(npc);
      if (state.encounter?.active) {
        state.abilityState.actors ??= [];
        state.abilityState.actors.push({ id:npc.id, willing:npc.willing, capable:npc.capable, canActBeforeOpeningExpires:npc.canActBeforeOpeningExpires, actionAvailable:true, followingPlan:npc.followingPlan, qualifications:[...npc.qualifications] });
      }
      pushEvent(state, "NpcAdded", `${npc.name} added to the world roster.`, { npc });
      return ok("npc-added", `${npc.name} is now tracked as an NPC, not a party member.`, { npc });
    }
    case "addJournalNote":
      if (!safeText(payload.text, 4000)) return no("note-required", "Enter a note before saving it.");
      appendJournal(state, "note", payload.text.trim());
      pushEvent(state, "JournalNoteAdded", "A campaign note was recorded.");
      return ok("note-added", "Journal note saved.");
    default: return no("unknown-command", `Unsupported campaign command: ${String(command.type)}`);
  }
}

export function localDirectorResponseForCheck(check, scene) {
  return localDirectorResponse(check, scene);
}
