import test from "node:test";
import assert from "node:assert/strict";
import {
  AP_PRICES, activateCoordinatedAssault, reallocateGroupSupply,
  designateSoloContingency, executeSoloContingency,
  createEncounterState, createTravelState, createEligibleSoloRitual,
  activateFormationCommander, activateBattlefieldMaestro, resolveGroupRitualContribution,
  createRitualState, beginSoloRitual, beginGroupRitual, recordCompletedRitualStage, beginNextRitualStage,
  protectRitualCheckpoint, applyRitualInterruption,
  buildFormationCommanderDisclosure, buildBattlefieldMaestroDisclosure,
  buildRitualAuthorityDisclosure, buildArcaneArchitectDisclosure,
  recordPurchaseDisclosureShown, previewAbilityPurchase, commitAbilityPurchase,
  createMultiParticipantRitual,
} from "../src/ability-engine.mjs";

const ok = x => { assert.equal(x.allowed, true, `${x.code}: ${x.message}`); return x; };
const blocked = x => { assert.equal(x.allowed, false, `${x.code}: ${x.message}`); return x; };

test("encounter use is shared by solo and group modes in the same encounter", () => {
  const state = createEncounterState({ actors: [{ id: "ally", willing: true, capable: true, canActBeforeOpeningExpires: true, actionAvailable: true }] });
  ok(activateCoordinatedAssault(state, { mode: "solo", encounterId: state.encounterId, round: 1, feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } }));
  const result = blocked(activateCoordinatedAssault(state, { mode: "group", encounterId: state.encounterId, round: 1, allyId: "ally" }));
  assert.equal(result.code, "encounter-use-spent");
  assert.equal(state.actors[0].normalActionSpent, undefined);
});

test("travel-leg use is shared by group and solo logistics modes", () => {
  const state = createTravelState({
    travelLegStarted: false,
    actors: [{ id: "donor", willing: true }, { id: "recipient", willing: true }],
    supplyUnits: [{ id: "u", ownerId: "pc", currentUse: "cook", compatibleUses: ["cook", "water"], accessible: true, status: "available" }],
  });
  ok(designateSoloContingency(state, { unitId: "u", originalUse: "cook", fallbackUse: "water" }));
  state.travelLegStarted = true;
  ok(executeSoloContingency(state, { needForeseeable: true, atTravelWatchTransition: true }));
  const result = blocked(reallocateGroupSupply(state, { donorId: "donor", recipientId: "recipient", unitId: "u", newUse: "water", needForeseeable: true }));
  assert.equal(result.code, "travel-leg-use-spent");
});

test("Ritual Continuity requires complete metadata, not just a single-caster flag", () => {
  const state = createRitualState();
  const ritual = createEligibleSoloRitual({ stageLossByTag: {} });
  const result = blocked(beginSoloRitual(state, ritual));
  assert.equal(result.code, "solo-ritual-ineligible");
});

test("a checkpoint is consumed only by a qualifying interruption that would erase it", () => {
  const state = createRitualState();
  const ritual = createEligibleSoloRitual({ stageLossByTag: { disturbance: ["stage-2"] } });
  ok(beginSoloRitual(state, ritual));
  ok(recordCompletedRitualStage(state, ritual.id, "stage-1"));
  ok(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
  ok(beginNextRitualStage(state, ritual.id));
  ok(recordCompletedRitualStage(state, ritual.id, "stage-2"));
  const r = ok(applyRitualInterruption(state, ritual, { tag: "disturbance" }));
  assert.equal(r.checkpointConsumed, false);
  assert.equal(state.ritualInstances[ritual.id].protectedStageId, "stage-1");
});

test("Formation Commander purchase requires a matching disclosure, all ranks, prerequisite, and AP", () => {
  const character = {
    ap: 10, ownedAbilities: ["coordinatedAssault"],
    ranks: { skills: { Defense: 5 }, attributes: { Presence: 4 } },
  };
  blocked(commitAbilityPurchase(character, "formationCommander"));
  const disclosure = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: 1 });
  ok(recordPurchaseDisclosureShown(character, "formationCommander", disclosure));
  const preview = previewAbilityPurchase(character, "formationCommander");
  assert.equal(preview.eligible, true);
  const purchased = ok(commitAbilityPurchase(character, "formationCommander"));
  assert.equal(purchased.costAP, AP_PRICES.tierIV);
  assert.equal(character.ap, 0);
});

