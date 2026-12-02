import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { createEligibleSoloRitual } from "../../../packages/abilities/src/ability-engine.mjs";

let dir; let serial=0;
test.beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"ai-dm-rpg-integration-"));});
test.afterEach(async()=>{await rm(dir,{recursive:true,force:true});});
function id(){serial+=1;return `campaign-test-${serial}`;}
function buildService(){return new RpgCommandService(new JsonFileCampaignStore(dir),{initialStateFactory:()=>{throw new Error("seed should only be needed during creation");}});}
async function newCampaign(archetype="scout",overrides={}){
  const campaignId=id();
  const state=createCampaignState({campaignId,campaignName:"Integration Test",characterName:"Scout",archetype,seed:12345,...overrides});
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  return {campaignId,service,state};
}

test("all five starter archetypes exactly match the Stage 13 Early canonical sheets",async()=>{
  const fixture = JSON.parse(await readFile(new URL("../fixtures/STAGE13_CANONICAL_EARLY_PROFILES.json", import.meta.url), "utf8"));
  assert.equal(Object.keys(fixture.profiles).length, 5);
  for (const [archetypeId, expected] of Object.entries(fixture.profiles)) {
    const build = expected.label;
    const state = createCampaignState({campaignId:`canonical-${archetypeId}`,campaignName:"Canonical test",characterName:"Test PC",archetype:archetypeId,seed:123});
    const pc = state.activeCharacter;
    assert.deepEqual(pc.attributes, expected.attributes, `${build}: all seven Attributes`);
    assert.deepEqual(pc.skills, expected.skills, `${build}: all nineteen Skills`);
    assert.deepEqual(pc.attributeFeatures, expected.attributeFeatures, `${build}: chosen Foundation feature`);
    assert.deepEqual(pc.dormantAttributeFeatures, expected.dormantAttributeFeatures, `${build}: dormant Rank 4 feature gates`);
    assert.deepEqual(pc.skillTechniques, expected.skillTechniques, `${build}: unlocked Rank 4 Skill Technique`);
    assert.deepEqual(pc.specializations, expected.specializations, `${build}: free and purchased Specializations`);
    assert.deepEqual(pc.ownedAbilities, expected.ownedAbilities, `${build}: purchased Tier I Ability`);
    assert.deepEqual(pc.setupAPLedger, expected.setupAPLedger, `${build}: itemized Stage 6 Early AP ledger`);
    assert.equal(pc.background, expected.background, `${build}: background`);
    assert.equal(pc.checkpoint, "Early");
    assert.equal(pc.characterSheetVersion, "stage13-early-v0.1");
    assert.equal(pc.earnedAP, 12);
    assert.equal(pc.setupAPSpent, 12);
    assert.equal(pc.ap, 0);
    assert.equal(pc.setupAPLedger.reduce((sum,item)=>sum+item.costAP,0),12);
    assert.equal(state.abilityState.ownedAbilities.includes(pc.startingAbilityId),true);
    assert.equal(state.party.length,0);
    assert.equal(Object.keys(pc.attributes).length,7);
    assert.equal(Object.keys(pc.skills).length,19);
  }
});

test("campaign creation stores exactly one player character and a canonical event",async()=>{
  const {campaignId,service}=await newCampaign();
  const loaded=await service.load(campaignId);
  assert.equal(loaded.state.party.length,0);
  assert.equal(loaded.state.activeCharacter.role,"player-character");
  assert.equal(loaded.state.activeCharacter.ownedAbilities.includes("packProtocol"),true);
  assert.equal(loaded.state.initialized,true);
  assert.equal(loaded.state.domainEvents[0].type,"CampaignCreated");
});

test("player action, mixed-dice check, RNG checkpoint and journal survive a service reload",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  await service.dispatch(campaignId,"startSession");
  const latest=await service.load(campaignId);
  const before=latest.state.rng.state;
  const response=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I follow the muddy bootprints along the quay before the tide washes them away.",
    stakes:"I may lose the trail before the tide changes; success preserves the prints, failure lets them wash away.",check:{attribute:"Awareness",skill:"Tracking",difficulty:"moderate",partialAllowed:true}
  },latest.revision);
  assert.equal(response.allowed,true);
  const afterReload=buildService();
  const loaded=await afterReload.load(campaignId);
  assert.equal(loaded.state.rng.state===before,false);
  assert.equal(loaded.state.journal.some(x=>x.kind==="player"),true);
  assert.equal(loaded.state.journal.some(x=>x.kind==="roll"),true);
  assert.equal(loaded.state.journal.some(x=>x.kind==="director"),true);
  assert.equal(loaded.state.eventSequence>=4,true);
});

