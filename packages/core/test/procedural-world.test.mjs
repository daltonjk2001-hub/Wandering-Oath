import test from "node:test";
import assert from "node:assert/strict";
import { createCampaignState } from "../src/campaign-state.mjs";
import { generateProceduralWorld, generateProceduralDiscovery, PROCEDURAL_WORLD_VERSION } from "../src/procedural-world.mjs";
import { dispatchRpgCommand } from "../src/command-service.mjs";

function campaign(seed, overrides = {}) {
  return createCampaignState({
    campaignId: "procedural-" + seed,
    campaignName: "Generated Chronicle",
    characterName: "Test Explorer",
    archetype: "scout",
    seed,
    setting: "High fantasy adventure",
    ...overrides,
  });
}
function command(state, type, payload = {}) {
  return dispatchRpgCommand(state, { campaignId: state.campaignId, type, payload });
}

test("new campaigns receive a generated world, main story, and linked opening scene", () => {
  const state = campaign(123456);
  const world = state.world;
  const initialized = command(state, "initializeCampaign");
  assert.equal(initialized.allowed, true, initialized.message);
  assert.deepEqual(state.factions, []);
  assert.equal(world.factions.every(faction => faction.discovered === false), true);
  assert.equal(world.generatorVersion, PROCEDURAL_WORLD_VERSION);
  assert.ok(world.identity.name);
  assert.ok(world.identity.premise);
  assert.equal(world.locations.length, 6);
  assert.equal(world.factions.length, 3);
  assert.equal(world.npcs.length, 5);
  assert.equal(world.mainStory.acts.length, 3);
  assert.equal(world.sideQuests.length, 3);
  assert.equal(world.mainStory.status, "active");
  assert.equal(world.currentLocationId, state.scene.locationId);
  assert.equal(state.scene.title, world.openingScene.title);
  assert.equal(state.scene.location, world.locations[0].name);
  assert.equal(state.chapter.title, world.mainStory.acts[0].title);
  assert.notEqual(state.scene.title, "The Bell at Lantern Quay");
  assert.equal(state.meta.setting, "High fantasy adventure");
  assert.equal(state.meta.worldName, world.identity.name);
  assert.equal(world.identity.premise.includes(world.factions[0].name), false);
  assert.equal(world.sideQuests.every(quest => quest.status === "undiscovered"), true);
  assert.equal(world.locations.filter(location => location.discovered).length, 1);
});

test("the same seed reproduces the same world and a new seed produces a different campaign", () => {
  const first = generateProceduralWorld({ seed: 77, setting: "High fantasy adventure", archetype: "scout" });
  const repeat = generateProceduralWorld({ seed: 77, setting: "High fantasy adventure", archetype: "scout" });
  const other = generateProceduralWorld({ seed: 78, setting: "High fantasy adventure", archetype: "scout" });
  assert.deepEqual(repeat, first);
  assert.notDeepEqual(other, first);
  assert.notEqual(other.seed, first.seed);
});

test("the world concept selects setting-specific generation vocabulary without loading a pack", () => {
  const space = generateProceduralWorld({ seed: 9, setting: "Science fiction frontier colony" });
  const mystery = generateProceduralWorld({ seed: 9, setting: "Modern detective mystery" });
  assert.equal(space.identity.style, "scienceFiction");
  assert.equal(mystery.identity.style, "mystery");
  assert.ok(space.locations.some(row => /station|array|colony|relay|dock|habitat/i.test(row.name + " " + row.summary)));
  assert.ok(mystery.locations.some(row => /archive|station|house|crossing|hall/i.test(row.name + " " + row.summary)));
  assert.equal(space.generationNotes.contentPackRequired, false);
  assert.equal(space.generationNotes.externalProvider, false);
});

test("campaign-seeded hidden locations and side-quest leads are revealed before new records are added", () => {
  const world = generateProceduralWorld({ seed: 8181, setting: "High fantasy" });
  const startingLocationCount = world.locations.length;
  for (let sequence = 1; sequence <= 5; sequence += 1) {
    const discovery = generateProceduralDiscovery({ world, sequence, type: "location" });
    const index = world.locations.findIndex(row => row.id === discovery.location.id);
    if (index >= 0) world.locations[index] = discovery.location;
    else world.locations.push(discovery.location);
  }
  assert.equal(world.locations.length, startingLocationCount);
  assert.equal(world.locations.every(row => row.discovered), true);
  const extraLocation = generateProceduralDiscovery({ world, sequence: 6, type: "location" });
  assert.equal(extraLocation.location.id, extraLocation.id);
  assert.equal(extraLocation.location.discovered, true);

  const sideQuestWorld = generateProceduralWorld({ seed: 8282, setting: "High fantasy" });
  const initialQuestCount = sideQuestWorld.sideQuests.length;
  for (let sequence = 1; sequence <= initialQuestCount; sequence += 1) {
    const discovery = generateProceduralDiscovery({ world: sideQuestWorld, sequence, type: "sideQuest" });
    const index = sideQuestWorld.sideQuests.findIndex(row => row.id === discovery.quest.id);
    if (index >= 0) sideQuestWorld.sideQuests[index] = discovery.quest;
    else sideQuestWorld.sideQuests.push(discovery.quest);
  }
  assert.equal(sideQuestWorld.sideQuests.length, initialQuestCount);
  assert.equal(sideQuestWorld.sideQuests.every(row => row.status === "discovered"), true);
  const extraQuest = generateProceduralDiscovery({ world: sideQuestWorld, sequence: 4, type: "sideQuest" });
  assert.equal(extraQuest.quest.id, extraQuest.id);
});

