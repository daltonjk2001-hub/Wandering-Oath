/**
 * Stage 21 executable ability rules engine.
 * Scope: Stage 20 ability state/eligibility rules only. This is a dependency-free
 * reference module intended for integration into the larger game engine.
 */

export const AP_PRICES = Object.freeze({
  tierI: 2,
  tierII: 4,
  tierIII: 7,
  tierIV: 10,
  tierV: 14,
});

export const PRESERVATION_MANIFEST = deepFreeze({
  actionSlots: ["mainAction", "move", "quickInteraction", "reactionWindow"],
  poolSoftMaximum: 12,
  targetSuccesses: {
    easy: 1,
    moderate: 2,
    difficult: 3,
    veryDifficult: 4,
    extreme: 5,
    legendaryMinimum: 6,
  },
  diceFaces: {
    d4: { failure: [1, 2, 3], success: [4], surge: [] },
    d6: { failure: [1, 2, 3, 4], success: [5], surge: [6] },
    d8: { failure: [1, 2, 3, 4, 5], success: [6, 7], surge: [8] },
    d10: { failure: [1, 2, 3, 4, 5, 6], success: [7, 8, 9], surge: [10] },
    d12: { failure: [1, 2, 3, 4, 5, 6, 7], success: [8, 9, 10, 11], surge: [12] },
    d20: { failure: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], success: [13, 14, 15, 16, 17, 18, 19], surge: [20] },
  },
  spellStrainCapacity: "3 + Resolve Rank",
  unchangedSubsystems: ["dice pool and die faces", "target numbers", "combat action economy", "spell costs and Strain", "crafting work points", "injury and recovery", "AP prices"],
});

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

const ok = (code, message, extra = {}) => ({ allowed: true, code, message, ...extra });
const no = (code, message, extra = {}) => ({ allowed: false, code, message, ...extra });

function ensureLedger(state) {
  state.useLedger ??= { encounter: {}, travelLeg: {}, ritual: {} };
  state.useLedger.encounter ??= {};
  state.useLedger.travelLeg ??= {};
  state.useLedger.ritual ??= {};
  state.useLedger.session ??= {};
  return state.useLedger;
}

function encounterAlreadyUsed(state, encounterId) {
  return Boolean(ensureLedger(state).encounter[encounterId]?.coordinatedAssault);
}

function spendEncounterUse(state, encounterId, mode) {
  const ledger = ensureLedger(state);
  ledger.encounter[encounterId] ??= {};
  ledger.encounter[encounterId].coordinatedAssault = { mode, activated: true };
}

function isOpeningLive(opening, round) {
  return Boolean(
    opening &&
    opening.active === true &&
    opening.createdByResolvedPcAction === true &&
    opening.createdRound === round &&
    Number.isInteger(opening.expiresAtRound) &&
    Number.isInteger(round) &&
    round <= opening.expiresAtRound
  );
}

const SOLO_ENVIRONMENTAL_KINDS = new Set(["lever", "barrier", "obstruction", "line_of_sight", "other_environmental"]);

/** Activate Coordinated Assault in exactly one selected mode. */
export function activateCoordinatedAssault(state, request) {
  const { mode, encounterId, round } = request;
  if (!encounterId || !Number.isInteger(round)) return no("invalid-encounter-context", "Encounter ID and integer round are required.");
  if (!isOpeningLive(state.opening, round)) return no("opening-not-live", "A resolved PC-created opening must still be live in this round.");
  if (encounterAlreadyUsed(state, encounterId)) return no("encounter-use-spent", "Coordinated Assault has already been activated in this encounter.");

  if (mode === "group") {
    const ally = (state.actors ?? []).find(actor => actor.id === request.allyId);
    if (!ally) return no("no-eligible-ally", "No designated ally is present; NPCs are never created by this ability.");
    if (ally.willing !== true) return no("ally-unwilling", "The ally has not consented.");
    if (ally.capable !== true) return no("ally-incapable", "The ally cannot perform the relevant action.");
    if (ally.canActBeforeOpeningExpires !== true || ally.actionAvailable === false) {
      return no("ally-cannot-act-in-window", "The ally cannot take a relevant normal action before the opening expires.");
    }
    spendEncounterUse(state, encounterId, "group");
    ally.actionAvailable = false;
    ally.normalActionSpent = true;
    const actionSucceeded = request.checkOutcome !== "failure";
    return ok("group-ally-action-committed", "The willing ally uses their own normal relevant action.", {
      mode: "group", allyId: ally.id, allyActionSpent: true, actionSucceeded,
      extraActionCreated: false, bonusDice: 0, automaticSuccess: false,
    });
  }

  if (mode === "solo") {
    if (state.quickInteractionAvailable !== true) return no("quick-interaction-unavailable", "The existing Quick Interaction slot is already spent.");
    const feature = request.feature;
    if (!feature || feature.exists !== true || feature.reachable !== true) {
      return no("no-valid-feature", "The environmental feature must already exist and be reachable.");
    }
    if (!SOLO_ENVIRONMENTAL_KINDS.has(feature.kind) || feature.nonDamaging !== true || feature.ordinarilyMainAction !== true || feature.harmful === true) {
      return no("effect-out-of-scope", "Solo follow-through must be a linked, non-damaging environmental interaction that normally costs a Main Action.");
    }
    spendEncounterUse(state, encounterId, "solo");
    state.quickInteractionAvailable = false;
    const actionSucceeded = request.checkOutcome !== "failure";
    return ok("tempo-follow-through-committed", "The existing Quick Interaction slot is used for one linked environmental interaction.", {
      mode: "solo", quickInteractionSpent: true,
      mainActionSpentBefore: Boolean(state.mainActionSpent),
      mainActionRefunded: false, extraQuickInteractionCreated: false,
      checkRequired: Boolean(feature.requiresCheck), actionSucceeded,
      abilityUseSpent: true, bonusDice: 0, harm: 0,
    });
  }
  return no("invalid-mode", "Mode must be either group or solo.");
}