test("impossible check is rejected before consuming RNG and persists its explanation",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  await service.dispatch(campaignId,"startSession");
  const pre=await service.load(campaignId); const rng=pre.state.rng.state;
  const result=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I try to decipher the ancient celestial script with no relevant training.",
    stakes:"If I cannot decipher it, the inscription remains unknown and the opportunity to learn its warning may pass.",check:{attribute:"Might",skill:"History",difficulty:"legendary"}
  },pre.revision);
  assert.equal(result.allowed,true);
  const loaded=await service.load(campaignId);
  const check=loaded.state.journal.find(x=>x.kind==="roll");
  assert.equal(check.details.outcome,"impossible");
  assert.equal(loaded.state.rng.state,rng);
});

test("chapter refresh is tied to a real chapter boundary, not reload",async()=>{
  const {campaignId,service}=await newCampaign();
  await service.dispatch(campaignId,"startSession");
  const first=await service.load(campaignId);
  const oldId=first.state.chapter.id;
  const pageReload=buildService();
  assert.equal((await pageReload.load(campaignId)).state.chapter.id,oldId);
  await pageReload.dispatch(campaignId,"endSession");
  await pageReload.dispatch(campaignId,"startSession");
  const second=await pageReload.load(campaignId);
  assert.equal(second.state.chapter.number,2);
  assert.notEqual(second.state.chapter.id,oldId);
  assert.equal(second.state.abilityState.sessionId,second.state.chapter.id);
});

test("skill advancement requires rank milestone technique and spends the existing AP cost",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Skill milestone fixture",characterName:"Vanguard",archetype:"vanguard",seed:12345});
  // This focused rule test deliberately places Melee Weapons immediately below its Rank 4 unlock.
  seed.activeCharacter.skills["Melee Weapons"]=3;
  seed.activeCharacter.ranks.skills.MeleeWeapons=3;
  delete seed.activeCharacter.skillTechniques["Melee Weapons"];
  const service=buildService();
  assert.equal((await service.createCampaign(seed)).allowed,true);
  await service.dispatch(campaignId,"awardAP",{amount:3,reason:"Test award"});
  await service.dispatch(campaignId,"awardAP",{amount:3,reason:"Test award 2"});
  let loaded=await service.load(campaignId);
  const blocked=await service.dispatch(campaignId,"advanceSkill",{skill:"Melee Weapons"},loaded.revision);
  assert.equal(blocked.allowed,false); // Rank 3 -> 4 requires Expert Technique choice.
  loaded=await service.load(campaignId);
  const advanced=await service.dispatch(campaignId,"advanceSkill",{skill:"Melee Weapons",techniqueChoice:"Exploit Opening"},loaded.revision);
  assert.equal(advanced.allowed,true);
  const after=await service.load(campaignId);
  assert.equal(after.state.activeCharacter.skills["Melee Weapons"],4);
  assert.equal(after.state.activeCharacter.skillTechniques["Melee Weapons"][4],"Exploit Opening");
  assert.equal(after.state.activeCharacter.ap,0);
});

test("generic ability progression and Stage 21 ability engine share one owned-ability ledger",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  const seed=await service.load(campaignId);
  // Campaign start packages are reflected in the ability ledger.
  assert.equal(seed.state.activeCharacter.ownedAbilities.includes("packProtocol"),true);
  // A valid generic purchase commits against the canonical character and syncs to the Stage 21 state.
  await service.dispatch(campaignId,"awardAP",{amount:3,reason:"Progression test"});
  await service.dispatch(campaignId,"awardAP",{amount:1,reason:"Progression test"});
  let current=await service.load(campaignId);
  const purchase=await service.dispatch(campaignId,"purchaseGeneralAbility",{abilityId:"expeditionRoutine"},current.revision);
  assert.equal(purchase.allowed,true);
  current=await service.load(campaignId);
  assert.equal(current.state.activeCharacter.ownedAbilities.includes("expeditionRoutine"),true);
  assert.equal(current.state.activeCharacter.ap,0);
});

test("Expedition Logistics uses the Stage 21 engine through Stage 22 persisted command handling",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Trail",characterName:"Scout",archetype:"scout",seed:9});
  seed.activeCharacter.ap=7;
  seed.activeCharacter.ownedAbilities.push("expeditionRoutine");
  seed.activeCharacter.ownedAbilities.push("expeditionLogistics");
  const service=buildService(); await service.createCampaign(seed);
  await service.dispatch(campaignId,"prepareTravelLeg",{supplyUnits:[{id:"waterskin",ownerId:seed.activeCharacter.id,category:"ordinary",currentUse:"wash",compatibleUses:["wash","drink"],accessible:true,status:"available",committed:false}]});
  let loaded=await service.load(campaignId);
  const designated=await service.dispatch(campaignId,"designateSoloContingency",{request:{unitId:"waterskin",originalUse:"wash",fallbackUse:"drink"}},loaded.revision);
  assert.equal(designated.allowed,true);
  loaded=await service.load(campaignId);
  const departure=await service.dispatch(campaignId,"markTravelLegStarted",{},loaded.revision);
  assert.equal(departure.allowed,true);
  loaded=await service.load(campaignId);
  const redirect=await service.dispatch(campaignId,"executeSoloContingency",{request:{needForeseeable:true,atTravelWatchTransition:true,baselineWouldRequireSeparateStop:true,baselineReorganizationStopHours:4}},loaded.revision);
  assert.equal(redirect.allowed,true);
  assert.equal(redirect.supplyUnitsCreated,0);
  const newPage=buildService(); const persisted=await newPage.load(campaignId);
  assert.equal(persisted.state.abilityState.supplyUnits[0].currentUse,"drink");
  assert.equal(persisted.state.abilityState.soloContingency.redirected,true);
});

