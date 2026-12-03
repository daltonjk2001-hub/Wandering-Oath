import test from "node:test";
import assert from "node:assert/strict";
import { createCampaignState } from "../src/campaign-state.mjs";
import { generateProceduralWorld, generateProceduralDiscovery, PROCEDURAL_WORLD_VERSION } from "../src/procedural-world.mjs";
import { dispatchRpgCommand } from "../src/command-service.mjs";
import { createCampaignSpecification, validateCampaignSpecification, approveCampaignSpecification } from "../src/campaign-specification.mjs";
import { validateGeneratedWorld, validateGenerationManifest, WORLD_SCHEMA_VERSION, GENERATION_MANIFEST_VERSION } from "../src/world-validation.mjs";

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
  assert.equal(world.schemaVersion, WORLD_SCHEMA_VERSION);
  assert.ok(world.identity.name);
  assert.ok(world.identity.premise);
  assert.equal(world.locations.length, 6);
  assert.equal(world.factions.length, 3);
  assert.equal(world.npcs.length, 5);
  assert.equal(world.mainStory.acts.length, 3);
  assert.equal(world.sideQuests.length, 3);
  assert.equal(world.rumorLeads.length, 3);
  assert.equal(world.rumorLeads.every(rumor => rumor.status === "hidden" && rumor.visibility === "hidden"), true);
  assert.equal(world.mainStory.status, "active");
  assert.equal(state.campaignSpecification.playerReviewed, true);
  assert.equal(state.generationManifest.manifestVersion, GENERATION_MANIFEST_VERSION);
  assert.equal(state.generationManifest.validationReport.status, "passed");
  assert.equal(state.generationManifest.manifestValidation.status, "passed");
  assert.equal(state.world.generationManifest.manifestValidation.status, "passed");
  assert.equal(state.generationManifest.promptHash, state.campaignSpecification.rawConceptHash);
  assert.equal("rawConcept" in state.generationManifest, false);
  assert.equal(validateGeneratedWorld(world, state.campaignSpecification).valid, true);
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
  assert.equal(world.locations.every(location => location.connections.length > 0), true);
  assert.equal(world.locations.every(location => location.connections.every(id => world.locations.find(other => other.id === id)?.connections.includes(location.id))), true);
});

test("hybrid freeform concepts become a reviewable multi-genre Campaign Specification", () => {
  const draft = createCampaignSpecification({
    rawConcept: "A fantasy cyberpunk detective mystery in a flooded orbital city",
    tone: "somber", difficulty: "difficult", scale: "planetary",
    technologyLevel: "advanced", magicLevel: "rare",
    themes: "memory, political intrigue", contentBoundaries: "no graphic violence",
  });
  const validation = validateCampaignSpecification(draft);
  assert.equal(validation.valid, true, validation.errors.join("; "));
  assert.deepEqual(draft.genres, ["fantasy", "scienceFiction", "mystery"]);
  assert.equal(draft.genreMode, "hybrid");
  assert.equal(draft.rawConcept, "A fantasy cyberpunk detective mystery in a flooded orbital city");
  assert.equal(draft.settings.technologyLevel, "advanced");
  assert.equal(draft.playerReviewed, false);
  const approved = approveCampaignSpecification(draft);
  assert.equal(approved.playerReviewed, true);
  const world = generateProceduralWorld({ seed: 818, specification: approved });
  assert.equal(world.identity.style, "hybrid");
  assert.deepEqual(world.identity.genres, draft.genres);
  assert.equal(world.campaignSpecification.rawConcept, draft.rawConcept);
});

test("Campaign Specification detects a blocking no-magic / mandatory-spellcasting contradiction", () => {
  const conflicting = createCampaignSpecification({
    rawConcept: "A fantasy world where mandatory spellcasting is required to solve every crisis",
    magicLevel: "none",
    playerReviewed: true,
  });
  const validation = validateCampaignSpecification(conflicting);
  assert.equal(validation.valid, false);
  assert.equal(validation.errors.some(message => message.includes("magic")), true);
  assert.throws(() => createCampaignState({
    campaignId: "blocked-conflict", campaignName: "Blocked", characterName: "Test",
    seed: 1919, campaignSpecification: conflicting,
  }), /Campaign Specification validation failed/);
});