test("Battlefield Maestro cannot bypass the Formation Commander gate", () => {
  const character = {
    ap: 14, ownedAbilities: ["coordinatedAssault"], majorCampaignMilestone: true,
    ranks: { skills: { MeleeWeapons: 6 }, attributes: { Might: 5 } },
  };
  const disclosure = buildBattlefieldMaestroDisclosure();
  ok(recordPurchaseDisclosureShown(character, "battlefieldMaestro", disclosure));
  const result = blocked(commitAbilityPurchase(character, "battlefieldMaestro"));
  assert.ok(result.missing.includes("Formation Commander"));
  assert.equal(character.ap, 14);
});

test("Arcane Architect purchase is blocked without Ritual Authority and milestone/rank gates", () => {
  const character = {
    ap: 14, ownedAbilities: ["counterweave"], majorCampaignMilestone: true,
    ranks: { skills: { Spellcasting: 6 }, attributes: { Intellect: 5 } },
  };
  const disclosure = buildArcaneArchitectDisclosure({ ritualCatalogueScanned: true, rituals: [], npcRitualistScanComplete: true, npcRitualists: [] });
  ok(recordPurchaseDisclosureShown(character, "arcaneArchitect", disclosure));
  const result = blocked(commitAbilityPurchase(character, "arcaneArchitect"));
  assert.ok(result.missing.includes("Ritual Authority"));
  assert.equal(character.ap, 14);
});

test("Ritual Authority disclosure and purchase preserves its 10 AP cost", () => {
  const character = {
    ap: 10, ownedAbilities: ["counterweave"],
    ranks: { skills: { Spellcasting: 5 }, attributes: { Resolve: 4 } },
  };
  const disclosure = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: true, rituals: [], npcRitualistScanComplete: true, npcRitualists: [] });
  ok(recordPurchaseDisclosureShown(character, "ritualAuthority", disclosure));
  const purchased = ok(commitAbilityPurchase(character, "ritualAuthority"));
  assert.equal(purchased.costAP, 10);
  assert.equal(character.ap, 0);
});

test("disclosure for another ability cannot authorize the current purchase", () => {
  const character = { ap: 10, ownedAbilities: ["coordinatedAssault"], ranks: { skills: { Defense: 5 }, attributes: { Presence: 4 } } };
  const wrong = buildBattlefieldMaestroDisclosure();
  const result = blocked(recordPurchaseDisclosureShown(character, "formationCommander", wrong));
  assert.equal(result.code, "disclosure-mismatch");
  assert.equal(character.purchaseDisclosuresShown, undefined);
});


test("solo supply contingency can only be designated once before departure", () => {
  const state = createTravelState({ travelLegStarted: false, supplyUnits: [{ id: "u", ownerId: "pc", currentUse: "cook", compatibleUses: ["cook", "water"], accessible: true, status: "available" }] });
  ok(designateSoloContingency(state, { unitId: "u", originalUse: "cook", fallbackUse: "water" }));
  const second = blocked(designateSoloContingency(state, { unitId: "u", originalUse: "cook", fallbackUse: "water" }));
  assert.equal(second.code, "contingency-already-designated");
});

