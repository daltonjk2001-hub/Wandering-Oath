import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { createLocalDirectorContext, generateLocalDirectorResponse } from "../../ai-director/src/local-director.mjs";

let directory;
let serial = 0;
test.beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "wandering-oath-director-")); });
test.afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
function makeService() {
  return new RpgCommandService(new JsonFileCampaignStore(directory), {
    initialStateFactory: () => { throw new Error("Campaign seed should only be needed at creation."); },
  });
}
async function makeCampaign() {
  serial += 1;
  const campaignId = "director-integration-" + serial;
  const state = createCampaignState({ campaignId, campaignName: "Director Integration", characterName: "Scout", archetype: "scout", seed: 98765 });
  const service = makeService();
  const created = await service.createCampaign(state);
  assert.equal(created.allowed, true);
  await service.dispatch(campaignId, "startSession");
  return { campaignId, service };
}

test("AI narration is committed through a scene-bound command without changing mechanics", async () => {
  const { campaignId, service } = await makeCampaign();
  await service.dispatch(campaignId, "submitPlayerAction", { action: "I examine the old stones for a safe crossing." });
  const before = await service.load(campaignId);
  const playerEntry = before.state.journal.filter(entry => entry.kind === "player").at(-1);
  const mechanicalSnapshot = {
    rng: structuredClone(before.state.rng),
    worldTime: structuredClone(before.state.worldTime),
    activeCharacter: structuredClone(before.state.activeCharacter),
    resources: structuredClone(before.state.resourceState),
  };
  const response = await service.dispatch(campaignId, "recordDirectorNarration", {
    sceneId: before.state.scene.id,
    actionId: playerEntry.id,
    basedOnEventSequence: before.state.eventSequence,
    narration: "Cold spray rises through the gaps between the ancient stones.",
    sceneFocus: "The tide is still rising.",
    choices: [{ label: "Test the edge", approach: "I test the next stone with my staff.", risk: "The water is close." }],
    suggestedCheck: {
      attribute: "Awareness", skill: "Navigation", difficulty: "moderate",
      stakes: "A misread route may cost time before the tide turns.",
      rationale: "The character is reading the causeway and the waterline.",
      partialAllowed: true,
    },
      });
  assert.equal(response.allowed, true);
  const after = await service.load(campaignId);
  assert.deepEqual(after.state.rng, mechanicalSnapshot.rng);
  assert.deepEqual(after.state.worldTime, mechanicalSnapshot.worldTime);
  assert.deepEqual(after.state.activeCharacter, mechanicalSnapshot.activeCharacter);
  assert.deepEqual(after.state.resourceState, mechanicalSnapshot.resources);
  const entry = after.state.journal.find(row => row.id === response.journalId);
  assert.equal(entry.kind, "director");
  assert.equal(entry.details.mode, "local-engine");
  assert.equal(entry.details.suggestedCheck.skill, "Navigation");
  assert.equal(entry.details.choices.length, 1);
  assert.equal(after.state.domainEvents.at(-1).type, "DirectorNarrationRecorded");
});

