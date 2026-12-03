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
  assert.equal(state.meta.setting, world.identity.name);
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
  const encounter = command(state, "generateWorldDiscovery", { type: "encounter" });
  for (const result of [location, quest, npc, treasure, encounter]) assert.equal(result.allowed, true, result.message);
  assert.equal(state.world.locations.some(row => row.id === location.discovery.location.id), true);
  assert.equal(state.world.sideQuests.some(row => row.id === quest.discovery.quest.id), true);
  assert.equal(state.npcRoster.some(row => row.id === npc.discovery.npc.id), true);
  assert.equal(state.relationships.some(row => row.npcId === npc.discovery.npc.id), true);
  assert.equal(state.world.treasureCaches.some(row => row.id === treasure.discovery.cache.id), true);
  assert.equal(state.world.encounters.some(row => row.id === encounter.discovery.encounter.id), true);
  assert.equal(encounter.discovery.encounter.status, "prepared");
  assert.equal(state.encounter, null);
  assert.equal(state.party.length, 0);
  assert.equal(state.npcRoster.length, 1);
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

test("discovery is blocked outside an active chapter and encounters are never auto-started", () => {
  const state = campaign(4040);
  const blocked = command(state, "generateWorldDiscovery", { type: "encounter" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "session-not-active");
  assert.equal(state.world.discoveries.length, 0);
  assert.equal(state.encounter, null);
});