/** Formation Commander coordinates allies; it does not spend or create their actions. */
export function activateFormationCommander(state, request) {
  const encounterId = request.encounterId ?? state.encounterId;
  if (!encounterId) return no("missing-encounter", "Formation Commander requires an encounter ID.");
  if (!(state.ownedAbilities ?? []).includes("formationCommander")) return no("ability-not-owned", "Formation Commander must be purchased before activation.");
  const ledger = ensureLedger(state);
  ledger.encounter[encounterId] ??= {};
  if (ledger.encounter[encounterId].formationCommander) return no("encounter-use-spent", "Formation Commander has already been used in this encounter.");
  if (typeof request.order !== "string" || !request.order.trim() || !request.sharedObjectiveId) {
    return no("order-or-objective-missing", "Record one simple order and its shared objective.");
  }
  const ids = request.allyIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length) {
    return no("invalid-ally-count", "Formation Commander can coordinate one to three distinct allies.");
  }
  const actors = state.actors ?? [];
  const selected = [];
  for (const id of ids) {
    const actor = actors.find(item => item.id === id);
    if (!actor) return no("ally-not-present", `Ally ${id} is not present.`);
    if (actor.willing !== true) return no("ally-unwilling", `Ally ${id} has not agreed to the order.`);
    if (actor.capable !== true || actor.canParticipate === false) return no("ally-incapable", `Ally ${id} cannot participate in the shared objective.`);
    selected.push(actor);
  }
  ledger.encounter[encounterId].formationCommander = { order: request.order, objectiveId: request.sharedObjectiveId, allyIds: [...ids], activated: true };
  state.formationOrders ??= [];
  state.formationOrders.push({ encounterId, order: request.order, sharedObjectiveId: request.sharedObjectiveId, allyIds: [...ids] });
  return ok("formation-order-recorded", "The prepared simple order is recorded for willing, capable allies; each ally retains their own decisions and normal action.", {
    allyIds: [...ids], allyActionsCreated: 0, allyActionsSpent: 0,
    pcActionsCreated: 0, bonusDice: 0, automaticSuccess: false,
  });
}

/** Battlefield Maestro records one preplanned contingency; it does not resolve the obstacle. */
export function activateBattlefieldMaestro(state, request) {
  const sessionId = request.sessionId ?? state.sessionId;
  if (!sessionId) return no("missing-session", "Battlefield Maestro requires a session ID.");
  const owned = new Set(state.ownedAbilities ?? []);
  if (!owned.has("formationCommander")) return no("formation-commander-prerequisite-missing", "Battlefield Maestro cannot bypass its Formation Commander prerequisite.");
  if (!owned.has("battlefieldMaestro")) return no("ability-not-owned", "Battlefield Maestro must be purchased before activation.");
  const ledger = ensureLedger(state);
  ledger.session[sessionId] ??= {};
  if (ledger.session[sessionId].battlefieldMaestro) return no("session-use-spent", "Battlefield Maestro has already been used in this session.");
  if (!new Set(["group", "solo"]).has(request.mode)) return no("invalid-mode", "Mode must be group or solo.");
  const plan = request.plan;
  if (!plan || plan.definedObjective !== true || !plan.objectiveId || !Array.isArray(plan.establishedSequence) || plan.establishedSequence.length === 0) {
    return no("plan-not-defined", "A prepared plan with a defined objective and established sequence is required.");
  }
  if (plan.preparedBeforeObstacle !== true || !Array.isArray(plan.anticipatedObstacleIds) || !plan.anticipatedObstacleIds.includes(request.obstacleId)) {
    return no("obstacle-not-preidentified", "The obstacle and its contingency must have been recorded before the obstacle was revealed.");
  }
  const contingency = plan.contingencies?.[request.obstacleId];
  if (!contingency || typeof contingency.description !== "string" || !contingency.description.trim()) {
    return no("contingency-not-recorded", "A specific contingency for this anticipated obstacle must already be recorded in the plan.");
  }
  if (request.obstacleOccurred !== true) return no("obstacle-not-occurred", "A contingency may be declared only when its pre-identified obstacle occurs.");
  let participatingActors = [];
  if (request.mode === "group") {
    if (plan.pcHelpedPrepare !== true) return no("pc-did-not-help-prepare", "The PC must have helped prepare the group's plan.");
    const actors = state.actors ?? [];
    participatingActors = (request.allyIds ?? []).map(id => actors.find(actor => actor.id === id)).filter(Boolean);
    if (participatingActors.length === 0 || participatingActors.length !== (request.allyIds ?? []).length) return no("no-following-allies", "At least one present group actor must be following the plan.");
    if (participatingActors.some(actor => actor.willing !== true || actor.followingPlan !== true)) return no("group-not-following-plan", "Group actors must be willing and currently following the prepared plan.");
  } else {
    if (plan.preparedByPc !== true) return no("pc-plan-not-prepared", "The solo plan must have been personally prepared by the PC.");
  }
  ledger.session[sessionId].battlefieldMaestro = { mode: request.mode, objectiveId: plan.objectiveId, obstacleId: request.obstacleId, contingency: contingency.description, activated: true };
  return ok("battlefield-contingency-declared", "One recorded contingency is declared; the objective sequence is preserved but the obstacle remains.", {
    mode: request.mode, objectiveId: plan.objectiveId, obstacleId: request.obstacleId,
    objectiveSequencePreserved: true, obstacleRemains: true,
    obstacleResolvedAutomatically: false, actionsCostsTimeRisksUnchanged: true,
    alliesFollowing: participatingActors.map(actor => actor.id),
  });
}

function travelUseSpent(state, travelLegId) {
  return Boolean(ensureLedger(state).travelLeg[travelLegId]?.expeditionLogistics);
}

function spendTravelUse(state, travelLegId, mode, unitId) {
  const ledger = ensureLedger(state);
  ledger.travelLeg[travelLegId] ??= {};
  ledger.travelLeg[travelLegId].expeditionLogistics = { mode, unitId, activated: true };
}

function getUnit(state, unitId) {
  return (state.supplyUnits ?? []).find(unit => unit.id === unitId);
}

function isUnitAvailable(unit) {
  return Boolean(unit && unit.accessible === true && unit.status !== "consumed" && unit.status !== "lost" && unit.committed !== true);
}

function timeSavedForReallocation(request) {
  if (request.baselineWouldRequireSeparateStop !== true) return 0;
  const hrs = Number(request.baselineReorganizationStopHours ?? 0);
  return Number.isFinite(hrs) && hrs > 0 ? hrs : 0;
}

