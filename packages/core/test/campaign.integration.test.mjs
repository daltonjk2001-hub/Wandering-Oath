import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { createCampaignSpecification } from "../src/campaign-specification.mjs";
import { createInjuryRecord } from "../src/combat-injury.mjs";
import { RpgCommandService, dispatchRpgCommand } from "../src/command-service.mjs";
import { dispatchCampaignAbilityCommand } from "../../persistence/src/campaign-ability-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { createEligibleSoloRitual } from "../../../packages/abilities/src/ability-engine.mjs";
import { ATTRIBUTE_FEATURE_CATALOGUE, validateAttributeFeatureSelection } from "../src/character-capabilities.mjs";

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
async function freshProgressionEvidence(service,campaignId) {
  let loaded=await service.load(campaignId);
  if (!loaded.state.chapter.active) {
    await service.dispatch(campaignId,"startSession",{},loaded.revision);
    loaded=await service.load(campaignId);
  }
  const discovery=await service.dispatch(campaignId,"generateWorldDiscovery",{type:"location"},loaded.revision);
  assert.equal(discovery.allowed,true,discovery.message);
  loaded=await service.load(campaignId);
  const evidence=loaded.state.domainEvents.filter(row=>row.type==="WorldDiscoveryGenerated").at(-1);
  assert.ok(evidence?.id,"a recorded discovery event is needed for progression");
  return {evidenceEventId:evidence.id,revision:loaded.revision};
}
async function awardApWithEvidence(service,campaignId,amount,reason) {
  const evidence=await freshProgressionEvidence(service,campaignId);
  return service.dispatch(campaignId,"awardAP",{amount,reason,evidenceEventId:evidence.evidenceEventId},evidence.revision);
}

test("AP and milestone evidence are required at the canonical command boundary",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  let loaded=await service.load(campaignId);
  const initialAp=loaded.state.activeCharacter.ap;
  const missing=await service.dispatch(campaignId,"awardAP",{amount:2,reason:"Unlinked manual award"},loaded.revision);
  assert.equal(missing.allowed,false);
  assert.equal(missing.code,"ap-evidence-invalid");
  loaded=await service.load(campaignId);
  assert.equal(loaded.state.activeCharacter.ap,initialAp);
  const missingMilestone=await service.dispatch(campaignId,"markMilestone",{confirmed:true,description:"A turning point"},loaded.revision);
  assert.equal(missingMilestone.allowed,false);
  assert.equal(missingMilestone.code,"milestone-evidence-invalid");
  assert.equal((await service.load(campaignId)).state.activeCharacter.majorCampaignMilestone,false);

  const apEvidence=await freshProgressionEvidence(service,campaignId);
  const award=await service.dispatch(campaignId,"awardAP",{amount:2,reason:"Recovered a verified lead",evidenceEventId:apEvidence.evidenceEventId},apEvidence.revision);
  assert.equal(award.allowed,true,award.message);
  loaded=await service.load(campaignId);
  const awardEvent=loaded.state.domainEvents.find(row=>row.type==="AdvancementAwarded");
  assert.equal(awardEvent.data.evidenceEventId,apEvidence.evidenceEventId);
  const duplicateAward=await service.dispatch(campaignId,"awardAP",{amount:1,reason:"Reuse same evidence",evidenceEventId:apEvidence.evidenceEventId},loaded.revision);
  assert.equal(duplicateAward.allowed,false);
  assert.equal(duplicateAward.code,"ap-evidence-invalid");

  const milestoneEvidence=await freshProgressionEvidence(service,campaignId);
  const milestone=await service.dispatch(campaignId,"markMilestone",{
    confirmed:true,description:"The harbor pact is secured",evidenceEventId:milestoneEvidence.evidenceEventId
  },milestoneEvidence.revision);
  assert.equal(milestone.allowed,true,milestone.message);
  loaded=await service.load(campaignId);
  const milestoneEvent=loaded.state.domainEvents.find(row=>row.type==="MajorMilestoneRecorded");
  assert.equal(milestoneEvent.data.evidenceEventId,milestoneEvidence.evidenceEventId);
  assert.equal(loaded.state.activeCharacter.majorCampaignMilestoneEvidenceEventId,milestoneEvidence.evidenceEventId);
  const duplicateMilestone=await service.dispatch(campaignId,"markMilestone",{
    confirmed:true,description:"A second milestone",evidenceEventId:milestoneEvidence.evidenceEventId
  },loaded.revision);
  assert.equal(duplicateMilestone.allowed,false);
  assert.equal(duplicateMilestone.code,"milestone-already-recorded");
});

