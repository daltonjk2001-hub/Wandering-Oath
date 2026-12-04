import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { resolvePoolCheck } from "../src/dice.mjs";

let dir;
let serial = 0;
test.beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "wandering-oath-stage32-")); });
test.afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function buildService() {
  return new RpgCommandService(new JsonFileCampaignStore(dir), {
    initialStateFactory: () => { throw new Error("Unexpected campaign seed."); },
  });
}
async function campaign(archetype = "envoy", seed = 12345) {
  const campaignId = `stage32-${++serial}`;
  const state = createCampaignState({ campaignId, campaignName: "Stage 32 Test", characterName: "Test PC", archetype, seed });
  const service = buildService();
  assert.equal((await service.createCampaign(state)).allowed, true);
  return { campaignId, state, service };
}
async function dispatch(api, campaignId, type, payload = {}) {
  const response = await api.dispatch(campaignId, type, payload);
  return response;
}
async function addNpc(api, campaignId, overrides = {}) {
  const result = await dispatch(api, campaignId, "addNpc", {
    id: `npc-${++serial}`, name: "Mara Venn", role: "Harbor factor",
    attributes: { Presence: 2, Awareness: 3, Intellect: 2, Resolve: 2 },
    skills: { Persuasion: 2, Insight: 3, Deception: 1, History: 1 },
    ...overrides,
  });
  assert.equal(result.allowed, true, JSON.stringify(result));
  return result.npc;
}
async function recordEvent(api, campaignId, text = "The PC returned the harbor ledger intact.") {
  const result = await dispatch(api, campaignId, "addJournalNote", { text });
  assert.equal(result.allowed, true);
  return (await api.load(campaignId)).state.domainEvents.at(-1).id;
}
async function recordEligibleEvent(api, campaignId) {
  let loaded = await api.load(campaignId);
  if (!loaded.state.chapter.active) {
    await dispatch(api, campaignId, "startSession");
    loaded = await api.load(campaignId);
  }
  const discovery = await dispatch(api, campaignId, "generateWorldDiscovery", { type: "location" }, loaded.revision);
  assert.equal(discovery.allowed, true, JSON.stringify(discovery));
  return (await api.load(campaignId)).state.domainEvents.filter(event => event.type === "WorldDiscoveryGenerated").at(-1).id;
}
function findSeed(attributeRank, skillRank, target, expected) {
  for (let seed = 1; seed < 200000; seed++) {
    const result = resolvePoolCheck({ attributeRank, skillRank, targetSuccesses: target, rngState: seed });
    if (result.possible && result.outcome === expected) return seed;
  }
  throw new Error(`No seed found for ${expected}.`);
}

test("new campaigns initialize dedicated Stage 32 social/world ledgers without changing the solo party model", async () => {
  const { campaignId, service } = await campaign("scout", 10);
  const loaded = await service.load(campaignId);
  assert.deepEqual(loaded.state.relationships, []);
  assert.deepEqual(loaded.state.factions, []);
  assert.deepEqual(loaded.state.clocks, []);
  assert.deepEqual(loaded.state.leverage, []);
  assert.deepEqual(loaded.state.factionTurns, []);
  assert.deepEqual(loaded.state.socialChecks, []);
  assert.deepEqual(loaded.state.party, []);
});