test("each supported discovery kind is deterministic, distinct, and bounded", () => {
  const world = generateProceduralWorld({ seed: 1414, setting: "High fantasy" });
  const first = generateProceduralDiscovery({ world, sequence: 1, type: "location" });
  const repeated = generateProceduralDiscovery({ world, sequence: 1, type: "location" });
  const quest = generateProceduralDiscovery({ world, sequence: 2, type: "sideQuest" });
  const npc = generateProceduralDiscovery({ world, sequence: 3, type: "npc" });
  const treasure = generateProceduralDiscovery({ world, sequence: 4, type: "treasure" });
  const encounter = generateProceduralDiscovery({ world, sequence: 5, type: "encounter" });
  assert.deepEqual(first, repeated);
  assert.equal(new Set([first.id, quest.id, npc.id, treasure.id, encounter.id]).size, 5);
  assert.equal(quest.quest.status, "discovered");
  assert.equal(npc.npc.discovered, true);
  assert.equal(treasure.cache.status, "available");
  assert.equal(encounter.encounter.initiated, false);
  assert.ok(treasure.cache.item.category);
});

test("saved commands persist locations, side quests, NPCs, treasure, and prepared encounters", () => {
  const state = campaign(2002);
  assert.equal(command(state, "startSession").allowed, true);
  const location = command(state, "generateWorldDiscovery", { type: "location" });
  const quest = command(state, "generateWorldDiscovery", { type: "sideQuest" });
  const npc = command(state, "generateWorldDiscovery", { type: "npc" });
  const treasure = command(state, "generateWorldDiscovery", { type: "treasure" });
  const faction = command(state, "generateWorldDiscovery", { type: "faction" });
  const encounter = command(state, "generateWorldDiscovery", { type: "encounter" });
  for (const result of [location, quest, npc, treasure, faction, encounter]) assert.equal(result.allowed, true, result.message);
  assert.equal(state.world.locations.some(row => row.id === location.discovery.location.id), true);
  assert.equal(state.world.sideQuests.some(row => row.id === quest.discovery.quest.id), true);
  assert.equal(state.npcRoster.some(row => row.id === npc.discovery.npc.id), true);
  assert.equal(state.relationships.some(row => row.npcId === npc.discovery.npc.id), true);
  assert.equal(state.world.treasureCaches.some(row => row.id === treasure.discovery.cache.id), true);
  assert.equal(state.world.encounters.some(row => row.id === encounter.discovery.encounter.id), true);
  assert.equal(state.factions.length, 1);
  assert.equal(state.factions[0].name, faction.discovery.faction.name);
  assert.equal(state.world.factions.find(row => row.id === faction.discovery.faction.id).discovered, true);
  assert.equal(encounter.discovery.encounter.status, "prepared");
  assert.equal(state.encounter, null);
  assert.equal(state.party.length, 0);
  assert.equal(state.npcRoster.length, 3);
  assert.equal(state.npcRoster.filter(row => row.capable === true).length, 1);
  assert.equal(state.npcRoster.find(row => row.role === "Generated encounter threat")?.present, false);
  const accepted = command(state, "acceptWorldQuest", { questId: quest.discovery.quest.id });
  assert.equal(accepted.allowed, true);
  assert.equal(state.world.sideQuests.find(row => row.id === quest.discovery.quest.id).status, "active");
});

test("treasure enters inventory only when claimed at its recorded location and cannot be claimed twice", () => {
  const state = campaign(3030);
  assert.equal(command(state, "startSession").allowed, true);
  const result = command(state, "generateWorldDiscovery", { type: "treasure" });
  assert.equal(result.allowed, true);
  const cache = result.discovery.cache;
  const wrongPlace = command(state, "beginScene", {
    title: "A different place", location: "Somewhere Else", objective: "Find a way forward.",
    pressure: "", confirmTransition: true,
  });
  assert.equal(wrongPlace.allowed, true);
  const blocked = command(state, "claimWorldTreasure", { discoveryId: cache.id });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "treasure-not-at-location");
  const returnToCache = command(state, "beginScene", {
    title: "Back at the cache", location: state.world.locations[0].name,
    objective: "Collect the cache.", pressure: "", confirmTransition: true,
  });
  assert.equal(returnToCache.allowed, true);
  const claimed = command(state, "claimWorldTreasure", { discoveryId: cache.id });
  assert.equal(claimed.allowed, true, claimed.message);
  assert.equal(state.world.treasureCaches.find(row => row.id === cache.id).status, "claimed");
  assert.equal(state.resourceState.inventories[state.activeCharacter.id].items.length, 1);
  const duplicate = command(state, "claimWorldTreasure", { discoveryId: cache.id });
  assert.equal(duplicate.allowed, false);
  assert.equal(duplicate.code, "treasure-unavailable");
});