/** Group mode transfers one already-carried supply unit from a willing donor. */
export function reallocateGroupSupply(state, request) {
  const leg = state.travelLegId;
  if (!leg) return no("missing-travel-leg", "A current travel leg is required.");
  if (state.travelLegStarted !== true) return no("travel-leg-not-started", "Group reallocation occurs during an active travel leg.");
  if (travelUseSpent(state, leg)) return no("travel-leg-use-spent", "Expedition Logistics has already been used in this travel leg.");
  if (request.catastrophic === true) return no("catastrophic-shortage", "Catastrophic shortages are outside the ability's scope.");
  if (request.consequenceAlreadyOccurred === true) return no("consequence-already-recorded", "A recorded consequence cannot be reversed.");
  if (request.needForeseeable !== true) return no("need-not-foreseeable", "The non-catastrophic need must be foreseeable before consequence.");

  const donor = (state.actors ?? []).find(actor => actor.id === request.donorId);
  const recipient = (state.actors ?? []).find(actor => actor.id === request.recipientId);
  if (!donor || !recipient || donor.id === recipient.id) return no("invalid-transfer-actors", "A distinct donor and recipient must be present.");
  if (donor.willing !== true || recipient.willing !== true) return no("transfer-not-consensual", "Both donor and recipient must be willing.");
  const unit = getUnit(state, request.unitId);
  if (!isUnitAvailable(unit) || unit.ownerId !== donor.id) return no("unit-unavailable", "The exact unit must be carried by the donor, accessible, and uncommitted.");
  if (!(unit.compatibleUses ?? []).includes(request.newUse)) return no("unit-incompatible", "The existing unit is not compatible with the recipient's intended use.");

  const beforeCount = (state.supplyUnits ?? []).length;
  const originalUse = unit.currentUse ?? unit.originalUse ?? null;
  unit.ownerId = recipient.id;
  unit.currentUse = request.newUse;
  unit.originalUseUncovered = true;
  unit.status = "available";
  spendTravelUse(state, leg, "group", unit.id);
  const afterCount = (state.supplyUnits ?? []).length;
  return ok("group-supply-transferred", "One existing compatible Supply Unit is transferred; donor loses its original use.", {
    mode: "group", unitId: unit.id, donorId: donor.id, recipientId: recipient.id,
    originalUse, newUse: request.newUse, originalUseUncovered: true,
    supplyUnitsBefore: beforeCount, supplyUnitsAfter: afterCount,
    supplyUnitsCreated: 0, timeSavedHours: timeSavedForReallocation(request),
    travelWatchDurationChanged: false,
  });
}

/** Record the solo contingency before the travel leg begins. */
export function designateSoloContingency(state, request) {
  if (state.travelLegStarted === true) return no("designation-too-late", "The designated unit and fallback must be recorded before departure.");
  if (state.soloContingency?.travelLegId === state.travelLegId) return no("contingency-already-designated", "Only one unit and fallback may be designated for this travel leg.");
  const unit = getUnit(state, request.unitId);
  if (!isUnitAvailable(unit) || unit.ownerId !== state.pcId) return no("designated-unit-unavailable", "The designated Supply Unit must be carried, accessible, and available to the PC.");
  if (!request.originalUse || !request.fallbackUse || request.originalUse === request.fallbackUse) {
    return no("invalid-contingency-uses", "Record distinct original and fallback uses.");
  }
  if (!(unit.compatibleUses ?? []).includes(request.fallbackUse)) return no("fallback-incompatible", "The designated unit cannot perform the fallback use.");
  state.soloContingency = {
    travelLegId: state.travelLegId,
    unitId: unit.id,
    originalUse: request.originalUse,
    fallbackUse: request.fallbackUse,
    recordedBeforeDeparture: true,
    redirected: false,
  };
  unit.originalUse = request.originalUse;
  unit.currentUse = request.originalUse;
  return ok("solo-contingency-recorded", "One existing unit and its compatible fallback are recorded before departure.", { unitId: unit.id });
}

/** Execute the recorded contingency at the next four-hour accounting boundary. */
export function executeSoloContingency(state, request) {
  const leg = state.travelLegId;
  if (!leg) return no("missing-travel-leg", "A current travel leg is required.");
  if (state.travelLegStarted !== true) return no("travel-leg-not-started", "The contingency is resolved during an active travel leg.");
  if (travelUseSpent(state, leg)) return no("travel-leg-use-spent", "Expedition Logistics has already been used in this travel leg.");
  if (request.catastrophic === true) return no("catastrophic-shortage", "Catastrophic shortages are excluded.");
  if (request.consequenceAlreadyOccurred === true) return no("consequence-already-recorded", "The ability cannot reverse a recorded consequence.");
  if (request.needForeseeable !== true) return no("need-not-foreseeable", "The need must be foreseeable before the shortage consequence.");
  if (request.atTravelWatchTransition !== true) return no("not-travel-watch-transition", "Reallocation occurs only at the next four-hour Travel Watch accounting transition.");
  const plan = state.soloContingency;
  if (!plan || plan.recordedBeforeDeparture !== true || plan.travelLegId !== leg || plan.redirected === true) {
    return no("no-valid-predeparture-designation", "No unused valid pre-departure designation exists for this leg.");
  }
  const unit = getUnit(state, plan.unitId);
  if (!isUnitAvailable(unit) || unit.ownerId !== state.pcId) return no("designated-unit-unavailable", "The designated unit is lost, inaccessible, committed, or consumed.");
  if (!(unit.compatibleUses ?? []).includes(plan.fallbackUse)) return no("fallback-incompatible", "The designated unit is not compatible with its recorded fallback.");

  const beforeCount = (state.supplyUnits ?? []).length;
  unit.currentUse = plan.fallbackUse;
  unit.originalUseUncovered = true;
  plan.redirected = true;
  spendTravelUse(state, leg, "solo", unit.id);
  const afterCount = (state.supplyUnits ?? []).length;
  return ok("solo-contingency-reallocated", "The same predesignated unit is redirected at the Travel Watch accounting transition.", {
    mode: "solo", unitId: unit.id, originalUse: plan.originalUse,
    fallbackUse: plan.fallbackUse, originalUseUncovered: true,
    supplyUnitsBefore: beforeCount, supplyUnitsAfter: afterCount,
    supplyUnitsCreated: 0, separateReorganizationStopRequired: false,
    timeSavedHours: timeSavedForReallocation(request),
    travelWatchDurationChanged: false,
  });
}