test("every Ritual Authority command is purchase-gated before campaign state can change",async()=>{
  const {campaignId,service}=await newCampaign("scout");
  const ritual=createEligibleSoloRitual({id:"ritual-owner-gate"});
  const commands=[
    ["beginGroupRitual",{ritual,participants:[],assignments:{}}],
    ["resolveGroupRitualContribution",{ritual,request:{roleId:"lead"}}],
    ["beginSoloRitual",{ritual}],
    ["recordCompletedRitualStage",{ritualId:ritual.id,stageId:"stage-1"}],
    ["beginNextRitualStage",{ritualId:ritual.id}],
    ["protectRitualCheckpoint",{ritual,request:{stageId:"stage-1",afterStageBeforeNext:true}}],
    ["applyRitualInterruption",{ritual,request:{tag:"disturbance"}}],
    ["endRitualInstance",{ritualId:ritual.id}]
  ];
  for(const [type,payload] of commands){
    const loaded=await service.load(campaignId);
    const result=await service.dispatch(campaignId,type,payload,loaded.revision);
    assert.equal(result.allowed,false,type);
    assert.equal(result.code,"ability-not-owned",type);
    const after=await service.load(campaignId);
    assert.deepEqual(after.state.abilityState.ritualInstances,{},type+" must not mutate ritual state");
  }
});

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
  assert.equal((await awardApWithEvidence(service,campaignId,3,"Test award")).allowed,true);
  assert.equal((await awardApWithEvidence(service,campaignId,3,"Test award 2")).allowed,true);
  let loaded=await service.load(campaignId);
  const blocked=await service.dispatch(campaignId,"advanceSkill",{skill:"Melee Weapons"},loaded.revision);
  assert.equal(blocked.allowed,false); // Rank 3 -> 4 requires Expert Technique choice.
  const wrongChoice=await service.dispatch(campaignId,"advanceSkill",{skill:"Melee Weapons",techniqueChoice:"Guard Another"},loaded.revision);
  assert.equal(wrongChoice.allowed,false);
  assert.equal(wrongChoice.code,"skill-technique-choice-invalid");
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
  assert.equal((await awardApWithEvidence(service,campaignId,3,"Progression test")).allowed,true);
  assert.equal((await awardApWithEvidence(service,campaignId,1,"Progression test")).allowed,true);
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
  assert.equal((await awardApWithEvidence(service,campaignId,3,"Verified progress")).allowed,true);
  assert.equal((await awardApWithEvidence(service,campaignId,1,"Verified progress")).allowed,true);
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


async function addCombatNpc(service,campaignId,name="Bandit",combat={}) {
  const result=await service.dispatch(campaignId,"addNpc",{name,capable:true,combat});
  assert.equal(result.allowed,true);
  return result.npc.id;
}

async function startCombatFor(service,campaignId,npcId) {
  assert.equal((await service.dispatch(campaignId,"startSession")).allowed,true);
  const started=await service.dispatch(campaignId,"startEncounter",{});
  assert.equal(started.allowed,true);
  const loaded=await service.load(campaignId);
  assert.ok(loaded.state.encounter.participants.some(row=>row.id===npcId));
  return loaded;
}

async function advanceToActor(service,campaignId,actorId,maxTurns=5) {
  let loaded=await service.load(campaignId);
  for(let i=0;i<maxTurns&&loaded.state.encounter.activeActorId!==actorId;i++){
    const result=await service.dispatch(campaignId,"advanceCombatTurn",{});
    assert.equal(result.allowed,true);
    loaded=await service.load(campaignId);
  }
  assert.equal(loaded.state.encounter.activeActorId,actorId,"requested combatant should become active within the bounded turn order");
  return loaded;
}

test("structured initiative includes one PC and only capable present NPCs, preserving the solo roster",async()=>{
  const {campaignId,service}=await newCampaign("vanguard");
  const capable=await addCombatNpc(service,campaignId,"Guard",{attributes:{Awareness:4}});
  await service.dispatch(campaignId,"addNpc",{name:"Bystander",capable:false});
  await service.dispatch(campaignId,"addNpc",{name:"Absent Guard",capable:true,present:false});
  const started=await startCombatFor(service,campaignId,capable);
  const encounter=started.state.encounter;
  assert.equal(encounter.participants.length,2);
  assert.deepEqual(new Set(encounter.turnOrder),new Set([started.state.activeCharacter.id,capable]));
  assert.deepEqual(started.state.party,[]);
  assert.equal(started.state.npcRoster.length,3);
  assert.equal(encounter.initiative.length,2);
  assert.ok(encounter.initiative.every(row=>row.outcome!=="impossible"));
});

test("PC attack applies opposed hit margin, armor, injury severity, and persists to the NPC record",async()=>{
  const {campaignId,service}=await newCampaign("vanguard",{seed:1});
  const npcId=await addCombatNpc(service,campaignId,"Armored Bandit",{passiveGuard:1,armorProtection:1,rangeFromPc:"Engaged"});
  await startCombatFor(service,campaignId,npcId);
  await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const attack=await service.dispatch(campaignId,"combatAttack",{
    targetId:npcId,weapon:{name:"Heavy axe",impact:3,damageType:"physical",range:"melee"},
    attribute:"Might",skill:"Melee Weapons",stakes:"I risk being struck in return and suffering a serious wound.",
    bodyArea:"arm",affectedSkills:["Melee Weapons"],
  });
  assert.equal(attack.allowed,true);
  assert.equal(attack.attack.hit,true);
  assert.equal(attack.attack.margin,2);
  assert.equal(attack.attack.impactBonus,0);
  assert.equal(attack.attack.armorProtection,1);
  assert.equal(attack.attack.harm,2);
  assert.equal(attack.injury.severity,"Serious");
  assert.equal(attack.attack.automaticCritical,false,"a Surge must not become an automatic critical hit");
  assert.equal(attack.attack.surgePointsExpired,attack.attack.attackRoll.surgePoints);
  const reloaded=await buildService().load(campaignId);
  const npc=reloaded.state.npcRoster.find(row=>row.id===npcId);
  assert.equal(npc.injuries[0].id,attack.injury.id);
  assert.equal(reloaded.state.encounter.combatLog.length,1);
  assert.equal(reloaded.state.encounter.participants.find(row=>row.id===npcId).actions.mainActionAvailable,true);
});