test("ritual stage engine enforces written order and checkpoint timing", () => {
  const ritual = createEligibleSoloRitual();
  const state = createRitualState();
  ok(beginSoloRitual(state, ritual));
  const outOfOrder = blocked(recordCompletedRitualStage(state, ritual.id, "stage-2"));
  assert.equal(outOfOrder.code, "ritual-stage-out-of-order");
  ok(recordCompletedRitualStage(state, ritual.id, "stage-1"));
  ok(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
  ok(beginNextRitualStage(state, ritual.id));
  const late = blocked(protectRitualCheckpoint(state, ritual, { stageId: "stage-1", afterStageBeforeNext: true }));
  assert.ok(["checkpoint-window-closed", "checkpoint-already-protected"].includes(late.code));
});

test("group ritual role records include contribution, stage order, and handoff metadata", () => {
  const ritual = createMultiParticipantRitual();
  const state = createRitualState();
  const actors = [
    { id: "lead", willing: true, qualifications: ["spell-lead"] },
    { id: "anchor", willing: true, qualifications: ["ward-anchor"] },
  ];
  const r = ok(beginGroupRitual(state, ritual, actors, { lead: "lead", anchor: "anchor" }));
  assert.equal(r.roleAssignments[0].requiredContribution, "stabilize the pattern");
  assert.deepEqual(r.roleAssignments[0].stageOrder, ["prepare"]);
  assert.equal(r.roleAssignments[0].handoffTiming, "before bind");
  assert.equal(r.handoffConditions.length, 1);
});

test("one-role ritual is not misclassified as a multi-participant ritual", () => {
  const ritual = createMultiParticipantRitual({ multiParticipantRoles: [{ id: "lead", mandatory: true, qualification: "spell-lead", requiredContribution: "lead", stageOrder: ["prepare"] }] });
  const state = createRitualState();
  const r = blocked(beginGroupRitual(state, ritual, [{ id: "lead", willing: true, qualifications: ["spell-lead"] }], { lead: "lead" }));
  assert.equal(r.code, "group-mode-unavailable");
});

test("unscanned ritual catalogue never promises group or solo availability", () => {
  const d = buildRitualAuthorityDisclosure({ ritualCatalogueScanned: false });
  assert.equal(d.catalogueStatus, "UNCONFIRMED");
  assert.equal(d.soloAvailability, "UNCONFIRMED");
  assert.equal(d.groupAvailability, "UNCONFIRMED");
  assert.equal(d.operationalAvailability, "UNCONFIRMED");
});


test("Formation Commander requires purchased ability and willing capable allies, without spending their actions", () => {
  const state = createEncounterState({
    ownedAbilities: ["formationCommander"],
    actors: [
      { id: "a", willing: true, capable: true, actionAvailable: true },
      { id: "b", willing: true, capable: true, actionAvailable: true },
    ],
  });
  const r = ok(activateFormationCommander(state, { encounterId: state.encounterId, allyIds: ["a", "b"], order: "hold the east passage", sharedObjectiveId: "secure-gate" }));
  assert.equal(r.allyActionsCreated, 0);
  assert.equal(r.allyActionsSpent, 0);
  assert.equal(state.actors[0].actionAvailable, true);
  const second = blocked(activateFormationCommander(state, { encounterId: state.encounterId, allyIds: ["a"], order: "advance", sharedObjectiveId: "secure-gate" }));
  assert.equal(second.code, "encounter-use-spent");
});

test("Formation Commander cannot compel unwilling allies or act without any ally", () => {
  const state = createEncounterState({ ownedAbilities: ["formationCommander"], actors: [{ id: "a", willing: false, capable: true }] });
  const r = blocked(activateFormationCommander(state, { encounterId: state.encounterId, allyIds: ["a"], order: "hold", sharedObjectiveId: "goal" }));
  assert.equal(r.code, "ally-unwilling");
  assert.equal(state.useLedger.encounter[state.encounterId]?.formationCommander, undefined);
});

test("Battlefield Maestro solo contingency requires its purchased prerequisite and pre-recorded plan", () => {
  const state = { sessionId: "session-1", ownedAbilities: ["formationCommander", "battlefieldMaestro"], useLedger: { encounter: {}, travelLeg: {}, ritual: {}, session: {} } };
  const plan = {
    definedObjective: true, objectiveId: "reach-the-vault", establishedSequence: ["cross courtyard", "open vault"],
    preparedByPc: true, preparedBeforeObstacle: true,
    anticipatedObstacleIds: ["locked-corridor"],
    contingencies: { "locked-corridor": { description: "use the documented maintenance passage" } },
  };
  const r = ok(activateBattlefieldMaestro(state, { sessionId: "session-1", mode: "solo", plan, obstacleId: "locked-corridor", obstacleOccurred: true }));
  assert.equal(r.objectiveSequencePreserved, true);
  assert.equal(r.obstacleRemains, true);
  assert.equal(r.obstacleResolvedAutomatically, false);
  const second = blocked(activateBattlefieldMaestro(state, { sessionId: "session-1", mode: "solo", plan, obstacleId: "locked-corridor", obstacleOccurred: true }));
  assert.equal(second.code, "session-use-spent");
});

test("Battlefield Maestro group mode needs willing allies following the PC-assisted plan", () => {
  const state = {
    sessionId: "session-group", ownedAbilities: ["formationCommander", "battlefieldMaestro"],
    actors: [{ id: "ally", willing: true, followingPlan: true }],
    useLedger: { encounter: {}, travelLeg: {}, ritual: {}, session: {} },
  };
  const plan = {
    definedObjective: true, objectiveId: "escort", establishedSequence: ["reach bridge", "cross bridge"],
    pcHelpedPrepare: true, preparedBeforeObstacle: true,
    anticipatedObstacleIds: ["fallen-tree"],
    contingencies: { "fallen-tree": { description: "reroute the formation along the marked bank" } },
  };
  const r = ok(activateBattlefieldMaestro(state, { sessionId: "session-group", mode: "group", allyIds: ["ally"], plan, obstacleId: "fallen-tree", obstacleOccurred: true }));
  assert.deepEqual(r.alliesFollowing, ["ally"]);
  assert.equal(r.actionsCostsTimeRisksUnchanged, true);
});

test("Battlefield Maestro cannot invent a contingency after the obstacle is revealed", () => {
  const state = { sessionId: "session-late", ownedAbilities: ["formationCommander", "battlefieldMaestro"], useLedger: { encounter: {}, travelLeg: {}, ritual: {}, session: {} } };
  const plan = { definedObjective: true, objectiveId: "objective", establishedSequence: ["one", "two"], preparedByPc: true, preparedBeforeObstacle: false, anticipatedObstacleIds: ["surprise"], contingencies: { surprise: { description: "improvise" } } };
  const r = blocked(activateBattlefieldMaestro(state, { sessionId: "session-late", mode: "solo", plan, obstacleId: "surprise", obstacleOccurred: true }));
  assert.equal(r.code, "obstacle-not-preidentified");
});

test("group ritual contribution enforces stage order and role handoff before advancing", () => {
  const ritual = createMultiParticipantRitual({
    multiParticipantRoles: [
      { id: "lead", mandatory: true, qualification: "spell-lead", requiredContribution: "stabilize", stageOrder: ["prepare"] },
      { id: "anchor", mandatory: true, qualification: "ward-anchor", requiredContribution: "anchor", stageOrder: ["prepare"], handoffAfterRoles: ["lead"] },
    ],
  });
  const state = createRitualState();
  const actors = [
    { id: "lead-actor", willing: true, qualifications: ["spell-lead"] },
    { id: "anchor-actor", willing: true, qualifications: ["ward-anchor"] },
  ];
  ok(beginGroupRitual(state, ritual, actors, { lead: "lead-actor", anchor: "anchor-actor" }));
  const premature = blocked(resolveGroupRitualContribution(state, ritual, { roleId: "anchor", actorId: "anchor-actor", stageId: "prepare", checkSucceeded: true }));
  assert.equal(premature.code, "handoff-not-satisfied");
  const lead = ok(resolveGroupRitualContribution(state, ritual, { roleId: "lead", actorId: "lead-actor", stageId: "prepare", checkSucceeded: true }));
  assert.equal(lead.stageAdvanced, false);
  const anchor = ok(resolveGroupRitualContribution(state, ritual, { roleId: "anchor", actorId: "anchor-actor", stageId: "prepare", checkSucceeded: true }));
  assert.equal(anchor.stageAdvanced, true);
  assert.deepEqual(state.ritualInstances[ritual.id].stageProgress, ["prepare"]);
});

test("failed group ritual contribution does not advance a stage", () => {
  const ritual = createMultiParticipantRitual();
  const state = createRitualState();
  const actors = [
    { id: "lead-actor", willing: true, qualifications: ["spell-lead"] },
    { id: "anchor-actor", willing: true, qualifications: ["ward-anchor"] },
  ];
  ok(beginGroupRitual(state, ritual, actors, { lead: "lead-actor", anchor: "anchor-actor" }));
  const r = ok(resolveGroupRitualContribution(state, ritual, { roleId: "lead", actorId: "lead-actor", stageId: "prepare", checkSucceeded: false }));
  assert.equal(r.checkSucceeded, false);
  assert.equal(r.stageAdvanced, false);
  assert.deepEqual(state.ritualInstances[ritual.id].stageProgress, []);
});