test("NPC relationships keep Attitude and Trust separate and persist motives, limits, obligations, and sourced knowledge", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const created = await dispatch(service, campaignId, "createNpcRelationship", {
    npcId: npc.id, attitude: 2, trust: 0,
    motives: ["Keep the harbor workers safe", "Protect the family business"],
    limits: ["Will not betray the dockworkers", "Will not harm children"],
    obligations: [{ description: "Mara owes the PC a safe passage", direction: "owed-by-npc" }],
    knowledge: [{ fact: "The night watch changed its route", source: "Mara witnessed the patrol", visibility: "secret" }],
    contact: { role: "Harbor factor", access: "Can arrange a meeting with dock foremen", willingness: "cautious", cost: "A favor for the workers" },
  });
  assert.equal(created.allowed, true, JSON.stringify(created));
  assert.equal(created.relationship.attitude, 2);
  assert.equal(created.relationship.trust, 0);
  assert.equal(created.relationship.contact.willingness, "cautious");
  const sourceEventId = await recordEligibleEvent(service, campaignId);
  const changed = await dispatch(service, campaignId, "recordNpcRelationshipEvent", {
    relationshipId: created.relationship.id, sourceEventId,
    event: "The PC protected Mara's workers during the warehouse fire.",
    reason: "The PC accepted personal risk to protect people Mara values.",
    attitudeDelta: -1, trustDelta: 2,
    obligation: { description: "Mara will introduce the PC to the watch captain", direction: "owed-by-npc" },
    knowledge: { fact: "The watch captain meets at dawn", source: "Mara's direct introduction", visibility: "private" },
  });
  assert.equal(changed.allowed, true, JSON.stringify(changed));
  assert.equal(changed.relationship.attitude, 1);
  assert.equal(changed.relationship.trust, 2);
  assert.equal(changed.relationship.history.length, 1);
  const reloaded = await buildService().load(campaignId);
  assert.equal(reloaded.state.relationships[0].obligations.length, 2);
  assert.equal(reloaded.state.relationships[0].knowledge.length, 2);
});

test("NPC relationship creation rejects invalid scales, duplicates, and ungrounded subject identities", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const invalid = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, attitude: 3, trust: 4 });
  assert.equal(invalid.code, "relationship-values-invalid");
  const wrongSubject = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, subjectId: "invented-pc" });
  assert.equal(wrongSubject.code, "relationship-subject-invalid");
  const first = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, attitude: -1, trust: 3 });
  assert.equal(first.allowed, true);
  const duplicate = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id });
  assert.equal(duplicate.code, "relationship-already-exists");
});

test("relationship changes cannot push Attitude or Trust beyond their scales", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const relation = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, attitude: 2, trust: 3 });
  const result = await dispatch(service, campaignId, "recordNpcRelationshipEvent", {
    relationshipId: relation.relationship.id, event: "A public insult", reason: "The NPC was deliberately humiliated.", sourceEventId: await recordEligibleEvent(service, campaignId), attitudeDelta: 1,
  });
  assert.equal(result.code, "relationship-change-out-of-range");
});

test("factions persist identity, leadership, reach, assets, constraints, vulnerabilities, rivalries, and membership", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const created = await dispatch(service, campaignId, "recordFaction", {
    factionId: "harbor-guild", name: "Lantern Harbor Guild",
    identity: "A workers' and merchants' mutual protection society.",
    goals: "Keep the harbor open and independent.",
    methods: "Collective bargaining, watch patrols, and control of dock access.",
    reach: "regional", leadership: ["Mara Venn — factor", "Three elected dock wardens"],
    internalGroups: ["Night Watch Committee", "Mutual-Aid Circle"],
    rivalries: ["Customs Office", "Salt Road Syndicate"],
    assets: [{ type: "people", description: "Two hundred sworn harbor workers" }, { type: "territory", description: "Control of the east quay warehouses" }],
    constraints: ["Cannot close the harbor during winter supply season"],
    vulnerabilities: ["Leadership depends on a fragile mutual-aid fund"],
    knownRelationships: ["Longstanding non-aggression pact with the river ferrymen"],
    memberNpcIds: [npc.id], publicReputation: "Practical, protective, and difficult to intimidate",
  });
  assert.equal(created.allowed, true, JSON.stringify(created));
  assert.equal(created.faction.standing, 0);
  assert.equal(created.faction.assets.length, 2);
  assert.deepEqual(created.faction.internalGroups, ["Night Watch Committee", "Mutual-Aid Circle"]);
  assert.deepEqual(created.faction.memberNpcIds, [npc.id]);
  assert.equal((await buildService().load(campaignId)).state.factions[0].reach, "regional");
});