test("melee range, one Move, one Quick Interaction, one Main Action, and next-turn refresh are enforced",async()=>{
  const {campaignId,service}=await newCampaign("vanguard",{seed:1});
  const npcId=await addCombatNpc(service,campaignId,"Distant Guard",{rangeFromPc:"Close"});
  await startCombatFor(service,campaignId,npcId);
  await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const invalid=await service.dispatch(campaignId,"combatAttack",{
    targetId:npcId,weapon:{name:"Sword",impact:2,damageType:"physical",range:"melee"},
    attribute:"Might",skill:"Melee Weapons",stakes:"I could be hurt by the guard.",
  });
  assert.equal(invalid.allowed,false);
  assert.equal(invalid.code,"target-out-of-range");
  const pc=(await service.load(campaignId)).state.activeCharacter;
  assert.equal((await service.dispatch(campaignId,"moveCombatant",{actorId:pc.id,targetId:npcId,direction:"closer"})).allowed,true);
  const repeatedMove=await service.dispatch(campaignId,"moveCombatant",{actorId:pc.id,targetId:npcId,direction:"closer"});
  assert.equal(repeatedMove.allowed,false);
  assert.equal(repeatedMove.code,"move-already-spent");
  assert.equal((await service.dispatch(campaignId,"combatQuickInteraction",{actorId:pc.id,description:"Draw my sword"})).allowed,true);
  const repeatedQuick=await service.dispatch(campaignId,"combatQuickInteraction",{actorId:pc.id,description:"Draw a second sword"});
  assert.equal(repeatedQuick.allowed,false);
  assert.equal(repeatedQuick.code,"quick-interaction-spent");
  assert.equal((await service.dispatch(campaignId,"combatAttack",{
    targetId:npcId,weapon:{name:"Sword",impact:2,damageType:"physical",range:"melee"},
    attribute:"Might",skill:"Melee Weapons",stakes:"The guard may wound me if I miss.",
  })).allowed,true);
  const spent=(await service.load(campaignId)).state.encounter.participants.find(row=>row.id===pc.id);
  assert.equal(spent.actions.mainActionAvailable,false);
  assert.equal(spent.actions.moveAvailable,false);
  assert.equal(spent.actions.quickInteractionAvailable,false);
  await service.dispatch(campaignId,"advanceCombatTurn",{});
  const npcTurn=await service.load(campaignId);
  assert.equal(npcTurn.state.encounter.activeActorId,npcId);
  const npcResult=await service.dispatch(campaignId,"resolveNpcTurn",{stakes:"The guard risks injury while pressing the attack.",defenseMode:"passive"});
  assert.equal(npcResult.allowed,true);
  const refreshed=await service.load(campaignId);
  assert.equal(refreshed.state.encounter.activeActorId,pc.id);
  const pcAgain=refreshed.state.encounter.participants.find(row=>row.id===pc.id);
  assert.deepEqual(pcAgain.actions,{mainActionAvailable:true,moveAvailable:true,quickInteractionAvailable:true,reactionAvailable:true});
});

test("active Defense replaces passive Guard and consumes exactly one Reaction",async()=>{
  const {campaignId,service}=await newCampaign("vanguard",{seed:1});
  const npcId=await addCombatNpc(service,campaignId,"Shield Guard",{
    passiveGuard:0,armorProtection:0,rangeFromPc:"Engaged",
    attributes:{Agility:4},skills:{Defense:3},
  });
  await startCombatFor(service,campaignId,npcId);
  const loaded=await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const attack=await service.dispatch(campaignId,"combatAttack",{
    targetId:npcId,weapon:{name:"Sword",impact:2,damageType:"physical",range:"melee"},
    attribute:"Might",skill:"Melee Weapons",defenseMode:"active",defenseAttribute:"Agility",
    stakes:"A failed strike leaves me open to a counterattack.",
  });
  assert.equal(attack.allowed,true);
  assert.ok(attack.attack.defenseRoll);
  assert.equal(attack.attack.defenseValue,attack.attack.defenseRoll.successes);
  assert.ok(attack.attack.defenseValue>0,"active Defense should contribute its rolled defense instead of passive Guard 0");
  const state=await service.load(campaignId);
  const defender=state.state.encounter.participants.find(row=>row.id===npcId);
  assert.equal(defender.actions.reactionAvailable,false);
  assert.equal(state.state.activeCharacter.id,loaded.state.activeCharacter.id);
});