test("side quests advance through recorded evidence and award AP only on completion", () => {
  const state = campaign(6060);
  assert.equal(command(state, "startSession").allowed, true);
  const discovered = command(state, "generateWorldDiscovery", { type: "sideQuest" });
  assert.equal(discovered.allowed, true);
  const quest = discovered.discovery.quest;
  assert.equal(command(state, "acceptWorldQuest", { questId: quest.id }).allowed, true);
  const firstEvidence = state.domainEvents.find(row => row.type === "WorldDiscoveryGenerated");
  const first = command(state, "completeWorldQuestObjective", {
    questId: quest.id, objectiveId: quest.objectives[0].id,
    evidenceEventId: firstEvidence.id, confirmed: true,
    resolution: "The recorded discovery provided the information needed to resolve the first objective."
  });
  assert.equal(first.allowed, true, first.message);
  assert.equal(first.quest.objectives[1].status, "active");
  const secondDiscovery = command(state, "generateWorldDiscovery", { type: "location" });
  const questEvent = state.domainEvents.find(row => row.type === "WorldDiscoveryGenerated" && row.data.discoveryId === secondDiscovery.discovery.id);
  const completed = command(state, "completeWorldQuestObjective", {
    questId: quest.id, objectiveId: quest.objectives[1].id,
    evidenceEventId: questEvent.id, confirmed: true,
    resolution: "The new location supplied the evidence needed to close the request."
  });
  assert.equal(completed.allowed, true, completed.message);
  assert.equal(completed.quest.status, "completed");
  assert.equal(state.activeCharacter.ap, 1);
  assert.equal(state.domainEvents.some(row => row.type === "WorldSideQuestCompleted"), true);
});

test("main story advances act by act and records a campaign-specific ending", () => {
  const state = campaign(7070);
  assert.equal(command(state, "startSession").allowed, true);
  const initialAp = state.activeCharacter.ap;
  for (let index = 0; index < 3; index += 1) {
    const generated = command(state, "generateWorldDiscovery", { type: index === 0 ? "location" : index === 1 ? "npc" : "treasure" });
    assert.equal(generated.allowed, true);
    const evidence = state.domainEvents.find(row => row.type === "WorldDiscoveryGenerated" && row.data.discoveryId === generated.discovery.id);
    const currentAct = state.world.mainStory.acts[state.world.mainStory.currentActIndex];
    const result = command(state, "advanceMainStory", {
      confirmed: true,
      evidenceEventId: evidence.id,
      resolution: "The party followed the recorded evidence and resolved the central question of this act.",
      ...(index === 2 ? { endingPath: state.world.mainStory.endingPaths[2] } : {})
    });
    assert.equal(result.allowed, true, result.message);
    if (index < 2) assert.equal(state.world.mainStory.acts[index + 1].status, "active");
    assert.equal(currentAct.status, "completed");
  }
  assert.equal(state.world.mainStory.status, "completed");
  assert.equal(state.world.mainStory.currentActIndex, 2);
  assert.equal(state.world.mainStory.endingPath, state.world.mainStory.endingPaths[2]);
  assert.equal(state.activeCharacter.ap, initialAp + 3);
  assert.equal(state.domainEvents.some(row => row.type === "MainStoryCompleted"), true);
});

test("generated encounters start only on player choice and resolve their generated opponent", () => {
  const state = campaign(5050);
  assert.equal(command(state, "startSession").allowed, true);
  const result = command(state, "generateWorldDiscovery", { type: "encounter" });
  assert.equal(result.allowed, true);
  const generated = result.discovery.encounter;
  assert.equal(generated.status, "prepared");
  assert.equal(state.encounter, null);
  const opponent = state.npcRoster.find(row => row.id === generated.opponentNpcId);
  assert.ok(opponent);
  assert.equal(opponent.capable, true);
  assert.equal(opponent.present, false);
  const started = command(state, "startWorldEncounter", { encounterId: generated.id });
  assert.equal(started.allowed, true, started.message);
  assert.equal(state.encounter.active, true);
  assert.equal(state.encounter.participants.some(row => row.id === opponent.id), true);
  assert.equal(state.world.encounters.find(row => row.id === generated.id).status, "active");
  const ended = command(state, "endEncounter");
  assert.equal(ended.allowed, true, ended.message);
  assert.equal(state.world.encounters.find(row => row.id === generated.id).status, "resolved");
  assert.equal(opponent.present, false);
});

test("discovery is blocked outside an active chapter and encounters are never auto-started", () => {
  const state = campaign(4040);
  const blocked = command(state, "generateWorldDiscovery", { type: "encounter" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "session-not-active");
  assert.equal(state.world.discoveries.length, 0);
  assert.equal(state.encounter, null);
});
