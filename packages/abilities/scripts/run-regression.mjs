import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AP_PRICES, PRESERVATION_MANIFEST,
  activateCoordinatedAssault, reallocateGroupSupply, designateSoloContingency,
  executeSoloContingency, beginGroupRitual, beginSoloRitual, recordCompletedRitualStage,
  protectRitualCheckpoint, applyRitualInterruption, endRitualInstance,
  buildFormationCommanderDisclosure, buildBattlefieldMaestroDisclosure,
  buildRitualAuthorityDisclosure, buildArcaneArchitectDisclosure,
  validatePreservedSystemContracts, createEncounterState, createTravelState,
  createRitualState, createEligibleSoloRitual, createMultiParticipantRitual, beginNextRitualStage,
} from "../src/ability-engine.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(here, "../fixtures/STAGE20_ABILITY_RULE_FIXTURES.json");
export const fixtureDocument = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
export const fixtures = fixtureDocument.cases;

function allowed(result) {
  assert.equal(result.allowed, true, `Expected allowed action; got ${result.code}: ${result.message}`);
  return result;
}
function blocked(result) {
  assert.equal(result.allowed, false, `Expected blocked action; got ${result.code}: ${result.message}`);
  return result;
}
function makeCombatAlly(overrides = {}) {
  return { id: "ally-1", willing: true, capable: true, canActBeforeOpeningExpires: true, actionAvailable: true, ...overrides };
}
function soloEncounter(overrides = {}) {
  return createEncounterState({ ...overrides });
}
function groupEncounter(allyOverrides = {}, overrides = {}) {
  const actor = makeCombatAlly(allyOverrides);
  return createEncounterState({ actors: [actor], ...overrides });
}
function groupTravel(overrides = {}) {
  return createTravelState({
    actors: [
      { id: "donor", willing: true },
      { id: "recipient", willing: true },
    ],
    supplyUnits: [{ id: "unit-1", ownerId: "donor", category: "ordinary", currentUse: "washing", compatibleUses: ["water", "light", "washing"], accessible: true, status: "available", committed: false }],
    ...overrides,
  });
}
function soloTravel(overrides = {}) {
  return createTravelState({
    travelLegStarted: false,
    supplyUnits: [{ id: "unit-1", ownerId: "pc", category: "ordinary", currentUse: "cooking", compatibleUses: ["cooking", "water", "light"], accessible: true, status: "available", committed: false }],
    ...overrides,
  });
}
function ritualParticipants(overrides = []) {
  return [
    { id: "npc-lead", willing: true, qualifications: ["spell-lead"] },
    { id: "npc-anchor", willing: true, qualifications: ["ward-anchor"] },
    ...overrides,
  ];
}
function ritualAssign() { return { lead: "npc-lead", anchor: "npc-anchor" }; }
function soloRitualState(ritual = createEligibleSoloRitual()) {
  const state = createRitualState();
  allowed(beginSoloRitual(state, ritual));
  return state;
}
function recordStage(state, ritualId, stageId = "stage-1") {
  allowed(recordCompletedRitualStage(state, ritualId, stageId));
}
function setTravelUseSpent(state, leg = "leg-1") {
  state.useLedger.travelLeg[leg] = { expeditionLogistics: { mode: "solo", unitId: "unit-1", activated: true } };
}
function setEncounterUseSpent(state, encounterId = "encounter-1") {
  state.useLedger.encounter[encounterId] = { coordinatedAssault: { mode: "solo", activated: true } };
}
function soloDesignatedTravel(overrides = {}) {
  const state = soloTravel(overrides);
  const designation = designateSoloContingency(state, { unitId: "unit-1", originalUse: "cooking", fallbackUse: "water" });
  allowed(designation);
  state.travelLegStarted = true;
  return state;
}