test("NPC executes an independent attack on its turn and advances the encounter",async()=>{
  const {campaignId,service}=await newCampaign("scout",{seed:19});
  const npcId=await addCombatNpc(service,campaignId,"Executioner",{
    attributes:{Might:5,Awareness:1},skills:{"Melee Weapons":6},
    weapon:{name:"Executioner axe",impact:3,damageType:"physical",range:"melee",attribute:"Might",skill:"Melee Weapons"},
    rangeFromPc:"Engaged",behavior:"aggressive",
  });
  await startCombatFor(service,campaignId,npcId);
  await advanceToActor(service,campaignId,npcId);
  const result=await service.dispatch(campaignId,"resolveNpcTurn",{
    stakes:"The axe could cause severe injury or death if the strike lands.",
    lethalStakesAcknowledged:true,defenseMode:"passive",bodyArea:"torso",
    affectedSkills:["Athletics","Survival"],deteriorationMechanism:"uncontrolled internal bleeding",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.npcTurnEnded,true);
  const state=await service.load(campaignId);
  assert.equal(state.state.encounter.combatLog[0].attackerId,npcId);
  assert.equal(state.state.encounter.activeActorId,state.state.activeCharacter.id);
  assert.equal(state.state.party.length,0);
});

test("Serious injury downgrades one relevant Skill die, while unrelated actions remain unaffected",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Injury modifier",characterName:"Vanguard",archetype:"vanguard",seed:23});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"serious-arm",harm:2,bodyArea:"arm",affectedSkills:["Melee Weapons"],cause:"Blade wound"}));
  const service=buildService(); await service.createCampaign(seed); await service.dispatch(campaignId,"startSession");
  const melee=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I swing the sword with my wounded arm.",stakes:"I may lose my grip.",check:{attribute:"Might",skill:"Melee Weapons",difficulty:"easy"},
  });
  assert.equal(melee.allowed,true);
  assert.equal(melee.check.injuryModifier,"one-skill-die-downgraded");
  assert.deepEqual(melee.check.dice,[8,10,6],"the matching Swordplay Specialization upgrades one Skill Die after the injury downgrade");
  const unrelated=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I inspect the nearby inscription.",stakes:"I may misread the warning.",check:{attribute:"Intellect",skill:"Investigation",difficulty:"easy"},
  });
  assert.equal(unrelated.allowed,true);
  assert.equal(unrelated.check.injuryModifier,null);
});

test("Critical and Life-Threatening injuries block affected or ordinary actions until a workaround or stabilization",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Severe injury",characterName:"Vanguard",archetype:"vanguard",seed:2});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"critical-leg",harm:3,bodyArea:"leg",affectedSkills:["Athletics"],cause:"Crushed leg"}));
  const service=buildService(); await service.createCampaign(seed); await service.dispatch(campaignId,"startSession");
  let current=await service.load(campaignId);
  const blocked=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I sprint after the thief.",stakes:"I may fall.",check:{attribute:"Agility",skill:"Athletics",difficulty:"easy"},
  },current.revision);
  assert.equal(blocked.allowed,false); assert.equal(blocked.code,"injury-action-restricted");
  current=await service.load(campaignId);
  const workaround=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I use a crutch and pull myself along the wall.",stakes:"I may lose time.",workaround:"I brace with a staff and keep weight off the injured leg.",check:{attribute:"Agility",skill:"Athletics",difficulty:"easy"},
  },current.revision);
  assert.equal(workaround.allowed,true);
  const lifeId=id();
  const lifeSeed=createCampaignState({campaignId:lifeId,campaignName:"Life threat",characterName:"Scout",archetype:"scout",seed:2});
  lifeSeed.activeCharacter.injuries.push(createInjuryRecord({id:"life-threat",harm:4,bodyArea:"torso",affectedSkills:[],cause:"Internal bleeding",deteriorationMechanism:"uncontrolled internal bleeding",lethalStakesAcknowledged:true}));
  const lifeService=buildService(); await lifeService.createCampaign(lifeSeed); await lifeService.dispatch(lifeId,"startSession");
  const incapacitated=await lifeService.dispatch(lifeId,"submitPlayerAction",{
    action:"I attempt to crawl away.",stakes:"I may collapse.",check:{attribute:"Might",skill:"Athletics",difficulty:"easy"},
  });
  assert.equal(incapacitated.allowed,false); assert.equal(incapacitated.code,"character-incapacitated");
});

test("Medicine stabilization requires tools and declared stakes, then records Recovery Points",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Treatment",characterName:"Medic",archetype:"fieldMedic",seed:7});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"serious-cut",harm:2,bodyArea:"arm",affectedSkills:["Crafting"],cause:"Deep cut"}));
  const service=buildService(); await service.createCampaign(seed);
  const noTools=await service.dispatch(campaignId,"treatInjury",{injuryId:"serious-cut",toolsAvailable:false,stakes:"The wound may become infected."});
  assert.equal(noTools.allowed,false); assert.equal(noTools.code,"treatment-tools-required");
  const treated=await service.dispatch(campaignId,"treatInjury",{injuryId:"serious-cut",toolsAvailable:true,stakes:"The wound may worsen without stabilization.",attribute:"Intellect"});
  assert.equal(treated.allowed,true);
  assert.equal(treated.treatment.outcome,"success");
  const state=await service.load(campaignId);
  const injury=state.state.activeCharacter.injuries[0];
  assert.equal(injury.treatment.status,"stable");
  assert.equal(injury.treatment.recoveryPoints,1);
});

test("Life-Threatening deterioration advances once per credible interval and reaches a terminal state at three",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Deterioration",characterName:"Scout",archetype:"scout",seed:4});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"bleeding",harm:4,bodyArea:"torso",cause:"Uncontrolled bleeding",deteriorationMechanism:"uncontrolled bleeding",lethalStakesAcknowledged:true}));
  const service=buildService(); await service.createCampaign(seed);
  const noDanger=await service.dispatch(campaignId,"advanceInjuryInterval",{injuryId:"bleeding",intervalId:"i0",credibleDanger:false});
  assert.equal(noDanger.allowed,false); assert.equal(noDanger.code,"credible-danger-required");
  for(const intervalId of ["i1","i2","i3"]){
    const result=await service.dispatch(campaignId,"advanceInjuryInterval",{injuryId:"bleeding",intervalId,credibleDanger:true});
    assert.equal(result.allowed,true);
    const duplicate=await service.dispatch(campaignId,"advanceInjuryInterval",{injuryId:"bleeding",intervalId,credibleDanger:true});
    assert.equal(duplicate.allowed,false); assert.equal(duplicate.code,"interval-already-recorded");
  }
  const state=await service.load(campaignId);
  assert.equal(state.state.activeCharacter.injuries[0].deterioration.steps,3);
  assert.equal(state.state.activeCharacter.injuries[0].deterioration.terminalState,"fatal-risk");
  assert.equal(state.state.activeCharacter.incapacitated,true);
});