test("generated-world reference validator catches broken graph edges and missing dossier references", () => {
  const state = campaign(5151);
  const brokenGraph = structuredClone(state.world);
  brokenGraph.locations[0].connections.push("missing-location");
  assert.equal(validateGeneratedWorld(brokenGraph, state.campaignSpecification).valid, false);
  const brokenQuest = structuredClone(state.world);
  brokenQuest.sideQuests[0].giverNpcId = "missing-npc";
  assert.equal(validateGeneratedWorld(brokenQuest, state.campaignSpecification).errors.some(message => message.includes("Side quest")), true);
});

test("generation manifest pins campaign seed, versions, inputs and stable initial record IDs without copying prompt text", () => {
  const state = campaign(6161, { setting: "A frontier mystery with ancient machines" });
  const manifest = state.world.generationManifest;
  assert.equal(manifest.seed, state.world.seed);
  assert.equal(manifest.generatorVersion, PROCEDURAL_WORLD_VERSION);
  assert.equal(manifest.worldSchemaVersion, WORLD_SCHEMA_VERSION);
  assert.equal(manifest.campaignSpecificationVersion, state.campaignSpecification.specificationVersion);
  assert.equal(manifest.initialRecordIds.locations.length, 6);
  assert.equal(manifest.initialRecordIds.factions.length, 3);
  assert.equal(manifest.initialRecordIds.npcs.length, 5);
  assert.equal(manifest.initialRecordIds.rumors.length, 3);
  assert.equal(manifest.validationReport.status, "passed");
  assert.equal(manifest.promptHash, state.campaignSpecification.rawConceptHash);
  assert.equal(JSON.stringify(manifest).includes(state.campaignSpecification.rawConcept), false);
});

test("manifest validator rejects changed seed, initial record IDs and prompt fingerprint", () => {
  const state = campaign(7171);
  const manifest = state.world.generationManifest;
  assert.equal(validateGenerationManifest(manifest, state.world, state.campaignSpecification).valid, true);
  const badSeed = structuredClone(manifest);
  badSeed.seed += 1;
  assert.equal(validateGenerationManifest(badSeed, state.world, state.campaignSpecification).valid, false);
  const badIds = structuredClone(manifest);
  badIds.initialRecordIds.rumors.pop();
  assert.equal(validateGenerationManifest(badIds, state.world, state.campaignSpecification).valid, false);
  const badHash = structuredClone(manifest);
  badHash.promptHash = "00000000";
  assert.equal(validateGenerationManifest(badHash, state.world, state.campaignSpecification).valid, false);
});

test("Campaign Specification detects technology contradictions and rejects a forged concept hash", () => {
  const spec = createCampaignSpecification({ rawConcept: "A science fiction starship campaign", technologyLevel: "none" });
  assert.equal(validateCampaignSpecification(spec).valid, false);
  const valid = createCampaignSpecification({ rawConcept: "A modern detective mystery", playerReviewed: true });
  valid.rawConceptHash = "tampered";
  assert.equal(validateCampaignSpecification(valid).valid, false);
});

test("player-selected starting region and hybrid settings are pinned into the generated foundation", () => {
  const spec = approveCampaignSpecification(createCampaignSpecification({
    rawConcept: "A fantasy science fiction frontier",
    startingRegion: "The Glass Marshes",
    technologyLevel: "advanced",
    magicLevel: "rare",
  }));
  const world = generateProceduralWorld({ seed: 81818, specification: spec });
  assert.equal(world.identity.regionName, "The Glass Marshes");
  assert.equal(world.identity.style, "hybrid");
  assert.deepEqual(world.identity.genres, ["fantasy", "scienceFiction"]);
  assert.equal(world.generationManifest.settings.startingRegion, "The Glass Marshes");
});

