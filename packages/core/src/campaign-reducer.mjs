import { resolvePoolCheck } from "./dice.mjs";
import { isValidSkillAttributePair } from "./skill-attributes.mjs";
import { ARCHETYPES } from "./campaign-state.mjs";
import { createEncounterState, createTravelState } from "../../abilities/src/ability-engine.mjs";
import { ATTRIBUTE_ADVANCEMENT_COST, SKILL_ADVANCEMENT_COST, commitGeneralAbilityPurchase } from "./progression.mjs";
import {
  makeCombatant, createInitiative, normalizeNpcCombatProfile, impactBonusForMargin,
  createInjuryRecord, injuryModifierForSkill, skillDiceAfterSeriousInjury, findCombatant,
  nextRangeBand, addRecoveryPoint, recoveryThreshold, weaponProfile,
} from "./combat-injury.mjs";
import { SKILL_DICE_BY_RANK } from "./dice.mjs";
import { reduceMagicCommand, activeMagicGuardBonus, advanceMagicRound, advanceMagicScene, endMagicEncounter, addNpcMagicFields } from "./magic-engine.mjs";
import { initializeResourceState, reduceResourceCommand, resourceCheckModifier, advanceResourceHours, addRestRecoveryAfterTime } from "./resource-engine.mjs";
import { reduceCraftingCommand } from "./crafting-engine.mjs";
import { reduceSocialCommand } from "./social-engine.mjs";
import { activateCharacterAbility } from "../../abilities/src/character-abilities.mjs";
import { generateProceduralDiscovery } from "./procedural-world.mjs";
import { validateGeneratedDiscovery } from "./world-validation.mjs";
import {
  applySpecializationDieUpgrade, buildCharacterCapabilityProfile, commitSkillTechniqueUse,
  commitSpecializationPurchase, findApplicableSpecialization, validateSkillTechniqueSelection, validateSkillTechniqueUse,
  validateAttributeFeatureSelection,
} from "./character-capabilities.mjs";

const ok = (code, message, extra = {}) => ({ allowed: true, code, message, ...extra });
const no = (code, message, extra = {}) => ({ allowed: false, code, message, ...extra });
const safeText = (value, max = 2000) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

const WORLD_PROGRESS_EVIDENCE_TYPES = new Set([
  "MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed",
  "TravelLegCompleted", "NpcRelationshipCreated", "NpcRelationshipEventRecorded",
  "FactionStandingChanged", "CraftingProjectCompleted", "EncounterEnded",
  "MajorMilestoneRecorded", "MagicCastResolved", "SpellCastResolved", "WorldSideQuestCompleted",
]);
const PROGRESSION_EVIDENCE_TYPES = new Set([
  "MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed",
  "TravelLegCompleted", "NpcRelationshipCreated", "NpcRelationshipEventRecorded",
  "FactionStandingChanged", "CraftingProjectCompleted", "EncounterEnded",
  "MajorMilestoneRecorded", "MagicCastResolved", "SpellCastResolved",
]);
function progressionEvidence(state, eventId) {
  const used = new Set(state.activeCharacter?.progressionEvidenceEventIds ?? []);
  for (const quest of state.world?.sideQuests ?? []) {
    for (const usedId of quest.usedEvidenceEventIds ?? []) used.add(usedId);
  }
  for (const usedId of state.world?.mainStory?.usedEvidenceEventIds ?? []) used.add(usedId);
  if (!safeText(eventId, 180) || used.has(eventId)) return null;
  const event = (state.domainEvents ?? []).find(row => row.id === eventId);
  if (!event || !PROGRESSION_EVIDENCE_TYPES.has(event.type)) return null;
  if (event.type === "MixedDiceCheckResolved" && !["success", "partial", "automatic"].includes(event.data?.outcome)) return null;
  return event;
}
function recordProgressionEvidence(state, event) {
  state.activeCharacter.progressionEvidenceEventIds ??= [];
  if (!state.activeCharacter.progressionEvidenceEventIds.includes(event.id)) {
    state.activeCharacter.progressionEvidenceEventIds.push(event.id);
  }
}
function worldProgressEvidence(state, eventId, usedIds = []) {
  if (!safeText(eventId, 180) || usedIds.includes(eventId)) return null;
  const event = (state.domainEvents ?? []).find(row => row.id === eventId);
  if (!event || !WORLD_PROGRESS_EVIDENCE_TYPES.has(event.type)) return null;
  if (event.type === "MixedDiceCheckResolved" && !["success", "partial", "automatic"].includes(event.data?.outcome)) return null;
  return event;
}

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
  if (state.magicState?.pendingCast || state.magicState?.pendingRitualId) return no("pending-spell-must-resolve", "Resolve, interrupt, or abandon the pending magical working before ending the chapter.");
  if (!state.chapter.active) return no("no-active-session", "There is no active chapter to end.");
  state.chapter.active = false;
  state.chapter.endedAt = new Date().toISOString();
  pushEvent(state, "SessionEnded", `Chapter ${state.chapter.number} ends.`);
  appendJournal(state, "system", `Chapter ${state.chapter.number} ends. Closing the app alone never creates this boundary.`);
  return ok("session-ended", "The narrative chapter ended. Once-per-session uses may refresh only at the next genuine chapter.");
}

function beginScene(state, payload) {
  if (state.magicState?.pendingCast || state.magicState?.pendingRitualId) return no("pending-spell-must-resolve", "Resolve, interrupt, or abandon the pending magical working before transitioning the scene.");
  if (!state.chapter.active) return no("session-not-active", "Start a narrative chapter before beginning a new scene.");
  if (!safeText(payload.title, 140) || !safeText(payload.objective, 500)) return no("invalid-scene", "A scene needs a title and immediate objective.");
  if (state.scene?.status === "active" && !payload.confirmTransition) return no("scene-still-active", "Resolve or explicitly transition the current scene before starting another.");
  if (state.scene) state.scene.endedAt = new Date().toISOString();
  advanceMagicScene(state);
  const number = (state.scene?.number ?? 0) + 1;
  const location = (payload.location ?? "Unspecified location").trim();
  const worldLocation = (state.world?.locations ?? []).find(row => row.name.toLowerCase() === location.toLowerCase());
  state.scene = { id: state.campaignId + ":scene:" + number, number, title: payload.title.trim(), location, locationId: worldLocation?.id ?? null, objective: payload.objective.trim(), pressure: (payload.pressure ?? "").trim(), status: "active", startedAt: new Date().toISOString(), endedAt: null };
  if (state.world) state.world.currentLocationId = worldLocation?.id ?? null;
  pushEvent(state, "SceneStarted", `Scene ${number}: ${state.scene.title}`, { scene: state.scene });
  appendJournal(state, "system", `New scene: ${state.scene.title}. Objective: ${state.scene.objective}`);
  return ok("scene-started", "A genuine new scene has begun.", { sceneId: state.scene.id });
}

function resolveAction(state, payload) {
  if (!state.chapter.active) return no("session-not-active", "Start a narrative chapter before taking campaign actions.");
  if (!state.scene || state.scene.status === "ready" || state.scene.status === "resolved") return no("scene-not-active", "Start or continue an active scene before acting.");
  let action = "";
  let playerEntry = null;
  if (payload.declaredActionId !== undefined) {
    const latestPlayerEntry = [...(state.journal ?? [])].reverse().find(entry => entry.kind === "player" && entry.sceneId === state.scene.id);
    if (!safeText(payload.declaredActionId, 180) || !latestPlayerEntry || latestPlayerEntry.id !== payload.declaredActionId || latestPlayerEntry.details?.actionType !== "declared-action") {
      return no("declared-action-not-current", "Only the latest declared player action in this scene can receive a delayed check.");
    }
    if (latestPlayerEntry.details?.checkResolved === true) return no("declared-action-already-resolved", "This declared action already has a resolved check.");
    playerEntry = latestPlayerEntry;
    action = playerEntry.text;
    if (safeText(payload.action, 3000) && payload.action.trim() !== action) return no("declared-action-mismatch", "A delayed check must resolve the exact action already recorded.");
    if (!payload.check) return no("check-required", "A delayed action resolution must include a declared check.");
  } else {
    if (!safeText(payload.action, 3000)) return no("action-required", "Describe what your character attempts.");
    action = payload.action.trim();
  }
  if(state.encounter?.active){
    const actor=currentCombatActor(state);
    if(!actor||actor.kind!=="pc"||actor.id!==state.activeCharacter.id) return no("not-player-turn","Your player character can only declare a structured combat action during their own turn.");
    if(!actor.actions.mainActionAvailable) return no("main-action-spent","Your Main Action has already been spent this turn.");
    if(!payload.check) return no("combat-quick-interaction-required","Use the Combat panel for a Quick Interaction; a freeform action during combat must declare a check and spend the Main Action.");
  }
  if (payload.check && !safeText(payload.stakes, 600)) return no("stakes-required", "State what is at risk before rolling; no check can be resolved without declared stakes.");
  if (!playerEntry) {
    playerEntry = appendJournal(state, "player", action, { actionType: "declared-action", stakes: payload.stakes ?? null, checkResolved: false });
    pushEvent(state, "PlayerActionDeclared", action, { journalId: playerEntry.id });
  }
  if (!payload.check) {
    const response = "Action recorded. The next step depends on the situation and its consequences; no roll was made because no check was requested.";
    appendJournal(state, "director", response, { mode: "local-fallback" });
    return ok("action-recorded", response, { check: null, journalId: playerEntry.id });
  }
  const { attribute, skill, difficulty = "moderate", partialAllowed = false } = payload.check;
  const character = state.activeCharacter;
  const attributeRank = character.attributes?.[attribute];
  const skillRank = character.skills?.[skill];
  if (!Number.isInteger(attributeRank) || !Number.isInteger(skillRank)) return no("unknown-check-trait", "Choose an existing Attribute and Skill for this check.");
  if (!isValidSkillAttributePair(attribute, skill)) return no("invalid-check-pair", "Choose the Attribute that governs the selected Skill.");
  if ((character.injuries ?? []).some(injury => injury.status === "active" && injury.severity === "Life-Threatening")) return no("character-incapacitated", "A Life-Threatening injury incapacitates the character; seek stabilization before taking ordinary actions.");
  const injuryModifier = injuryModifierForSkill(character.injuries, skill);
  if (injuryModifier.blocked && !safeText(payload.workaround, 400)) return no("injury-action-restricted", injuryModifier.reason, { skill });
  const resourceModifier = resourceCheckModifier(state, skill, payload);
  const techniqueValidation = validateSkillTechniqueUse(character, skill, payload.check.skillTechniqueId, state);
  if (!techniqueValidation.allowed) return no(techniqueValidation.code, techniqueValidation.message);
  const baseSkillDice = SKILL_DICE_BY_RANK[skillRank];
  let adjustedSkillDice = injuryModifier.downgradeOneDie || resourceModifier.downgradeOneDie
    ? skillDiceAfterSeriousInjury(baseSkillDice) : [...baseSkillDice];
  let specializationRecord = null;
  const specializationChoice = findApplicableSpecialization(character,skill,action,payload.check.specializationId);
  if (!specializationChoice.allowed) return no(specializationChoice.code,specializationChoice.message,{choices:specializationChoice.choices??[]});
  if (specializationChoice.specialization) {
    const specialization = applySpecializationDieUpgrade({
      character, skill, specializationId:specializationChoice.specialization.id,
      skillDice:adjustedSkillDice, scopeEvidence:action,
    });
    if (!specialization.allowed) return no(specialization.code,specialization.message);
    adjustedSkillDice = specialization.skillDice;
    specializationRecord = specialization.specialization;
  }
  const magicBenefit = (state.magicState?.actionBenefits??[]).find(row=>row.status==="available"&&row.recipientId===character.id&&row.sceneId===state.scene.id&&row.skill===skill);
  if(magicBenefit)adjustedSkillDice.push(Number(String(magicBenefit.bonusDie).slice(1)));
  const skillDiceOverride = magicBenefit||injuryModifier.downgradeOneDie||resourceModifier.downgradeOneDie||specializationRecord ? adjustedSkillDice : undefined;
  const result = resolvePoolCheck({ attributeRank, skillRank, difficulty, partialAllowed, rngState: state.rng.state, skillDiceOverride });
  const techniqueUse = result.possible && result.outcome !== "impossible"
    ? commitSkillTechniqueUse(state,techniqueValidation,result,action) : null;
  if (result.possible && result.outcome !== "automatic") {
    state.rng.state = result.rngState;
    state.rng.drawCount += result.rolls.length;
  }
  if(result.possible&&magicBenefit){
    magicBenefit.status="consumed";magicBenefit.consumedAt=new Date().toISOString();magicBenefit.actionId=playerEntry.id;
    pushEvent(state,"MagicActionBenefitConsumed",magicBenefit.spellName+" benefits the "+skill+" check.",{benefitId:magicBenefit.id,actionId:playerEntry.id,skill,bonusDie:magicBenefit.bonusDie});
  }
  if (state.encounter?.active && result.outcome !== "impossible") {
    const actor=currentCombatActor(state);
    if(actor){ actor.actions.mainActionAvailable=false; state.abilityState.mainActionSpent=true; }
    if (["success", "automatic"].includes(result.outcome)) {
      state.abilityState.lastResolvedPcAction = { actionId: playerEntry.id, round: state.encounter.round, usedForOpening: false };
    }
  }
  const checkRecord = {
    action, stakes: payload.stakes.trim(), attribute, skill, attributeRank, skillRank, difficulty, partialAllowed,
    targetSuccesses: result.targetSuccesses, possible: result.possible, outcome: result.outcome,
    successes: result.successes, surgePoints: result.surgePoints, dice: result.dice, rolls: result.rolls,
    maximumPossibleSuccesses: result.maximumPossibleSuccesses,
    injuryModifier: injuryModifier.downgradeOneDie ? "one-skill-die-downgraded" : null,
    resourceModifier: resourceModifier.downgradeOneDie ? structuredClone(resourceModifier) : null,
    workaround: safeText(payload.workaround,400) ? payload.workaround.trim() : null,
    magicBenefit:magicBenefit&&result.possible?{spellId:magicBenefit.spellId,spellName:magicBenefit.spellName,bonusDie:magicBenefit.bonusDie,skill}:null,
    specialization:specializationRecord,
    skillTechnique:techniqueUse,
  };
  checkRecord.actionId = playerEntry.id;
  if (techniqueUse) {
    pushEvent(state,"SkillTechniqueUsed",`${techniqueUse.name}: ${techniqueUse.status}.`,techniqueUse);
    appendJournal(state,"system",`${techniqueUse.name} is recorded for Director adjudication: ${techniqueUse.status.replaceAll("-"," ")}.`,techniqueUse);
  }
  pushEvent(state, "MixedDiceCheckResolved", `${skill} check: ${result.outcome}.`, checkRecord);
  appendJournal(state, "roll", `${skill} (${attribute}) — ${result.outcome.toUpperCase()}: ${result.successes}/${result.targetSuccesses} successes${result.surgePoints ? `, ${result.surgePoints} Surge Point(s)` : ""}.`, checkRecord);
  if (result.possible) playerEntry.details = { ...(playerEntry.details ?? {}), checkResolved: true, checkOutcome: result.outcome };
  const directorText = localDirectorResponse(result, state.scene);
  appendJournal(state, "director", directorText, { mode: "local-fallback", outcome: result.outcome });
  return ok("action-resolved", directorText, { check: checkRecord, journalId: playerEntry.id });
}