test("safe rest and additional daily Medicine Recovery Points are each limited to once per injury per day",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Recovery ledger",characterName:"Medic",archetype:"fieldMedic",seed:7});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"fracture",harm:2,bodyArea:"arm",cause:"Fracture"}));
  const service=buildService(); await service.createCampaign(seed);
  const earlyMedicine=await service.dispatch(campaignId,"applyMedicineRecovery",{injuryId:"fracture",toolsAvailable:true,attribute:"Intellect"});
  assert.equal(earlyMedicine.allowed,false); assert.equal(earlyMedicine.code,"rest-recovery-required");
  const rest=await service.dispatch(campaignId,"applyRestRecovery",{injuryId:"fracture",safeRest:true,basicCare:true});
  assert.equal(rest.allowed,true); assert.equal(rest.recoveryPoints,1);
  const duplicateRest=await service.dispatch(campaignId,"applyRestRecovery",{injuryId:"fracture",safeRest:true,basicCare:true});
  assert.equal(duplicateRest.allowed,false); assert.equal(duplicateRest.code,"rest-recovery-already-used");
  const medicine=await service.dispatch(campaignId,"applyMedicineRecovery",{injuryId:"fracture",toolsAvailable:true,attribute:"Intellect"});
  assert.equal(medicine.allowed,true);
  const duplicateMedicine=await service.dispatch(campaignId,"applyMedicineRecovery",{injuryId:"fracture",toolsAvailable:true,attribute:"Intellect"});
  assert.equal(duplicateMedicine.allowed,false); assert.equal(duplicateMedicine.code,"medicine-recovery-already-used");
  const reloaded=await buildService().load(campaignId);
  assert.equal(reloaded.state.activeCharacter.injuries[0].treatment.recoveryLedger[1].rest,true);
  assert.equal(reloaded.state.activeCharacter.injuries[0].treatment.recoveryLedger[1].medicine,true);
});

test("NPC combat helper can stabilize an incapacitated PC without turning into a PC party member",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Rescue",characterName:"Scout",archetype:"scout",seed:7});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"critical-bleed",harm:4,bodyArea:"torso",cause:"Bleeding wound",deteriorationMechanism:"uncontrolled bleeding",lethalStakesAcknowledged:true}));
  seed.activeCharacter.incapacitated=true;
  const service=buildService(); await service.createCampaign(seed);
  const npcId=await addCombatNpc(service,campaignId,"Field Surgeon",{
    attributes:{Intellect:5,Awareness:5},skills:{Medicine:6},behavior:"defensive",rangeFromPc:"Close",
  });
  await service.dispatch(campaignId,"startSession");
  await service.dispatch(campaignId,"startEncounter");
  await advanceToActor(service,campaignId,npcId);
  const treatment=await service.dispatch(campaignId,"treatInjury",{
    targetId:seed.activeCharacter.id,injuryId:"critical-bleed",toolsAvailable:true,
    stakes:"The bleeding may cause death without urgent intervention.",attribute:"Intellect",
    currentIntervalId:"rescue-interval-1",
  });
  assert.equal(treatment.allowed,true);
  const reloaded=await buildService().load(campaignId);
  assert.equal(reloaded.state.party.length,0);
  assert.equal(reloaded.state.npcRoster.length,1);
  assert.equal(reloaded.state.encounter.activeActorId,npcId);
  assert.equal(reloaded.state.encounter.participants.find(row=>row.id===npcId).actions.mainActionAvailable,false);
});

test("prepared initiative uses Agility and the approach is persisted on the combatant",async()=>{
  const {campaignId,service}=await newCampaign("scout",{seed:44});
  await addCombatNpc(service,campaignId,"Lookout",{initiativeApproach:"aware"});
  await service.dispatch(campaignId,"startSession");
  const started=await service.dispatch(campaignId,"startEncounter",{pcInitiativeApproach:"prepared"});
  assert.equal(started.allowed,true);
  const loaded=await service.load(campaignId);
  const pc=loaded.state.encounter.participants.find(row=>row.kind==="pc");
  const row=loaded.state.encounter.initiative.find(item=>item.participantId===pc.id);
  assert.equal(pc.initiativeApproach,"prepared");
  assert.equal(row.attribute,"Agility");
  assert.equal(loaded.state.encounter.participants.find(row=>row.kind==="npc").initiativeApproach,"aware");
});

test("mathematically impossible attack spends neither the Main Action nor defender Reaction",async()=>{
  const {campaignId,service}=await newCampaign("scout",{seed:8});
  const npcId=await addCombatNpc(service,campaignId,"Immovable Sentinel",{passiveGuard:4,rangeFromPc:"Engaged"});
  await startCombatFor(service,campaignId,npcId);
  const loaded=await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const pc=loaded.state.encounter.participants.find(row=>row.kind==="pc");
  const npc=loaded.state.encounter.participants.find(row=>row.kind==="npc");
  const rng=loaded.state.rng.state;
  const result=await service.dispatch(campaignId,"combatAttack",{
    targetId:npcId,weapon:{name:"Dagger",impact:1,damageType:"physical",range:"melee"},
    attribute:"Might",skill:"Medicine",defenseMode:"passive",stakes:"An impossible strike leaves the sentinel unharmed.",
  });
  assert.equal(result.allowed,false);
  assert.equal(result.code,"attack-mathematically-impossible");
  const after=await service.load(campaignId);
  assert.equal(after.state.encounter.participants.find(row=>row.id===pc.id).actions.mainActionAvailable,true);
  assert.equal(after.state.encounter.participants.find(row=>row.id===npc.id).actions.reactionAvailable,true);
  assert.equal(after.state.rng.state,rng);
});