export function isRitualContinuityEligible(ritual) {
  if (!ritual || ritual.singleCasterEligible !== true) return false;
  if (!Array.isArray(ritual.stages) || ritual.stages.length === 0) return false;
  const stageIds = new Set(ritual.stages.map(stage => typeof stage === "string" ? stage : stage?.id).filter(Boolean));
  if (stageIds.size === 0 || stageIds.size !== ritual.stages.length) return false;
  if (!Array.isArray(ritual.qualifyingInterruptionTags) || ritual.qualifyingInterruptionTags.length === 0) return false;
  if (!ritual.stageLossByTag || typeof ritual.stageLossByTag !== "object") return false;
  return ritual.qualifyingInterruptionTags.some(tag => {
    const lost = ritual.stageLossByTag[tag];
    return Array.isArray(lost) && lost.some(stageId => stageIds.has(stageId));
  });
}

export function isMultiParticipantRitual(ritual) {
  if (!ritual || !Array.isArray(ritual.multiParticipantRoles)) return false;
  const mandatoryCount = ritual.multiParticipantRoles.filter(role => role.mandatory !== false).length;
  return mandatoryCount >= 2 || ritual.minimumParticipants >= 2;
}

function instanceFor(state, ritualId) {
  state.ritualInstances ??= {};
  return state.ritualInstances[ritualId];
}

/** Begin a group ritual only when every mandatory role has its own willing, qualified participant. */
export function beginGroupRitual(state, ritual, participants, assignments) {
  if (!ritual?.id) return no("missing-ritual-id", "Ritual ID is required.");
  if (!isMultiParticipantRitual(ritual)) return no("group-mode-unavailable", "This ritual has no explicitly listed mandatory multi-participant roles.");
  if (instanceFor(state, ritual.id)?.mode) return no("ritual-mode-locked", "A mode has already been selected for this ritual instance.");
  const actorById = new Map((participants ?? []).map(actor => [actor.id, actor]));
  const mandatoryRoles = ritual.multiParticipantRoles.filter(role => role.mandatory !== false);
  const assignedActorIds = [];
  const roleAssignments = [];
  for (const role of mandatoryRoles) {
    const actorId = assignments?.[role.id];
    const actor = actorById.get(actorId);
    if (!actor) return no("mandatory-role-unfilled", `Mandatory ritual role ${role.id} has no participant.`);
    if (actor.willing !== true) return no("participant-unwilling", `Participant for ${role.id} is not willing.`);
    const qualifications = actor.qualifications ?? [];
    if (role.qualification && !qualifications.includes(role.qualification)) {
      return no("participant-unqualified", `Participant for ${role.id} does not meet the written role qualification.`);
    }
    if (assignedActorIds.includes(actor.id)) return no("participant-multiplication", "One character cannot fill multiple mandatory participant roles.");
    if (!role.requiredContribution || !role.stageOrder) {
      return no("role-procedure-metadata-missing", `Role ${role.id} must specify its contribution and stage order in the ritual entry.`);
    }
    assignedActorIds.push(actor.id);
    roleAssignments.push({
      roleId: role.id, actorId: actor.id, mandatory: role.mandatory !== false,
      requiredContribution: role.requiredContribution,
      stageOrder: role.stageOrder,
      handoffTiming: role.handoffTiming ?? null,
      handoffAfterRoles: role.handoffAfterRoles ?? [],
    });
  }
  state.ritualInstances ??= {};
  state.ritualInstances[ritual.id] = {
    mode: "group", started: true, roleAssignments,
    handoffConditions: ritual.handoffConditions ?? [],
    participantSnapshots: assignedActorIds.map(id => {
      const actor = actorById.get(id);
      return { id, willing: actor.willing, capable: actor.capable !== false, qualifications: [...(actor.qualifications ?? [])] };
    }),
    completedRoleStages: [], contributions: [], completedRoleIds: [],
    costsSnapshot: snapshotRitualCosts(ritual),
    stageProgress: [], stageOrder: ritual.stages.map(stage => typeof stage === "string" ? stage : stage.id),
    currentStageIndex: 0, lastCompletedStageId: null, checkpointWindowOpen: false,
    protectedStageId: null, protectionConsumed: false, ended: false,
  };
  return ok("group-ritual-started", "Ritual coordination records distinct willing, qualified participants for each mandatory role.", {
    mode: "group", roleAssignments, participantsUsed: assignedActorIds.length,
    handoffConditions: ritual.handoffConditions ?? [], mechanicsModified: false,
  });
}