function recordDirectorNarration(state, payload) {
  if (!state.chapter.active || state.scene?.status !== "active") return no("scene-not-active", "AI narration can only be recorded during an active scene.");
  if (payload.sceneId !== state.scene.id) return no("director-scene-mismatch", "The scene changed before this narration could be saved.");
  if (!Number.isInteger(payload.basedOnEventSequence) || payload.basedOnEventSequence !== state.eventSequence) {
    return no("stale-director-response", "The campaign changed while the Director was thinking. Request a fresh response.");
  }
  const latestPlayerEntry = [...(state.journal ?? [])].reverse().find(entry => entry.kind === "player" && entry.sceneId === state.scene.id);
  if (!latestPlayerEntry || latestPlayerEntry.id !== payload.actionId || latestPlayerEntry.details?.actionType !== "declared-action") {
    return no("director-action-mismatch", "The Director response no longer matches the latest player action.");
  }
  if (!safeText(payload.narration, 4000)) return no("invalid-director-narration", "Director narration must contain no more than 4,000 characters.");
  const sceneFocus = payload.sceneFocus === undefined ? "" : payload.sceneFocus;
  if (sceneFocus !== "" && !safeText(sceneFocus, 800)) return no("invalid-director-focus", "Director scene focus must contain no more than 800 characters.");
  if (!Array.isArray(payload.choices ?? []) || (payload.choices ?? []).length > 3) return no("invalid-director-choices", "The Director may offer at most three choices.");
  const choices = (payload.choices ?? []).map(choice => {
    if (!choice || typeof choice !== "object" || Array.isArray(choice) ||
        !safeText(choice.label, 100) || !safeText(choice.approach, 500) ||
        (choice.risk !== undefined && choice.risk !== "" && !safeText(choice.risk, 240))) return null;
    return { label: choice.label.trim(), approach: choice.approach.trim(), risk: safeText(choice.risk, 240) ? choice.risk.trim() : "" };
  });
  if (choices.some(choice => choice === null)) return no("invalid-director-choices", "A Director choice is incomplete or too long.");
  const capabilityProfile = buildCharacterCapabilityProfile(state.activeCharacter);
  const capabilityById = new Map(capabilityProfile.capabilities.map(row => [row.id,row]));
  if (!Array.isArray(payload.capabilityHints ?? []) || (payload.capabilityHints ?? []).length > 4) {
    return no("invalid-director-capability-hints","The Director may reference at most four available character capabilities.");
  }
  const capabilityHints = (payload.capabilityHints ?? []).map(hint => {
    if (!hint || typeof hint !== "object" || Array.isArray(hint) ||
        Object.keys(hint).some(key=>!["id","reason"].includes(key)) ||
        !safeText(hint.id,180) || !capabilityById.has(hint.id) ||
        (hint.reason !== undefined && !safeText(hint.reason,240))) return null;
    const row = capabilityById.get(hint.id);
    return { id:row.id, name:row.name, type:row.type, skill:row.skill ?? null, reason:hint.reason ?? "" };
  });
  if (capabilityHints.some(row=>row===null)) return no("invalid-director-capability-hints","The Director referenced a capability the active character does not own.");
  let suggestedCheck = null;
  if (payload.suggestedCheck !== undefined && payload.suggestedCheck !== null) {
    const suggestion = payload.suggestedCheck;
    const difficulties = ["easy", "moderate", "difficult", "veryDifficult", "extreme", "legendary"];
    if (!suggestion || typeof suggestion !== "object" || Array.isArray(suggestion) ||
        !Object.hasOwn(state.activeCharacter.attributes ?? {}, suggestion.attribute) ||
        !Object.hasOwn(state.activeCharacter.skills ?? {}, suggestion.skill) ||
         !isValidSkillAttributePair(suggestion.attribute, suggestion.skill) ||
        !difficulties.includes(suggestion.difficulty) ||
        !safeText(suggestion.stakes, 600) ||
        (suggestion.rationale !== undefined && !safeText(suggestion.rationale, 500)) ||
        (suggestion.specializationId !== undefined && capabilityById.get(suggestion.specializationId)?.type !== "specialization") ||
        typeof suggestion.partialAllowed !== "boolean") {
      return no("invalid-director-check", "The Director suggested an unavailable trait or an incomplete check.");
    }
    if (Object.keys(suggestion).some(key => !["attribute", "skill", "difficulty", "stakes", "rationale", "partialAllowed", "specializationId"].includes(key))) {
      return no("invalid-director-check", "The Director check contains unsupported fields.");
    }
    if (latestPlayerEntry.details?.checkResolved === true) return no("action-already-resolved", "The action already has a resolved check.");
    if (suggestion.specializationId && (capabilityById.get(suggestion.specializationId)?.type !== "specialization" || capabilityById.get(suggestion.specializationId)?.skill !== suggestion.skill)) {
      return no("invalid-director-check","The suggested Specialization does not govern the suggested Skill.");
    }
    suggestedCheck = { ...suggestion, rationale: suggestion.rationale ?? "" };
  }
  const journalEntry = appendJournal(state, "director", payload.narration.trim(), {
    mode: "local-engine", sceneId: state.scene.id, sceneFocus: sceneFocus.trim(),
    choices, suggestedCheck, capabilityHints, engine: "Wandering Oath Local Director v1",
    basedOnActionId: latestPlayerEntry.id, basedOnEventSequence: payload.basedOnEventSequence,
  });
  pushEvent(state, "DirectorNarrationRecorded", "Local Director narration recorded for the current scene.", {
    journalId: journalEntry.id, sceneId: state.scene.id, actionId: latestPlayerEntry.id,
    engine: "Wandering Oath Local Director v1", choiceCount: choices.length, hasSuggestedCheck: Boolean(suggestedCheck), capabilityHintCount:capabilityHints.length,
  });
  return ok("director-narration-recorded", "Local Director narration saved to the campaign journal.", { journalId: journalEntry.id });
}

function localDirectorResponse(result, scene) {
  if (!result.possible) return `The target exceeds this pool's theoretical maximum. No dice were rolled. Reframe the approach, gain leverage, or change the circumstances.`;
  if (result.outcome === "automatic") return `No meaningful uncertainty remains for this task in ${scene.location}; it succeeds without a roll.`;
  if (result.outcome === "success") return `Your approach works. You achieve the immediate objective in a way that fits the established situation. The scene still follows its remaining pressures and consequences.`;
  if (result.outcome === "partial") return `You make progress, but the declared risk remains relevant. Take the useful part of the result and carry forward a proportionate cost, delay, exposure, or complication.`;
  return `The attempt does not achieve its intended objective. The failure changes the situation only according to the stakes declared before the roll; it does not automatically mean the worst possible outcome.`;
}