test("campaign settings shape generated content and enforce selected content boundaries",()=>{
  const spec=approveCampaignSpecification(createCampaignSpecification({
    rawConcept:"A frontier mystery about rebuilding a damaged trade network.",
    tone:"somber",difficulty:"extreme",scale:"continental",
    technologyLevel:"industrial",magicLevel:"rare",
    themes:["spiders","betrayal"],
    contentBoundaries:["No violence","No spiders"],
    startingRegion:"The Ashen March"
  }));
  const world=generateProceduralWorld({seed:82828,specification:spec});
  assert.equal(world.identity.regionName,"The Ashen March");
  assert.equal(world.generationProfile.tone,"somber");
  assert.equal(world.generationProfile.difficulty,"extreme");
  assert.equal(world.generationProfile.scale,"continental");
  assert.equal(world.generationProfile.technologyLevel,"industrial");
  assert.equal(world.generationProfile.magicLevel,"rare");
  assert.equal(world.generationProfile.encounterThreatBudget,4);
  assert.equal(world.factions.every(row=>row.reach==="continental"),true);
  for(const field of ["technologyDescription","magicDescription","toneDescription","scaleDescription"]){
    assert.ok(world.identity.premise.includes(world.generationProfile[field]),field);
  }
  assert.ok(world.sideQuests.some(row=>row.themeFocus==="betrayal"||row.themeFocus==="restricted subject"));
  const narrative=JSON.stringify({
    identity:{name:world.identity.name,premise:world.identity.premise,style:world.identity.style,regionName:world.identity.regionName},
    worldFacts:world.worldFacts,locations:world.locations,
    factions:world.factions,npcs:world.npcs,mainStory:world.mainStory,
    sideQuests:world.sideQuests,openingScene:world.openingScene
  }).toLowerCase();
  assert.equal(narrative.includes("spider"),false);
  assert.equal(world.generationProfile.contentPolicy.nonviolent,true);
  assert.throws(()=>generateProceduralDiscovery({world,type:"encounter",sequence:1}),/nonviolent content boundary/);
  const noHiddenQuests=structuredClone(world);
  noHiddenQuests.sideQuests=[];
  const laterQuest=generateProceduralDiscovery({world:noHiddenQuests,type:"sideQuest",sequence:18});
  assert.equal(JSON.stringify(laterQuest).toLowerCase().includes("spider"),false,"future generated content must retain the campaign boundary");
  assert.equal(validateGeneratedWorld(world,spec).valid,true,validateGeneratedWorld(world,spec).errors.join(" "));
});