test("failed treatment under active danger incapacitates an NPC target without throwing",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"NPC rescue test",characterName:"Scout",archetype:"scout",seed:11});
  const injury=createInjuryRecord({id:"npc-bleedout",harm:4,bodyArea:"torso",cause:"Severe bleeding",deteriorationMechanism:"uncontrolled bleeding",lethalStakesAcknowledged:true});
  injury.deterioration.steps=2;
  seed.npcRoster.push({id:"npc-patient",name:"Wounded Scout",role:"NPC",present:true,willing:true,capable:false,injuries:[injury]});
  const service=buildService();
  await service.createCampaign(seed);
  const result=await service.dispatch(campaignId,"treatInjury",{
    targetId:"npc-patient",injuryId:"npc-bleedout",toolsAvailable:true,
    stakes:"The patient's bleeding may become fatal without urgent stabilization.",
    dangerPresent:true,currentIntervalId:"watch-danger-3",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.treatment.treatmentResult,"failed-under-active-danger");
  const loaded=await buildService().load(campaignId);
  const patient=loaded.state.npcRoster.find(row=>row.id==="npc-patient");
  assert.equal(patient.injuries[0].deterioration.steps,3);
  assert.equal(patient.incapacitated,true);
});

test("definitive control can close a deterioration cause without claiming it is still dangerous",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Control the cause",characterName:"Scout",archetype:"scout",seed:14});
  seed.activeCharacter.injuries.push(createInjuryRecord({id:"bleed",harm:4,bodyArea:"torso",cause:"Arterial wound",deteriorationMechanism:"ongoing arterial bleeding",lethalStakesAcknowledged:true}));
  const service=buildService(); await service.createCampaign(seed);
  const result=await service.dispatch(campaignId,"advanceInjuryInterval",{
    injuryId:"bleed",intervalId:"control-interval-1",credibleDanger:false,definitiveControl:true,
  });
  assert.equal(result.allowed,true);
  const loaded=await service.load(campaignId);
  const clock=loaded.state.activeCharacter.injuries[0].deterioration;
  assert.equal(clock.definitivelyControlled,true);
  assert.equal(clock.active,false);
  assert.equal(clock.steps,0);
});


test("player freeform checks require the PC Main Action and cannot be declared on an NPC turn",async()=>{
  const {campaignId,service}=await newCampaign("scout",{seed:1});
  const npcId=await addCombatNpc(service,campaignId,"Harbor Raider",{rangeFromPc:"Engaged"});
  await startCombatFor(service,campaignId,npcId);
  await advanceToActor(service,campaignId,npcId);
  const npcTurn=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I dart behind the pillar.",stakes:"The raider may catch me before I reach cover.",
    check:{attribute:"Agility",skill:"Athletics",difficulty:"easy"},
  });
  assert.equal(npcTurn.allowed,false);
  assert.equal(npcTurn.code,"not-player-turn");
  await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const freeRecord=await service.dispatch(campaignId,"submitPlayerAction",{action:"I shout a warning."});
  assert.equal(freeRecord.allowed,false);
  assert.equal(freeRecord.code,"combat-quick-interaction-required");
  const failedCheck=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I attempt a difficult medical maneuver under pressure.",
    stakes:"The raider may strike while I work.",
    check:{attribute:"Might",skill:"Medicine",difficulty:"moderate"},
  });
  assert.equal(failedCheck.allowed,true);
  assert.equal(failedCheck.check.outcome,"failure");
  const spent=await service.load(campaignId);
  const pc=spent.state.encounter.participants.find(row=>row.kind==="pc");
  assert.equal(pc.actions.mainActionAvailable,false);
  const second=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I try another check immediately.",stakes:"I may be hit.",check:{attribute:"Might",skill:"Medicine",difficulty:"moderate"},
  });
  assert.equal(second.allowed,false);
  assert.equal(second.code,"main-action-spent");
});

test("impossible in-combat check spends no Main Action and advances no random stream",async()=>{
  const {campaignId,service}=await newCampaign("scout",{seed:1});
  const npcId=await addCombatNpc(service,campaignId,"Iron Guard",{rangeFromPc:"Engaged"});
  await startCombatFor(service,campaignId,npcId);
  await advanceToActor(service,campaignId,(await service.load(campaignId)).state.activeCharacter.id);
  const before=await service.load(campaignId);
  const result=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I try to decipher the guard's perfect stance with brute force.",
    stakes:"I may lose time and expose myself.",
    check:{attribute:"Might",skill:"Medicine",difficulty:"legendary"},
  });
  assert.equal(result.allowed,true);
  assert.equal(result.check.outcome,"impossible");
  const after=await service.load(campaignId);
  const pc=after.state.encounter.participants.find(row=>row.kind==="pc");
  assert.equal(pc.actions.mainActionAvailable,true);
  assert.equal(after.state.rng.state,before.state.rng.state);
});