function advanceWatch(state, payload) {
  if(state.travel?.activeLeg?.status==="in-progress") return reduceResourceCommand(state,"advanceTravelWatch",payload);
  if(state.magicState?.pendingCast||state.magicState?.pendingRitualId) return no("pending-spell-must-resolve","Resolve, interrupt, or abandon the pending magical working before advancing world time.");
  if(state.encounter?.active) return no("time-advance-during-encounter","World time cannot advance while structured combat is active.");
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


function currentCombatActor(state) {
  return findCombatant(state.encounter, state.encounter?.activeActorId);
}

function combatantsForState(state) {
  const pc = state.activeCharacter;
  const pcCombat = pc.combatProfile ?? {};
  const participants = [makeCombatant({
    id:pc.id, name:pc.name, kind:"pc", attributes:pc.attributes, skills:pc.skills,
    passiveGuard:Number.isInteger(pcCombat.passiveGuard) ? pcCombat.passiveGuard : 1,
    shieldGuardBonus:pcCombat.shieldGuardBonus === 1 ? 1 : 0,
    armorProtection:Number.isInteger(pcCombat.armorProtection) ? pcCombat.armorProtection : 0,
    magicalGuardBonus:activeMagicGuardBonus(pc), knownSpells:pc.knownSpells??[], strain:pc.strain??0,
    strainCapacity:pc.strainCapacity??(3+(pc.attributes.Resolve??1)), magicEffects:pc.magicEffects??[], sustainedSpell:pc.sustainedSpell??null,
    injuries:pc.injuries, weapon:pcCombat.weapon ?? null, initiativeApproach:"aware",
  })];
  for (const npc of state.npcRoster.filter(row => row.present !== false && row.capable === true)) {
    const profile = normalizeNpcCombatProfile(npc.combat ?? {});
    participants.push(makeCombatant({
      id:npc.id, name:npc.name, kind:"npc", attributes:profile.attributes, skills:profile.skills,
      passiveGuard:profile.passiveGuard, shieldGuardBonus:profile.shieldGuardBonus,
      armorProtection:profile.armorProtection, magicalGuardBonus:activeMagicGuardBonus(npc), weapon:profile.weapon,
      knownSpells:npc.knownSpells??[], strain:npc.strain??0, strainCapacity:npc.strainCapacity??(3+profile.attributes.Resolve), magicEffects:npc.magicEffects??[], sustainedSpell:npc.sustainedSpell??null,
      rangeFromPc:profile.rangeFromPc, behavior:profile.behavior, initiativeApproach:profile.initiativeApproach, surprised:profile.surprised,
      injuries:npc.injuries ?? [],
    }));
  }
  return participants;
}

function advanceEncounterTurn(state) {
  if(state.magicState?.pendingCast||state.magicState?.pendingRitualId) return no("pending-spell-must-resolve","Resolve, counter, interrupt, or abandon the pending magical working before the turn advances.");
  const encounter = state.encounter;
  const order = encounter.turnOrder ?? [];
  if (order.length === 0) return no("empty-encounter", "No combatants are present in this encounter.");
  const currentIndex = encounter.turnIndex ?? 0;
  const nextIndex = currentIndex + 1;
  const wrapped = nextIndex >= order.length;
  if (wrapped) { encounter.round += 1; advanceMagicRound(state); }
  encounter.turnIndex = wrapped ? 0 : nextIndex;
  const nextId = order[encounter.turnIndex];
  const next = findCombatant(encounter,nextId);
  if (!next) return no("turn-order-invalid", "The encounter turn order references a missing combatant.");
  next.actions = {
    mainActionAvailable:!next.incapacitated,
    moveAvailable:!next.incapacitated,
    quickInteractionAvailable:!next.incapacitated,
    reactionAvailable:!next.incapacitated,
  };
  next.turnStartedRound = encounter.round;
  encounter.activeActorId = nextId;
  encounter.activeActorName = next.name;
  state.abilityState.mainActionSpent = next.kind === "pc" ? false : state.abilityState.mainActionSpent;
  if (state.abilityState.opening?.active && state.abilityState.opening.expiresAtRound < encounter.round) state.abilityState.opening.active = false;
  pushEvent(state,"CombatTurnStarted",`${next.name}'s turn begins.`,{actorId:next.id,round:encounter.round,wrapped});
  appendJournal(state,"system",`Round ${encounter.round}: ${next.name}'s turn begins.`);
  return ok("combat-turn-advanced",`${next.name}'s turn begins.`,{activeActorId:next.id,round:encounter.round,wrapped});
}

function startEncounter(state, payload) {
  if(state.magicState?.pendingCast||state.magicState?.pendingRitualId)return no("pending-spell-ritual","Resolve or abandon the pending magical working before entering structured combat.");
  if (state.encounter?.active) return no("encounter-already-active", "An encounter is already active.");
  if (!state.chapter.active) return no("session-not-active", "Start a chapter before entering structured combat.");
  const encounterId = payload.encounterId || `${state.campaignId}:encounter:${(state.eventSequence ?? 0) + 1}`;
  const participants = combatantsForState(state);
  if (participants[0]?.kind === "pc") participants[0].initiativeApproach = payload.pcInitiativeApproach === "prepared" ? "prepared" : "aware";
  const initiative = createInitiative(participants,state.rng.state);
  state.rng.state = initiative.rngState;
  state.rng.drawCount += initiative.drawCount;
  for (const row of initiative.rows) {
    const participant = participants.find(item=>item.id===row.participantId);
    if (participant) participant.initiative = { attribute:row.attribute,successes:row.successes,rolls:row.rolls,outcome:row.outcome };
  }
  const order = initiative.order;
  const first = participants.find(item=>item.id===order[0]);
  state.encounter = {
    id:encounterId, active:true, status:"active", round:1,
    turnOrder:order, turnIndex:0, activeActorId:first?.id ?? null, activeActorName:first?.name ?? null,
    participants, initiative:initiative.rows, initiativeTies:initiative.ties,
    combatLog:[], createdAt:new Date().toISOString(),
  };
  const abilityActors = state.npcRoster.filter(npc => npc.present !== false).map(npc => ({ id:npc.id, willing:npc.willing===true, capable:npc.capable===true, canActBeforeOpeningExpires:npc.canActBeforeOpeningExpires!==false, actionAvailable:true, followingPlan:npc.followingPlan===true }));
  const next = createEncounterState({ encounterId, round:1, opening:null, quickInteractionAvailable:true, mainActionSpent:false, actors:abilityActors, ownedAbilities:[...state.activeCharacter.ownedAbilities] });
  state.abilityState = { ...state.abilityState, ...next, useLedger:{ ...(state.abilityState.useLedger??{}), encounter:state.abilityState.useLedger?.encounter??{}, travelLeg:state.abilityState.useLedger?.travelLeg??{}, ritual:state.abilityState.useLedger?.ritual??{}, session:state.abilityState.useLedger?.session??{} } };
  pushEvent(state,"EncounterStarted",`Encounter ${encounterId} begins.`,{encounterId,turnOrder:order,initiative:initiative.rows,initiativeTies:initiative.ties});
  appendJournal(state,"system",`Structured encounter begins. Initiative order: ${order.map(id=>findCombatant(state.encounter,id)?.name??id).join(" → ")}. Your PC remains the only player character; NPCs act independently.`);
  return ok("encounter-started","Encounter state initialized.",{encounterId,turnOrder:order,activeActorId:first?.id,initiative:initiative.rows,initiativeTies:initiative.ties});
}

function moveCombatant(state,payload) {
  const encounter=state.encounter;
  if(!encounter?.active) return no("no-active-encounter","Movement requires an active encounter.");
  const actor=currentCombatActor(state);
  if(!actor||actor.id!==payload.actorId) return no("not-active-combatant-turn","Only the active combatant may use a turn action.");
  if(!actor.actions.moveAvailable) return no("move-already-spent","This combatant has already used its Move this turn.");
  if(!["closer","farther"].includes(payload.direction)) return no("invalid-movement-direction","Choose closer or farther movement.");
  const pcId=state.activeCharacter.id;
  if(actor.id===pcId){
    const target=findCombatant(encounter,payload.targetId);
    if(!target||target.kind!=="npc") return no("movement-target-required","Choose a present NPC as the movement reference.");
    const next=nextRangeBand(target.rangeFromPc,payload.direction);
    if(!next) return no("range-band-boundary","That movement would pass beyond the supported range bands.");
    target.rangeFromPc=next;
  }else if(payload.targetId===pcId){
    const next=nextRangeBand(actor.rangeFromPc,payload.direction);
    if(!next) return no("range-band-boundary","That movement would pass beyond the supported range bands.");
    actor.rangeFromPc=next;
  }else return no("unsupported-range-pair","This movement reference is not a PC/NPC pair in the current solo encounter.");
  actor.actions.moveAvailable=false;
  pushEvent(state,"CombatantMoved",`${actor.name} moves ${payload.direction}.`,{actorId:actor.id,targetId:payload.targetId,direction:payload.direction});
  appendJournal(state,"system",`${actor.name} shifts one range band ${payload.direction}.`);
  return ok("combatant-moved","One Move spent.");
}

function spendCombatQuickInteraction(state,payload) {
  const encounter=state.encounter;
  if(!encounter?.active) return no("no-active-encounter","A Quick Interaction requires an active encounter.");
  const actor=currentCombatActor(state);
  if(!actor||actor.id!==payload.actorId) return no("not-active-combatant-turn","Only the active combatant may use a turn action.");
  if(!actor.actions.quickInteractionAvailable) return no("quick-interaction-spent","This combatant has already used its Quick Interaction this turn.");
  if(!safeText(payload.description,240)) return no("quick-interaction-description-required","Describe the simple item or nearby object interaction.");
  actor.actions.quickInteractionAvailable=false;
  pushEvent(state,"CombatQuickInteraction",`${actor.name}: ${payload.description.trim()}.`,{actorId:actor.id,description:payload.description.trim()});
  appendJournal(state,"system",`${actor.name} uses a Quick Interaction: ${payload.description.trim()}.`);
  return ok("quick-interaction-spent","Quick Interaction recorded.");
}

function resolveCombatAttack(state,payload) {
  const encounter=state.encounter;
  if(!encounter?.active) return no("no-active-encounter","An attack requires an active structured encounter.");
  const attacker=findCombatant(encounter,payload.attackerId ?? encounter.activeActorId);
  const defender=findCombatant(encounter,payload.targetId);
  if(!attacker||attacker.id!==encounter.activeActorId) return no("not-active-combatant-turn","The attacker must be the active combatant.");
  if(!defender||defender.id===attacker.id) return no("invalid-combat-target","Choose another present combatant as the target.");
  if(attacker.incapacitated||!attacker.conscious) return no("attacker-incapacitated","An incapacitated combatant cannot attack.");
  if(!attacker.actions.mainActionAvailable) return no("main-action-spent","The attacker has already spent its Main Action this turn.");
  if(defender.incapacitated||!defender.conscious) return no("target-incapacitated","The target is already incapacitated.");
  if(!safeText(payload.stakes,600)) return no("combat-stakes-required","Declare the risk before making the attack roll.");
  if(payload.lethalStakesAcknowledged===true && !/(death|dead|fatal|lethal)/i.test(payload.stakes)) return no("lethal-stakes-not-disclosed","Lethal stakes must be stated explicitly before the decisive roll.");
  const weapon=payload.weapon && typeof payload.weapon==="object" ? payload.weapon : attacker.weapon;
  if(!weapon||!Number.isInteger(weapon.impact)||weapon.impact<1||weapon.impact>3) return no("weapon-profile-required","Declare a Light (1), Standard (2), or Heavy (3) Impact weapon profile.");
  const damageType=weapon.damageType==="physical"?"physical":"other";
  const range=weapon.range==="ranged"?"ranged":"melee";
  let rangeBand=null;
  if(attacker.kind==="pc"&&defender.kind==="npc") rangeBand=defender.rangeFromPc;
  else if(attacker.kind==="npc"&&defender.kind==="pc") rangeBand=attacker.rangeFromPc;
  else return no("unsupported-combat-range-pair","This solo combat slice currently resolves attacks between the PC and one NPC at a time.");
  if(range==="melee"&&rangeBand!=="Engaged") return no("target-out-of-range","A melee attack requires the Engaged range band.",{rangeBand});
  if(range==="ranged"&&!["Close","Near","Far"].includes(rangeBand)) return no("target-out-of-range","A ranged attack requires Close, Near, or Far range.",{rangeBand});
  let ammunitionUse=null;
  const attackerInventory=state.resourceState?.inventories?.[attacker.id];
  const declaredAmmo=(attackerInventory?.items??[]).filter(item=>item.category==="ammunition");
  if(range==="ranged"&&declaredAmmo.length){
    const ammo=payload.ammunitionItemId?declaredAmmo.find(item=>item.id===payload.ammunitionItemId):declaredAmmo.find(item=>item.quantity>0);
    if(!ammo||ammo.quantity<1)return no("ammunition-unavailable","Ammunition is tracked for this character, but no compatible recorded ammunition remains.");
    const operationId=payload.ammunitionOperationId??(encounter.id+":ammo:"+(encounter.combatLog.length+1));
    if(!safeText(operationId,160))return no("ammunition-operation-id-required","A tracked ammunition use needs a stable operation ID.");
    if(state.resourceState.operationLedger[operationId])return no("ammunition-operation-already-recorded","This ammunition use has already been committed.");
    ammunitionUse={itemId:ammo.id,itemName:ammo.name,operationId,ownerId:attacker.id};
  }
  const attribute=payload.attribute ?? weapon.attribute;
  const skill=payload.skill ?? weapon.skill;
  const attributeRank=attacker.attributes?.[attribute];
  const skillRank=attacker.skills?.[skill];
  if(!Number.isInteger(attributeRank)||!Number.isInteger(skillRank)||skillRank<0||skillRank>6) return no("unknown-attack-trait","Choose a valid attack Attribute and Skill from the attacker sheet.");
  const attackerInjury=injuryModifierForSkill(attacker.injuries,skill);
  if(attackerInjury.blocked&&!safeText(payload.workaround,400)) return no("injury-action-restricted",attackerInjury.reason);
  const attackerResource=resourceCheckModifier(state,skill,{ownerId:attacker.id});
  const defenseMode=payload.defenseMode==="active"?"active":"passive";
  let defenseValue=defender.passiveGuard+(defender.magicalGuardBonus??0)+(damageType==="physical"&&payload.targetInShieldFacing===true?defender.shieldGuardBonus:0);
  let defenseRoll=null;
  if(defenseMode==="active"){
    if(!defender.actions.reactionAvailable) return no("reaction-unavailable","This target has already used its Reaction in this Reaction window.");
    const defenseModifier=injuryModifierForSkill(defender.injuries,"Defense");
    if(defenseModifier.blocked) return no("active-defense-restricted",defenseModifier.reason);
    const defenseResource=resourceCheckModifier(state,"Defense",{ownerId:defender.id});
    const defenseAttribute=payload.defenseAttribute==="Might"?"Might":"Agility";
    const defenseRank=defender.attributes?.[defenseAttribute];
    const defenseSkillRank=defender.skills?.Defense ?? 0;
    if(!Number.isInteger(defenseRank)) return no("defense-attribute-missing","The defender has no valid Defense Attribute.");
    let defenseDice=defenseModifier.downgradeOneDie||defenseResource.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[defenseSkillRank]):[...SKILL_DICE_BY_RANK[defenseSkillRank]];
    let defenseSpecializationRecord=null;
    if(defender.kind==="pc"&&(state.activeCharacter.combatProfile?.shieldGuardBonus??0)>0){
      const defenseSpecialization=findApplicableSpecialization(state.activeCharacter,"Defense","shield block cover");
      if(!defenseSpecialization.allowed)return no(defenseSpecialization.code,defenseSpecialization.message);
      if(defenseSpecialization.specialization){
        const applied=applySpecializationDieUpgrade({character:state.activeCharacter,skill:"Defense",specializationId:defenseSpecialization.specialization.id,skillDice:defenseDice,scopeEvidence:"shield block cover"});
        if(!applied.allowed)return no(applied.code,applied.message);
        defenseDice=applied.skillDice;defenseSpecializationRecord=applied.specialization;
      }
    }
    defenseRoll=resolvePoolCheck({attributeRank:defenseRank,skillRank:defenseSkillRank,targetSuccesses:1,rngState:state.rng.state,skillDiceOverride:defenseDice});
    if(defenseSpecializationRecord)defenseRoll.specialization=defenseSpecializationRecord;
    if(defenseRoll.possible&&defenseRoll.outcome!=="automatic"){
      state.rng.state=defenseRoll.rngState; state.rng.drawCount+=defenseRoll.rolls.length;
    }
    defenseValue=defenseRoll.successes+(defender.magicalGuardBonus??0);
  }
  const targetSuccesses=defenseValue+1;
  let skillDice=attackerInjury.downgradeOneDie||attackerResource.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[skillRank]):[...SKILL_DICE_BY_RANK[skillRank]];
  let attackSpecializationRecord=null;
  if(attacker.kind==="pc"&&(payload.specializationId||safeText(payload.scopeEvidence,300))){
    const specializationChoice=findApplicableSpecialization(state.activeCharacter,skill,payload.scopeEvidence??"",payload.specializationId??null);
    if(!specializationChoice.allowed)return no(specializationChoice.code,specializationChoice.message,{choices:specializationChoice.choices??[]});
    if(specializationChoice.specialization){
      const applied=applySpecializationDieUpgrade({character:state.activeCharacter,skill,specializationId:specializationChoice.specialization.id,skillDice,scopeEvidence:payload.scopeEvidence??""});
      if(!applied.allowed)return no(applied.code,applied.message);
      skillDice=applied.skillDice;attackSpecializationRecord=applied.specialization;
    }
  }
  const attackRoll=resolvePoolCheck({attributeRank,skillRank,targetSuccesses,rngState:state.rng.state,skillDiceOverride:skillDice});
  if(attackSpecializationRecord)attackRoll.specialization=attackSpecializationRecord;
  if(!attackRoll.possible) return no("attack-mathematically-impossible","The attacker cannot exceed this defense with the declared pool; no turn slot or Reaction is spent.",{maximumPossibleSuccesses:attackRoll.maximumPossibleSuccesses,targetSuccesses});
  if(attackRoll.outcome!=="automatic"){
    state.rng.state=attackRoll.rngState; state.rng.drawCount+=attackRoll.rolls.length;
  }
  attacker.actions.mainActionAvailable=false;
  if(defenseMode==="active") defender.actions.reactionAvailable=false;
  if(ammunitionUse){
    const inventory=state.resourceState.inventories[ammunitionUse.ownerId],item=inventory.items.find(row=>row.id===ammunitionUse.itemId);
    item.quantity-=1;item.lastConsumedAt=new Date().toISOString();
    state.resourceState.operationLedger[ammunitionUse.operationId]={type:"combatAmmunition",details:{ownerId:ammunitionUse.ownerId,itemId:ammunitionUse.itemId,quantity:1,encounterId:encounter.id},recordedAt:new Date().toISOString()};
    pushEvent(state,"AmmunitionConsumed","One unit of "+item.name+" was expended by a ranged attack.",{ownerId:ammunitionUse.ownerId,itemId:item.id,remaining:item.quantity,operationId:ammunitionUse.operationId,encounterId:encounter.id});
    appendJournal(state,"system","One "+item.name+" expended by ranged attack. Remaining: "+item.quantity+".",{ownerId:ammunitionUse.ownerId,itemId:item.id});
  }

  if(attacker.kind==="pc") state.abilityState.mainActionSpent=true;
  const hit=attackRoll.possible&&attackRoll.successes>defenseValue;
  const margin=hit?attackRoll.successes-defenseValue:0;
  const impactBonus=hit?impactBonusForMargin(margin):0;
  const armorProtection=damageType==="physical"?defender.armorProtection:0;
  const harm=hit?Math.max(0,weapon.impact+impactBonus-armorProtection):0;
  let injury=null;
  if(harm>0){
    let targetInjuries;
    if(defender.kind==="pc") targetInjuries=state.activeCharacter.injuries;
    else targetInjuries=(state.npcRoster.find(npc=>npc.id===defender.id)?.injuries ?? defender.injuries);
    const id=`${state.campaignId}:injury:${(state.eventSequence??0)+1}`;
    injury=createInjuryRecord({
      id,harm,bodyArea:payload.bodyArea??"unspecified",tags:Array.isArray(payload.injuryTags)?payload.injuryTags:[],
      affectedSkills:Array.isArray(payload.affectedSkills)?payload.affectedSkills:[],cause:`${weapon.name??"Attack"} from ${attacker.name}`,
      deteriorationMechanism:payload.deteriorationMechanism??null,lethalStakesAcknowledged:payload.lethalStakesAcknowledged===true,
      day:state.worldTime.day,sceneId:state.scene?.id??null,
    });
    if(injury){
      targetInjuries.push(injury);
      defender.injuries=targetInjuries;
      if(injury.severity==="Life-Threatening") {
        defender.incapacitated=true; defender.conscious=false;
        if(defender.kind==="pc") state.activeCharacter.incapacitated=true;
      }
      if(defender.kind==="npc"){
        const npc=state.npcRoster.find(row=>row.id===defender.id); if(npc) npc.injuries=targetInjuries;
      }
    }
  }
  const record={
    attackerId:attacker.id,attackerName:attacker.name,targetId:defender.id,targetName:defender.name,
    actionCost:"Main Action",attribute,skill,attributeRank,skillRank,weapon:{...weapon,damageType,range},rangeBand,stakes:payload.stakes.trim(),
    defenseMode,defenseValue,defenseRoll: defenseRoll ? {successes:defenseRoll.successes,rolls:defenseRoll.rolls,dice:defenseRoll.dice} : null,
    attackRoll:{possible:attackRoll.possible,outcome:attackRoll.outcome,successes:attackRoll.successes,targetSuccesses:attackRoll.targetSuccesses,rolls:attackRoll.rolls,dice:attackRoll.dice,surgePoints:attackRoll.surgePoints,specialization:attackSpecializationRecord},
    hit,margin,impactBonus,armorProtection,harm,injuryId:injury?.id??null,resourceModifier:attackerResource.downgradeOneDie?attackerResource:null,ammunitionUse,
    surgePointsExpired:attackRoll.surgePoints??0,automaticCritical:false,
  };
  encounter.combatLog.push(record);
  if(attacker.kind==="pc"&&hit) state.abilityState.lastResolvedPcAction={actionId:`${encounter.id}:attack:${encounter.combatLog.length}`,round:encounter.round,usedForOpening:false};
  pushEvent(state,"CombatAttackResolved",`${attacker.name} attacks ${defender.name}: ${hit?`hit for ${harm} Harm`:"miss"}.`,record);
  appendJournal(state,"roll",`${attacker.name} attacks ${defender.name}: ${hit?`HIT — ${harm} Harm${injury?`, ${injury.severity} injury`:""}`:"MISS"}.`,record);
  if(injury&&injury.severity==="Life-Threatening") appendJournal(state,"system",`${defender.name} is incapacitated by a Life-Threatening injury. Urgent stabilization is required.`);
  return ok("combat-attack-resolved",hit?`${attacker.name} hits ${defender.name} for ${harm} Harm.`:`${attacker.name}'s attack does not overcome ${defender.name}'s defense.`,{attack:record,injury});
}