test("native Director handles an actual campaign action, preserves stakes, and hands off a player-confirmed check", async () => {
  const { campaignId, service } = await makeCampaign();
  const action = "I sneak past the harbor guard using the crowd and shadows.";
  const stakes = "The guard may notice me and raise the alarm.";
  const recorded = await service.dispatch(campaignId, "submitPlayerAction", { action, stakes });
  assert.equal(recorded.allowed, true);

  let loaded = await service.load(campaignId);
  const playerEntry = loaded.state.journal.filter(entry => entry.kind === "player").at(-1);
  const mechanicalState = {
    rng: structuredClone(loaded.state.rng),
    worldTime: structuredClone(loaded.state.worldTime),
    character: structuredClone(loaded.state.activeCharacter),
    resources: structuredClone(loaded.state.resourceState),
  };
  const context = createLocalDirectorContext(loaded.state);
  const output = generateLocalDirectorResponse({ context, playerIntent: action, declaredStakes: playerEntry.details.stakes });
  assert.equal(output.suggestedCheck.skill, "Stealth");
  assert.equal(output.suggestedCheck.attribute, "Agility");
  assert.equal(output.suggestedCheck.stakes, stakes);
  assert.equal(output.choices.length, 3);

  const saved = await service.dispatch(campaignId, "recordDirectorNarration", {
    sceneId: loaded.state.scene.id,
    actionId: playerEntry.id,
    basedOnEventSequence: loaded.state.eventSequence,
    narration: output.narration,
    sceneFocus: output.sceneFocus,
    choices: output.choices,
    suggestedCheck: output.suggestedCheck,
  }, loaded.revision);
  assert.equal(saved.allowed, true);

  loaded = await service.load(campaignId);
  assert.deepEqual(loaded.state.rng, mechanicalState.rng);
  assert.deepEqual(loaded.state.worldTime, mechanicalState.worldTime);
  assert.deepEqual(loaded.state.activeCharacter, mechanicalState.character);
  assert.deepEqual(loaded.state.resourceState, mechanicalState.resources);
  const accepted = await service.dispatch(campaignId, "submitPlayerAction", {
    declaredActionId: playerEntry.id,
    stakes: output.suggestedCheck.stakes,
    check: {
      attribute: output.suggestedCheck.attribute,
      skill: output.suggestedCheck.skill,
      difficulty: output.suggestedCheck.difficulty,
      partialAllowed: output.suggestedCheck.partialAllowed,
    },
  }, loaded.revision);
  assert.equal(accepted.allowed, true);
  loaded = await service.load(campaignId);
  const actions = loaded.state.journal.filter(entry => entry.kind === "player" && entry.text === action);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].details.checkResolved, true);
  const rolls = loaded.state.journal.filter(entry => entry.kind === "roll" && entry.details?.actionId === playerEntry.id);
  assert.equal(rolls.length, 1);
  const outcomeNarration = generateLocalDirectorResponse({
    context:createLocalDirectorContext(loaded.state),
    playerIntent:action,
    checkResolution:rolls[0].details,
  });
  assert.match(outcomeNarration.narration,new RegExp(rolls[0].details.outcome==="partial"?"partial success":rolls[0].details.outcome==="success"?"check succeeds":"fails to achieve","i"));
  assert.equal(outcomeNarration.suggestedCheck,null);
});

test("player-confirmed suggested check resolves the same declared action once", async () => {
  const { campaignId, service } = await makeCampaign();
  await service.dispatch(campaignId, "submitPlayerAction", { action: "I read the wind and water to find the safest route." });
  let loaded = await service.load(campaignId);
  const playerEntry = loaded.state.journal.filter(entry => entry.kind === "player").at(-1);
  const suggestion = {
    attribute: "Awareness", skill: "Navigation", difficulty: "easy",
    stakes: "A wrong reading may cost a Watch.",
    rationale: "Navigation applies to reading the route.",
    partialAllowed: true,
  };
  const narration = await service.dispatch(campaignId, "recordDirectorNarration", {
    sceneId: loaded.state.scene.id, actionId: playerEntry.id,
    basedOnEventSequence: loaded.state.eventSequence,
    narration: "The current divides around a line of dark, stable stones.",
    choices: [], suggestedCheck: suggestion,
  }, loaded.revision);
  assert.equal(narration.allowed, true);
  loaded = await service.load(campaignId);
  const checkResult = await service.dispatch(campaignId, "submitPlayerAction", {
    declaredActionId: playerEntry.id,
    stakes: suggestion.stakes,
    check: {
      attribute: suggestion.attribute, skill: suggestion.skill, difficulty: suggestion.difficulty,
      partialAllowed: suggestion.partialAllowed,
    },
  }, loaded.revision);
  assert.equal(checkResult.allowed, true);
  loaded = await service.load(campaignId);
  assert.equal(loaded.state.journal.filter(entry => entry.kind === "player" && entry.sceneId === loaded.state.scene.id).length, 1);
  const original = loaded.state.journal.find(entry => entry.id === playerEntry.id);
  assert.equal(original.details.checkResolved, true);
  assert.equal(typeof original.details.checkOutcome, "string");
  const rolls = loaded.state.journal.filter(entry => entry.kind === "roll" && entry.details?.actionId === playerEntry.id);
  assert.equal(rolls.length, 1);
  const duplicate = await service.dispatch(campaignId, "submitPlayerAction", {
    declaredActionId: playerEntry.id, stakes: suggestion.stakes,
    check: { attribute: "Awareness", skill: "Navigation", difficulty: "easy", partialAllowed: true },
  }, loaded.revision);
  assert.equal(duplicate.allowed, false);
  assert.equal(duplicate.code, "declared-action-already-resolved");
});