test("faction profiles evolve through event-grounded updates, including membership, assets and rivalries", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "profile-guild", name: "Quay Guild", identity: "A dockside mutual-aid society",
    goals: "Keep the harbor open", methods: "Collective bargaining", reach: "local",
  });
  const sourceEventId = await recordEvent(service, campaignId, "Mara was elected as a guild warden.");
  const updated = await dispatch(service, campaignId, "updateFactionProfile", {
    factionId: faction.faction.id, sourceEventId,
    reason: "The election changed the guild leadership and membership.",
    leadership: ["Mara Venn — elected warden"],
    internalGroups: ["River Pilots"],
    memberNpcIds: [npc.id],
    rivalries: ["Customs Office"],
    assets: [{ type: "people", description: "Two hundred harbor workers" }],
    vulnerabilities: ["The mutual-aid fund is undercapitalized"],
  });
  assert.equal(updated.allowed, true, JSON.stringify(updated));
  assert.deepEqual(updated.faction.memberNpcIds, [npc.id]);
  assert.equal(updated.faction.leadership[0], "Mara Venn — elected warden");
  assert.deepEqual(updated.faction.internalGroups, ["River Pilots"]);
  assert.equal(updated.faction.history.length, 1);
  const reloaded = await buildService().load(campaignId);
  assert.equal(reloaded.state.factions[0].assets[0].description, "Two hundred harbor workers");
  const reuse = await dispatch(service, campaignId, "updateFactionProfile", {
    factionId: faction.faction.id, sourceEventId, reason: "Try to count the same event again.", goals: "Control the entire port",
  });
  assert.equal(reuse.allowed, false);
});

test("Faction Standing is event-grounded, distinct from a leader's personal attitude, and extraordinary changes need explicit grounds", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const relation = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, attitude: -2, trust: 1 });
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "guild", name: "Quay Guild", identity: "Harbor guild", goals: "Protect trade", methods: "Negotiation", reach: "local",
  });
  const noEvidence = await dispatch(service, campaignId, "setFactionStanding", { factionId: "guild", value: 1, reason: "Good impression" });
  assert.equal(noEvidence.code, "faction-standing-evidence-required");
  const sourceEventId = await recordEvent(service, campaignId, "The PC exposed a corrupt customs levy.");
  const improved = await dispatch(service, campaignId, "setFactionStanding", { factionId: "guild", value: 1, reason: "The evidence protected the guild's trade rights.", sourceEventId });
  assert.equal(improved.allowed, true);
  const reusedEvidence = await dispatch(service, campaignId, "setFactionStanding", { factionId: "guild", value: 2, reason: "Reuse the same evidence.", sourceEventId, extraordinaryEvent: true });
  assert.equal(reusedEvidence.code, "faction-standing-event-already-used");
  const extraordinaryEventId = await recordEvent(service, campaignId, "The PC ended the blockade and saved the winter fleet.");
  const multiStep = await dispatch(service, campaignId, "setFactionStanding", { factionId: "guild", value: 3, reason: "The PC ended the blockade.", sourceEventId: extraordinaryEventId });
  assert.equal(multiStep.code, "faction-standing-extraordinary-required");
  const extraordinary = await dispatch(service, campaignId, "setFactionStanding", { factionId: "guild", value: 3, reason: "The PC ended the blockade and saved the winter fleet.", sourceEventId: extraordinaryEventId, extraordinaryEvent: true });
  assert.equal(extraordinary.allowed, true);
  const saved = await service.load(campaignId);
  assert.equal(saved.state.factions[0].standing, 3);
  assert.equal(saved.state.relationships[0].attitude, -2);
  assert.equal(relation.relationship.trust, 1);
});

test("Leverage is tied to a recognized target and one exact supported request; unrelated requests cannot spend it", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const sourceEventId = await recordEvent(service, campaignId, "Mara's ledger proves the harbor watch falsified its report.");
  const created = await dispatch(service, campaignId, "recordLeverage", {
    leverageId: "watch-ledger", targetType: "npc", targetId: npc.id,
    description: "Verified copy of the falsified watch ledger",
    source: "Copied from the public harbor registry and verified by Mara",
    sourceEventId, recognizedBy: [npc.id], visibility: "secret",
    supportedRequest: "Introduce the PC to the harbor watch captain",
  });
  assert.equal(created.allowed, true, JSON.stringify(created));
  const unrelated = await dispatch(service, campaignId, "applyLeverage", {
    leverageId: "watch-ledger", request: "Hand over the entire guild treasury", effect: "consume",
    outcome: "Mara provides the treasury", reason: "The ledger is unrelated to treasury ownership",
  });
  assert.equal(unrelated.code, "leverage-scope-mismatch");
  const applied = await dispatch(service, campaignId, "applyLeverage", {
    leverageId: "watch-ledger", request: "Introduce the PC to the harbor watch captain",
    effect: "obligation", obligation: "Mara expects the PC to protect the ledger source",
    outcome: "Mara agrees to arrange the introduction", reason: "The evidence directly supports this request",
  });
  assert.equal(applied.allowed, true);
  assert.equal(applied.leverage.status, "converted-to-obligation");
  const duplicate = await dispatch(service, campaignId, "applyLeverage", {
    leverageId: "watch-ledger", request: "Introduce the PC to the harbor watch captain",
    effect: "consume", outcome: "Repeat introduction", reason: "Replay",
  });
  assert.equal(duplicate.code, "leverage-unavailable");
});