function resolveNpcTurn(state,payload) {
  const actor=currentCombatActor(state);
  if(!actor||actor.kind!=="npc") return no("npc-turn-not-active","The active combatant is not an NPC.");
  if(actor.behavior==="withdraw"||actor.behavior==="defensive"){
    if(!actor.actions.mainActionAvailable) return no("main-action-spent","This NPC has already spent its Main Action.");
    actor.actions.mainActionAvailable=false;
    let moved=false;
    if(actor.behavior==="withdraw"&&actor.actions.moveAvailable){const next=nextRangeBand(actor.rangeFromPc,"farther");if(next){actor.rangeFromPc=next;actor.actions.moveAvailable=false;moved=true;}}
    pushEvent(state,"NpcCombatTurnResolved",`${actor.name} holds position.`,{actorId:actor.id,behavior:actor.behavior,moved});
    appendJournal(state,"system",`${actor.name} ${actor.behavior==="withdraw"?(moved?"withdraws one range band":"cannot withdraw farther") :"holds a defensive position"}; no attack is made.`);
    return advanceEncounterTurn(state);
  }
  const pcId=state.activeCharacter.id;
  if(!safeText(payload.stakes,600)) return no("combat-stakes-required","Declare the risk before resolving the NPC attack.");
  const result=resolveCombatAttack(state,{attackerId:actor.id,targetId:pcId,weapon:actor.weapon,attribute:actor.weapon?.attribute,skill:actor.weapon?.skill,defenseMode:payload.defenseMode,defenseAttribute:payload.defenseAttribute,stakes:payload.stakes,bodyArea:payload.bodyArea,injuryTags:payload.injuryTags,affectedSkills:payload.affectedSkills,deteriorationMechanism:payload.deteriorationMechanism,lethalStakesAcknowledged:payload.lethalStakesAcknowledged});
  if(!result.allowed) return result;
  const next=advanceEncounterTurn(state);
  return {...result,npcTurnEnded:next.allowed,nextActorId:state.encounter.activeActorId,round:state.encounter.round};
}

function treatInjury(state,payload) {
  const encounter=state.encounter;
  const actor=encounter?.active?currentCombatActor(state):null;
  if(encounter?.active && !actor) return no("treatment-turn-required","No active combatant is available to administer treatment.");
  if(encounter?.active && actor.incapacitated) return no("treating-actor-incapacitated","An incapacitated combatant cannot administer treatment.");
  if(encounter?.active && !actor.actions.mainActionAvailable) return no("main-action-spent","Emergency treatment requires an available Main Action.");
  if(!encounter?.active && (state.activeCharacter.incapacitated===true || (state.activeCharacter.injuries??[]).some(row=>row.status==="active"&&row.severity==="Life-Threatening"))) return no("treating-actor-incapacitated","An incapacitated character cannot administer their own treatment.");
  const treatingActor=actor??makeCombatant({id:state.activeCharacter.id,name:state.activeCharacter.name,kind:"pc",attributes:state.activeCharacter.attributes,skills:state.activeCharacter.skills,injuries:state.activeCharacter.injuries});
  const targetId=payload.targetId??state.activeCharacter.id;
  const pcId=state.activeCharacter.id;
  let injuries, targetName;
  if(targetId===pcId){ injuries=state.activeCharacter.injuries; targetName=state.activeCharacter.name; }
  else {
    const npc=state.npcRoster.find(row=>row.id===targetId);
    if(!npc) return no("injury-target-not-found","The injury target does not exist in this campaign.");
    injuries=npc.injuries??[]; targetName=npc.name;
  }
  const targetRecord = targetId === pcId ? state.activeCharacter : state.npcRoster.find(row => row.id === targetId);
  const injury=injuries.find(row=>row.id===payload.injuryId&&row.status==="active");
  if(!injury) return no("active-injury-not-found","Choose an active injury to treat.");
  if(injury.severity==="Minor") return no("minor-care-no-roll","Minor injuries use ordinary care; use the Minor Care command instead of an emergency stabilization check.");
  if(payload.toolsAvailable!==true) return no("treatment-tools-required","Suitable medical tools and supplies must be available for this treatment attempt.");
  if(!safeText(payload.stakes,600)) return no("treatment-stakes-required","State the immediate medical risk before rolling.");
  const target={Serious:2,Critical:3,"Life-Threatening":4}[injury.severity];
  const attribute=["Intellect","Awareness"].includes(payload.attribute)?payload.attribute:"Intellect";
  const attributeRank=treatingActor.attributes[attribute];
  const skillRank=treatingActor.skills.Medicine ?? 0;
  const modifier=injuryModifierForSkill(treatingActor.injuries,"Medicine");
  if(modifier.blocked&&!safeText(payload.workaround,400)) return no("medical-action-restricted",modifier.reason);
  let skillDice=modifier.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[skillRank]):[...SKILL_DICE_BY_RANK[skillRank]];
  let specializationRecord=null;
  if(treatingActor.id===state.activeCharacter.id){
    const evidence=["injury",injury.severity,injury.bodyArea,injury.cause??"",...(injury.tags??[]),payload.scopeEvidence??"",payload.stakes??""].join(" ");
    const choice=findApplicableSpecialization(state.activeCharacter,"Medicine",evidence,payload.specializationId??null);
    if(!choice.allowed)return no(choice.code,choice.message,{choices:choice.choices??[]});
    if(choice.specialization){
      const applied=applySpecializationDieUpgrade({character:state.activeCharacter,skill:"Medicine",specializationId:choice.specialization.id,skillDice,scopeEvidence:evidence});
      if(!applied.allowed)return no(applied.code,applied.message);
      skillDice=applied.skillDice;specializationRecord=applied.specialization;
    }
  }
  const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:target,partialAllowed:true,rngState:state.rng.state,skillDiceOverride:skillDice});
  if(result.possible&&result.outcome!=="automatic") { state.rng.state=result.rngState; state.rng.drawCount+=result.rolls.length; }
  if(encounter?.active) actor.actions.mainActionAvailable=false;
  const currentRound=encounter?.round??null;
  let treatmentResult="no-progress";
  if(result.outcome==="success"){
    injury.treatment.status="stable";
    injury.treatment.stabilizedAtDay=state.worldTime.day;
    if(injury.deterioration){ injury.deterioration.paused=true; injury.deterioration.pausedAtIntervalId=payload.currentIntervalId??(encounter?`encounter:${encounter.id}:round:${currentRound}`:`day:${state.worldTime.day}`); }
    if(injury.severity!=="Life-Threatening") addRecoveryPoint(injury,1,state.worldTime.day);
    treatmentResult="stabilized";
  } else if(result.outcome==="partial"){
    injury.treatment.status="temporarily-stable";
    injury.treatment.temporaryThroughRound=currentRound;
    if(injury.deterioration){ injury.deterioration.paused=true; injury.deterioration.pausedAtIntervalId=payload.currentIntervalId??(encounter?`encounter:${encounter.id}:round:${currentRound}`:`day:${state.worldTime.day}`); }
    treatmentResult="temporary-stabilization";
  } else if(payload.dangerPresent===true&&injury.deterioration&&safeText(payload.currentIntervalId,160)){
    if(injury.deterioration.intervalIds.includes(payload.currentIntervalId)) return no("interval-already-recorded","This medical danger interval has already been resolved.");
    injury.deterioration.intervalIds.push(payload.currentIntervalId);
    injury.deterioration.paused=false; injury.deterioration.active=true;
    injury.deterioration.steps=Math.min(3,injury.deterioration.steps+1);
    if(injury.deterioration.steps>=3){
      injury.deterioration.terminalState=injury.deterioration.deathPossible?"fatal-risk":"terminal-risk";
      if(targetId===state.activeCharacter.id) syncPcIncapacitation(state);
      else { const combatTarget=findCombatant(state.encounter,targetId); if(combatTarget){combatTarget.incapacitated=true;combatTarget.conscious=false;} targetRecord.incapacitated=true; }
    }
    treatmentResult="failed-under-active-danger";
  }
  const record={injuryId:injury.id,targetId,targetName,severity:injury.severity,attribute,skill:"Medicine",attributeRank,skillRank,targetSuccesses:target,outcome:result.outcome,successes:result.successes,rolls:result.rolls,toolsAvailable:true,stakes:payload.stakes.trim(),treatmentResult,recoveryPoints:injury.treatment.recoveryPoints,specialization:specializationRecord};
  pushEvent(state,"InjuryTreatmentAttempted",`${treatingActor.name} attempts treatment on ${targetName}: ${treatmentResult}.`,{actorId:treatingActor.id,...record});
  appendJournal(state,"roll",`${treatingActor.name} uses Medicine — ${result.outcome.toUpperCase()}: ${treatmentResult.replaceAll("-"," ")}.`,record);
  return ok("injury-treatment-resolved",`Treatment result: ${treatmentResult}.`,{treatment:record});
}