test("Ritual Authority checkpoint protection persists through the same canonical campaign record",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Ritual",characterName:"Mage",archetype:"scholarMage",seed:4});
  seed.activeCharacter.ownedAbilities.push("ritualAuthority");
  const service=buildService(); await service.createCampaign(seed);
  const ritual=createEligibleSoloRitual({id:"ritual-persist",stageLossByTag:{disturbance:["stage-1"]}});
  let loaded=await service.load(campaignId);
  assert.equal((await service.dispatch(campaignId,"beginSoloRitual",{ritual},loaded.revision)).allowed,true);
  loaded=await service.load(campaignId);
  assert.equal((await service.dispatch(campaignId,"recordCompletedRitualStage",{ritualId:ritual.id,stageId:"stage-1"},loaded.revision)).allowed,true);
  loaded=await service.load(campaignId);
  assert.equal((await service.dispatch(campaignId,"protectRitualCheckpoint",{ritual,request:{stageId:"stage-1",afterStageBeforeNext:true}},loaded.revision)).allowed,true);
  const newPage=buildService(); const persisted=await newPage.load(campaignId);
  assert.equal(persisted.state.abilityState.ritualInstances[ritual.id].protectedStageId,"stage-1");
});

test("checks require declared stakes before any roll or journal mutation",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  await service.dispatch(campaignId,"startSession");
  const before=await service.load(campaignId);
  const result=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I try to cross the slick roof.",
    check:{attribute:"Agility",skill:"Athletics",difficulty:"moderate"}
  },before.revision);
  assert.equal(result.allowed,false);
  assert.equal(result.code,"stakes-required");
  const after=await service.load(campaignId);
  assert.equal(after.state.rng.state,before.state.rng.state);
  assert.equal(after.state.journal.length,before.state.journal.length);
});

test("a clear opening cannot be forged without a successful PC action in the current round",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  await service.dispatch(campaignId,"startSession");
  await service.dispatch(campaignId,"startEncounter",{});
  let current=await service.load(campaignId);
  const forged=await service.dispatch(campaignId,"createOpening",{description:"I claim an opening without earning it."},current.revision);
  assert.equal(forged.allowed,false);
  assert.equal(forged.code,"opening-not-earned");
  current=await service.load(campaignId);
  const impossible=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I attempt a feat beyond my capabilities.",
    stakes:"Failure means the guard keeps the gate closed.",
    check:{attribute:"Might",skill:"History",difficulty:"legendary"}
  },current.revision);
  assert.equal(impossible.allowed,true);
  assert.equal(impossible.check.outcome,"impossible");
  current=await service.load(campaignId);
  const stillForged=await service.dispatch(campaignId,"createOpening",{description:"The impossible check should not create an opening."},current.revision);
  assert.equal(stillForged.allowed,false);
});

test("Attribute increases below the Rank 3 feature threshold do not demand a feature choice",async()=>{
  const {campaignId,service}=await newCampaign("envoy");
  await service.dispatch(campaignId,"awardAP",{amount:3,reason:"Verified progress"});
  await service.dispatch(campaignId,"awardAP",{amount:1,reason:"Verified progress"});
  let current=await service.load(campaignId);
  const result=await service.dispatch(campaignId,"advanceAttribute",{attribute:"Might"},current.revision);
  assert.equal(result.allowed,true);
  current=await service.load(campaignId);
  assert.equal(current.state.activeCharacter.attributes.Might,2);
  assert.equal(current.state.activeCharacter.attributeFeatures.Might,undefined);
  assert.equal(current.state.activeCharacter.ap,0);
});

test("adding an NPC during an encounter preserves their independent action state across reload",async()=>{
  const {campaignId,service}=await newCampaign("vanguard");
  await service.dispatch(campaignId,"startSession");
  await service.dispatch(campaignId,"startEncounter",{});
  let current=await service.load(campaignId);
  const added=await service.dispatch(campaignId,"addNpc",{name:"Ilyra",willing:true,capable:true,followingPlan:true},current.revision);
  assert.equal(added.allowed,true);
  const loaded=await buildService().load(campaignId);
  const actor=loaded.state.abilityState.actors.find(x=>x.id===added.npc.id);
  assert.ok(actor);
  assert.equal(actor.actionAvailable,true);
  assert.equal(loaded.state.party.length,0);
});