/** Resolve one participant's listed contribution at the ritual's current stage. */
export function resolveGroupRitualContribution(state, ritual, request) {
  const instance = instanceFor(state, ritual?.id);
  if (!instance || instance.ended || instance.mode !== "group") return no("group-ritual-not-active", "No active group-mode ritual instance exists.");
  const activeStageId = instance.stageOrder?.[instance.currentStageIndex];
  if (!activeStageId) return no("ritual-stages-complete", "All listed ritual stages have already been completed.");
  if (request.stageId !== activeStageId) return no("ritual-stage-out-of-order", `The current ritual stage is ${activeStageId}.`);
  const assignment = instance.roleAssignments.find(item => item.roleId === request.roleId);
  if (!assignment) return no("role-not-assigned", "The requested role is not assigned in this ritual instance.");
  if (assignment.actorId !== request.actorId) return no("role-actor-mismatch", "Only the independently assigned participant may resolve this role.");
  if (!(assignment.stageOrder ?? []).includes(activeStageId)) return no("role-not-scheduled-this-stage", "This role is not scheduled to contribute at the current stage.");
  const participant = instance.participantSnapshots.find(item => item.id === request.actorId);
  if (!participant || participant.willing !== true || participant.capable !== true) return no("participant-no-longer-eligible", "The assigned participant is no longer willing and capable.");
  const handoffMissing = (assignment.handoffAfterRoles ?? []).filter(roleId => !instance.completedRoleIds.includes(roleId));
  if (handoffMissing.length > 0) return no("handoff-not-satisfied", `Required prior role contribution(s) are incomplete: ${handoffMissing.join(", ")}.`);
  const contributionKey = `${request.roleId}:${activeStageId}`;
  if (instance.completedRoleStages.includes(contributionKey)) return no("role-contribution-already-recorded", "This role has already contributed at this stage.");
  const succeeded = request.checkSucceeded !== false;
  instance.contributions.push({ roleId: request.roleId, actorId: request.actorId, stageId: activeStageId, succeeded });
  if (!succeeded) {
    return ok("group-ritual-contribution-failed", "The participant's contribution/check fails under its normal resolution; no stage advance is granted.", { checkSucceeded: false, stageAdvanced: false, costsModified: false });
  }
  instance.completedRoleStages.push(contributionKey);
  if (!instance.completedRoleIds.includes(request.roleId)) instance.completedRoleIds.push(request.roleId);
  const requiredRoles = instance.roleAssignments.filter(item => item.mandatory && (item.stageOrder ?? []).includes(activeStageId));
  const stageComplete = requiredRoles.every(item => instance.completedRoleStages.includes(`${item.roleId}:${activeStageId}`));
  if (stageComplete) {
    instance.stageProgress.push(activeStageId);
    instance.lastCompletedStageId = activeStageId;
    instance.currentStageIndex += 1;
  }
  return ok("group-ritual-contribution-recorded", "The assigned participant resolves their listed contribution; stage sequence advances only when all mandatory contributions for that stage succeed.", {
    checkSucceeded: true, stageAdvanced: stageComplete,
    nextStageId: instance.stageOrder[instance.currentStageIndex] ?? null,
    costsModified: false,
  });
}

function snapshotRitualCosts(ritual) {
  return {
    durationHours: ritual.durationHours ?? null,
    strain: ritual.strain ?? null,
    components: ritual.components ?? null,
    materialCosts: ritual.materialCosts ?? null,
    targetSuccesses: ritual.targetSuccesses ?? null,
    difficulty: ritual.difficulty ?? null,
    effect: ritual.effect ?? null,
  };
}

/** Begin a solo ritual instance only if all continuity metadata is explicit. */
export function beginSoloRitual(state, ritual) {
  if (!ritual?.id) return no("missing-ritual-id", "Ritual ID is required.");
  if (instanceFor(state, ritual.id)?.mode) return no("ritual-mode-locked", "A ritual's operating mode is locked at setup and cannot be changed.");
  if (!isRitualContinuityEligible(ritual)) return no("solo-ritual-ineligible", "Single-caster eligibility, ordered stages, qualifying interruption tags, and completed-stage loss metadata are all required.");
  state.ritualInstances ??= {};
  state.ritualInstances[ritual.id] = {
    mode: "solo", started: true, roleAssignments: [], costsSnapshot: snapshotRitualCosts(ritual),
    stageProgress: [], stageOrder: ritual.stages.map(stage => typeof stage === "string" ? stage : stage.id),
    currentStageIndex: 0, lastCompletedStageId: null, checkpointWindowOpen: false,
    protectedStageId: null, protectionConsumed: false, ended: false,
  };
  return ok("solo-ritual-started", "Eligible single-caster ritual begins with Solo Continuity mode locked for this instance.", { mode: "solo" });
}

export function recordCompletedRitualStage(state, ritualId, stageId) {
  const instance = instanceFor(state, ritualId);
  if (!instance || instance.ended) return no("ritual-not-active", "No active ritual instance exists.");
  if (instance.checkpointWindowOpen) return no("checkpoint-window-still-open", "Protect or close the completed-stage checkpoint window before recording another stage.");
  const expectedStageId = instance.stageOrder?.[instance.currentStageIndex];
  if (!expectedStageId || stageId !== expectedStageId) return no("ritual-stage-out-of-order", `Expected current ritual stage ${expectedStageId ?? "none"}; cannot complete ${stageId}.`);
  if (instance.stageProgress.includes(stageId)) return no("ritual-stage-already-completed", "This stage is already recorded as completed.");
  instance.stageProgress.push(stageId);
  instance.lastCompletedStageId = stageId;
  instance.checkpointWindowOpen = true;
  return ok("ritual-stage-completed", "Completed stage recorded; its checkpoint window is open until the next stage begins.", { stageId, checkpointWindowOpen: true });
}

/** Beginning the next stage closes the previous stage's protection window. */
export function beginNextRitualStage(state, ritualId) {
  const instance = instanceFor(state, ritualId);
  if (!instance || instance.ended) return no("ritual-not-active", "No active ritual instance exists.");
  if (!instance.checkpointWindowOpen) return no("stage-transition-not-ready", "The current stage must be completed before the next stage begins.");
  instance.checkpointWindowOpen = false;
  instance.currentStageIndex += 1;
  const nextStageId = instance.stageOrder?.[instance.currentStageIndex] ?? null;
  return ok("next-ritual-stage-begun", nextStageId ? `Ritual stage ${nextStageId} begins.` : "All listed ritual stages are complete.", { nextStageId, allStagesComplete: nextStageId === null });
}

/** Protect one completed stage after it resolves and before the next stage begins. */
export function protectRitualCheckpoint(state, ritual, request) {
  const instance = instanceFor(state, ritual?.id);
  if (!instance || instance.ended) return no("ritual-not-active", "No active ritual instance exists.");
  if (instance.mode !== "solo") return no("ritual-mode-not-solo", "Solo Continuity cannot be used after group mode is selected.");
  if (!isRitualContinuityEligible(ritual)) return no("solo-ritual-ineligible", "The ritual does not meet all solo-continuity metadata requirements.");
  if (!instance.stageProgress.includes(request.stageId)) return no("stage-not-completed", "Only a completed stage can be protected.");
  if (request.afterStageBeforeNext !== true || instance.checkpointWindowOpen !== true || instance.lastCompletedStageId !== request.stageId) return no("checkpoint-window-closed", "The checkpoint must be marked immediately after that completed stage and before the next stage begins.");
  if (instance.protectedStageId) return no("checkpoint-already-protected", "Only one completed stage may be protected per ritual instance.");
  instance.protectedStageId = request.stageId;
  return ok("ritual-checkpoint-protected", "Exactly one completed stage checkpoint is protected.", { protectedStageId: request.stageId, noCostsChanged: true });
}