const caseRunners = {
  "CA-G01": () => {
    const state = groupEncounter();
    const r = allowed(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally-1" }));
    assert.equal(r.allyActionSpent, true);
    assert.equal(state.actors[0].normalActionSpent, true);
    assert.equal(r.extraActionCreated, false);
  },
  "CA-G02": () => {
    const state = createEncounterState({ actors: [] });
    const r = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "missing" }));
    assert.equal(r.code, "no-eligible-ally");
    assert.equal(state.useLedger.encounter[state.encounterId], undefined);
  },
  "CA-G03": () => {
    const state = groupEncounter({ canActBeforeOpeningExpires: false });
    const r = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally-1" }));
    assert.equal(r.code, "ally-cannot-act-in-window");
    assert.equal(state.useLedger.encounter[state.encounterId], undefined);
  },
  "CA-G04": () => {
    const state = groupEncounter({ willing: false });
    const r = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally-1" }));
    assert.equal(r.code, "ally-unwilling");
    assert.equal(state.useLedger.encounter[state.encounterId], undefined);
  },
  "CA-G05": () => {
    const state = groupEncounter({}, { opening: { id: "opening-1", active: false, createdByResolvedPcAction: true, expiresAtRound: 1 } });
    const r = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 2, allyId: "ally-1" }));
    assert.equal(r.code, "opening-not-live");
  },
  "CA-G06": () => {
    const state = groupEncounter(); setEncounterUseSpent(state);
    const r = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally-1" }));
    assert.equal(r.code, "encounter-use-spent");
  },
  "CA-S01": () => {
    const state = soloEncounter();
    const r = allowed(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } }));
    assert.equal(r.quickInteractionSpent, true);
    assert.equal(state.quickInteractionAvailable, false);
    assert.equal(r.extraQuickInteractionCreated, false);
    assert.equal(r.mainActionRefunded, false);
  },
  "CA-S02": () => {
    const state = soloEncounter({ quickInteractionAvailable: false });
    const r = blocked(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } }));
    assert.equal(r.code, "quick-interaction-unavailable");
    assert.equal(state.useLedger.encounter[state.encounterId], undefined);
  },
  "CA-S03": () => {
    const state = soloEncounter();
    const r = blocked(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: null }));
    assert.equal(r.code, "no-valid-feature");
  },
  "CA-S04": () => {
    const state = soloEncounter();
    const r = blocked(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "attack", nonDamaging: false, ordinarilyMainAction: true, harmful: true } }));
    assert.equal(r.code, "effect-out-of-scope");
  },
  "CA-S05": () => {
    const state = soloEncounter({ opening: { id: "opening-1", active: false, createdByResolvedPcAction: true, expiresAtRound: 1 } });
    const r = blocked(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 2, feature: { exists: true, reachable: true, kind: "barrier", nonDamaging: true, ordinarilyMainAction: true } }));
    assert.equal(r.code, "opening-not-live");
  },
  "CA-S06": () => {
    const state = soloEncounter(); setEncounterUseSpent(state);
    const r = blocked(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "barrier", nonDamaging: true, ordinarilyMainAction: true } }));
    assert.equal(r.code, "encounter-use-spent");
  },
  "CA-S07": () => {
    const state = soloEncounter();
    const r = allowed(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true, requiresCheck: true }, checkOutcome: "failure" }));
    assert.equal(r.actionSucceeded, false);
    assert.equal(r.abilityUseSpent, true);
    assert.equal(state.quickInteractionAvailable, false);
    assert.ok(state.useLedger.encounter[state.encounterId]);
  },
  "CA-S08": () => {
    const state = soloEncounter({ mainActionSpent: true });
    const r = allowed(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "obstruction", nonDamaging: true, ordinarilyMainAction: true } }));
    assert.equal(r.mainActionSpentBefore, true);
    assert.equal(state.mainActionSpent, true);
    assert.equal(r.mainActionRefunded, false);
  },
  "EL-G01": () => {
    const state = groupTravel();
    const before = state.supplyUnits.length;
    const r = allowed(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true }));
    assert.equal(r.supplyUnitsBefore, before);
    assert.equal(r.supplyUnitsAfter, before);
    assert.equal(state.supplyUnits[0].ownerId, "recipient");
    assert.equal(state.supplyUnits[0].originalUseUncovered, true);
  },
  "EL-G02": () => {
    const state = groupTravel({ supplyUnits: [] });
    const r = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true }));
    assert.equal(r.code, "unit-unavailable");
  },
  "EL-G03": () => {
    const state = groupTravel({ actors: [{ id: "donor", willing: false }, { id: "recipient", willing: true }] });
    const r = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true }));
    assert.equal(r.code, "transfer-not-consensual");
  },
  "EL-G04": () => {
    const state = groupTravel();
    const r = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true, catastrophic: true }));
    assert.equal(r.code, "catastrophic-shortage");
  },
  "EL-G05": () => {
    const state = groupTravel({ supplyUnits: [{ id: "unit-1", ownerId: "donor", currentUse: "lamp", compatibleUses: ["light"], accessible: true, status: "available" }] });
    const r = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true }));
    assert.equal(r.code, "unit-incompatible");
  },
  "EL-G06": () => {
    const state = groupTravel(); setTravelUseSpent(state);
    const r = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true }));
    assert.equal(r.code, "travel-leg-use-spent");
  },
  "EL-G07": () => {
    const state = groupTravel();
    const r = allowed(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "unit-1", newUse: "water", needForeseeable: true, baselineWouldRequireSeparateStop: false }));
    assert.equal(r.timeSavedHours, 0);
    assert.equal(r.travelWatchDurationChanged, false);
  },
  "EL-S01": () => {
    const state = soloDesignatedTravel();
    const r = allowed(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true, baselineWouldRequireSeparateStop: true, baselineReorganizationStopHours: 1.5 }));
    assert.equal(state.supplyUnits.length, 1);
    assert.equal(state.supplyUnits[0].currentUse, "water");
    assert.equal(state.supplyUnits[0].originalUseUncovered, true);
    assert.equal(r.timeSavedHours, 1.5);
    assert.equal(r.travelWatchDurationChanged, false);
  },
  "EL-S02": () => {
    const state = soloTravel(); state.travelLegStarted = true;
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "no-valid-predeparture-designation");
  },
  "EL-S03": () => {
    const state = soloTravel({ supplyUnits: [{ id: "unit-1", ownerId: "pc", currentUse: "cooking", compatibleUses: ["cooking"], accessible: true, status: "available" }] });
    state.soloContingency = { travelLegId: state.travelLegId, unitId: "unit-1", originalUse: "cooking", fallbackUse: "water", recordedBeforeDeparture: true };
    state.travelLegStarted = true;
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "fallback-incompatible");
  },
  "EL-S04": () => {
    const state = soloDesignatedTravel(); state.supplyUnits[0].accessible = false;
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "designated-unit-unavailable");
  },
  "EL-S05": () => {
    const state = soloDesignatedTravel();
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, consequenceAlreadyOccurred: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "consequence-already-recorded");
  },
  "EL-S06": () => {
    const state = soloDesignatedTravel();
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, catastrophic: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "catastrophic-shortage");
  },
  "EL-S07": () => {
    const state = soloDesignatedTravel();
    const before = state.supplyUnits.length;
    const r = allowed(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(state.supplyUnits.length, before);
    assert.equal(state.supplyUnits[0].currentUse, "water");
    assert.equal(state.supplyUnits[0].originalUseUncovered, true);
    assert.equal(r.supplyUnitsCreated, 0);
  },
  "EL-S08": () => {
    const state = soloDesignatedTravel(); setTravelUseSpent(state);
    const r = blocked(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(r.code, "travel-leg-use-spent");
  },
  "EL-S09": () => {
    const state = soloDesignatedTravel();
    const r = allowed(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true, baselineWouldRequireSeparateStop: false }));
    assert.equal(r.timeSavedHours, 0);
    assert.equal(r.travelWatchDurationChanged, false);
  },
  "RA-G01": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const r = allowed(beginGroupRitual(state, ritual, ritualParticipants(), ritualAssign()));
    assert.equal(r.mode, "group");
    assert.equal(r.participantsUsed, 2);
    assert.equal(state.ritualInstances[ritual.id].roleAssignments.length, 2);
  },
  "RA-G02": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const actors = [{ id: "npc-lead", willing: true, qualifications: [] }];
    const r = blocked(beginGroupRitual(state, ritual, actors, { lead: "npc-lead", anchor: "npc-lead" }));
    assert.ok(["participant-unqualified", "participant-multiplication", "mandatory-role-unfilled"].includes(r.code));
  },
  "RA-G03": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const actors = ritualParticipants([{ id: "npc-anchor", willing: false, qualifications: ["ward-anchor"] }]);
    const r = blocked(beginGroupRitual(state, ritual, actors, ritualAssign()));
    assert.equal(r.code, "participant-unwilling");
  },
  "RA-G04": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const pc = { id: "pc", willing: true, qualifications: ["spell-lead", "ward-anchor"] };
    const r = blocked(beginGroupRitual(state, ritual, [pc], { lead: "pc", anchor: "pc" }));
    assert.equal(r.code, "participant-multiplication");
  },
  "RA-G05": () => {
    const ritual = createMultiParticipantRitual({ multiParticipantRoles: [] }); const state = createRitualState();
    const r = blocked(beginGroupRitual(state, ritual, ritualParticipants(), ritualAssign()));
    assert.equal(r.code, "group-mode-unavailable");
  },
  "RA-G06": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const before = JSON.stringify({ durationHours: ritual.durationHours, strain: ritual.strain, components: ritual.components, materialCosts: ritual.materialCosts, targetSuccesses: ritual.targetSuccesses, difficulty: ritual.difficulty, effect: ritual.effect });
    const r = allowed(beginGroupRitual(state, ritual, ritualParticipants(), ritualAssign()));
    const after = JSON.stringify({ durationHours: ritual.durationHours, strain: ritual.strain, components: ritual.components, materialCosts: ritual.materialCosts, targetSuccesses: ritual.targetSuccesses, difficulty: ritual.difficulty, effect: ritual.effect });
    assert.equal(before, after);
    assert.equal(r.mechanicsModified, false);
  },
  "RA-G07": () => {
    const ritual = createMultiParticipantRitual(); const state = createRitualState();
    const actors = ritualParticipants([{ id: "npc-anchor", willing: true, qualifications: [] }]);
    const r = blocked(beginGroupRitual(state, ritual, actors, ritualAssign()));
    assert.equal(r.code, "participant-unqualified");
  },
  "RA-S01": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    const r = allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    assert.equal(r.protectedStageId, "stage-1");
    assert.equal(state.ritualInstances[ritual.id].protectedStageId, "stage-1");
  },
  "RA-S02": () => {
    const ritual = createEligibleSoloRitual({ singleCasterEligible: false }); const state = createRitualState();
    const r = blocked(beginSoloRitual(state, ritual));
    assert.equal(r.code, "solo-ritual-ineligible");
  },
  "RA-S03": () => {
    const ritual = createEligibleSoloRitual({ stages: [] }); const state = createRitualState();
    const r = blocked(beginSoloRitual(state, ritual));
    assert.equal(r.code, "solo-ritual-ineligible");
  },
  "RA-S04": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    const r = blocked(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    assert.equal(r.code, "stage-not-completed");
  },
  "RA-S05": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    const r = allowed(endRitualInstance(state, ritual.id));
    assert.equal(r.protectionBenefitRealized, false);
    assert.equal(r.progressRefunded, false);
    assert.equal(r.costsRefunded, false);
  },
  "RA-S06": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    allowed(beginNextRitualStage(state, ritual.id));
    recordStage(state, ritual.id, "stage-2");
    const r = blocked(protectRitualCheckpoint(state, ritual, { stageId: "stage-2", afterStageBeforeNext: true }));
    assert.equal(r.code, "checkpoint-already-protected");
  },
  "RA-S07": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    allowed(beginNextRitualStage(state, ritual.id));
    recordStage(state, ritual.id, "stage-2");
    const r = allowed(applyRitualInterruption(state, ritual, { tag: "disturbance" }));
    assert.equal(r.checkpointConsumed, true);
    assert.equal(r.protectedStageRetained, true);
    assert.deepEqual(state.ritualInstances[ritual.id].stageProgress, ["stage-1"]);
    assert.equal(r.otherInterruptionEffectsDelegated, true);
  },
  "RA-S08": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    const r = allowed(applyRitualInterruption(state, ritual, { tag: "disturbance" }));
    assert.equal(r.triggered, false);
    assert.deepEqual(state.ritualInstances[ritual.id].stageProgress, []);
  },
  "RA-S09": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    const r = allowed(applyRitualInterruption(state, ritual, { tag: "unlisted-earthquake" }));
    assert.equal(r.triggered, false);
    assert.equal(r.checkpointConsumed, false);
    assert.equal(state.ritualInstances[ritual.id].protectedStageId, "stage-1");
  },
  "GATE-FC01": () => {
    const d = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: 1 });
    assert.equal(d.costAP, 10);
    assert.ok(d.prerequisites.includes("Defense Rank 5+ OR Melee Weapons Rank 5+"));
    assert.ok(d.prerequisites.includes("Presence Rank 4+"));
    assert.match(d.operationalRequirement, /willing, capable ally/);
  },
  "GATE-FC02": () => {
    const d = buildBattlefieldMaestroDisclosure();
    assert.equal(d.costAP, 14);
    assert.ok(d.prerequisites.includes("Formation Commander"));
    assert.ok(d.prerequisites.includes("one combat Skill Rank 6"));
    assert.ok(d.prerequisites.includes("major campaign milestone"));
    assert.equal(d.upperTierPairCostAP, 24);
  },
  "GATE-FC03": () => {
    const d = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: 0, potentialNpcCombatAllies: [] });
    assert.equal(d.availability, "HIGH DORMANT-RISK");
    assert.match(d.warning, /may remain unused/);
  },
  "GATE-FC04": () => {
    const d = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: 0, potentialNpcCombatAllies: [{ id: "npc-1", willingness: "unknown", capability: "unknown" }] });
    assert.equal(d.availability, "CONDITIONAL / UNCONFIRMED SUPPORT");
    assert.match(d.warning, /not assured/);
  },
  "GATE-RA01": () => {
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: false });
    assert.equal(d.costAP, 10);
    assert.ok(d.prerequisites.includes("Counterweave"));
    assert.ok(d.prerequisites.includes("Spellcasting Rank 5+"));
    assert.ok(d.prerequisites.includes("Resolve OR Presence Rank 4+"));
  },
  "GATE-RA02": () => {
    const ritual = createEligibleSoloRitual();
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: true, rituals: [ritual], npcRitualistScanComplete: true, npcRitualists: [] });
    assert.equal(d.eligibleSoloRitualCount, 1);
    assert.equal(d.soloAvailability, "SOLO MODE AVAILABLE");
  },
  "GATE-RA03": () => {
    const groupRitual = createMultiParticipantRitual();
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: true, rituals: [groupRitual], npcRitualistScanComplete: true, npcRitualists: [{ id: "n", willing: true, qualified: true }] });
    assert.equal(d.eligibleSoloRitualCount, 0);
    assert.equal(d.soloAvailability, "LOW/NO CURRENT AVAILABILITY");
    assert.equal(d.groupAvailability, "GROUP SUPPORT PRESENT");
  },
  "GATE-RA04": () => {
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: true, rituals: [], npcRitualistScanComplete: true, npcRitualists: [] });
    assert.equal(d.operationalAvailability, "VERY LOW OPERATIONAL AVAILABILITY");
  },
  "GATE-RA05": () => {
    const d = buildArcaneArchitectDisclosure({ ritualCatalogueScanned: false });
    assert.equal(d.costAP, 14);
    assert.ok(d.prerequisites.includes("Ritual Authority"));
    assert.ok(d.prerequisites.includes("Spellcasting Rank 6"));
    assert.ok(d.prerequisites.includes("major campaign milestone"));
    assert.equal(d.upperTierPairCostAP, 24);
  },
  "GATE-RA06": () => {
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: false });
    assert.equal(d.catalogueStatus, "UNCONFIRMED");
    assert.equal(d.eligibleSoloRitualCount, null);
    assert.equal(d.multiParticipantRitualCount, null);
    assert.equal(d.qualifiedNpcRitualistCount, null);
  },
  "CA-G07": () => {
    const state = groupEncounter();
    const r = allowed(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally-1", checkOutcome: "failure" }));
    assert.equal(r.actionSucceeded, false);
    assert.equal(r.allyActionSpent, true);
    assert.ok(state.useLedger.encounter[state.encounterId]);
  },
  "EL-S10": () => {
    const state = soloDesignatedTravel();
    allowed(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    const second = blocked(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
    assert.equal(second.code, "travel-leg-use-spent");
    assert.equal(state.useLedger.travelLeg[state.travelLegId].expeditionLogistics.unitId, "unit-1");
  },
  "RA-G08": () => {
    const ritual = createMultiParticipantRitual({ singleCasterEligible: true, qualifyingInterruptionTags: ["disturbance"], stageLossByTag: { disturbance: ["prepare"] } });
    const state = createRitualState();
    allowed(beginGroupRitual(state, ritual, ritualParticipants(), ritualAssign()));
    const r = blocked(beginSoloRitual(state, ritual));
    assert.equal(r.code, "ritual-mode-locked");
    assert.equal(state.ritualInstances[ritual.id].mode, "group");
  },
  "RA-S10": () => {
    const ritual = createEligibleSoloRitual(); const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    const r = allowed(applyRitualInterruption(state, ritual, { tag: "unlisted" }));
    assert.equal(r.triggered, false);
    assert.equal(state.ritualInstances[ritual.id].protectedStageId, "stage-1");
    assert.equal(state.ritualInstances[ritual.id].protectionConsumed, false);
  },
  "RA-S11": () => {
    const ritual = createEligibleSoloRitual({ stageLossByTag: { disturbance: ["stage-2"] } });
    const state = soloRitualState(ritual);
    recordStage(state, ritual.id, "stage-1");
    allowed(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
    allowed(beginNextRitualStage(state, ritual.id));
    recordStage(state, ritual.id, "stage-2");
    const r = allowed(applyRitualInterruption(state, ritual, { tag: "disturbance" }));
    assert.equal(r.triggered, false);
    assert.equal(r.checkpointConsumed, false);
    assert.equal(state.ritualInstances[ritual.id].protectedStageId, "stage-1");
    assert.deepEqual(state.ritualInstances[ritual.id].stageProgress, ["stage-1"]);
  },
  "GATE-FC05": () => {
    const fc = buildFormationCommanderDisclosure({});
    const d = fc.capstone;
    assert.equal(d.pairCostAP, 24);
    assert.equal(d.canonicalRouteAP, 93);
    assert.notEqual(d.canonicalRouteAP, d.pairCostAP);
  },
  "GATE-RA07": () => {
    const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: false });
    assert.equal(d.capstone.pairCostAP, 24);
    assert.equal(d.capstone.canonicalRouteAP, 92);
    assert.notEqual(d.capstone.canonicalRouteAP, d.capstone.pairCostAP);
  },
  "BASE-01": () => {
    const r = validatePreservedSystemContracts();
    assert.equal(r.valid, true, JSON.stringify(r));
    assert.deepEqual([AP_PRICES.tierI, AP_PRICES.tierII, AP_PRICES.tierIII, AP_PRICES.tierIV, AP_PRICES.tierV], [2, 4, 7, 10, 14]);
    assert.equal(PRESERVATION_MANIFEST.poolSoftMaximum, 12);
    assert.equal(PRESERVATION_MANIFEST.diceFaces.d20.surge[0], 20);
    assert.deepEqual(PRESERVATION_MANIFEST.actionSlots, ["mainAction", "move", "quickInteraction", "reactionWindow"]);
  },
};

export function runFixtureCase(fixture) {
  const runner = caseRunners[fixture.test_id];
  assert.equal(typeof runner, "function", `No executable scenario mapped for ${fixture.test_id}`);
  assert.equal(typeof fixture.expected_result, "string");
  assert.ok(fixture.expected_result.trim().length > 0, `Fixture expected_result missing for ${fixture.test_id}`);
  runner();
  return {
    test_id: fixture.test_id,
    subsystem: fixture.subsystem,
    mode: fixture.mode,
    result: "PASS",
    runner: "executable-state-transition",
    originalStage20Status: fixture.status,
  };
}

export function runAllFixtures() {
  const seen = new Set();
  const results = [];
  for (const fixture of fixtures) {
    assert.ok(!seen.has(fixture.test_id), `Duplicate fixture ID ${fixture.test_id}`);
    seen.add(fixture.test_id);
    results.push(runFixtureCase(fixture));
  }
  assert.equal(results.length, 64, `Expected 64 cases, found ${results.length}`);
  assert.equal(Object.keys(caseRunners).length, 64, `Runner count mismatch: ${Object.keys(caseRunners).length}`);
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const results = runAllFixtures();
  const outDir = path.join(here, "../reports");
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    suite: "Stage 21 Executable Ability Rules Regression v0.1",
    sourceSuite: fixtureDocument.suite,
    executionType: "node-executable-state-transition-tests",
    executedAt: new Date().toISOString(),
    total: results.length,
    passed: results.length,
    failed: 0,
    apPrices: AP_PRICES,
    cases: results,
  };
  fs.writeFileSync(path.join(outDir, "STAGE21_EXECUTION_RESULTS.json"), JSON.stringify(report, null, 2) + "\n");
  const csv = ["test_id,subsystem,mode,result,runner,original_stage20_status", ...results.map(r => [r.test_id,r.subsystem,r.mode,r.result,r.runner,r.originalStage20Status].map(v => `"${String(v).replaceAll('"','""')}"`).join(","))].join("\n") + "\n";
  fs.writeFileSync(path.join(outDir, "STAGE21_EXECUTION_RESULTS.csv"), csv);
  console.log(`Stage 21 executable regression: ${results.length}/${results.length} PASS`);
  for (const r of results) console.log(`${r.test_id} PASS`);
}