test("leverage cannot be fabricated without a real source event or target recognition", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const missing = await dispatch(service, campaignId, "recordLeverage", {
    targetType: "npc", targetId: npc.id, description: "A secret", source: "Unknown source",
    sourceEventId: "invented-event", recognizedBy: [npc.id], supportedRequest: "Arrange a meeting",
  });
  assert.equal(missing.code, "leverage-evidence-or-scope-invalid");
});

test("goal clocks support 4, 6, and 8 segments, advance only from cited events, and preserve milestone/completion consequences", async () => {
  const { campaignId, service } = await campaign();
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "syndicate", name: "Salt Road Syndicate", identity: "Smugglers", goals: "Control the river tolls", methods: "Bribery", reach: "regional",
  });
  const short = await dispatch(service, campaignId, "createGoalClock", {
    clockId: "short-clock", factionId: faction.faction.id, name: "Bribe the quay clerk",
    goal: "Secure control of the east quay ledger", segments: 4, visibleSigns: ["Clerk avoids questions", "Night meetings increase"],
    nextMilestone: "The clerk accepts the first payment", completionOutcome: "The syndicate controls the quay ledger",
  });
  const regional = await dispatch(service, campaignId, "createGoalClock", {
    clockId: "regional-clock", factionId: faction.faction.id, name: "Control the river tolls",
    goal: "Replace the official toll collectors", segments: 6, visibleSigns: ["Collectors receive threats"],
    nextMilestone: "Two collectors resign", completionOutcome: "The syndicate operates the river tolls",
  });
  const world = await dispatch(service, campaignId, "createGoalClock", {
    clockId: "world-clock", name: "Winter blockade", goal: "Close the northern pass", segments: 8,
    visibleSigns: ["Supply caravans reroute"], nextMilestone: "The first pass closes", completionOutcome: "The north enters a winter blockade",
  });
  assert.equal(short.allowed, true); assert.equal(regional.allowed, true); assert.equal(world.allowed, true);
  const event1 = await recordEvent(service, campaignId, "The clerk was seen accepting a sealed purse.");
  const first = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "short-clock", segments: 1, triggerEventId: event1, explanation: "The payment gives the syndicate leverage over the clerk." });
  assert.equal(first.allowed, true); assert.equal(first.clock.progress, 1);
  const repeat = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "short-clock", segments: 1, triggerEventId: event1, explanation: "Repeat the same event." });
  assert.equal(repeat.code, "goal-clock-trigger-already-used");
  const event2 = await recordEvent(service, campaignId, "The customs ledger was stolen during the fire.");
  const twoWithoutBreakthrough = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "short-clock", segments: 2, triggerEventId: event2, explanation: "Major progress" });
  assert.equal(twoWithoutBreakthrough.code, "goal-clock-breakthrough-required");
  await dispatch(service, campaignId, "advanceGoalClock", { clockId: "short-clock", segments: 2, triggerEventId: event2, explanation: "The missing ledger gives the syndicate control of the clerk.", majorBreakthrough: true });
  const event3 = await recordEvent(service, campaignId, "The clerk signed the transfer.");
  const completed = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "short-clock", segments: 1, triggerEventId: event3, explanation: "The clerk completed the transfer." });
  assert.equal(completed.code, "goal-clock-completed");
  assert.equal(completed.clock.status, "completed");
  assert.equal(completed.clock.progress, 4);
  assert.equal(completed.clock.completionOutcome, "The syndicate controls the quay ledger");
  const persisted = await buildService().load(campaignId);
  assert.equal(persisted.state.clocks.find(x => x.id === "short-clock").advances.length, 3);
  assert.equal(persisted.state.clocks.find(x => x.id === "regional-clock").segments, 6);
  assert.equal(persisted.state.clocks.find(x => x.id === "world-clock").ownerType, "world");
});

