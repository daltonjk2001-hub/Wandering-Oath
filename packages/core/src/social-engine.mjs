import { DIFFICULTY_TARGETS, resolvePoolCheck, SKILL_DICE_BY_RANK } from "./dice.mjs";
import { applySpecializationDieUpgrade, findApplicableSpecialization } from "./character-capabilities.mjs";

const OK = (code, message, extra = {}) => ({ allowed: true, code, message, ...extra });
const NO = (code, message, extra = {}) => ({ allowed: false, code, message, ...extra });
const REACH = new Set(["local", "regional", "national", "international", "setting-specific"]);
const FACTION_ACTIONS = new Set(["recruit", "investigate", "negotiate", "move-assets", "consolidate", "retaliate", "expand", "retreat", "wait"]);
const TARGETS = new Set(["npc", "faction"]);
const VISIBILITY = new Set(["public", "secret"]);
const KNOWLEDGE_VISIBILITY = new Set(["public", "secret", "private"]);
const LEVERAGE_EFFECTS = new Set(["consume", "expose", "obligation", "retain"]);
const SOCIAL_SKILLS = new Set(["Persuasion", "Deception", "Insight", "History"]);
const SOCIAL_ATTRIBUTES = new Set(["Presence", "Intellect", "Awareness", "Resolve", "Might", "Agility", "Endurance"]);
const SOCIAL_SOURCE_EVENT_TYPES = new Set([
  "MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed",
  "TravelLegCompleted", "EncounterEnded", "CraftingProjectCompleted",
  "MagicCastResolved", "SpellCastResolved", "FactionStandingChanged",
]);

const textOk = (value, max = 500) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const optionalText = (value, max = 500) => value === undefined || value === null || value === "" || textOk(value, max);
const listOfText = (value, maxItems = 12, maxLength = 240) =>
  Array.isArray(value) && value.length <= maxItems && value.every(item => textOk(item, maxLength));
const boundedInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const normalizeKey = value => String(value ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
const clone = value => structuredClone(value);

function initializeSocialState(state) {
  state.relationships ??= [];
  state.factions ??= [];
  state.clocks ??= [];
  state.leverage ??= [];
  state.factionTurns ??= [];
  state.socialChecks ??= [];
  return state;
}

function eventExists(state, eventId) {
  return textOk(eventId, 180) && (state.domainEvents ?? []).some(event => event.id === eventId);
}

function emit(state, type, summary, data = {}) {
  state.eventSequence = (state.eventSequence ?? 0) + 1;
  const event = {
    id: `${state.campaignId}:event:${state.eventSequence}`,
    sequence: state.eventSequence,
    type,
    summary,
    data: clone(data),
    at: new Date().toISOString(),
  };
  state.domainEvents ??= [];
  state.domainEvents.push(event);
  state.meta.updatedAt = event.at;
  return event;
}

function note(state, kind, content, details = {}) {
  state.journal ??= [];
  const row = {
    id: `${state.campaignId}:journal:${state.journal.length + 1}`,
    kind,
    text: content,
    details: clone(details),
    at: new Date().toISOString(),
    sceneId: state.scene?.id ?? null,
    chapterId: state.chapter?.id ?? null,
  };
  state.journal.push(row);
  if (state.journal.length > 1000) state.journal.splice(0, state.journal.length - 1000);
  return row;
}

function npcById(state, id) {
  return (state.npcRoster ?? []).find(npc => npc.id === id) ?? null;
}

function factionById(state, id) {
  return state.factions.find(faction => faction.id === id) ?? null;
}

function relationshipById(state, id) {
  return state.relationships.find(relationship => relationship.id === id) ?? null;
}

function clockById(state, id) {
  return state.clocks.find(clock => clock.id === id) ?? null;
}

function leverageById(state, id) {
  return state.leverage.find(item => item.id === id) ?? null;
}

function createNpcRelationship(state, payload) {
  const npc = npcById(state, payload.npcId);
  if (!npc) return NO("relationship-npc-not-found", "Choose an NPC already recorded in this campaign.");
  const subjectId = payload.subjectId ?? state.activeCharacter.id;
  if (subjectId !== state.activeCharacter.id) return NO("relationship-subject-invalid", "This solo campaign currently records player-character relationships against its one active PC.");
  if (state.relationships.some(row => row.npcId === npc.id && row.subjectId === subjectId)) {
    return NO("relationship-already-exists", "A relationship record already exists for this NPC and player character.");
  }
  const attitude = payload.attitude ?? 0;
  const trust = payload.trust ?? 0;
  if (!boundedInt(attitude, -2, 2) || !boundedInt(trust, 0, 3)) return NO("relationship-values-invalid", "Attitude must be -2 through +2; Trust must be 0 through 3.");
  if (!listOfText(payload.motives ?? [], 12) || !listOfText(payload.limits ?? [], 12)) {
    return NO("relationship-profile-invalid", "Motives and limits must be lists of up to twelve clear statements.");
  }
  if (!Array.isArray(payload.obligations ?? []) || (payload.obligations ?? []).length > 20 ||
      !(payload.obligations ?? []).every(item => item && textOk(item.description, 300) && ["owed-by-npc", "owed-to-npc", "mutual"].includes(item.direction ?? "mutual"))) {
    return NO("relationship-obligations-invalid", "Each starting obligation needs a description and a valid direction.");
  }
  if (!Array.isArray(payload.knowledge ?? []) || (payload.knowledge ?? []).length > 30 ||
      !(payload.knowledge ?? []).every(item => item && textOk(item.fact, 400) && textOk(item.source, 300) && KNOWLEDGE_VISIBILITY.has(item.visibility ?? "private"))) {
    return NO("relationship-knowledge-invalid", "Knowledge needs a fact, a credible source, and public, secret, or private visibility.");
  }
  const contact = payload.contact ?? null;
  if (contact && (!textOk(contact.role, 120) || !textOk(contact.access, 300) ||
      !["willing", "cautious", "unwilling", "unknown"].includes(contact.willingness ?? "unknown") ||
      !optionalText(contact.cost, 240))) {
    return NO("relationship-contact-invalid", "Contact records need a role, bounded access, willingness, and any plausible cost.");
  }
  const record = {
    id: payload.relationshipId ?? `${state.campaignId}:relationship:${state.relationships.length + 1}`,
    npcId: npc.id,
    npcName: npc.name,
    subjectId,
    subjectName: state.activeCharacter.name,
    attitude,
    trust,
    motives: clone(payload.motives ?? []),
    limits: clone(payload.limits ?? []),
    knownMotives: [],
    knownLimits: [],
    obligations: (payload.obligations ?? []).map((item, index) => ({
      id: item.id ?? `${payload.relationshipId ?? npc.id}:obligation:${index + 1}`,
      description: item.description.trim(),
      direction: item.direction ?? "mutual",
      status: "open",
      recordedAt: new Date().toISOString(),
    })),
    knowledge: (payload.knowledge ?? []).map(item => ({
      fact: item.fact.trim(), source: item.source.trim(), visibility: item.visibility ?? "private",
      learnedAt: new Date().toISOString(),
    })),
    contact: contact ? {
      role: contact.role.trim(), access: contact.access.trim(),
      willingness: contact.willingness ?? "unknown", cost: contact.cost?.trim() || null,
    } : null,
    history: [],
    updatedAt: new Date().toISOString(),
  };
  if (state.relationships.some(row => row.id === record.id)) return NO("relationship-id-conflict", "That relationship ID is already in use.");
  state.relationships.push(record);
  emit(state, "NpcRelationshipCreated", `${npc.name}'s relationship with ${state.activeCharacter.name} was recorded.`, { relationshipId: record.id, npcId: npc.id });
  note(state, "social", `Relationship established with ${npc.name}: Attitude ${attitude}, Trust ${trust}.`, { relationshipId: record.id });
  return OK("relationship-created", "NPC relationship record created.", { relationship: clone(record) });
}

function recordNpcRelationshipEvent(state, payload) {
  const row = relationshipById(state, payload.relationshipId);
  if (!row) return NO("relationship-not-found", "The selected NPC relationship does not exist.");
  if (!textOk(payload.event, 500) || !textOk(payload.reason, 300)) return NO("relationship-event-context-required", "Record what happened and why it meaningfully affects this relationship.");
  const sourceEvent = (state.domainEvents ?? []).find(event => event.id === payload.sourceEventId);
  const sourceEventEligible = sourceEvent && SOCIAL_SOURCE_EVENT_TYPES.has(sourceEvent.type) &&
    (sourceEvent.type !== "MixedDiceCheckResolved" || ["success", "partial", "automatic"].includes(sourceEvent.data?.outcome));
  if (!sourceEventEligible || row.history.some(item => item.sourceEventId === sourceEvent.id)) {
    return NO("relationship-source-event-invalid", "Select a new eligible recorded campaign event that supports this relationship change.");
  }
  const attitudeDelta = payload.attitudeDelta ?? 0;
  const trustDelta = payload.trustDelta ?? 0;
  if (!optionalText(payload.addMotive, 240) || !optionalText(payload.addLimit, 240)) return NO("relationship-profile-change-invalid", "A new motive or limit must be a short, meaningful statement.");
  if (!boundedInt(attitudeDelta, -4, 4) || !boundedInt(trustDelta, -3, 3) || (attitudeDelta === 0 && trustDelta === 0 && !payload.obligation && !payload.resolveObligationId && !payload.knowledge && !payload.addMotive && !payload.addLimit)) {
    return NO("relationship-change-invalid", "Record a bounded Attitude/Trust change, an obligation change, or new knowledge.");
  }
  const nextAttitude = row.attitude + attitudeDelta;
  const nextTrust = row.trust + trustDelta;
  if (!boundedInt(nextAttitude, -2, 2) || !boundedInt(nextTrust, 0, 3)) return NO("relationship-change-out-of-range", "The requested change would move Attitude or Trust outside its permitted range.");
  if (payload.obligation && (!textOk(payload.obligation.description, 300) || !["owed-by-npc", "owed-to-npc", "mutual"].includes(payload.obligation.direction ?? "mutual"))) {
    return NO("relationship-obligation-invalid", "A new obligation needs a description and direction.");
  }
  if (payload.resolveObligationId && !row.obligations.some(item => item.id === payload.resolveObligationId && item.status === "open")) {
    return NO("relationship-obligation-not-open", "The selected obligation is not open on this relationship.");
  }
  if (payload.knowledge && (!textOk(payload.knowledge.fact, 400) || !textOk(payload.knowledge.source, 300) || !KNOWLEDGE_VISIBILITY.has(payload.knowledge.visibility ?? "private"))) {
    return NO("relationship-knowledge-invalid", "New knowledge needs a fact, a credible source, and a valid visibility.");
  }
  const before = { attitude: row.attitude, trust: row.trust };
  row.attitude = nextAttitude;
  row.trust = nextTrust;
  if (payload.obligation) row.obligations.push({
    id: payload.obligation.id ?? `${row.id}:obligation:${row.obligations.length + 1}`,
    description: payload.obligation.description.trim(),
    direction: payload.obligation.direction ?? "mutual",
    status: "open",
    recordedAt: new Date().toISOString(),
  });
  if (payload.resolveObligationId) {
    const obligation = row.obligations.find(item => item.id === payload.resolveObligationId);
    obligation.status = "resolved";
    obligation.resolvedAt = new Date().toISOString();
  }
  if (payload.addMotive) {
    row.motives.push(payload.addMotive.trim());
    if (payload.motivePlayerKnown === true) {
      row.knownMotives ??= [];
      row.knownMotives.push({ fact: payload.addMotive.trim(), playerKnown: true, visibility: "revealed" });
    }
  }
  if (payload.addLimit) {
    row.limits.push(payload.addLimit.trim());
    if (payload.limitPlayerKnown === true) {
      row.knownLimits ??= [];
      row.knownLimits.push({ fact: payload.addLimit.trim(), playerKnown: true, visibility: "revealed" });
    }
  }
  if (payload.knowledge) row.knowledge.push({
    fact: payload.knowledge.fact.trim(), source: payload.knowledge.source.trim(),
    visibility: payload.knowledge.visibility ?? "private", learnedAt: new Date().toISOString(),
  });
  const history = {
    id: `${row.id}:history:${row.history.length + 1}`,
    event: payload.event.trim(), reason: payload.reason.trim(), sourceEventId: sourceEvent.id,
    attitudeDelta, trustDelta, before, after: { attitude: row.attitude, trust: row.trust },
    at: new Date().toISOString(),
  };
  row.history.push(history);
  row.updatedAt = history.at;
  emit(state, "NpcRelationshipChanged", history.event, { relationshipId: row.id, ...history, sourceEventId: sourceEvent.id });
  note(state, "social", `${row.npcName}: ${history.event} (Attitude ${row.attitude}, Trust ${row.trust}).`, { relationshipId: row.id });
  return OK("relationship-updated", "Relationship history and current values updated.", { relationship: clone(row) });
}

function recordFaction(state, payload) {
  if (!textOk(payload.name, 120) || !textOk(payload.identity, 500) || !textOk(payload.goals, 600) || !textOk(payload.methods, 500)) {
    return NO("faction-profile-required", "Faction name, identity, goals, and methods are required.");
  }
  const id = payload.factionId ?? `${state.campaignId}:faction:${state.factions.length + 1}`;
  if (state.factions.some(row => row.id === id)) return NO("faction-id-conflict", "That faction ID is already in use.");
  const reach = payload.reach ?? "local";
  if (!REACH.has(reach)) return NO("faction-reach-invalid", "Choose local, regional, national, international, or setting-specific reach.");
  const arrays = ["leadership", "internalGroups", "rivalries", "assets", "constraints", "vulnerabilities", "knownRelationships", "memberNpcIds"];
  for (const key of arrays) {
    const value = payload[key] ?? [];
    if (!Array.isArray(value) || value.length > 30) return NO("faction-list-invalid", `${key} must be a list of at most thirty records.`);
  }
  if (!(payload.leadership ?? []).every(x => typeof x === "string" && textOk(x, 180)) ||
      !(payload.internalGroups ?? []).every(x => typeof x === "string" && textOk(x, 240)) ||
      !(payload.rivalries ?? []).every(x => typeof x === "string" && textOk(x, 240)) ||
      !(payload.assets ?? []).every(x => x && textOk(x.description, 300) && ["people", "money", "territory", "knowledge", "institutions", "force", "other"].includes(x.type)) ||
      !(payload.constraints ?? []).every(x => typeof x === "string" && textOk(x, 240)) ||
      !(payload.vulnerabilities ?? []).every(x => typeof x === "string" && textOk(x, 240)) ||
      !(payload.knownRelationships ?? []).every(x => typeof x === "string" && textOk(x, 240))) {
    return NO("faction-list-invalid", "Faction leadership, rivalries, assets, constraints, vulnerabilities, or relationships contain invalid entries.");
  }
  if (!optionalText(payload.publicReputation, 200)) return NO("faction-reputation-invalid", "Public reputation must be a short text description.");
  const memberNpcIds = payload.memberNpcIds ?? [];
  if (memberNpcIds.some(npcId => !npcById(state, npcId))) return NO("faction-member-not-found", "Faction membership can only reference NPCs already in the campaign.");
  const faction = {
    id, name: payload.name.trim(), identity: payload.identity.trim(), goals: payload.goals.trim(), methods: payload.methods.trim(),
    reach, leadership: clone(payload.leadership ?? []), internalGroups: clone(payload.internalGroups ?? []), rivalries: clone(payload.rivalries ?? []),
    assets: clone(payload.assets ?? []), constraints: clone(payload.constraints ?? []),
    vulnerabilities: clone(payload.vulnerabilities ?? []), knownRelationships: clone(payload.knownRelationships ?? []),
    memberNpcIds: [...new Set(memberNpcIds)], standing: 0, publicReputation: payload.publicReputation?.trim() || "Not yet established",
    goalClockIds: [], history: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  state.factions.push(faction);
  emit(state, "FactionCreated", `Faction founded or discovered: ${faction.name}.`, { factionId: faction.id, reach });
  note(state, "world", `Faction recorded: ${faction.name}. Its standing begins at Neutral.`, { factionId: faction.id });
  return OK("faction-created", "Faction profile created.", { faction: clone(faction) });
}

function updateFactionProfile(state, payload) {
  const faction = factionById(state, payload.factionId);
  if (!faction) return NO("faction-not-found", "The selected faction does not exist.");
  if (!eventExists(state, payload.sourceEventId) || !textOk(payload.reason, 400)) {
    return NO("faction-update-evidence-required", "Faction changes must cite an existing campaign event and explain why the profile changed.");
  }
  if (faction.history.some(row => row.sourceEventId === payload.sourceEventId)) return NO("faction-profile-event-already-used", "A single campaign event cannot be counted repeatedly to rewrite this faction profile.");
  const textFields = { name: 120, identity: 500, goals: 600, methods: 500, publicReputation: 200 };
  const listFields = { leadership: 180, internalGroups: 240, rivalries: 240, constraints: 240, vulnerabilities: 240, knownRelationships: 240 };
  const changes = {};
  for (const [key, max] of Object.entries(textFields)) {
    if (Object.hasOwn(payload, key)) {
      if (!textOk(payload[key], max)) return NO("faction-update-invalid", `${key} must be a non-empty bounded description.`);
      changes[key] = payload[key].trim();
    }
  }
  if (Object.hasOwn(payload, "reach")) {
    if (!REACH.has(payload.reach)) return NO("faction-reach-invalid", "Choose a supported faction reach.");
    changes.reach = payload.reach;
  }
  for (const [key, max] of Object.entries(listFields)) {
    if (Object.hasOwn(payload, key)) {
      if (!listOfText(payload[key], 30, max)) return NO("faction-update-invalid", `${key} must be a list of up to thirty clear statements.`);
      changes[key] = clone(payload[key].map(item => item.trim()));
    }
  }
  if (Object.hasOwn(payload, "assets")) {
    if (!Array.isArray(payload.assets) || payload.assets.length > 30 ||
        !payload.assets.every(item => item && textOk(item.description, 300) && ["people", "money", "territory", "knowledge", "institutions", "force", "other"].includes(item.type))) {
      return NO("faction-assets-invalid", "Faction assets need a valid asset type and clear description.");
    }
    changes.assets = clone(payload.assets);
  }
  if (Object.hasOwn(payload, "memberNpcIds")) {
    if (!Array.isArray(payload.memberNpcIds) || payload.memberNpcIds.length > 50 ||
        payload.memberNpcIds.some(id => !npcById(state, id))) return NO("faction-member-not-found", "Every faction member must be an NPC recorded in this campaign.");
    changes.memberNpcIds = [...new Set(payload.memberNpcIds)];
  }
  if (!Object.keys(changes).length) return NO("faction-update-empty", "Provide at least one faction profile field to update.");
  const before = {};
  for (const key of Object.keys(changes)) before[key] = clone(faction[key]);
  Object.assign(faction, changes);
  const history = {
    id: `${faction.id}:profile:${faction.history.length + 1}`,
    type: "profile-update", reason: payload.reason.trim(), sourceEventId: payload.sourceEventId,
    before, after: clone(changes), at: new Date().toISOString(),
  };
  faction.history.push(history);
  faction.updatedAt = history.at;
  emit(state, "FactionProfileUpdated", `${faction.name} changed following a campaign event.`, { factionId: faction.id, ...history });
  note(state, "world", `Faction profile updated: ${faction.name}. ${history.reason}`, { factionId: faction.id, sourceEventId: payload.sourceEventId });
  return OK("faction-profile-updated", "Faction profile updated from a cited campaign event.", { faction: clone(faction), changes: clone(changes) });
}

function setFactionStanding(state, payload) {
  const faction = factionById(state, payload.factionId);
  if (!faction) return NO("faction-not-found", "The selected faction does not exist.");
  if (!boundedInt(payload.value, -3, 3) || !textOk(payload.reason, 400) || !eventExists(state, payload.sourceEventId)) {
    return NO("faction-standing-evidence-required", "Set a standing from -3 to +3, explain the meaningful event, and cite an existing campaign event.");
  }
  if (faction.history.some(row => row.sourceEventId === payload.sourceEventId)) return NO("faction-standing-event-already-used", "A single campaign event cannot be counted repeatedly to change this faction's Standing.");
  const delta = payload.value - faction.standing;
  if (delta === 0) return NO("faction-standing-unchanged", "Faction Standing is already at that value.");
  if (Math.abs(delta) > 1 && payload.extraordinaryEvent !== true) {
    return NO("faction-standing-extraordinary-required", "A change greater than one step requires an explicitly extraordinary campaign event.");
  }
  const before = faction.standing;
  faction.standing = payload.value;
  const history = {
    id: `${faction.id}:standing:${faction.history.length + 1}`,
    before, after: faction.standing, delta, reason: payload.reason.trim(),
    sourceEventId: payload.sourceEventId, at: new Date().toISOString(),
  };
  faction.history.push(history);
  faction.updatedAt = history.at;
  emit(state, "FactionStandingChanged", `${faction.name} Standing changed from ${before} to ${faction.standing}.`, { factionId: faction.id, ...history });
  note(state, "social", `${faction.name} Standing: ${faction.standing} (${faction.standing < 0 ? "Hostile" : faction.standing > 0 ? "Favorable" : "Neutral"} disposition).`, { factionId: faction.id, sourceEventId: payload.sourceEventId });
  return OK("faction-standing-changed", "Faction Standing updated from a cited campaign event.", { standing: faction.standing, delta });
}

function recordLeverage(state, payload) {
  if (!TARGETS.has(payload.targetType)) return NO("leverage-target-type-invalid", "Leverage must be recognized by a specific NPC or faction.");
  const target = payload.targetType === "npc" ? npcById(state, payload.targetId) : factionById(state, payload.targetId);
  if (!target) return NO("leverage-target-not-found", "The NPC or faction that recognizes this leverage must exist.");
  if (!textOk(payload.description, 400) || !textOk(payload.source, 300) || !textOk(payload.supportedRequest, 300) ||
      !eventExists(state, payload.sourceEventId) || !Array.isArray(payload.recognizedBy) || !payload.recognizedBy.includes(payload.targetId) ||
      !VISIBILITY.has(payload.visibility ?? "private")) {
    return NO("leverage-evidence-or-scope-invalid", "Leverage needs a source event, source description, named holder of recognition, visibility, and one specific supported request.");
  }
  const id = payload.leverageId ?? `${state.campaignId}:leverage:${state.leverage.length + 1}`;
  if (state.leverage.some(row => row.id === id)) return NO("leverage-id-conflict", "That leverage ID is already in use.");
  const item = {
    id, targetType: payload.targetType, targetId: payload.targetId, targetName: target.name,
    holderId: state.activeCharacter.id, description: payload.description.trim(),
    source: payload.source.trim(), sourceEventId: payload.sourceEventId,
    recognizedBy: [...new Set(payload.recognizedBy)],
    supportedRequest: payload.supportedRequest.trim(), visibility: payload.visibility ?? "private",
    status: "active", uses: [], createdAt: new Date().toISOString(),
  };
  state.leverage.push(item);
  emit(state, "LeverageRecorded", `Leverage recorded: ${item.description}.`, { leverageId: id, targetId: item.targetId, sourceEventId: item.sourceEventId });
  note(state, "social", `A specific bargaining asset was recorded with ${target.name}: ${item.supportedRequest}.`, { leverageId: id });
  return OK("leverage-recorded", "Leverage recorded with its source, recognition, visibility, and narrow request scope.", { leverage: clone(item) });
}

function applyLeverage(state, payload) {
  const item = leverageById(state, payload.leverageId);
  if (!item) return NO("leverage-not-found", "The selected leverage record does not exist.");
  if (item.status !== "active") return NO("leverage-unavailable", "This leverage has already been consumed, exposed, or otherwise closed.");
  if (!textOk(payload.request, 300) || normalizeKey(payload.request) !== normalizeKey(item.supportedRequest)) {
    return NO("leverage-scope-mismatch", "This leverage is tied to a specific request and cannot be spent on an unrelated demand.");
  }
  if (!["consume", "expose", "obligation", "retain"].includes(payload.effect ?? "consume")) return NO("leverage-effect-invalid", "Choose consume, expose, obligation, or retain.");
  if (!textOk(payload.outcome, 300) || !textOk(payload.reason, 300)) return NO("leverage-use-context-required", "Record the immediate outcome and why this leverage is relevant.");
  if ((payload.effect ?? "consume") === "obligation" && !textOk(payload.obligation, 300)) return NO("leverage-obligation-required", "A new obligation must be described when leverage creates one.");
  const use = {
    id: `${item.id}:use:${item.uses.length + 1}`, request: item.supportedRequest,
    effect: payload.effect ?? "consume", outcome: payload.outcome.trim(), reason: payload.reason.trim(),
    at: new Date().toISOString(),
  };
  item.uses.push(use);
  if (use.effect === "consume") item.status = "consumed";
  if (use.effect === "expose") { item.status = "exposed"; item.exposedAt = use.at; }
  if (use.effect === "obligation") {
    item.status = "converted-to-obligation";
    item.obligation = { description: payload.obligation.trim(), status: "open", recordedAt: use.at };
  }
  emit(state, "LeverageApplied", `Leverage used in a negotiation: ${item.description}.`, { leverageId: item.id, ...use });
  note(state, "social", `Leverage applied to its supported request: ${use.outcome}.`, { leverageId: item.id, effect: use.effect });
  return OK("leverage-applied", "Leverage applied only to its recorded request.", { leverage: clone(item), use: clone(use) });
}

function createGoalClock(state, payload) {
  const faction = payload.factionId ? factionById(state, payload.factionId) : null;
  if (payload.factionId && !faction) return NO("clock-faction-not-found", "The clock's faction does not exist.");
  if (!textOk(payload.name, 140) || !textOk(payload.goal, 400) ||
      ![4, 6, 8].includes(payload.segments) || !textOk(payload.nextMilestone, 300) ||
      !textOk(payload.completionOutcome, 400) || !listOfText(payload.visibleSigns ?? [], 12)) {
    return NO("clock-definition-invalid", "A clock needs a name, goal, 4/6/8 segments, visible signs, next milestone, and completion outcome.");
  }
  const id = payload.clockId ?? `${state.campaignId}:clock:${state.clocks.length + 1}`;
  if (state.clocks.some(row => row.id === id)) return NO("clock-id-conflict", "That clock ID is already in use.");
  const clock = {
    id, name: payload.name.trim(), goal: payload.goal.trim(),
    ownerType: faction ? "faction" : "world", factionId: faction?.id ?? null,
    factionName: faction?.name ?? null,
    segments: payload.segments, progress: 0, status: "active",
    visibleSigns: clone(payload.visibleSigns ?? []), nextMilestone: payload.nextMilestone.trim(),
    completionOutcome: payload.completionOutcome.trim(), advances: [],
    createdAt: new Date().toISOString(), completedAt: null,
  };
  state.clocks.push(clock);
  if (faction) { faction.goalClockIds ??= []; faction.goalClockIds.push(id); }
  emit(state, "GoalClockCreated", `Goal clock created: ${clock.name}.`, { clockId: id, factionId: clock.factionId, segments: clock.segments });
  note(state, "world", `A ${clock.segments}-segment goal clock is now active: ${clock.goal}.`, { clockId: id });
  return OK("goal-clock-created", "Goal clock created.", { clock: clone(clock) });
}

function advanceGoalClock(state, payload) {
  const clock = clockById(state, payload.clockId);
  if (!clock) return NO("goal-clock-not-found", "The selected goal clock does not exist.");
  if (clock.status !== "active") return NO("goal-clock-not-active", "Only active goal clocks can advance.");
  const segments = payload.segments ?? 1;
  if (!boundedInt(segments, 1, 2) || !eventExists(state, payload.triggerEventId) || !textOk(payload.explanation, 400)) {
    return NO("goal-clock-trigger-required", "Advance 1–2 segments only with an existing campaign event and a clear explanation of the causal link.");
  }
  if (segments === 2 && payload.majorBreakthrough !== true) return NO("goal-clock-breakthrough-required", "Two segments require an explicitly recorded major breakthrough.");
  if (clock.advances.some(row => row.triggerEventId === payload.triggerEventId)) {
    return NO("goal-clock-trigger-already-used", "That event has already advanced this clock.");
  }
  if (clock.progress + segments > clock.segments) return NO("goal-clock-overflow", "Progress cannot exceed the clock's segment count.");
  const before = clock.progress;
  clock.progress += segments;
  const advance = {
    id: `${clock.id}:advance:${clock.advances.length + 1}`,
    before, after: clock.progress, segments, triggerEventId: payload.triggerEventId,
    explanation: payload.explanation.trim(), majorBreakthrough: segments === 2,
    at: new Date().toISOString(),
  };
  clock.advances.push(advance);
  if (clock.progress === clock.segments) {
    clock.status = "completed";
    clock.completedAt = advance.at;
  }
  emit(state, "GoalClockAdvanced", `${clock.name} advanced ${segments} segment(s) to ${clock.progress}/${clock.segments}.`, { clockId: clock.id, ...advance, completionOutcome: clock.status === "completed" ? clock.completionOutcome : null });
  note(state, "world", clock.status === "completed"
    ? `Goal clock completed: ${clock.completionOutcome}`
    : `${clock.name}: ${clock.progress}/${clock.segments}. ${clock.nextMilestone}`,
  { clockId: clock.id, triggerEventId: payload.triggerEventId });
  return OK(clock.status === "completed" ? "goal-clock-completed" : "goal-clock-advanced", clock.status === "completed" ? clock.completionOutcome : "Goal clock advanced from a cited event.", { clock: clone(clock) });
}

function recordFactionTurn(state, payload) {
  const faction = factionById(state, payload.factionId);
  if (!faction) return NO("faction-not-found", "The selected faction does not exist.");
  if (!textOk(payload.intervalId, 120) || !FACTION_ACTIONS.has(payload.action) ||
      !textOk(payload.rationale, 400) || !textOk(payload.outcome, 400)) {
    return NO("faction-turn-invalid", "A faction turn needs a strategic interval, grounded action, rationale, and outcome.");
  }
  const expectedInterval = `day:${state.worldTime?.day}:watch:${state.worldTime?.watch}`;
  if (payload.intervalId !== expectedInterval) {
    return NO("faction-turn-interval-invalid", "A faction turn must use the current canonical in-world downtime interval: " + expectedInterval + ".");
  }
  const sourceEvent = (state.domainEvents ?? []).find(event => event.id === payload.sourceEventId);
  const sourceEventEligible = sourceEvent && SOCIAL_SOURCE_EVENT_TYPES.has(sourceEvent.type) &&
    (sourceEvent.type !== "MixedDiceCheckResolved" || ["success", "partial", "automatic"].includes(sourceEvent.data?.outcome));
  if (!sourceEventEligible || (state.factionTurns ?? []).some(turn => turn.sourceEventId === sourceEvent.id)) {
    return NO("faction-turn-source-event-invalid", "Select a new eligible recorded campaign event that supports this faction turn.");
  }
  if (state.factionTurns.some(turn => turn.factionId === faction.id && turn.intervalId === payload.intervalId)) {
    return NO("faction-turn-already-recorded", "This faction already has a turn recorded for that strategic interval.");
  }
  const turn = {
    id: `${faction.id}:turn:${state.factionTurns.length + 1}`,
    factionId: faction.id, intervalId: payload.intervalId, action: payload.action,
    rationale: payload.rationale.trim(), outcome: payload.outcome.trim(), sourceEventId: sourceEvent.id,
    affectedNpcIds: Array.isArray(payload.affectedNpcIds) ? [...new Set(payload.affectedNpcIds.filter(id => npcById(state, id)))] : [],
    at: new Date().toISOString(),
  };
  state.factionTurns.push(turn);
  faction.history.push({ type: "turn", turnId: turn.id, intervalId: turn.intervalId, action: turn.action, outcome: turn.outcome, at: turn.at });
  faction.updatedAt = turn.at;
  const event = emit(state, "FactionTurnResolved", `${faction.name} acts: ${turn.action}.`, { ...turn });
  turn.eventId = event.id;
  note(state, "world", `${faction.name} ${turn.action}: ${turn.outcome}`, { factionId: faction.id, eventId: event.id });
  return OK("faction-turn-recorded", "Faction strategic action recorded once for this interval.", { turn: clone(turn), eventId: event.id });
}

function resolveSocialCheck(state, payload) {
  const npc = npcById(state, payload.npcId);
  if (!npc) return NO("social-target-not-found", "Social resolution currently requires a recorded NPC target.");
  if (payload.factionId && !factionById(state, payload.factionId)) return NO("social-faction-not-found", "The selected faction does not exist.");
  if (!SOCIAL_ATTRIBUTES.has(payload.attribute) || !Object.hasOwn(state.activeCharacter.skills ?? {}, payload.skill) ||
      !Object.hasOwn(DIFFICULTY_TARGETS, payload.difficulty) ||
      !textOk(payload.request, 400) || !textOk(payload.otherSideWants, 300) ||
      !textOk(payload.otherSideFears, 300) || !textOk(payload.offer, 300) ||
      !textOk(payload.riskThreat, 300) || !textOk(payload.stakes, 500) ||
      !textOk(payload.successConsequence, 300) || !textOk(payload.partialConsequence, 300) ||
      !textOk(payload.failureConsequence, 300) || !textOk(payload.approachKey, 100) ||
      !textOk(payload.limitsConcern, 300)) {
    return NO("social-check-context-required", "State the request, the other side's wants and fears, offer or threat, stakes, consequences, approach, and the NPC's limits before rolling.");
  }
  const relationship = state.relationships.find(row => row.npcId === npc.id && row.subjectId === state.activeCharacter.id) ?? null;
  if (relationship?.limits?.length && !textOk(payload.limitsConcern, 300)) {
    return NO("social-limits-must-be-addressed", "Address the NPC's established limits before resolving an influence attempt.");
  }
  const leverageIds = payload.leverageIds ?? [];
  if (!Array.isArray(leverageIds) || new Set(leverageIds).size !== leverageIds.length) return NO("social-leverage-invalid", "Leverage references must be a unique list of recorded items.");
  const terms = JSON.stringify({
    approachKey: normalizeKey(payload.approachKey),
    request: normalizeKey(payload.request),
    offer: normalizeKey(payload.offer),
    riskThreat: normalizeKey(payload.riskThreat),
    leverageIds: [...leverageIds].sort(),
  });
  const previousFailure = state.socialChecks.findLast(row => row.npcId === npc.id && row.terms === terms && row.outcome === "failure");
  if (previousFailure) return NO("social-approach-already-failed", "The same failed approach cannot be repeated. Change the offer, evidence, leverage, threat, or circumstances first.");
  if (payload.leverageIds && (!Array.isArray(payload.leverageIds) || payload.leverageIds.some(id => {
    const item = leverageById(state, id);
    return !item || item.status !== "active" || item.targetId !== npc.id || item.targetType !== "npc" || normalizeKey(item.supportedRequest) !== normalizeKey(payload.request);
  }))) return NO("social-leverage-invalid", "Every leverage item used in this NPC approach must be active and recognized by this NPC.");
  const pc = state.activeCharacter;
  const skillRank=pc.skills[payload.skill];
  let skillDice=[...(SKILL_DICE_BY_RANK[skillRank]??[])], specializationRecord=null;
  const scopeEvidence=[payload.approachKey,payload.request,payload.offer,payload.otherSideWants,payload.otherSideFears,payload.scopeEvidence??""].join(" ");
  const specializationChoice=findApplicableSpecialization(pc,payload.skill,scopeEvidence,payload.specializationId??null);
  if(!specializationChoice.allowed)return NO(specializationChoice.code,specializationChoice.message,{choices:specializationChoice.choices??[]});
  if(specializationChoice.specialization){
    const applied=applySpecializationDieUpgrade({character:pc,skill:payload.skill,specializationId:specializationChoice.specialization.id,skillDice,scopeEvidence});
    if(!applied.allowed)return NO(applied.code,applied.message);
    skillDice=applied.skillDice;specializationRecord=applied.specialization;
  }
  const check = resolvePoolCheck({
    attributeRank: pc.attributes[payload.attribute],
    skillRank,
    difficulty: payload.difficulty,
    partialAllowed: payload.partialAllowed === true,
    rngState: state.rng.state,
    skillDiceOverride:specializationRecord?skillDice:undefined,
  });
  if (check.possible && check.outcome !== "automatic") {
    state.rng.state = check.rngState;
    state.rng.drawCount += check.rolls.length;
  }
  let outcome = check.outcome;
  let opposed = null;
  if (payload.opposed === true && check.possible && check.outcome !== "automatic") {
    const npcAttribute = payload.opposedAttribute ?? (payload.skill === "Deception" ? "Awareness" : "Presence");
    const npcSkill = payload.opposedSkill ?? (payload.skill === "Deception" ? "Insight" : "Persuasion");
    const attributeRank = npc.attributes?.[npcAttribute];
    const skillRank = npc.skills?.[npcSkill];
    if (!SOCIAL_ATTRIBUTES.has(npcAttribute) || !Number.isInteger(attributeRank) || attributeRank < 1 || attributeRank > 5 ||
        !Object.hasOwn(npc.skills ?? {}, npcSkill) || !Number.isInteger(skillRank) || skillRank < 0 || skillRank > 6) {
      return NO("social-opposition-profile-invalid", "The NPC lacks a valid Attribute and Skill for an opposed social check.");
    }
    const defense = resolvePoolCheck({ attributeRank, skillRank, targetSuccesses: 1, rngState: state.rng.state });
    if (defense.possible) {
      state.rng.state = defense.rngState;
      state.rng.drawCount += defense.rolls.length;
      opposed = { attribute: npcAttribute, skill: npcSkill, successes: defense.successes, rolls: clone(defense.rolls) };
      outcome = check.successes > defense.successes ? "success" : check.successes === defense.successes && check.outcome === "partial" ? "partial" : "failure";
    }
  }
  if (outcome === "automatic") outcome = "success";
  const violatesLimit = payload.coreLimitConflict === true;
  const resultScope = violatesLimit && outcome === "success"
    ? "bounded-success-only; no compelled action that violates the NPC's stated limit"
    : outcome === "success" ? "immediate concession only; no automatic loyalty or lasting relationship increase" : "apply only the declared partial or failure consequence";
  const row = {
    id: `${state.campaignId}:social-check:${state.socialChecks.length + 1}`,
    npcId: npc.id, npcName: npc.name, factionId: payload.factionId ?? null,
    attribute: payload.attribute, skill: payload.skill, difficulty: payload.difficulty,
    request: payload.request.trim(), otherSideWants: payload.otherSideWants.trim(), otherSideFears: payload.otherSideFears.trim(),
    offer: payload.offer.trim(), riskThreat: payload.riskThreat.trim(), stakes: payload.stakes.trim(),
    successConsequence: payload.successConsequence.trim(), partialConsequence: payload.partialConsequence.trim(),
    failureConsequence: payload.failureConsequence.trim(), limitsConcern: payload.limitsConcern.trim(),
    coreLimitConflict: violatesLimit, resultScope, opposed, partialAllowed: payload.partialAllowed === true,
    rolls: clone(check.rolls), successes: check.successes, targetSuccesses: check.targetSuccesses,
    outcome, approachKey: payload.approachKey.trim(), terms,
    leverageIds: clone(payload.leverageIds ?? []), specialization:specializationRecord, at: new Date().toISOString(),
  };
  state.socialChecks.push(row);
  emit(state, "SocialCheckResolved", `${npc.name}: ${outcome} social outcome.`, { socialCheckId: row.id, npcId: npc.id, outcome, successes: row.successes, targetSuccesses: row.targetSuccesses, resultScope });
  note(state, "social", outcome === "success" ? row.successConsequence : outcome === "partial" ? row.partialConsequence : row.failureConsequence, { socialCheckId: row.id, outcome, resultScope });
  return OK("social-check-resolved", "Social check resolved without automatically changing Attitude, Trust, or faction Standing.", { socialCheck: clone(row), rngState: state.rng.state });
}

export function reduceSocialCommand(state, type, payload = {}) {
  initializeSocialState(state);
  switch (type) {
    case "createNpcRelationship": return createNpcRelationship(state, payload);
    case "recordNpcRelationshipEvent": return recordNpcRelationshipEvent(state, payload);
    case "recordFaction": return recordFaction(state, payload);
    case "updateFactionProfile": return updateFactionProfile(state, payload);
    case "setFactionStanding": return setFactionStanding(state, payload);
    case "recordLeverage": return recordLeverage(state, payload);
    case "applyLeverage": return applyLeverage(state, payload);
    case "createGoalClock": return createGoalClock(state, payload);
    case "advanceGoalClock": return advanceGoalClock(state, payload);
    case "recordFactionTurn": return recordFactionTurn(state, payload);
    case "resolveSocialCheck": return resolveSocialCheck(state, payload);
    default: return NO("unknown-social-command", `Unsupported social command: ${String(type)}`);
  }
}

export function socialView(state) {
  initializeSocialState(state);
  return {
    relationships: clone(state.relationships),
    factions: clone(state.factions),
    leverage: clone(state.leverage),
    clocks: clone(state.clocks),
    factionTurns: clone(state.factionTurns),
    socialChecks: clone(state.socialChecks),
  };
}