/** Apply only ritual-entry-listed interruption tags; other interruption effects remain external and unchanged. */
export function applyRitualInterruption(state, ritual, request) {
  const instance = instanceFor(state, ritual?.id);
  if (!instance || instance.ended) return no("ritual-not-active", "No active ritual instance exists.");
  const tag = request.tag;
  const qualifies = Array.isArray(ritual.qualifyingInterruptionTags) && ritual.qualifyingInterruptionTags.includes(tag);
  if (!qualifies) {
    return ok("interruption-not-qualifying", "The interruption is not listed as qualifying; Ritual Continuity does not trigger.", {
      triggered: false, checkpointConsumed: false, completedStagesLost: [], protectedStageId: instance.protectedStageId,
    });
  }
  const lost = [...(ritual.stageLossByTag?.[tag] ?? [])];
  const protectedStageId = instance.protectedStageId;
  const protectsThisEvent = Boolean(protectedStageId && lost.includes(protectedStageId));
  const completedStagesLost = protectsThisEvent ? lost.filter(id => id !== protectedStageId) : lost;
  instance.stageProgress = instance.stageProgress.filter(id => !completedStagesLost.includes(id));
  if (protectsThisEvent) {
    instance.protectedStageId = null;
    instance.protectionConsumed = true;
  }
  return ok("qualifying-interruption-applied", "The ritual's listed interruption effects apply; only the protected completed stage is retained.", {
    triggered: protectsThisEvent, checkpointConsumed: protectsThisEvent,
    completedStagesLost, protectedStageRetained: protectsThisEvent,
    protectedStageId: instance.protectedStageId,
    otherInterruptionEffectsDelegated: true,
  });
}

export function endRitualInstance(state, ritualId) {
  const instance = instanceFor(state, ritualId);
  if (!instance) return no("ritual-not-active", "No ritual instance exists.");
  const benefitRealized = instance.protectionConsumed === true;
  instance.ended = true;
  instance.protectedStageId = null;
  return ok("ritual-ended", "The ritual instance ends; no progress or cost is refunded.", { protectionBenefitRealized: benefitRealized, progressRefunded: false, costsRefunded: false });
}

export function buildFormationCommanderDisclosure(campaign = {}) {
  const known = Number(campaign.knownWillingCapableCombatAllies ?? 0);
  const potential = Array.isArray(campaign.potentialNpcCombatAllies) ? campaign.potentialNpcCombatAllies : [];
  let availability;
  if (known > 0) availability = "CONFIRMED SUPPORT PRESENT";
  else if (potential.length > 0) availability = "CONDITIONAL / UNCONFIRMED SUPPORT";
  else availability = "HIGH DORMANT-RISK";
  return {
    ability: "Formation Commander IV", costAP: AP_PRICES.tierIV,
    prerequisites: ["Coordinated Assault", "Defense Rank 5+ OR Melee Weapons Rank 5+", "Presence Rank 4+"],
    operationalRequirement: "At least one willing, capable ally must participate in the prepared shared objective; NPCs remain autonomous NPCs.",
    availability,
    warning: availability === "HIGH DORMANT-RISK" ? "The 10 AP Tier IV purchase may remain unused while still gating Tier V." : availability === "CONDITIONAL / UNCONFIRMED SUPPORT" ? "Potential NPC support exists, but consent and capability are not assured." : "Known willing, capable NPC combat support is present; future participation is not guaranteed.",
    capstone: {
      ability: "Battlefield Maestro V", costAP: AP_PRICES.tierV,
      prerequisites: ["Formation Commander", "one combat Skill Rank 6", "Might OR Agility OR Presence Rank 5+", "major campaign milestone"],
      pairCostAP: AP_PRICES.tierIV + AP_PRICES.tierV,
      canonicalRouteAP: 93,
    },
  };
}

export function buildBattlefieldMaestroDisclosure() {
  const base = buildFormationCommanderDisclosure({});
  return {
    ability: "Battlefield Maestro V", costAP: AP_PRICES.tierV,
    prerequisites: base.capstone.prerequisites,
    requiredPrerequisitePurchase: "Formation Commander IV — 10 AP",
    upperTierPairCostAP: base.capstone.pairCostAP,
    canonicalRouteAP: 93,
    milestoneRequired: true,
  };
}

export function buildRitualAuthorityDisclosure(campaign = {}) {
  const cost = AP_PRICES.tierIV;
  if (campaign.ritualCatalogueScanned !== true) {
    return {
      ability: "Ritual Authority IV", costAP: cost,
      prerequisites: ["Counterweave", "Spellcasting Rank 5+", "Resolve OR Presence Rank 4+"],
      catalogueStatus: "UNCONFIRMED", eligibleSoloRitualCount: null,
      multiParticipantRitualCount: null, qualifiedNpcRitualistCount: null,
      soloAvailability: "UNCONFIRMED", groupAvailability: "UNCONFIRMED",
      operationalAvailability: "UNCONFIRMED",
      capstone: { ability: "Arcane Architect V", costAP: AP_PRICES.tierV, pairCostAP: cost + AP_PRICES.tierV, canonicalRouteAP: 92 },
    };
  }
  const rituals = Array.isArray(campaign.rituals) ? campaign.rituals : [];
  const soloCount = rituals.filter(isRitualContinuityEligible).length;
  const groupCount = rituals.filter(isMultiParticipantRitual).length;
  const npcCount = campaign.npcRitualistScanComplete === true
    ? (campaign.npcRitualists ?? []).filter(actor => actor.willing === true && actor.qualified === true).length
    : null;
  const soloAvailability = soloCount > 0 ? "SOLO MODE AVAILABLE" : "LOW/NO CURRENT AVAILABILITY";
  const groupAvailability = groupCount > 0 && npcCount > 0 ? "GROUP SUPPORT PRESENT"
    : groupCount > 0 ? "GROUP RITUALS PRESENT; QUALIFIED NPC SUPPORT UNCONFIRMED"
    : "NO MULTI-PARTICIPANT RITUALS";
  let operationalAvailability = "CONDITIONAL AVAILABILITY";
  if (soloCount === 0 && !(groupCount > 0 && npcCount > 0)) operationalAvailability = "VERY LOW OPERATIONAL AVAILABILITY";
  if (npcCount === null) operationalAvailability = "UNCONFIRMED";
  return {
    ability: "Ritual Authority IV", costAP: cost,
    prerequisites: ["Counterweave", "Spellcasting Rank 5+", "Resolve OR Presence Rank 4+"],
    catalogueStatus: "SCANNED", eligibleSoloRitualCount: soloCount,
    multiParticipantRitualCount: groupCount, qualifiedNpcRitualistCount: npcCount,
    soloAvailability, groupAvailability, operationalAvailability,
    capstone: {
      ability: "Arcane Architect V", costAP: AP_PRICES.tierV,
      prerequisites: ["Ritual Authority", "Spellcasting Rank 6", "Intellect OR Resolve Rank 5+", "major campaign milestone"],
      pairCostAP: cost + AP_PRICES.tierV, canonicalRouteAP: 92,
    },
  };
}