test("two-segment clock advances cannot overflow and completed clocks cannot advance again", async () => {
  const { campaignId, service } = await campaign();
  const clock = await dispatch(service, campaignId, "createGoalClock", {
    clockId: "clock-four", name: "Local plot", goal: "Finish a local operation", segments: 4,
    nextMilestone: "Final step", completionOutcome: "Operation complete",
  });
  const a = await recordEvent(service, campaignId, "One step succeeds.");
  await dispatch(service, campaignId, "advanceGoalClock", { clockId: "clock-four", segments: 2, triggerEventId: a, explanation: "A major breakthrough.", majorBreakthrough: true });
  const b = await recordEvent(service, campaignId, "Second step succeeds.");
  const done = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "clock-four", segments: 2, triggerEventId: b, explanation: "The operation is complete.", majorBreakthrough: true });
  assert.equal(done.code, "goal-clock-completed");
  const c = await recordEvent(service, campaignId, "After completion.");
  const blocked = await dispatch(service, campaignId, "advanceGoalClock", { clockId: "clock-four", segments: 1, triggerEventId: c, explanation: "An extra segment." });
  assert.equal(blocked.code, "goal-clock-not-active");
});

test("faction strategic turns are recorded once per faction and downtime interval", async () => {
  const { campaignId, service } = await campaign();
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "watch", name: "Harbor Watch", identity: "Civic patrol", goals: "Keep order", methods: "Patrols", reach: "local",
  });
  const missingSource = await dispatch(service, campaignId, "recordFactionTurn", {
    factionId: faction.faction.id, intervalId: "day:1:watch:1", action: "investigate",
    rationale: "No source event", outcome: "This must not be recorded.",
  });
  assert.equal(missingSource.code, "faction-turn-source-event-invalid");
  const sourceEventId = await recordEligibleEvent(service, campaignId);
  const turn = await dispatch(service, campaignId, "recordFactionTurn", {
    factionId: faction.faction.id, intervalId: "day:1:watch:1", sourceEventId, action: "investigate",
    rationale: "The false ledger report threatens public trust.", outcome: "The watch questions the quay clerk.",
  });
  assert.equal(turn.allowed, true);
  assert.ok(turn.eventId);
  const duplicateEventId = await recordEligibleEvent(service, campaignId);
  const duplicate = await dispatch(service, campaignId, "recordFactionTurn", {
    factionId: faction.faction.id, intervalId: "day:1:watch:1", sourceEventId:duplicateEventId, action: "retaliate",
    rationale: "Duplicate turn", outcome: "This must not be recorded.",
  });
  assert.equal(duplicate.code, "faction-turn-already-recorded");
  const second = await dispatch(service, campaignId, "recordFactionTurn", {
    factionId: faction.faction.id, intervalId: "day:1:watch:2", sourceEventId: await recordEligibleEvent(service, campaignId), action: "negotiate",
    rationale: "The guild requests talks.", outcome: "A hearing is scheduled.",
  });
  assert.equal(second.code, "faction-turn-interval-invalid");
  assert.equal((await service.load(campaignId)).state.factionTurns.length, 1);
});