test("older saved generated worlds remain discoverable after the generator version increments",()=>{
  const world=campaign(28282).world;
  world.generatorVersion="native-procedural-v1.1.0";
  delete world.generationProfile;
  const discovery=generateProceduralDiscovery({world,type:"location",sequence:1});
  assert.equal(discovery.type,"location");
  assert.ok(discovery.location.id);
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
  const mystery = generateProceduralWorld({ seed: 9, setting: "Detective mystery" });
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
  const rumor = generateProceduralDiscovery({ world, sequence: 4, type: "rumor" });
  const treasure = generateProceduralDiscovery({ world, sequence: 5, type: "treasure" });
  const encounter = generateProceduralDiscovery({ world, sequence: 6, type: "encounter" });
  assert.deepEqual(first, repeated);
  assert.equal(new Set([first.id, quest.id, npc.id, rumor.id, treasure.id, encounter.id]).size, 6);
  assert.equal(rumor.rumor.visibility, "discovered");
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
  const rumor = command(state, "generateWorldDiscovery", { type: "rumor" });
  const encounter = command(state, "generateWorldDiscovery", { type: "encounter" });
  for (const result of [location, quest, npc, treasure, faction, rumor, encounter]) assert.equal(result.allowed, true, result.message);
  const savedRumor = state.world.rumorLeads.find(row => row.id === rumor.discovery.id);
  assert.equal(savedRumor.visibility, "discovered");
  const rumorSource = state.world.npcs.find(row => row.id === rumor.discovery.rumor.sourceId);
  assert.equal(rumor.discovery.rumor.sourceDisclosure, rumorSource?.discovered ? rumorSource.name : "Unidentified source");
  assert.equal(state.world.generationManifest.discoveryRecords.some(row => row.id === rumor.discovery.id && row.type === "rumor"), true);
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

test("quest evidence must satisfy both quest-wide and active-objective event type rules",()=>{
  const state=campaign(6060);
  assert.equal(command(state,"startSession").allowed,true);
  const discovered=command(state,"generateWorldDiscovery",{type:"sideQuest"});
  assert.equal(discovered.allowed,true,discovered.message);
  const quest=discovered.discovery.quest;
  assert.equal(command(state,"acceptWorldQuest",{questId:quest.id}).allowed,true);

  const treasureDiscovery=command(state,"generateWorldDiscovery",{type:"treasure"});
  assert.equal(treasureDiscovery.allowed,true,treasureDiscovery.message);
  const cache=treasureDiscovery.discovery.cache;
  const claim=command(state,"claimWorldTreasure",{discoveryId:cache.id});
  assert.equal(claim.allowed,true,claim.message);
  const treasureEvidence=state.domainEvents.filter(row=>row.type==="WorldTreasureClaimed").at(-1);
  assert.ok(treasureEvidence?.id);

  const objectiveOneMismatch=command(state,"completeWorldQuestObjective",{
    questId:quest.id,objectiveId:quest.objectives[0].id,evidenceEventId:treasureEvidence.id,
    confirmed:true,resolution:"Try an event type outside the active objective allowlist."
  });
  assert.equal(objectiveOneMismatch.allowed,false);
  assert.equal(objectiveOneMismatch.code,"quest-evidence-type-not-allowed");

  const firstEvent=state.domainEvents.find(row=>row.type==="WorldDiscoveryGenerated"&&row.data.discoveryId===discovered.discovery.id);
  const first=command(state,"completeWorldQuestObjective",{
    questId:quest.id,objectiveId:quest.objectives[0].id,evidenceEventId:firstEvent.id,
    confirmed:true,resolution:"The original discovery reveals the first required lead."
  });
  assert.equal(first.allowed,true,first.message);
  assert.equal(first.quest.objectives[1].status,"active");

  const questWideMismatch=command(state,"completeWorldQuestObjective",{
    questId:quest.id,objectiveId:quest.objectives[1].id,evidenceEventId:treasureEvidence.id,
    confirmed:true,resolution:"This objective mentions treasure, but the quest-wide list excludes it."
  });
  assert.equal(questWideMismatch.allowed,false);
  assert.equal(questWideMismatch.code,"quest-evidence-type-not-allowed");

  const reused=command(state,"completeWorldQuestObjective",{
    questId:quest.id,objectiveId:quest.objectives[1].id,evidenceEventId:firstEvent.id,
    confirmed:true,resolution:"Reusing evidence from the earlier objective must be rejected."
  });
  assert.equal(reused.allowed,false);

  const second=command(state,"generateWorldDiscovery",{type:"location"});
  assert.equal(second.allowed,true,second.message);
  const secondEvent=state.domainEvents.filter(row=>row.type==="WorldDiscoveryGenerated"&&row.data.discoveryId===second.discovery.id).at(-1);
  const complete=command(state,"completeWorldQuestObjective",{
    questId:quest.id,objectiveId:quest.objectives[1].id,evidenceEventId:secondEvent.id,
    confirmed:true,resolution:"A distinct discovery closes the remaining objective."
  });
  assert.equal(complete.allowed,true,complete.message);
  assert.equal(complete.quest.status,"completed");
  assert.deepEqual(new Set(state.activeCharacter.progressionEvidenceEventIds),new Set([firstEvent.id,secondEvent.id]));
});

test("manual AP and major milestone commands require valid, unused recorded evidence",()=>{
  const state=campaign(91928);
  const initialAp=state.activeCharacter.ap;
  const missingAward=command(state,"awardAP",{amount:2,reason:"Unlinked grant"});
  assert.equal(missingAward.allowed,false);
  assert.equal(missingAward.code,"ap-evidence-invalid");
  assert.equal(state.activeCharacter.ap,initialAp);
  const missingMilestone=command(state,"markMilestone",{confirmed:true,description:"A turning point"});
  assert.equal(missingMilestone.allowed,false);
  assert.equal(missingMilestone.code,"milestone-evidence-invalid");
  assert.equal(state.activeCharacter.majorCampaignMilestone,false);

  assert.equal(command(state,"startSession").allowed,true);
  const first=command(state,"generateWorldDiscovery",{type:"location"});
  assert.equal(first.allowed,true,first.message);
  const evidence=state.domainEvents.filter(row=>row.type==="WorldDiscoveryGenerated"&&row.data.discoveryId===first.discovery.id).at(-1);
  const unrelated=state.domainEvents.find(row=>row.type==="SessionStarted");
  const unrelatedAward=command(state,"awardAP",{amount:1,reason:"Session start is not progression evidence",evidenceEventId:unrelated.id});
  assert.equal(unrelatedAward.allowed,false);
  assert.equal(unrelatedAward.code,"ap-evidence-invalid");
  const derivedCompletion={id:state.campaignId+":derived-completion",type:"WorldSideQuestCompleted",data:{rewardAP:1}};
  state.domainEvents.push(derivedCompletion);
  const derivedAward=command(state,"awardAP",{amount:1,reason:"A completion reward cannot be claimed twice",evidenceEventId:derivedCompletion.id});
  assert.equal(derivedAward.allowed,false);
  assert.equal(derivedAward.code,"ap-evidence-invalid");
  const award=command(state,"awardAP",{amount:2,reason:"A lead was verified",evidenceEventId:evidence.id});
  assert.equal(award.allowed,true,award.message);
  const duplicate=command(state,"awardAP",{amount:1,reason:"Reuse the same event",evidenceEventId:evidence.id});
  assert.equal(duplicate.allowed,false);
  assert.equal(duplicate.code,"ap-evidence-invalid");

  const next=command(state,"generateWorldDiscovery",{type:"location"});
  assert.equal(next.allowed,true,next.message);
  const milestoneEvidence=state.domainEvents.filter(row=>row.type==="WorldDiscoveryGenerated"&&row.data.discoveryId===next.discovery.id).at(-1);
  const milestone=command(state,"markMilestone",{
    confirmed:true,description:"The town secured a lasting truce",evidenceEventId:milestoneEvidence.id
  });
  assert.equal(milestone.allowed,true,milestone.message);
  const recorded=state.domainEvents.find(row=>row.type==="MajorMilestoneRecorded");
  assert.equal(recorded.data.evidenceEventId,milestoneEvidence.id);
  assert.equal(state.activeCharacter.majorCampaignMilestoneEvidenceEventId,milestoneEvidence.id);
  const secondMilestone=command(state,"markMilestone",{
    confirmed:true,description:"Another milestone",evidenceEventId:milestoneEvidence.id
  });
  assert.equal(secondMilestone.allowed,false);
  assert.equal(secondMilestone.code,"milestone-already-recorded");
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

test("new side-quest generation with no known NPCs creates a real sourced NPC giver", () => {
  const state = campaign(91919);
  assert.equal(command(state, "startSession").allowed, true);
  for (const quest of state.world.sideQuests) quest.status = "discovered";
  const extra = command(state, "generateWorldDiscovery", { type: "sideQuest" });
  assert.equal(extra.allowed, true, extra.message);
  assert.ok(extra.discovery.giverNpc);
  assert.equal(extra.discovery.quest.giverNpcId, extra.discovery.giverNpc.id);
  assert.ok(state.npcRoster.some(row => row.id === extra.discovery.giverNpc.id));
  assert.ok(state.relationships.some(row => row.npcId === extra.discovery.giverNpc.id));
});

test("discovery is blocked outside an active chapter and encounters are never auto-started", () => {
  const state = campaign(4040);
  const blocked = command(state, "generateWorldDiscovery", { type: "encounter" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "session-not-active");
  assert.equal(state.world.discoveries.length, 0);
  assert.equal(state.encounter, null);
});