test("world time and daily rest/Medicine recovery cannot advance during structured combat",async()=>{
  const seededId=id();
  const seeded=createCampaignState({campaignId:seededId,campaignName:"Combat recovery gate",characterName:"Medic",archetype:"fieldMedic",seed:4});
  seeded.activeCharacter.injuries.push(createInjuryRecord({id:"combat-fracture",harm:2,bodyArea:"arm",cause:"A fracture"}));
  const seededService=buildService(); await seededService.createCampaign(seeded);
  const seededNpc=await addCombatNpc(seededService,seededId,"Combatant",{rangeFromPc:"Engaged"});
  await startCombatFor(seededService,seededId,seededNpc);
  const time=await seededService.dispatch(seededId,"advanceWatch",{watches:1});
  assert.equal(time.allowed,false); assert.equal(time.code,"time-advance-during-encounter");
  const rest=await seededService.dispatch(seededId,"applyRestRecovery",{injuryId:"combat-fracture",safeRest:true,basicCare:true});
  assert.equal(rest.allowed,false); assert.equal(rest.code,"recovery-outside-combat");
  const medicine=await seededService.dispatch(seededId,"applyMedicineRecovery",{injuryId:"combat-fracture",toolsAvailable:true});
  assert.equal(medicine.allowed,false); assert.equal(medicine.code,"recovery-outside-combat");
  const after=await seededService.load(seededId);
  assert.equal(after.state.worldTime.elapsedHours,0);
  assert.equal(after.state.activeCharacter.injuries[0].treatment.recoveryPoints,0);
});


test("Stage 35 ability activation commits its record and journal through the campaign save service",async()=>{
  const campaignId=id();
  const state=createCampaignState({
    campaignId,campaignName:"Stage 35 Persistence",characterName:"Ability Tester",archetype:"scout",seed:45678,
  });
  state.activeCharacter.ownedAbilities.push("diagnosticMind");
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  const started=await service.dispatch(campaignId,"startSession");
  assert.equal(started.allowed,true);
  const before=await service.load(campaignId);
  const activated=await service.dispatch(campaignId,"activateCharacterAbility",{
    abilityId:"diagnosticMind",
    request:{
      targetType:"scene",targetId:before.state.scene.id,
      evidence:["The harbor bell rings out of sequence."],
      question:"Which recorded part of the bell mechanism should be inspected first?",
    },
  },before.revision);
  assert.equal(activated.allowed,true);
  const reloaded=await buildService().load(campaignId);
  assert.equal(reloaded.state.diagnosticRequests.length,1);
  assert.equal(reloaded.state.diagnosticRequests[0].targetId,reloaded.state.scene.id);
  assert.equal(reloaded.state.domainEvents.some(row=>row.type==="CharacterAbilityActivated"),true);
  assert.equal(reloaded.state.journal.some(row=>row.text.includes("Start by reproducing and isolating")),true);
});


test("Stage 36 Specialization upgrades and Skill Technique declarations resolve through the canonical action pipeline",async()=>{
  const {campaignId,service}=await newCampaign("vanguard");
  await service.dispatch(campaignId,"startSession");
  let loaded=await service.load(campaignId);
  const result=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I draw my sword and strike with a measured thrust, looking to exploit an opening.",
    stakes:"A poor attack may leave me exposed to a counterattack.",
    check:{
      attribute:"Might",skill:"Melee Weapons",difficulty:"moderate",partialAllowed:true,
      skillTechniqueId:"melee_weapons_expert_exploit_opening",
    },
  },loaded.revision);
  assert.equal(result.allowed,true);
  loaded=await service.load(campaignId);
  const roll=loaded.state.journal.find(row=>row.kind==="roll");
  assert.equal(roll.details.specialization.id,"swordplay");
  assert.equal(roll.details.skillTechnique.name,"Exploit Opening");
  assert.equal(roll.details.skillTechnique.adjudicationRequired,true);
  assert.ok(roll.details.dice.includes(10));
  assert.ok(loaded.state.domainEvents.some(event=>event.type==="SkillTechniqueUsed"));
  assert.ok(loaded.state.capabilityState);
  const reloaded=await buildService().load(campaignId);
  assert.equal(reloaded.state.journal.find(row=>row.kind==="roll").details.specialization.id,"swordplay");
});

test("Specialization purchase is committed, charged, journaled, and persisted",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Specialization purchase",characterName:"Vanguard",archetype:"vanguard",seed:12345});
  seed.activeCharacter.ap=4;
  seed.activeCharacter.skills.Persuasion=1;
  seed.activeCharacter.ranks.skills.Persuasion=1;
  const service=buildService();
  assert.equal((await service.createCampaign(seed)).allowed,true);
  let loaded=await service.load(campaignId);
  const purchase=await service.dispatch(campaignId,"purchaseSpecialization",{specializationId:"bargaining"},loaded.revision);
  assert.equal(purchase.allowed,true);
  loaded=await service.load(campaignId);
  assert.equal(loaded.state.activeCharacter.ap,0);
  assert.ok(loaded.state.activeCharacter.specializations.includes("bargaining"));
  assert.ok(loaded.state.domainEvents.some(event=>event.type==="SpecializationPurchased"));
  assert.ok(loaded.state.journal.some(row=>row.text.includes("Bargaining purchased")));
  const duplicate=await service.dispatch(campaignId,"purchaseSpecialization",{specializationId:"bargaining"},loaded.revision);
  assert.equal(duplicate.allowed,false);
  assert.equal(duplicate.code,"specialization-prerequisite-failed");
});