export function buildArcaneArchitectDisclosure(campaign = {}) {
  const ra = buildRitualAuthorityDisclosure(campaign);
  return {
    ability: "Arcane Architect V", costAP: AP_PRICES.tierV,
    prerequisites: ra.capstone.prerequisites ?? ["Ritual Authority", "Spellcasting Rank 6", "Intellect OR Resolve Rank 5+", "major campaign milestone"],
    requiredPrerequisitePurchase: "Ritual Authority IV — 10 AP",
    upperTierPairCostAP: AP_PRICES.tierIV + AP_PRICES.tierV,
    canonicalRouteAP: 92,
    operationalAvailability: ra.operationalAvailability,
  };
}

/** Exact current prerequisites and AP balance checks for the four gated purchases. */
export function previewAbilityPurchase(character, abilityId) {
  const ranks = character.ranks ?? { skills: {}, attributes: {} };
  const skills = ranks.skills ?? {};
  const attrs = ranks.attributes ?? {};
  const owned = new Set(character.ownedAbilities ?? []);
  const missing = [];
  let costAP;
  if (abilityId === "formationCommander") {
    costAP = AP_PRICES.tierIV;
    if (!owned.has("coordinatedAssault")) missing.push("Coordinated Assault");
    if (!((skills.Defense ?? 0) >= 5 || (skills.MeleeWeapons ?? 0) >= 5)) missing.push("Defense Rank 5+ OR Melee Weapons Rank 5+");
    if ((attrs.Presence ?? 0) < 4) missing.push("Presence Rank 4+");
  } else if (abilityId === "battlefieldMaestro") {
    costAP = AP_PRICES.tierV;
    if (!owned.has("formationCommander")) missing.push("Formation Commander");
    if (!(["MeleeWeapons", "RangedWeapons", "Defense"].some(name => (skills[name] ?? 0) >= 6))) missing.push("one combat Skill Rank 6");
    if (!(["Might", "Agility", "Presence"].some(name => (attrs[name] ?? 0) >= 5))) missing.push("Might OR Agility OR Presence Rank 5+");
    if (character.majorCampaignMilestone !== true) missing.push("major campaign milestone");
  } else if (abilityId === "ritualAuthority") {
    costAP = AP_PRICES.tierIV;
    if (!owned.has("counterweave")) missing.push("Counterweave");
    if ((skills.Spellcasting ?? 0) < 5) missing.push("Spellcasting Rank 5+");
    if (!(["Resolve", "Presence"].some(name => (attrs[name] ?? 0) >= 4))) missing.push("Resolve OR Presence Rank 4+");
  } else if (abilityId === "arcaneArchitect") {
    costAP = AP_PRICES.tierV;
    if (!owned.has("ritualAuthority")) missing.push("Ritual Authority");
    if ((skills.Spellcasting ?? 0) < 6) missing.push("Spellcasting Rank 6");
    if (!(["Intellect", "Resolve"].some(name => (attrs[name] ?? 0) >= 5))) missing.push("Intellect OR Resolve Rank 5+");
    if (character.majorCampaignMilestone !== true) missing.push("major campaign milestone");
  } else {
    return { eligible: false, abilityId, costAP: null, missing: ["unknown ability ID"] };
  }
  if (owned.has(abilityId)) missing.push("ability is already owned");
  if (!Number.isFinite(character.ap) || character.ap < costAP) missing.push(`at least ${costAP} AP`);
  return { eligible: missing.length === 0, abilityId, costAP, missing };
}

const PURCHASE_DISCLOSURE_NAMES = Object.freeze({
  formationCommander: "Formation Commander IV",
  battlefieldMaestro: "Battlefield Maestro V",
  ritualAuthority: "Ritual Authority IV",
  arcaneArchitect: "Arcane Architect V",
});

/** UI calls this only after the corresponding pre-purchase disclosure is actually rendered. */
export function recordPurchaseDisclosureShown(character, abilityId, disclosure) {
  const expectedName = PURCHASE_DISCLOSURE_NAMES[abilityId];
  if (!expectedName || disclosure?.ability !== expectedName) {
    return no("disclosure-mismatch", "The displayed disclosure does not match the ability being purchased.");
  }
  const expectedCost = abilityId === "formationCommander" || abilityId === "ritualAuthority" ? AP_PRICES.tierIV : AP_PRICES.tierV;
  if (disclosure.costAP !== expectedCost) return no("disclosure-cost-mismatch", "The disclosure must display the authoritative AP cost.");
  const required = {
    formationCommander: ["Coordinated Assault", "Defense Rank 5+ OR Melee Weapons Rank 5+", "Presence Rank 4+"],
    battlefieldMaestro: ["Formation Commander", "one combat Skill Rank 6", "major campaign milestone"],
    ritualAuthority: ["Counterweave", "Spellcasting Rank 5+", "Resolve OR Presence Rank 4+"],
    arcaneArchitect: ["Ritual Authority", "Spellcasting Rank 6", "major campaign milestone"],
  }[abilityId];
  if (!Array.isArray(disclosure.prerequisites) || required.some(item => !disclosure.prerequisites.includes(item))) {
    return no("disclosure-prerequisites-incomplete", "The disclosure is missing one or more mandatory prerequisite details.");
  }
  const pairCost = disclosure.upperTierPairCostAP ?? disclosure.capstone?.pairCostAP;
  if (pairCost !== AP_PRICES.tierIV + AP_PRICES.tierV) return no("disclosure-capstone-cost-missing", "The disclosure must display the combined 24 AP Tier IV/V cost.");
  if (abilityId === "formationCommander" && (!disclosure.operationalRequirement || !disclosure.availability || !disclosure.capstone?.canonicalRouteAP)) {
    return no("disclosure-operational-risk-missing", "Formation Commander disclosure must show its ally requirement, current support status, and canonical route context.");
  }
  if (abilityId === "battlefieldMaestro" && disclosure.canonicalRouteAP !== 93) {
    return no("disclosure-route-context-missing", "Battlefield Maestro disclosure must show the 93 AP canonical route reference.");
  }
  if (abilityId === "ritualAuthority" && (disclosure.catalogueStatus === undefined || disclosure.soloAvailability === undefined || disclosure.groupAvailability === undefined || disclosure.capstone?.canonicalRouteAP !== 92)) {
    return no("disclosure-ritual-content-status-missing", "Ritual Authority disclosure must show solo/group content status and canonical route context.");
  }
  if (abilityId === "arcaneArchitect" && disclosure.canonicalRouteAP !== 92) {
    return no("disclosure-route-context-missing", "Arcane Architect disclosure must show the 92 AP canonical route reference.");
  }
  character.purchaseDisclosuresShown ??= {};
  character.purchaseDisclosuresShown[abilityId] = true;
  return ok("purchase-disclosure-recorded", "The matching pre-purchase disclosure has been recorded as shown.", { abilityId });
}