test("social checks resolve through the core mixed-dice system without auto-changing relationship or standing", async () => {
  const probe = createCampaignState({ campaignId: "social-probe", campaignName: "Probe", characterName: "Envoy", archetype: "envoy", seed: 1 });
  const seed = findSeed(probe.activeCharacter.attributes.Presence, probe.activeCharacter.skills.Persuasion, 2, "success");
  const { campaignId, service } = await campaign("envoy", seed);
  const npc = await addNpc(service, campaignId);
  const relationship = await dispatch(service, campaignId, "createNpcRelationship", {
    npcId: npc.id, attitude: 0, trust: 0, motives: ["Keep the workers employed"], limits: ["Will not abandon the dockworkers"],
  });
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "guild-social", name: "Dock Guild", identity: "Harbor workers", goals: "Protect jobs", methods: "Negotiation", reach: "local",
  });
  const result = await dispatch(service, campaignId, "resolveSocialCheck", {
    npcId: npc.id, factionId: faction.faction.id, attribute: "Presence", skill: "Persuasion", difficulty: "moderate",
    request: "Arrange a hearing with the dock wardens", otherSideWants: "Keep the harbor open",
    otherSideFears: "A public scandal could close the docks", offer: "Provide verified evidence of the false levy",
    riskThreat: "The evidence may expose the PC as its source", stakes: "The hearing may be delayed or refused",
    successConsequence: "Mara agrees to arrange a hearing", partialConsequence: "Mara offers a private conversation",
    failureConsequence: "Mara refuses and asks for stronger evidence", limitsConcern: "The request does not require abandoning the dockworkers",
    approachKey: "evidence-and-cooperation", partialAllowed: true,
  });
  assert.equal(result.allowed, true, JSON.stringify(result));
  assert.equal(result.socialCheck.outcome, "success");
  const saved = await service.load(campaignId);
  assert.equal(saved.state.relationships[0].attitude, 0);
  assert.equal(saved.state.relationships[0].trust, 0);
  assert.equal(saved.state.factions[0].standing, 0);
  assert.ok(saved.state.socialChecks[0].rolls.length > 0);
});

test("failed social approaches cannot be repeated with the same terms, but revised offers may be tried", async () => {
  const probe = createCampaignState({ campaignId: "social-fail-probe", campaignName: "Probe", characterName: "Envoy", archetype: "envoy", seed: 1 });
  probe.activeCharacter.specializations = [];
  const seed = findSeed(probe.activeCharacter.attributes.Presence, probe.activeCharacter.skills.Persuasion, 2, "failure");
  const campaignId = `social-fail-${++serial}`;
  const state = createCampaignState({ campaignId, campaignName: "Probe", characterName: "Envoy", archetype: "envoy", seed });
  state.activeCharacter.specializations = [];
  const service = buildService();
  assert.equal((await service.createCampaign(state)).allowed, true);
  const npc = await addNpc(service, campaignId);
  const payload = {
    npcId: npc.id, attribute: "Presence", skill: "Persuasion", difficulty: "moderate",
    request: "Reveal the watch patrol schedule", otherSideWants: "Protect the harbor",
    otherSideFears: "A rival faction will exploit the information", offer: "A modest payment",
    riskThreat: "The meeting could be observed", stakes: "The NPC may refuse and alert their superior",
    successConsequence: "The NPC shares limited information", partialConsequence: "The NPC offers an indirect clue",
    failureConsequence: "The NPC refuses", limitsConcern: "The request does not ask the NPC to betray a personal oath",
    approachKey: "payment", partialAllowed: false,
  };
  const first = await dispatch(service, campaignId, "resolveSocialCheck", payload);
  assert.equal(first.allowed, true);
  assert.equal(first.socialCheck.outcome, "failure");
  const retry = await dispatch(service, campaignId, "resolveSocialCheck", payload);
  assert.equal(retry.code, "social-approach-already-failed");
  const changed = await dispatch(service, campaignId, "resolveSocialCheck", { ...payload, offer: "Verified evidence that protects the harbor workers" });
  assert.equal(changed.allowed, true);
});

test("opposed social checks resolve both pools and respect explicit NPC limits", async () => {
  const { campaignId, service } = await campaign("envoy", 765);
  const npc = await addNpc(service, campaignId, {
    attributes: { Awareness: 5, Presence: 4, Intellect: 3 },
    skills: { Insight: 6, Persuasion: 4 },
  });
  const result = await dispatch(service, campaignId, "resolveSocialCheck", {
    npcId: npc.id, attribute: "Presence", skill: "Deception", difficulty: "moderate", opposed: true,
    opposedAttribute: "Awareness", opposedSkill: "Insight",
    request: "Convince Mara the forged bill is authentic", otherSideWants: "Avoid exposing a corrupt colleague",
    otherSideFears: "Being implicated in fraud", offer: "A share of the proceeds", riskThreat: "The forgery may be discovered",
    stakes: "Mara may reject the lie and report the PC", successConsequence: "Mara accepts a limited explanation",
    partialConsequence: "Mara delays and seeks corroboration", failureConsequence: "Mara exposes the deception",
    limitsConcern: "Mara will not endanger her workers", coreLimitConflict: true,
    approachKey: "deception", partialAllowed: true,
  });
  assert.equal(result.allowed, true, JSON.stringify(result));
  assert.ok(result.socialCheck.opposed);
  assert.ok(["success", "partial", "failure"].includes(result.socialCheck.outcome));
  if (result.socialCheck.outcome === "success") assert.match(result.socialCheck.resultScope, /no compelled action/);
});