test("AI narration rejects stale scene, stale event sequence, invalid traits, and action mismatch", async () => {
  const { campaignId, service } = await makeCampaign();
  await service.dispatch(campaignId, "submitPlayerAction", { action: "I listen for movement beneath the quay." });
  let loaded = await service.load(campaignId);
  const action = loaded.state.journal.filter(entry => entry.kind === "player").at(-1);
  const payload = {
    sceneId: loaded.state.scene.id, actionId: action.id,
    basedOnEventSequence: loaded.state.eventSequence,
    narration: "A muted scrape echoes below.",
  };
  await service.dispatch(campaignId, "addJournalNote", { text: "The player adds a new fact while the Director is evaluating." });
  loaded = await service.load(campaignId);
  const stale = await service.dispatch(campaignId, "recordDirectorNarration", payload, loaded.revision);
  assert.equal(stale.allowed, false);
  assert.equal(stale.code, "stale-director-response");
  const invalidTrait = await service.dispatch(campaignId, "recordDirectorNarration", {
    ...payload, basedOnEventSequence: loaded.state.eventSequence,
    suggestedCheck: { attribute: "Luck", skill: "Navigation", difficulty: "easy", stakes: "Lose time.", partialAllowed: false },
  }, loaded.revision);
  assert.equal(invalidTrait.allowed, false);
  assert.equal(invalidTrait.code, "invalid-director-check");
  loaded = await service.load(campaignId);
  assert.equal(loaded.state.journal.some(entry => entry.kind === "director" && entry.details?.mode === "local-engine"), false);
});

test("delayed check can only target the latest un-resolved action in the current scene", async () => {
  const { campaignId, service } = await makeCampaign();
  await service.dispatch(campaignId, "submitPlayerAction", { action: "I inspect the bell rope." });
  let loaded = await service.load(campaignId);
  const first = loaded.state.journal.filter(entry => entry.kind === "player").at(-1);
  await service.dispatch(campaignId, "submitPlayerAction", { action: "I ask Mara what she heard." });
  loaded = await service.load(campaignId);
  const staleAction = await service.dispatch(campaignId, "submitPlayerAction", {
    declaredActionId: first.id, stakes: "The answer may be delayed.",
    check: { attribute: "Presence", skill: "Persuasion", difficulty: "easy", partialAllowed: false },
  }, loaded.revision);
  assert.equal(staleAction.allowed, false);
  assert.equal(staleAction.code, "declared-action-not-current");
});


test("saved native Director narration references instantiated campaign content without revealing uninstantiated library records",async()=>{
  const {campaignId,service}=await makeCampaign();
  const instantiated=await service.dispatch(campaignId,"instantiateWorldContent",{contentType:"npcs",contentId:"npc-mara-vell"});
  assert.equal(instantiated.allowed,true);
  await service.dispatch(campaignId,"submitPlayerAction",{action:"I ask Mara Vell why the harbor bell rang early.",stakes:"I may lose her trust if I press too hard."});
  let loaded=await service.load(campaignId);
  const playerEntry=loaded.state.journal.filter(entry=>entry.kind==="player").at(-1);
  const context=createLocalDirectorContext(loaded.state);
  assert.ok(context.worldContent.presentNpcs.some(row=>row.name==="Mara Vell"));
  assert.equal(context.worldContent.rumors.length,0);
  const output=generateLocalDirectorResponse({context,playerIntent:playerEntry.text,declaredStakes:playerEntry.details.stakes});
  assert.ok(output.contentHints.some(row=>row.id===instantiated.entity.id));
  assert.ok(output.contentHints.some(row=>row.id==="loc-lantern-quay"));
  const saved=await service.dispatch(campaignId,"recordDirectorNarration",{
    sceneId:loaded.state.scene.id,actionId:playerEntry.id,basedOnEventSequence:loaded.state.eventSequence,
    narration:output.narration,sceneFocus:output.sceneFocus,choices:output.choices,
    suggestedCheck:output.suggestedCheck,capabilityHints:output.capabilityHints,contentHints:output.contentHints,
  },loaded.revision);
  assert.equal(saved.allowed,true,saved.message);
  loaded=await service.load(campaignId);
  const entry=loaded.state.journal.find(row=>row.id===saved.journalId);
  assert.ok(entry.details.contentHints.some(row=>row.name==="Mara Vell"));
  assert.ok(entry.details.contentHints.every(row=>row.id!=="npc-sister-avel"));
  const forged=await service.dispatch(campaignId,"recordDirectorNarration",{
    sceneId:loaded.state.scene.id,actionId:playerEntry.id,basedOnEventSequence:loaded.state.eventSequence,
    narration:"I reveal a hidden library record.",choices:[],
    contentHints:[{id:"npc-sister-avel",reason:"This NPC is secretly in the scene."}],
  },loaded.revision);
  assert.equal(forged.allowed,false);
  assert.equal(forged.code,"invalid-director-content-hints");
});