/** AP is deducted only after the matching disclosure was recorded as shown and all gates pass. */
export function commitAbilityPurchase(character, abilityId) {
  if (character.purchaseDisclosuresShown?.[abilityId] !== true) return no("disclosure-required", "The mandatory matching pre-purchase disclosure must be shown before AP is committed.");
  const preview = previewAbilityPurchase(character, abilityId);
  if (!preview.eligible) return no("purchase-prerequisite-failed", "The purchase cannot proceed until all listed gates and AP costs are met.", { missing: preview.missing, preview });
  character.ap -= preview.costAP;
  character.ownedAbilities ??= [];
  character.ownedAbilities.push(abilityId);
  return ok("ability-purchased", `${abilityId} purchased for ${preview.costAP} AP.`, { costAP: preview.costAP, remainingAP: character.ap });
}

export function validatePreservedSystemContracts() {
  const prices = [AP_PRICES.tierI, AP_PRICES.tierII, AP_PRICES.tierIII, AP_PRICES.tierIV, AP_PRICES.tierV];
  const expectedPrices = [2, 4, 7, 10, 14];
  const pricesMatch = prices.every((value, index) => value === expectedPrices[index]);
  const actionSlotsMatch = JSON.stringify(PRESERVATION_MANIFEST.actionSlots) === JSON.stringify(["mainAction", "move", "quickInteraction", "reactionWindow"]);
  const targetNumbersMatch = PRESERVATION_MANIFEST.targetSuccesses.easy === 1 &&
    PRESERVATION_MANIFEST.targetSuccesses.moderate === 2 &&
    PRESERVATION_MANIFEST.targetSuccesses.difficult === 3 &&
    PRESERVATION_MANIFEST.targetSuccesses.veryDifficult === 4 &&
    PRESERVATION_MANIFEST.targetSuccesses.extreme === 5 &&
    PRESERVATION_MANIFEST.targetSuccesses.legendaryMinimum === 6;
  const poolCapMatch = PRESERVATION_MANIFEST.poolSoftMaximum === 12;
  const frozen = Object.isFrozen(AP_PRICES) && Object.isFrozen(PRESERVATION_MANIFEST);
  return { valid: pricesMatch && actionSlotsMatch && targetNumbersMatch && poolCapMatch && frozen, pricesMatch, actionSlotsMatch, targetNumbersMatch, poolCapMatch, frozen };
}

export function createEncounterState(overrides = {}) {
  return {
    encounterId: "encounter-1", round: 1,
    opening: { id: "opening-1", active: true, createdByResolvedPcAction: true, createdRound: 1, expiresAtRound: 1 },
    quickInteractionAvailable: true, mainActionSpent: true,
    actors: [], useLedger: { encounter: {}, travelLeg: {}, ritual: {} },
    ...overrides,
  };
}

export function createTravelState(overrides = {}) {
  return {
    pcId: "pc", travelLegId: "leg-1", travelLegStarted: true,
    actors: [], supplyUnits: [], useLedger: { encounter: {}, travelLeg: {}, ritual: {} },
    ...overrides,
  };
}

export function createRitualState(overrides = {}) {
  return { participants: [], ritualInstances: {}, useLedger: { encounter: {}, travelLeg: {}, ritual: {} }, ...overrides };
}

export function createEligibleSoloRitual(overrides = {}) {
  return {
    id: "ritual-1", name: "Staged Single-Caster Working", singleCasterEligible: true,
    stages: ["stage-1", "stage-2", "stage-3"],
    qualifyingInterruptionTags: ["disturbance"],
    stageLossByTag: { disturbance: ["stage-1", "stage-2"] },
    durationHours: 6, strain: 3, components: ["ink", "crystal"], materialCosts: 2,
    targetSuccesses: 3, difficulty: "Difficult", effect: "bounded ward",
    ...overrides,
  };
}

export function createMultiParticipantRitual(overrides = {}) {
  return {
    id: "group-ritual-1", name: "Three-Role Binding", singleCasterEligible: false,
    stages: ["prepare", "bind"],
    multiParticipantRoles: [
      { id: "lead", mandatory: true, qualification: "spell-lead", requiredContribution: "stabilize the pattern", stageOrder: ["prepare"], handoffTiming: "before bind", handoffAfterRoles: [] },
      { id: "anchor", mandatory: true, qualification: "ward-anchor", requiredContribution: "hold the boundary", stageOrder: ["bind"], handoffTiming: "after prepare", handoffAfterRoles: ["lead"] },
    ],
    handoffConditions: ["lead completes prepare before anchor begins bind"],
    durationHours: 8, strain: 4, components: ["silver"], materialCosts: 5,
    targetSuccesses: 4, difficulty: "Very Difficult", effect: "bounded binding",
    ...overrides,
  };
}