function syncPcIncapacitation(state) {
  const incapacitated=(state.activeCharacter.injuries??[]).some(injury=>injury.status==="active"&&injury.severity==="Life-Threatening");
  state.activeCharacter.incapacitated=incapacitated;
  const pc=findCombatant(state.encounter,state.activeCharacter.id);
  if(pc){ pc.incapacitated=incapacitated; pc.conscious=!incapacitated; }
}

function provideMinorCare(state,payload) {
  if(state.encounter?.active) return no("minor-care-outside-combat","Ordinary Minor injury care is handled outside structured combat; urgent combat treatment spends a Main Action.");
  const targetId=payload.targetId??state.activeCharacter.id;
  const target=targetId===state.activeCharacter.id?state.activeCharacter:state.npcRoster.find(row=>row.id===targetId);
  if(!target) return no("injury-target-not-found","The injury target does not exist.");
  const injury=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
  if(!injury||injury.severity!=="Minor") return no("minor-injury-required","Ordinary care without a roll applies only to an active Minor injury.");
  if(payload.basicCare!==true) return no("basic-care-required","Confirm that ordinary care and basic supplies are available.");
  const result=addRecoveryPoint(injury,1,state.worldTime.day);
  if(result.healed&&targetId===state.activeCharacter.id) syncPcIncapacitation(state);
  pushEvent(state,"MinorInjuryCaredFor",`Basic care is provided for ${target.name}'s Minor injury.`,{targetId,injuryId:injury.id,...result});
  appendJournal(state,"system",`Basic care provided for ${target.name}'s Minor injury. Recovery ${result.recoveryPoints}/${recoveryThreshold("Minor")}.`);
  return ok("minor-care-recorded","Basic care recorded.",result);
}

function advanceInjuryInterval(state,payload) {
  const targetId=payload.targetId??state.activeCharacter.id;
  const target=targetId===state.activeCharacter.id?state.activeCharacter:state.npcRoster.find(row=>row.id===targetId);
  if(!target) return no("injury-target-not-found","The injury target does not exist.");
  const injury=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
  if(!injury||injury.severity!=="Life-Threatening"||!injury.deterioration) return no("deterioration-clock-not-found","This injury has no active Life-Threatening Deterioration Clock.");
  if(!safeText(payload.intervalId,160)) return no("interval-id-required","Each meaningful deterioration interval must have a unique identifier.");
  if(payload.definitiveControl!==true && payload.credibleDanger!==true) return no("credible-danger-required","A Deterioration Clock advances only when its declared worsening mechanism remains a credible danger, or definitive control is established.");
  const clock=injury.deterioration;
  if(clock.definitivelyControlled) return no("deterioration-cause-controlled","A definitively controlled deterioration cause cannot restart without a newly recorded injury mechanism.");
  if(clock.intervalIds.includes(payload.intervalId)) return no("interval-already-recorded","This injury interval has already been resolved; it cannot advance twice.");
  clock.intervalIds.push(payload.intervalId);
  if(payload.definitiveControl===true){ clock.active=false;clock.paused=false;clock.mechanism=null;clock.definitivelyControlled=true; }
  else if(clock.paused&&clock.pausedAtIntervalId===payload.intervalId){
    return no("stabilized-this-interval","Stabilization protects the interval in which it was achieved.");
  } else {
    clock.paused=false;clock.active=true;
    clock.steps=Math.min(clock.maximumSteps,clock.steps+1);
    if(clock.steps>=clock.maximumSteps){
      clock.terminalState=clock.deathPossible?"fatal-risk":"terminal-risk";
      if(targetId===state.activeCharacter.id) syncPcIncapacitation(state);
      else { target.incapacitated=true; const combatTarget=findCombatant(state.encounter,targetId); if(combatTarget){combatTarget.incapacitated=true;combatTarget.conscious=false;} }
    }
  }
  pushEvent(state,"InjuryDeteriorationInterval",`${target.name}'s injury clock ${clock.active?`advances to ${clock.steps}/3`:"is definitively controlled"}.`,{targetId,injuryId:injury.id,intervalId:payload.intervalId,payload:{credibleDanger:payload.credibleDanger===true,definitiveControl:payload.definitiveControl===true},deterioration:clock});
  appendJournal(state,"system",`${target.name}'s Life-Threatening injury deterioration: ${clock.active?`${clock.steps}/3 intervals`:(clock.definitivelyControlled?"cause controlled":"paused")}.`);
  return ok("injury-interval-recorded","Injury interval recorded.",{deterioration:clock});
}

function applyRestRecovery(state,payload) {
  if(state.encounter?.active) return no("recovery-outside-combat","Safe-rest recovery cannot be applied during structured combat.");
  const targetId=payload.targetId??state.activeCharacter.id;
  const target=targetId===state.activeCharacter.id?state.activeCharacter:state.npcRoster.find(row=>row.id===targetId);
  if(!target) return no("injury-target-not-found","The injury target does not exist.");
  if(payload.safeRest!==true||payload.basicCare!==true) return no("safe-rest-required","Recovery requires a safe day of appropriate rest and basic care.");
  const injury=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
  if(!injury) return no("active-injury-not-found","Choose an active injury to recover from.");
  if(injury.severity==="Life-Threatening"&&injury.treatment.status!=="stable") return no("stabilization-required","A Life-Threatening injury must be stabilized before Recovery Points can be applied.");
  const day=state.worldTime.day;
  injury.treatment.recoveryLedger??={};
  const ledger=injury.treatment.recoveryLedger[day]??{};
  if(ledger.rest===true) return no("rest-recovery-already-used","This injury has already received its safe-rest Recovery Point today.");
  ledger.rest=true; injury.treatment.recoveryLedger[day]=ledger; injury.treatment.lastRecoveryDay=day;
  const result=addRecoveryPoint(injury,1,state.worldTime.day);
  if(result.healed&&targetId===state.activeCharacter.id) syncPcIncapacitation(state);
  pushEvent(state,"RestRecoveryApplied",`${target.name} receives a day of safe recovery.`,{targetId,injuryId:injury.id,day,...result});
  appendJournal(state,"system",`${target.name} gains 1 Recovery Point for a safe day of rest (${result.recoveryPoints}/${injury.treatment.requiredRecoveryPoints}).`);
  return ok("rest-recovery-applied","One Recovery Point applied for safe rest.",result);
}

function applyMedicineRecovery(state,payload) {
  if(state.encounter?.active) return no("recovery-outside-combat","Daily recovery treatment cannot be applied during structured combat.");
  const targetId=payload.targetId??state.activeCharacter.id;
  const target=targetId===state.activeCharacter.id?state.activeCharacter:state.npcRoster.find(row=>row.id===targetId);
  if(!target) return no("injury-target-not-found","The injury target does not exist.");
  if(payload.toolsAvailable!==true) return no("treatment-tools-required","A suitable facility or proper medical supplies are required for the additional daily Medicine check.");
  const injury=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
  if(!injury) return no("active-injury-not-found","Choose an active injury to recover from.");
  if(injury.severity==="Life-Threatening"&&injury.treatment.status!=="stable") return no("stabilization-required","A Life-Threatening injury must be stabilized before Recovery Points can be applied.");
  const day=state.worldTime.day;
  injury.treatment.recoveryLedger??={};
  const ledger=injury.treatment.recoveryLedger[day]??{};
  if(ledger.rest!==true) return no("rest-recovery-required","The additional daily Medicine Recovery Point is available only after a safe-rest Recovery Point has been recorded for this day.");
  if(ledger.medicine===true) return no("medicine-recovery-already-used","This injury has already received its additional Medicine Recovery Point today.");
  const skillRank=state.activeCharacter.skills.Medicine;
  const attribute=payload.attribute==="Awareness"?"Awareness":"Intellect";
  const attributeRank=state.activeCharacter.attributes[attribute];
  const modifier=injuryModifierForSkill(state.activeCharacter.injuries,"Medicine");
  if(modifier.blocked&&!safeText(payload.workaround,400)) return no("medical-action-restricted",modifier.reason);
  let skillDice=modifier.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[skillRank]):[...SKILL_DICE_BY_RANK[skillRank]];
  let specializationRecord=null;
  if(targetId===state.activeCharacter.id){
    const evidence=["injury",injury.severity,injury.bodyArea,injury.cause??"",...(injury.tags??[]),payload.scopeEvidence??""].join(" ");
    const choice=findApplicableSpecialization(state.activeCharacter,"Medicine",evidence,payload.specializationId??null);
    if(!choice.allowed)return no(choice.code,choice.message,{choices:choice.choices??[]});
    if(choice.specialization){
      const applied=applySpecializationDieUpgrade({character:state.activeCharacter,skill:"Medicine",specializationId:choice.specialization.id,skillDice,scopeEvidence:evidence});
      if(!applied.allowed)return no(applied.code,applied.message);
      skillDice=applied.skillDice;specializationRecord=applied.specialization;
    }
  }
  const result=resolvePoolCheck({attributeRank,skillRank,difficulty:"moderate",rngState:state.rng.state,skillDiceOverride:skillDice});
  if(result.possible&&result.outcome!=="automatic"){state.rng.state=result.rngState;state.rng.drawCount+=result.rolls.length;}
  ledger.medicine=true;injury.treatment.recoveryLedger[day]=ledger;
  if(result.outcome==="success"){
    const recovery=addRecoveryPoint(injury,1,state.worldTime.day);
    if(recovery.healed&&targetId===state.activeCharacter.id) syncPcIncapacitation(state);
    pushEvent(state,"MedicineRecoveryApplied",`${state.activeCharacter.name} completes additional medical care for ${target.name}.`,{targetId,injuryId:injury.id,day,successes:result.successes,specialization:specializationRecord,...recovery});
    appendJournal(state,"roll",`Daily Medicine recovery succeeds: ${recovery.recoveryPoints}/${injury.treatment.requiredRecoveryPoints} Recovery Points.`,{targetId,injuryId:injury.id,rolls:result.rolls,successes:result.successes});
    return ok("medicine-recovery-applied","One additional Recovery Point applied.",recovery);
  }
  pushEvent(state,"MedicineRecoveryFailed",`Additional medical care does not improve ${target.name}'s recovery today.`,{targetId,injuryId:injury.id,day,outcome:result.outcome});
  appendJournal(state,"roll",`Daily Medicine recovery ${result.outcome}; no additional Recovery Point is gained.`,{targetId,injuryId:injury.id,rolls:result.rolls,successes:result.successes});
  return ok("medicine-recovery-no-progress","No additional Recovery Point gained; today's check is used.",{outcome:result.outcome,recoveryPoints:injury.treatment.recoveryPoints});
}