test("a Rank 1 Attribute d4 rejects a two-success target without advancing campaign RNG",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"d4 impossible target",characterName:"Test PC",archetype:"scout",seed:0x12345678});
  seed.activeCharacter.attributes.Might=1;
  seed.activeCharacter.ranks.attributes.Might=1;
  const service=buildService();
  assert.equal((await service.createCampaign(seed)).allowed,true);
  await service.dispatch(campaignId,"startSession");
  const before=await service.load(campaignId);
  const rngState=before.state.rng.state,drawCount=before.state.rng.drawCount;
  const result=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I try to force the sealed stone hatch open with raw strength.",
    stakes:"If I cannot move it, the passage remains sealed.",
    check:{attribute:"Might",skill:"History",difficulty:"moderate"}
  },before.revision);
  assert.equal(result.allowed,true,result.message);
  const after=await service.load(campaignId);
  const roll=after.state.journal.find(row=>row.kind==="roll");
  assert.equal(roll.details.outcome,"impossible");
  assert.equal(roll.details.maximumPossibleSuccesses,1);
  assert.equal(after.state.rng.state,rngState);
  assert.equal(after.state.rng.drawCount,drawCount);
});


test("Attribute Feature catalogue covers all seven Attributes at Ranks 3, 4, and 5 and rejects unpublished choices",()=>{
  assert.equal(ATTRIBUTE_FEATURE_CATALOGUE.length,21);
  for(const attribute of ["Might","Agility","Endurance","Intellect","Awareness","Presence","Resolve"]){
    for(const rank of [3,4,5]){
      const rows=ATTRIBUTE_FEATURE_CATALOGUE.filter(row=>row.attribute===attribute&&row.rank===rank);
      assert.ok(rows.length>=1,attribute+" Rank "+rank+" must have a published feature");
      for(const row of rows){
        assert.ok(row.id&&row.name&&row.rulesText.length>20);
        assert.ok(row.trigger&&row.scope&&row.useLimit&&row.stacking);
        assert.equal(validateAttributeFeatureSelection(attribute,rank,row.id).allowed,true);
      }
      assert.equal(validateAttributeFeatureSelection(attribute,rank,"invented freeform feature").allowed,false);
    }
  }
});

test("Attribute advancement rejects freeform feature names before spending AP and records a published feature",async()=>{
  const campaignId=id();
  const seed=createCampaignState({campaignId,campaignName:"Attribute feature validation",characterName:"Scout",archetype:"scout",seed:123});
  seed.activeCharacter.attributes.Might=2;
  seed.activeCharacter.ranks.attributes.Might=2;
  seed.activeCharacter.ap=10;
  const service=buildService();
  assert.equal((await service.createCampaign(seed)).allowed,true);
  let loaded=await service.load(campaignId);
  const beforeAp=loaded.state.activeCharacter.ap;
  const invalid=await service.dispatch(campaignId,"advanceAttribute",{attribute:"Might",featureChoice:"Invented strength feature"},loaded.revision);
  assert.equal(invalid.allowed,false);
  assert.equal(invalid.code,"attribute-feature-choice-invalid");
  loaded=await service.load(campaignId);
  assert.equal(loaded.state.activeCharacter.ap,beforeAp);
  const valid=await service.dispatch(campaignId,"advanceAttribute",{attribute:"Might",featureChoice:"might_3_powerful_leverage"},loaded.revision);
  assert.equal(valid.allowed,true,valid.message);
  const after=await service.load(campaignId);
  assert.equal(after.state.activeCharacter.attributes.Might,3);
  assert.equal(after.state.activeCharacter.attributeFeatures.Might[3],"Powerful Leverage");
  const event=after.state.domainEvents.find(row=>row.type==="AttributeAdvanced");
  assert.equal(event.data.featureId,"might_3_powerful_leverage");
});


test("Magic: None blocks Ritual Authority purchase and direct/canonical ritual ability dispatch",()=>{
  const campaignId=id();
  const specification=createCampaignSpecification({rawConcept:"A grounded historical mystery with no supernatural elements",magicLevel:"none",playerReviewed:true});
  const campaign=createCampaignState({campaignId,campaignName:"No magic ritual gate",characterName:"Aster",archetype:"scout",seed:321,campaignSpecification:specification});
  campaign.activeCharacter.ownedAbilities=["ritualAuthority"];
  campaign.abilityState.ownedAbilities=["ritualAuthority"];
  const payload={ritual:{id:"forbidden-ritual",singleCasterEligible:true,stages:["research"],qualifyingInterruptionTags:["interrupted"],stageLossByTag:{interrupted:[]}}};
  const canonical=dispatchRpgCommand(campaign,{campaignId,type:"beginSoloRitual",payload});
  assert.equal(canonical.allowed,false);
  assert.equal(canonical.code,"magic-prohibited-by-setting");
  const direct=dispatchCampaignAbilityCommand(campaign,{type:"beginSoloRitual",payload});
  assert.equal(direct.allowed,false);
  assert.equal(direct.code,"magic-prohibited-by-setting");
  const purchase=dispatchRpgCommand(campaign,{campaignId,type:"commitAbilityPurchase",payload:{abilityId:"ritualAuthority"}});
  assert.equal(purchase.allowed,false);
  assert.equal(purchase.code,"magic-prohibited-by-setting");
  assert.deepEqual(campaign.abilityState.ritualInstances??{},{});
});