test("social check validation rejects a missing stakes/consequence package and unknown targets", async () => {
  const { campaignId, service } = await campaign();
  const missing = await dispatch(service, campaignId, "resolveSocialCheck", { npcId: "not-here" });
  assert.equal(missing.code, "social-target-not-found");
  const npc = await addNpc(service, campaignId);
  const invalid = await dispatch(service, campaignId, "resolveSocialCheck", { npcId: npc.id, attribute: "Presence", skill: "Persuasion", difficulty: "easy" });
  assert.equal(invalid.code, "social-check-context-required");
});

test("Stage 32 social ledgers survive a fresh service instance and preserve campaign event ordering", async () => {
  const { campaignId, service } = await campaign();
  const npc = await addNpc(service, campaignId);
  const relation = await dispatch(service, campaignId, "createNpcRelationship", { npcId: npc.id, attitude: 1, trust: 2 });
  const faction = await dispatch(service, campaignId, "recordFaction", {
    factionId: "river-ferries", name: "River Ferrymen", identity: "Independent ferry crews",
    goals: "Keep routes open", methods: "Mutual aid", reach: "regional",
  });
  const clock = await dispatch(service, campaignId, "createGoalClock", {
    clockId: "ferry-clock", factionId: faction.faction.id, name: "Secure the river route",
    goal: "Obtain a safe-conduct agreement", segments: 6, visibleSigns: ["Ferry flags change"],
    nextMilestone: "A pilot agrees", completionOutcome: "The route is secure",
  });
  assert.equal(relation.allowed, true); assert.equal(clock.allowed, true);
  const reloaded = await buildService().load(campaignId);
  assert.equal(reloaded.state.relationships[0].id, relation.relationship.id);
  assert.equal(reloaded.state.factions[0].id, faction.faction.id);
  assert.equal(reloaded.state.clocks[0].id, clock.clock.id);
  assert.ok(reloaded.state.domainEvents.some(event => event.type === "GoalClockCreated"));
  assert.equal(reloaded.state.eventSequence, reloaded.state.domainEvents.at(-1).sequence);
});


test("NPC relationship changes require a fresh eligible source event and cannot reuse it",async()=>{
  const {campaignId,service}=await campaign();
  const npc=await addNpc(service,campaignId);
  const relation=await dispatch(service,campaignId,"createNpcRelationship",{npcId:npc.id});
  const missing=await dispatch(service,campaignId,"recordNpcRelationshipEvent",{
    relationshipId:relation.relationship.id,event:"A private promise",reason:"It changes trust.",attitudeDelta:1
  });
  assert.equal(missing.allowed,false);
  assert.equal(missing.code,"relationship-source-event-invalid");
  const sourceEventId=await recordEligibleEvent(service,campaignId);
  const first=await dispatch(service,campaignId,"recordNpcRelationshipEvent",{
    relationshipId:relation.relationship.id,event:"A private promise",reason:"It changes trust.",sourceEventId,attitudeDelta:1
  });
  assert.equal(first.allowed,true,first.message);
  const reused=await dispatch(service,campaignId,"recordNpcRelationshipEvent",{
    relationshipId:relation.relationship.id,event:"Repeat the same evidence",reason:"Try to double-count it.",sourceEventId,attitudeDelta:1
  });
  assert.equal(reused.allowed,false);
  assert.equal(reused.code,"relationship-source-event-invalid");
  assert.equal((await service.load(campaignId)).state.relationships[0].attitude,1);
});