function takeRest(state,payload) {
  if(state.encounter?.active)return no("rest-during-encounter","Rest cannot begin during structured combat.");
  if(state.travel?.activeLeg?.status==="in-progress")return no("interrupt-travel-before-rest","Pause the active travel leg before beginning a rest; route progress is preserved.");
  if(state.magicState?.pendingCast||state.magicState?.pendingRitualId)return no("pending-spell-must-resolve","Resolve, interrupt, or abandon pending magic before resting.");
  const restId=payload.restId??payload.operationId;
  if(!safeText(restId,160))return no("rest-id-required","A stable Rest ID is required so this rest cannot be applied twice.");
  const resources=initializeResourceState(state);
  if(resources.restLedger[restId])return no("rest-already-recorded","This rest operation has already been committed.");
  const hours=payload.hours;
  if(![1,8,24].includes(hours))return no("invalid-rest-duration","Choose a one-hour Short Rest, eight-hour Long Rest, or twenty-four-hour Recovery Day.");
  if(payload.safe!==true||payload.uninterrupted!==true)return no("safe-uninterrupted-rest-required","This recovery requires safe, uninterrupted rest.");
  const dayAtStart=state.worldTime.day,foodSource=payload.foodSource??"settlement";
  if(hours>=8&&!["carried","settlement","none"].includes(foodSource))return no("invalid-rest-provision-source","Choose carried, settlement, or no provisions.");
  let carriedFoodNeeded=0,carriedWaterNeeded=0;
  if(hours>=8&&foodSource==="carried"){
    const leg=state.travel?.activeLeg&&["in-progress","paused"].includes(state.travel.activeLeg.status)?state.travel.activeLeg:null;
    const travelerCount=leg?.travelerCount??1;
    const dailyNeed=travelerCount*(leg?.dailySupplyMultiplier??1);
    const alreadyProvisioned=leg?resources.travelProvisionLedger[leg.id]?.[dayAtStart]:null;
    carriedFoodNeeded=Math.max(0,dailyNeed-(alreadyProvisioned?.consumption?.food??0));
    carriedWaterNeeded=Math.max(0,dailyNeed-(alreadyProvisioned?.consumption?.water??0));
    if(resources.expeditionSupplies.food<carriedFoodNeeded||resources.expeditionSupplies.water<carriedWaterNeeded)return no("rest-provisions-insufficient","A carried-provision Long Rest requires enough food and water for the remaining daily ration after any travel provision already used.");
  }
  const magicResult=reduceMagicCommand(state,"recoverStrain",{casterId:state.activeCharacter.id,hours:Math.min(hours,8),quiet:true,uninterrupted:true,safeLongRest:hours>=8});
  if(!magicResult.allowed)return magicResult;
  if(carriedFoodNeeded>0||carriedWaterNeeded>0){
    resources.expeditionSupplies.food-=carriedFoodNeeded;
    resources.expeditionSupplies.water-=carriedWaterNeeded;
    pushEvent(state,"RestProvisionsConsumed","Carried provisions are consumed for the Long Rest.",{food:carriedFoodNeeded,water:carriedWaterNeeded,restId});
  }
  const extraHours=hours-8,extraTime=extraHours>0?advanceResourceHours(state,extraHours):null;
  const adequatelyProvisioned=hours<8||foodSource!=="none";
  const injuryRecovery=hours>=8&&payload.basicCare===true&&adequatelyProvisioned?addRestRecoveryAfterTime(state,state.worldTime.day):[];
  if(injuryRecovery.some(row=>row.healed))syncPcIncapacitation(state);
  const fatigue=resources.fatigue;let fatigueCleared=false;
  if(adequatelyProvisioned&&((fatigue.level==="fatigued"&&hours>=8)||(fatigue.level==="exhausted"&&hours>=24))){
    fatigue.level="none";fatigue.cause=null;fatigue.updatedAt=new Date().toISOString();resources.fatigueByOwner[state.activeCharacter.id]=structuredClone(fatigue);fatigueCleared=true;
  }
  const row={restId,hours,dayAtStart,foodSource,adequatelyProvisioned,basicCare:payload.basicCare===true,strainAfter:state.activeCharacter.strain,injuryRecovery,fatigueLevel:fatigue.level,fatigueCleared,worldTime:structuredClone(state.worldTime)};
  resources.restLedger[restId]={...row,recordedAt:new Date().toISOString()};
  pushEvent(state,"RestCompleted",hours+" hours of safe rest completed.",{...row,extraTime});
  appendJournal(state,"system",hours+" hours of safe rest completed. Strain: "+state.activeCharacter.strain+"; injury recovery entries: "+injuryRecovery.length+"; fatigue "+(fatigueCleared?"cleared":"unchanged")+".",row);
  return ok("rest-completed","Rest and recovery committed through campaign time.",row);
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
  if (state.magicState?.pendingCast || state.magicState?.pendingRitualId) return no("pending-spell-must-resolve", "Resolve, counter, interrupt, or abandon the pending magical working before ending the encounter.");
  if (!state.encounter?.active) return no("no-active-encounter", "There is no active encounter.");
  state.encounter.active = false; state.encounter.status = "ended";
  endMagicEncounter(state);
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
  initializeResourceState(state);
  switch (command.type) {
    case "initializeCampaign":
      if (state.initialized) return no("campaign-already-initialized", "Campaign initialization has already been recorded.");
      state.initialized = true;
      pushEvent(state, "CampaignCreated", `Campaign ${state.meta.name} created.`, { characterId: state.activeCharacter.id, archetype: state.activeCharacter.archetype });
      appendJournal(state, "system", `Your chronicle begins. ${state.activeCharacter.name} is the sole player character.`);
      return ok("campaign-created", "Campaign created.");
    case "generateWorldDiscovery": {
      if (!state.world?.identity || !state.world.generatorVersion) return no("procedural-world-not-found", "This campaign does not contain a generated world.");
      if (!state.chapter.active) return no("session-not-active", "Start a chapter before discovering new world content.");
      if (state.encounter?.active) return no("encounter-active", "Resolve the active encounter before generating another discovery.");
      const sequence = (state.world.discoverySequence ?? 0) + 1;
      let discovery;
      try {
        discovery = generateProceduralDiscovery({
          world: state.world, type: payload.type, sequence,
          anchorLocationId: state.scene?.locationId ?? state.world.currentLocationId,
        });
      } catch (error) {
        return no("world-discovery-invalid", error.message);
      }
      const discoveryValidation = validateGeneratedDiscovery(state.world, discovery);
      if (!discoveryValidation.valid) {
        return no("world-discovery-invalid", discoveryValidation.errors.join(" "), { validationReport: discoveryValidation });
      }
      if (discovery.type === "location") {
        const existingIndex = state.world.locations.findIndex(row => row.id === discovery.location.id);
        if (existingIndex >= 0) state.world.locations[existingIndex] = structuredClone(discovery.location);
        else {
          state.world.locations.push(structuredClone(discovery.location));
          const anchor = state.world.locations.find(row => row.id === discovery.locationId);
          if (anchor) {
            anchor.connections ??= [];
            anchor.exits ??= [];
            if (!anchor.connections.includes(discovery.location.id)) anchor.connections.push(discovery.location.id);
            if (!anchor.exits.includes(discovery.location.id)) anchor.exits.push(discovery.location.id);
          }
        }
      }
      if (discovery.type === "rumor") {
        const existingIndex = state.world.rumorLeads.findIndex(row => row.id === discovery.rumor.id);
        if (existingIndex >= 0) state.world.rumorLeads[existingIndex] = structuredClone(discovery.rumor);
        else state.world.rumorLeads.push(structuredClone(discovery.rumor));
      }
      if (discovery.type === "sideQuest") {
        const existingIndex = state.world.sideQuests.findIndex(row => row.id === discovery.quest.id);
        if (existingIndex >= 0) state.world.sideQuests[existingIndex] = structuredClone(discovery.quest);
        else state.world.sideQuests.push(structuredClone(discovery.quest));
      }
      if (discovery.type === "faction") {
        const generated = discovery.faction;
        const existing = state.factions.find(row => row.id === generated.id);
        if (!existing) {
          const createdFaction = reduceSocialCommand(state, "recordFaction", {
            factionId: generated.id,
            name: generated.name,
            identity: generated.publicFace,
            goals: generated.goal,
            methods: generated.methods,
            reach: "regional",
            publicReputation: generated.publicFace,
            constraints: generated.role === "opposition" ? ["Its members disagree about acceptable costs."] : ["Its influence depends on local trust and cooperation."],
            vulnerabilities: ["Its public interests and private goals are not perfectly aligned."],
          });
          if (!createdFaction.allowed) return createdFaction;
        }
        const index = state.world.factions.findIndex(row => row.id === generated.id);
        if (index >= 0) state.world.factions[index] = structuredClone(generated);
        else state.world.factions.push(structuredClone(generated));
      }
      if (discovery.type === "treasure") state.world.treasureCaches.push(structuredClone(discovery.cache));
      if (discovery.type === "encounter") {
        const profile = normalizeNpcCombatProfile({
          attributes: { Might: 2, Agility: 2, Endurance: 2, Awareness: 2, Resolve: 2 },
          skills: { "Melee Weapons": 2, "Ranged Weapons": 1, Defense: 1, Stealth: 1 },
          passiveGuard: 1, armorProtection: 0, behavior: "aggressive",
        });
        const opponent = {
          id: state.campaignId + ":generated-threat:" + discovery.id,
          name: discovery.encounter.threat,
          role: "Generated encounter threat",
          present: false, willing: false, capable: true,
          canActBeforeOpeningExpires: true, followingPlan: false, qualifications: [],
          injuries: [],
          magicAuthorization: { authorizationConfirmed: false, exceptionConfirmed: false, authorityRecord: null },
          attributes: structuredClone(profile.attributes), skills: structuredClone(profile.skills), combat: profile,
        };
        addNpcMagicFields(state, opponent, []);
        state.npcRoster.push(opponent);
        discovery.encounter.opponentNpcId = opponent.id;
        discovery.encounter.status = "prepared";
        state.world.encounters.push(structuredClone(discovery.encounter));
      }
      const generatedNpc = discovery.type === "npc" ? discovery.npc : discovery.giverNpc;
      if (generatedNpc) {
        const generated = generatedNpc;
        const profile = normalizeNpcCombatProfile({});
        const existingNpc = state.npcRoster.find(row => row.id === generated.id);
        if (!existingNpc) {
          const npc = {
            id: generated.id, name: generated.name, role: generated.role,
            present: true, willing: false, capable: false, canActBeforeOpeningExpires: true,
            followingPlan: false, qualifications: [], injuries: [],
            magicAuthorization: { authorizationConfirmed: false, exceptionConfirmed: false, authorityRecord: null },
            attributes: structuredClone(profile.attributes), skills: structuredClone(profile.skills), combat: null,
          };
          addNpcMagicFields(state, npc, []);
          state.npcRoster.push(npc);
          const knowledge = [
            ...(generated.knowledge ?? []),
            ...(generated.secret ? [{ fact: generated.secret, source: "NPC private history", visibility: "private" }] : []),
          ];
          const relationship = reduceSocialCommand(state, "createNpcRelationship", {
            npcId: npc.id, attitude: 0, trust: 0,
            // Dossier motives and limits remain in the hidden world record. Meeting an NPC
            // does not disclose their private agenda or boundaries to the player.
            motives: [], limits: [], knowledge,
          });
          if (!relationship.allowed) {
            state.npcRoster.pop();
            return relationship;
          }
        }
        const dossierIndex = state.world.npcs.findIndex(row => row.id === generated.id);
        if (dossierIndex >= 0) state.world.npcs[dossierIndex] = structuredClone(generated);
        else state.world.npcs.push(structuredClone(generated));
      }
      state.world.discoverySequence = sequence;
      state.world.discoveries ??= [];
      state.world.discoveries.push(structuredClone(discovery));
      state.world.generationManifest ??= { discoveryRecords: [] };
      state.world.generationManifest.discoveryRecords ??= [];
      const recordProvenance = discovery.rumor?.provenance ?? discovery.location?.provenance ??
        discovery.quest?.provenance ?? discovery.npc?.provenance ?? discovery.faction?.provenance ??
        discovery.cache?.provenance ?? discovery.encounter?.provenance ?? null;
      state.world.generationManifest.discoveryRecords.push({
        id: discovery.id, type: discovery.type, locationId: discovery.locationId ?? null,
        provenance: structuredClone(recordProvenance), validationReport: structuredClone(discoveryValidation)
      });
      if (state.generationManifest) {
        state.generationManifest.discoveryRecords ??= [];
        state.generationManifest.discoveryRecords.push({
          id: discovery.id, type: discovery.type, locationId: discovery.locationId ?? null,
          provenance: structuredClone(recordProvenance), validationReport: structuredClone(discoveryValidation)
        });
      }
      pushEvent(state, "WorldDiscoveryGenerated", discovery.title + " was generated and recorded.", {
        discoveryId: discovery.id, discoveryType: discovery.type, locationId: discovery.locationId,
        validationStatus: discoveryValidation.status
      });
      appendJournal(state, "world", discovery.title + ": " + discovery.summary, {
        discoveryId: discovery.id, discoveryType: discovery.type,
      });
      return ok("world-discovery-generated", "A new campaign discovery was created.", { discovery });
    }
    case "acceptWorldQuest": {
      const quest = (state.world?.sideQuests ?? []).find(row => row.id === payload.questId);
      if (!quest) return no("world-quest-not-found", "That generated side quest is not in this campaign.");
      if (quest.status !== "discovered") return no("world-quest-not-available", "Only a discovered side quest can be accepted.");
      quest.status = "active";
      const questDiscovery = (state.world.discoveries ?? []).find(row => row.type === "sideQuest" && row.quest?.id === quest.id);
      if (questDiscovery?.quest) questDiscovery.quest.status = "active";
      pushEvent(state, "WorldSideQuestAccepted", quest.title + " accepted.", { questId: quest.id });
      appendJournal(state, "world", "Side quest accepted: " + quest.title + ".");
      return ok("world-quest-accepted", "Side quest accepted.", { quest: structuredClone(quest) });
    }
    case "completeWorldQuestObjective": {
      if (!state.chapter.active) return no("session-not-active", "Start a chapter before completing a side-quest objective.");
      if (payload.confirmed !== true || !safeText(payload.resolution, 500)) return no("quest-objective-confirmation-required", "Confirm the objective result and explain how the recorded evidence resolves it.");
      const quest = (state.world?.sideQuests ?? []).find(row => row.id === payload.questId);
      if (!quest || quest.status !== "active") return no("world-quest-not-active", "Choose an active side quest in this campaign.");
      const objective = (quest.objectives ?? []).find(row => row.id === payload.objectiveId);
      if (!objective || objective.status !== "active") return no("quest-objective-not-active", "Only the currently active objective can be completed.");
      quest.usedEvidenceEventIds ??= [];
      const evidence = worldProgressEvidence(state, payload.evidenceEventId, quest.usedEvidenceEventIds);
      if (!evidence) return no("quest-evidence-invalid", "Use a new, recorded success, discovery, completed journey, or other meaningful campaign event as evidence.");
      const questAllowedTypes = Array.isArray(quest.evidenceConditions?.allowedTypes) ? quest.evidenceConditions.allowedTypes : [];
      const objectiveAllowedTypes = Array.isArray(objective.evidenceTypes) ? objective.evidenceTypes : [];
      if (!questAllowedTypes.length || !objectiveAllowedTypes.length ||
          !questAllowedTypes.includes(evidence.type) || !objectiveAllowedTypes.includes(evidence.type)) {
        return no("quest-evidence-type-not-allowed", "This recorded event type is not permitted by both the quest and its active objective.");
      }
      if (!progressionEvidence(state, evidence.id)) {
        return no("quest-evidence-already-used", "This recorded event has already been used to support campaign progression. Use a new event.");
      }
      const nextObjective = (quest.objectives ?? []).find(row => row.status === "locked");
      objective.status = "completed";
      objective.completedAt = new Date().toISOString();
      objective.evidenceEventId = evidence.id;
      objective.resolution = payload.resolution.trim();
      quest.usedEvidenceEventIds.push(evidence.id);
      recordProgressionEvidence(state, evidence);
      if (nextObjective) {
        nextObjective.status = "active";
      } else {
        quest.status = "completed";
        quest.completedAt = new Date().toISOString();
        const reward = Math.max(1, Math.min(3, Number(quest.rewardIntent?.advancementPoints) || 1));
        state.activeCharacter.ap += reward;
        state.activeCharacter.earnedAP += reward;
        pushEvent(state, "WorldSideQuestCompleted", quest.title + " completed.", {
          questId: quest.id, rewardAP: reward, evidenceEventId: evidence.id,
        });
        appendJournal(state, "world", "Side quest completed: " + quest.title + ". " + reward + " AP awarded.");
      }
      if (quest.status !== "completed") {
        pushEvent(state, "WorldQuestObjectiveCompleted", quest.title + ": " + objective.description, {
          questId: quest.id, objectiveId: objective.id, evidenceEventId: evidence.id,
        });
        appendJournal(state, "world", "Objective completed: " + objective.description + ". " + payload.resolution.trim());
      }
      return ok("world-quest-objective-completed", quest.status === "completed" ? "Side quest completed and its AP reward was awarded." : "Objective completed; the next side-quest objective is now active.", {
        quest: structuredClone(quest), ap: state.activeCharacter.ap,
      });
    }
    case "advanceMainStory": {
      if (!state.chapter.active) return no("session-not-active", "Start a chapter before advancing the main story.");
      if (payload.confirmed !== true || !safeText(payload.resolution, 500)) return no("main-story-confirmation-required", "Confirm the story milestone and explain how the recorded evidence resolves the current act.");
      const main = state.world?.mainStory;
      if (!main || main.status !== "active") return no("main-story-not-active", "There is no active main story to advance.");
      const act = (main.acts ?? [])[main.currentActIndex ?? 0];
      if (!act || act.status !== "active") return no("main-story-act-not-active", "There is no active main-story act.");
      main.usedEvidenceEventIds ??= [];
      const evidence = worldProgressEvidence(state, payload.evidenceEventId, main.usedEvidenceEventIds);
      if (!evidence) return no("main-story-evidence-invalid", "Use a new, recorded success, discovery, completed journey, or other meaningful campaign event as evidence.");
      if (!progressionEvidence(state, evidence.id)) return no("main-story-evidence-already-used", "This event has already supported campaign progression. Use new recorded evidence for this story act.");
      const finalAct = main.currentActIndex === main.acts.length - 1;
      if (finalAct && !main.endingPaths.includes(payload.endingPath)) return no("main-story-ending-required", "Choose one of the generated story's available ending paths.");
      if (!finalAct && payload.endingPath !== undefined) return no("main-story-ending-too-early", "The main story ending can only be chosen in its final act.");
      act.status = "completed";
      act.completedAt = new Date().toISOString();
      act.evidenceEventId = evidence.id;
      act.resolution = payload.resolution.trim();
      main.usedEvidenceEventIds.push(evidence.id);
      recordProgressionEvidence(state, evidence);
      const reward = 1;
      state.activeCharacter.ap += reward;
      state.activeCharacter.earnedAP += reward;
      if (finalAct) {
        main.status = "completed";
        main.completedAt = new Date().toISOString();
        main.endingPath = payload.endingPath;
      } else {
        main.currentActIndex += 1;
        main.acts[main.currentActIndex].status = "active";
      }
      pushEvent(state, finalAct ? "MainStoryCompleted" : "MainStoryActCompleted", finalAct ? main.title + " completed." : act.title + " completed.", {
        mainStoryId: main.id, actId: act.id, evidenceEventId: evidence.id,
        endingPath: finalAct ? main.endingPath : null, rewardAP: reward,
      });
      appendJournal(state, "world", (finalAct ? "Main story completed: " : "Main-story act completed: ") + act.title + ". " + payload.resolution.trim() + " " + reward + " AP awarded.");
      return ok("main-story-advanced", finalAct ? "The generated campaign's main story is complete. The chosen ending is now part of its history." : "Main-story act completed; the next act is now active.", {
        mainStory: structuredClone(main), ap: state.activeCharacter.ap,
      });
    }
    case "startWorldEncounter": {
      if (!state.chapter.active) return no("session-not-active", "Start a chapter before entering a generated encounter.");
      if (state.encounter?.active) return no("encounter-already-active", "Resolve the active encounter before starting another.");
      const generated = (state.world?.encounters ?? []).find(row => row.id === payload.encounterId);
      if (!generated || generated.status !== "prepared") return no("generated-encounter-unavailable", "That generated encounter is missing or has already been started.");
      const currentLocationId = state.scene?.locationId ?? state.world.currentLocationId;
      if (generated.locationId !== currentLocationId) return no("generated-encounter-not-at-location", "Travel to the encounter location before starting it.");
      const opponent = state.npcRoster.find(row => row.id === generated.opponentNpcId);
      if (!opponent || opponent.capable !== true) return no("generated-encounter-opponent-missing", "The prepared encounter has no valid combatant.");
      opponent.present = true;
      const result = startEncounter(state, { encounterId: state.campaignId + ":world-encounter:" + generated.id, pcInitiativeApproach: "aware" });
      if (!result.allowed) {
        opponent.present = false;
        return result;
      }
      generated.status = "active";
      generated.initiated = true;
      generated.startedEncounterId = result.encounterId;
      generated.startedAt = new Date().toISOString();
      pushEvent(state, "GeneratedEncounterStarted", generated.title + " begins.", { discoveryId: generated.id, encounterId: result.encounterId });
      return ok("generated-encounter-started", "The prepared encounter is now active.", { encounterId: result.encounterId, discoveryId: generated.id });
    }
    case "claimWorldTreasure": {
      const cache = (state.world?.treasureCaches ?? []).find(row => row.id === payload.discoveryId);
      if (!cache || cache.status !== "available") return no("treasure-unavailable", "That treasure cache is missing or has already been claimed.");
      const currentLocationId = state.scene?.locationId ?? state.world.currentLocationId;
      if (cache.locationId !== currentLocationId) return no("treasure-not-at-location", "Travel to the recorded discovery location before collecting this cache.");
      const item = cache.item;
      const added = reduceResourceCommand(state, "addInventoryItem", {
        itemId: state.campaignId + ":world:" + cache.id, ownerId: state.activeCharacter.id,
        name: item.name, category: item.category, bulk: item.bulk, quantity: item.quantity,
        quality: item.quality, description: item.description, materialType: item.materialType,
        materialGrade: item.materialGrade, toolKind: item.toolKind, tags: item.tags, condition: item.condition,
      });
      if (!added.allowed) return added;
      cache.status = "claimed";
      cache.claimedBy = state.activeCharacter.id;
      const treasureDiscovery = (state.world.discoveries ?? []).find(row => row.type === "treasure" && row.cache?.id === cache.id);
      if (treasureDiscovery) treasureDiscovery.status = "claimed";
      pushEvent(state, "WorldTreasureClaimed", cache.name + " was collected.", { discoveryId: cache.id, itemId: added.item?.id ?? null });
      appendJournal(state, "world", "Collected " + cache.name + " from the generated world.");
      return ok("world-treasure-claimed", "Treasure was added through the inventory system.", { cache: structuredClone(cache), item: added.item });
    }
    case "startSession": return startSession(state);
    case "endSession": return endSession(state);
    case "beginScene": return beginScene(state, payload);
    case "submitPlayerAction": return resolveAction(state, payload);
    case "recordDirectorNarration": return recordDirectorNarration(state, payload);
    case "advanceWatch": return advanceWatch(state, payload);
    case "configureCombatProfile": {
      if (!safeText(payload.gearDescription,160)) return no("gear-description-required","Describe the actual armor/shield loadout before recording its defensive values.");
      const passiveGuard=payload.passiveGuard, shieldGuardBonus=payload.shieldGuardBonus, armorProtection=payload.armorProtection;
      if (!Number.isInteger(passiveGuard)||passiveGuard<0||passiveGuard>4||![0,1].includes(shieldGuardBonus)||!Number.isInteger(armorProtection)||armorProtection<0||armorProtection>2) return no("invalid-combat-profile","Guard must be 0–4, shield bonus 0–1, and Armor Protection 0–2.");
      state.activeCharacter.combatProfile={passiveGuard,shieldGuardBonus,armorProtection,gearDescription:payload.gearDescription.trim()};
      pushEvent(state,"CombatProfileConfigured","PC defensive profile updated.",{...state.activeCharacter.combatProfile});
      appendJournal(state,"system",`Defensive equipment recorded: ${state.activeCharacter.combatProfile.gearDescription} (Guard ${passiveGuard}, shield +${shieldGuardBonus}, Armor Protection ${armorProtection}).`);
      return ok("combat-profile-configured","Combat defensive profile saved.",{combatProfile:state.activeCharacter.combatProfile});
    }
    case "startEncounter": return startEncounter(state, payload);
    case "activateCharacterAbility": {
      const result = activateCharacterAbility(state, payload);
      if (!result.allowed) return result;
      let magicResult = null;
      if (result.magicDispatch) {
        magicResult = reduceMagicCommand(state, result.magicDispatch.type, result.magicDispatch.payload);
        if (!magicResult.allowed) return magicResult;
      }
      let timeResult = null;
      if (result.timeWatchesToAdvance) {
        timeResult = advanceWatch(state, { watches:result.timeWatchesToAdvance });
        if (!timeResult.allowed) return timeResult;
      }
      const details = { abilityId:payload.abilityId, result:structuredClone(result), magicResult:magicResult ? structuredClone(magicResult) : null, timeResult:timeResult ? structuredClone(timeResult) : null };
      pushEvent(state, "CharacterAbilityActivated", result.message, details);
      appendJournal(state, "system", result.message, details);
      return ok(result.code, result.message, { abilityId:payload.abilityId, abilityResult:result, magicResult, timeResult });
    }
    case "defineSpell": case "setMagicSettingProfile": case "resolveMagicRisk": case "unlockMagicTradition": case "learnSpell": case "beginSpellCast": case "resolveSpellCast":
    case "beginSpellRitual": case "completeSpellRitualStage": case "beginNextSpellRitualStage":
    case "protectSpellRitualCheckpoint": case "interruptSpellRitual": case "abandonSpellRitual":
    case "interruptSpellCast": case "interruptSustainedSpell": case "counterSpell": case "recoverStrain":
      return reduceMagicCommand(state,command.type,payload);
    case "combatAttack": return resolveCombatAttack(state, payload);
    case "resolveNpcTurn": return resolveNpcTurn(state, payload);
    case "moveCombatant": return moveCombatant(state, payload);
    case "combatQuickInteraction": return spendCombatQuickInteraction(state, payload);
    case "advanceCombatTurn": return advanceEncounterTurn(state);
    case "treatInjury": return treatInjury(state, payload);
    case "provideMinorCare": return provideMinorCare(state, payload);
    case "advanceInjuryInterval": return advanceInjuryInterval(state, payload);
    case "applyRestRecovery": return applyRestRecovery(state, payload);
    case "applyMedicineRecovery": return applyMedicineRecovery(state, payload);
    case "createOpening": return createOpening(state, payload);
    case "endEncounter": {
      const endedEncounterId = state.encounter?.id ?? null;
      const result = endEncounter(state);
      if (result.allowed && endedEncounterId) {
        const generated = (state.world?.encounters ?? []).find(row => row.startedEncounterId === endedEncounterId);
        if (generated) {
          generated.status = "resolved";
          generated.resolvedAt = new Date().toISOString();
          const opponent = state.npcRoster.find(row => row.id === generated.opponentNpcId);
          if (opponent) opponent.present = false;
          pushEvent(state, "GeneratedEncounterResolved", generated.title + " resolved.", { discoveryId: generated.id, encounterId: endedEncounterId });
        }
      }
      return result;
    }
    case "prepareTravelLeg": case "startTravelLeg": case "advanceTravelWatch": case "resolveTravelCheck": case "recordTravelHazard": case "resolveTravelComplication": case "interruptTravel": case "resumeTravel": case "completeTravelLeg":
    case "addInventoryItem": case "consumeInventoryItem": case "setInventoryItemEquipped": case "adjustCurrency": case "adjustExpeditionSupply": {
      const result = reduceResourceCommand(state, command.type, payload);
      if (result.allowed && command.type === "completeTravelLeg" && result.travelLeg) {
        const destination = result.travelLeg.destination;
        const location = (state.world?.locations ?? []).find(row => row.name.toLowerCase() === String(destination).toLowerCase());
        state.scene.location = destination;
        state.scene.locationId = location?.id ?? null;
        if (state.world) state.world.currentLocationId = location?.id ?? null;
      }
      return result;
    }
    case "takeRest": return takeRest(state,payload);
    case "createNpcRelationship": case "recordNpcRelationshipEvent": case "recordFaction": case "updateFactionProfile": case "setFactionStanding":
    case "recordLeverage": case "applyLeverage": case "createGoalClock": case "advanceGoalClock":
    case "recordFactionTurn": case "resolveSocialCheck":
      return reduceSocialCommand(state,command.type,payload);
    case "learnCraftingRecipe": case "recordCraftingWorkspace": case "createCraftingProject": case "startCraftingProject":
    case "craftingWorkSession": case "pauseCraftingProject": case "resumeCraftingProject": case "abandonCraftingProject": case "damageInventoryItem":
      return reduceCraftingCommand(state,command.type,payload);
    case "markMilestone": {
      if (payload.confirmed !== true || !safeText(payload.description, 500)) return no("milestone-confirmation-required", "Confirm the milestone and describe what occurred in play.");
      if (state.activeCharacter.majorCampaignMilestone === true) return no("milestone-already-recorded", "A major campaign milestone has already been recorded for this character.");
      const evidence = progressionEvidence(state, payload.evidenceEventId);
      if (!evidence) return no("milestone-evidence-invalid", "Select a new eligible campaign event before recording a major milestone.");
      recordProgressionEvidence(state, evidence);
      state.activeCharacter.majorCampaignMilestone = true;
      state.activeCharacter.majorCampaignMilestoneEvidenceEventId = evidence.id;
      pushEvent(state, "MajorMilestoneRecorded", payload.description.trim(), { evidenceEventId: evidence.id });
      appendJournal(state, "system", "Major milestone recorded: " + payload.description.trim() + " (evidence: " + evidence.id + ").");
      return ok("milestone-recorded", "Major campaign milestone recorded.", { evidenceEventId: evidence.id });
    }
    case "advanceAttribute": {
      const name = payload.attribute;
      const current = state.activeCharacter.attributes?.[name];
      const cost = ATTRIBUTE_ADVANCEMENT_COST[current];
      if (!Number.isInteger(current) || !cost || current >= 5) return no("attribute-at-maximum", "The Attribute is invalid or already at Rank 5.");
      const featureSelection = validateAttributeFeatureSelection(name, current + 1, payload.featureChoice);
      if (!featureSelection.allowed) return no(featureSelection.code, featureSelection.message);
      if (state.activeCharacter.ap < cost) return no("insufficient-ap", `This Attribute increase costs ${cost} AP.`);
      state.activeCharacter.ap -= cost;
      state.activeCharacter.attributes[name] = current + 1;
      state.activeCharacter.ranks.attributes[name.replaceAll(" ", "")] = current + 1;
      if(name==="Resolve") state.activeCharacter.strainCapacity=3+(current+1);
      if (current + 1 >= 3) {
        state.activeCharacter.attributeFeatures ??= {};
        state.activeCharacter.attributeFeatures[name] ??= {};
        state.activeCharacter.attributeFeatures[name][current + 1] = featureSelection.feature.name;
      }
      const selectedFeature = featureSelection.feature?.name ?? null;
      const selectedFeatureId = featureSelection.feature?.id ?? null;
      pushEvent(state, "AttributeAdvanced", `${name} advances to Rank ${current + 1}.`, { name, from:current, to:current+1, costAP:cost, feature:selectedFeature, featureId:selectedFeatureId });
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
      const techniqueSelection = validateSkillTechniqueSelection(name,nextRank,payload.techniqueChoice);
      if (!techniqueSelection.allowed) return no(techniqueSelection.code,techniqueSelection.message);
      if (state.activeCharacter.ap < cost) return no("insufficient-ap", `This Skill increase costs ${cost} AP.`);
      state.activeCharacter.ap -= cost;
      state.activeCharacter.skills[name] = nextRank;
      state.activeCharacter.ranks.skills[name.replaceAll(" ", "")] = nextRank;
      if (payload.techniqueChoice) {
        state.activeCharacter.skillTechniques ??= {};
        state.activeCharacter.skillTechniques[name] ??= {};
        state.activeCharacter.skillTechniques[name][nextRank] = payload.techniqueChoice.trim();
      }
      pushEvent(state, "SkillAdvanced", `${name} advances to Rank ${nextRank}.`, { name, from:current, to:nextRank, costAP:cost, technique:techniqueSelection.technique?.name ?? null, techniqueId:techniqueSelection.technique?.id ?? null });
      appendJournal(state, "system", `${name} advances to Rank ${nextRank}${techniqueSelection.technique ? `; selected ${techniqueSelection.technique.tier} Technique: ${techniqueSelection.technique.name}` : ""}. ${cost} AP spent.`);
      return ok("skill-advanced", `${name} is now Rank ${nextRank}.`, { remainingAP:state.activeCharacter.ap });
    }
    case "purchaseSpecialization": {
      const result = commitSpecializationPurchase(state.activeCharacter,payload.specializationId);
      if (!result.allowed) return result;
      pushEvent(state,"SpecializationPurchased",result.message,{specializationId:result.specialization.id,skill:result.specialization.skill,costAP:result.costAP});
      appendJournal(state,"system",`${result.message} Its focused die upgrade and ${result.specialization.techniqueName} technique apply only within ${result.specialization.scope}`);
      return result;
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
      const evidence = progressionEvidence(state, payload.evidenceEventId);
      if (!evidence) return no("ap-evidence-invalid", "Select a new eligible campaign event before awarding AP.");
      recordProgressionEvidence(state, evidence);
      state.activeCharacter.ap += amount;
      state.activeCharacter.earnedAP += amount;
      pushEvent(state, "AdvancementAwarded", amount + " AP awarded.", { amount, reason: payload.reason.trim(), evidenceEventId: evidence.id });
      appendJournal(state, "system", amount + " AP awarded: " + payload.reason.trim() + " (evidence: " + evidence.id + ").");
      return ok("ap-awarded", amount + " AP awarded.", { ap: state.activeCharacter.ap, evidenceEventId: evidence.id });
    }
    case "addNpc": {
      if (!safeText(payload.name,120)) return no("npc-name-required", "NPC name is required.");
      if (state.campaignSpecification?.settings?.magicLevel === "none" &&
          ((Array.isArray(payload.knownSpells) && payload.knownSpells.length > 0) ||
           payload.magicAuthorization?.authorizationConfirmed === true ||
           payload.magicAuthorization?.exceptionConfirmed === true)) {
        return no("magic-prohibited-by-setting", "This campaign's Magic: None setting prohibits NPC spellbooks and magical authorization.");
      }
      const capable = payload.capable === true;
      const profile = normalizeNpcCombatProfile({...(payload.combat ?? {}), attributes:payload.attributes ?? payload.combat?.attributes, skills:payload.skills ?? payload.combat?.skills});
      const npc = { id: payload.id || `${state.campaignId}:npc:${state.npcRoster.length+1}`, name: payload.name.trim(), role: payload.role ?? "NPC", present: payload.present !== false, willing: payload.willing === true, capable, canActBeforeOpeningExpires: payload.canActBeforeOpeningExpires !== false, followingPlan: payload.followingPlan === true, qualifications: Array.isArray(payload.qualifications) ? payload.qualifications : [], injuries:[], magicAuthorization:{authorizationConfirmed:payload.magicAuthorization?.authorizationConfirmed===true,exceptionConfirmed:payload.magicAuthorization?.exceptionConfirmed===true,authorityRecord:safeText(payload.magicAuthorization?.authorityRecord,300)?payload.magicAuthorization.authorityRecord.trim():null}, attributes:structuredClone(profile.attributes), skills:structuredClone(profile.skills), combat:capable ? profile : null };
      addNpcMagicFields(state,npc,payload.knownSpells);
      state.npcRoster.push(npc);
      if (state.encounter?.active) {
        state.abilityState.actors ??= [];
        state.abilityState.actors.push({ id:npc.id, willing:npc.willing, capable:npc.capable, canActBeforeOpeningExpires:npc.canActBeforeOpeningExpires, actionAvailable:true, followingPlan:npc.followingPlan, qualifications:[...npc.qualifications] });
      }
      pushEvent(state, "NpcAdded", `${npc.name} added to the world roster.`, { npc });
      return ok("npc-added", `${npc.name} is now tracked as an NPC, not a party member.`, { npc });
    }
    case "addJournalNote": {
      if (!safeText(payload.text, 4000)) return no("note-required", "Enter a note before saving it.");
      const journalEntry = appendJournal(state, "note", payload.text.trim());
      pushEvent(state, "JournalNoteAdded", "A campaign note was recorded.", { journalId: journalEntry.id, text: payload.text.trim() });
      return ok("note-added", "Journal note saved.", { journalId: journalEntry.id });
    }
    default: return no("unknown-command", `Unsupported campaign command: ${String(command.type)}`);
  }
}

export function localDirectorResponseForCheck(check, scene) {
  return localDirectorResponse(check, scene);
}
