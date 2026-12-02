import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { resolvePoolCheck, normalizeSeed } from "../src/dice.mjs";
import { createInitiative, makeCombatant, normalizeNpcCombatProfile } from "../src/combat-injury.mjs";
import { normalizeSpellDefinition, validateSpellDefinition, strainCapacityForResolve, overextendedThreshold } from "../src/magic.mjs";
import { createInjuryRecord } from "../src/combat-injury.mjs";

let dir;
let serial=0;
test.beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"wandering-oath-magic-"));});
test.afterEach(async()=>{await rm(dir,{recursive:true,force:true});});

function buildService(){return new RpgCommandService(new JsonFileCampaignStore(dir),{initialStateFactory:()=>{throw new Error("Unexpected campaign seed request.");}});}
async function newMagicCampaign(options={}) {
  const campaignId="magic-test-"+(++serial);
  const state=createCampaignState({campaignId,campaignName:"Magic Integration",characterName:"Aster",archetype:options.archetype??"scout",seed:options.seed??12345});
  state.activeCharacter.attributes.Intellect=options.intellect??5;
  state.activeCharacter.attributes.Resolve=options.resolve??2;
  state.activeCharacter.skills.Spellcasting=options.spellcasting??6;
  state.activeCharacter.strain=options.strain??0;
  state.activeCharacter.strainCapacity=3+state.activeCharacter.attributes.Resolve;
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  await service.dispatch(campaignId,"startSession");
  for(const spellId of options.learn??[]) {
    const result=await service.dispatch(campaignId,"learnSpell",{spellId,acquisition:"Learned during a recorded magical study."});
    assert.equal(result.allowed,true,result.message);
  }
  return {campaignId,service,pcId:state.activeCharacter.id};
}
async function load(service,id){return (await service.load(id)).state;}
function successSeed(attributeRank=5,skillRank=6,target=1) {
  for(let seed=1;seed<200000;seed++) {
    const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:target,rngState:seed});
    if(result.possible&&result.successes>=target)return seed;
  }
  throw new Error("Could not find deterministic successful seed.");
}
function failureSeed(attributeRank=1,skillRank=0,target=1) {
  for(let seed=1;seed<200000;seed++) {
    const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:target,rngState:seed});
    if(result.possible&&result.successes<target)return seed;
  }
  throw new Error("Could not find deterministic failed seed.");
}
function seedForNpcCounter() {
  const pcAttributes={Might:2,Agility:3,Endurance:2,Intellect:5,Awareness:3,Presence:1,Resolve:2};
  const pcSkills={Spellcasting:6,Defense:0};
  const profile=normalizeNpcCombatProfile({rangeFromPc:"Near",passiveGuard:0,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{"Spellcasting":6,Defense:0}});
  const participants=[
    makeCombatant({id:"pc",name:"Aster",kind:"pc",attributes:pcAttributes,skills:pcSkills,passiveGuard:1}),
    makeCombatant({id:"npc",name:"Ash Adept",kind:"npc",attributes:profile.attributes,skills:profile.skills,passiveGuard:profile.passiveGuard,rangeFromPc:profile.rangeFromPc}),
  ];
  for(let seed=1;seed<200000;seed++) {
    const initiative=createInitiative(participants,normalizeSeed(seed));
    const cast=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:2,rngState:initiative.rngState});
    if(cast.successes<2)continue;
    const counter=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:cast.successes,rngState:cast.rngState});
    if(counter.successes>=cast.successes)return seed;
  }
  throw new Error("Could not find deterministic seed for NPC spell and PC counter success.");
}

test("spell construction validates effect, duration, ranges and explicit Grade IV–V authority",()=>{
  const incomplete={id:"world_breaker",name:"World Breaker",grade:4,actionTime:"main",rangeBands:["Far"],targetRule:"enemy",effect:{type:"damage",impact:3,damageType:"magical"},duration:{type:"instant"},strainCost:4,components:["verbal"],concentration:false,counterable:true,surgeOptions:[]};
  const invalid=validateSpellDefinition(incomplete);
  assert.equal(invalid.valid,false);
  assert.match(invalid.errors.join(" "),/permission/i);
  const valid=normalizeSpellDefinition({...incomplete,permission:{kind:"setting-rule",details:"The campaign has revealed the once-per-era celestial alignment."}});
  assert.equal(valid.grade,4);
  assert.equal(valid.requiredSuccesses,4);
  assert.equal(valid.permission.kind,"setting-rule");
});

test("Resolve determines Strain Capacity and Overextended threshold",()=>{
  assert.equal(strainCapacityForResolve(1),4);
  assert.equal(strainCapacityForResolve(5),8);
  assert.equal(overextendedThreshold(1),2);
  assert.equal(overextendedThreshold(5),6);
});

test("spell learning persists and missing components are rejected before RNG or Strain",async()=>{
  const {campaignId,service,pcId}=await newMagicCampaign();
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A village warden taught the old protection phrase."});
  assert.equal(learned.allowed,true);
  const duplicate=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"Another lesson."});
  assert.equal(duplicate.code,"spell-already-known");
  const before=await load(service,campaignId),rng=before.rng.state;
  const rejected=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal"],stakes:"The ward may fail before the enemy reaches me."});
  assert.equal(rejected.code,"spell-components-missing");
  const after=await load(service,campaignId);
  assert.equal(after.activeCharacter.strain,0);
  assert.equal(after.rng.state,rng);
  assert.deepEqual(after.activeCharacter.knownSpells,["aegis_ward"]);
});

test("successful ward casting applies a persistent Guard effect and concentration record",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,learn:["aegis_ward"]});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward must hold against the next blow."});
  assert.equal(begun.allowed,true,begun.message);
  assert.equal(begun.code,"spell-cast-pending");
  assert.equal(begun.strain,1);
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.equal(resolved.allowed,true,resolved.message);
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.magicEffects.length,1);
  assert.equal(saved.activeCharacter.magicEffects[0].guardBonus,1);
  assert.equal(saved.activeCharacter.sustainedSpell.spellId,"aegis_ward");
  assert.equal(saved.magicState.pendingCast,null);
});

test("failed spell attempts spend Strain but produce no effect",async()=>{
  const seed=failureSeed(1,0,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,intellect:1,spellcasting:0,learn:["aegis_ward"]});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"Failure leaves me exposed without a ward."});
  assert.equal(begun.allowed,true);
  assert.equal(begun.roll.outcome,"failure");
  const failed=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.equal(failed.code,"spell-cast-failed");
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.activeCharacter.magicEffects.length,0);
  assert.equal(saved.magicState.pendingCast,null);
});

test("Overextended casters without Skill Dice must recover before casting",async()=>{
  const {campaignId,service,pcId}=await newMagicCampaign({spellcasting:0,intellect:2,strain:4,learn:["aegis_ward"]});
  const before=await load(service,campaignId),rng=before.rng.state;
  const result=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The effort may exhaust me."});
  assert.equal(result.code,"overextended-without-skill-die");
  const after=await load(service,campaignId);
  assert.equal(after.activeCharacter.strain,4);
  assert.equal(after.rng.state,rng);
});

test("a cast may reach Strain Capacity but Overloaded casters cannot begin another",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,strain:4,learn:["aegis_ward"]});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"Reaching full Strain may leave me unable to cast again."});
  assert.equal(begun.allowed,true,begun.message);
  assert.equal(begun.strain,5);
  await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  const blocked=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"I try to cast again while overloaded."});
  assert.equal(blocked.code,"caster-overloaded");
});

test("quiet-hour recovery reduces Strain and a safe eight-hour rest clears it",async()=>{
  const {campaignId,service}=await newMagicCampaign({strain:5});
  const hour=await service.dispatch(campaignId,"recoverStrain",{hours:1,quiet:true,uninterrupted:true});
  assert.equal(hour.allowed,true);
  assert.equal(hour.strain,4);
  assert.equal(hour.worldTime.elapsedHours,1);
  const longRest=await service.dispatch(campaignId,"recoverStrain",{hours:8,quiet:true,uninterrupted:true,safeLongRest:true});
  assert.equal(longRest.allowed,true);
  assert.equal(longRest.strain,0);
  const saved=await load(service,campaignId);
  assert.equal(saved.worldTime.elapsedHours,9);
  assert.equal(saved.activeCharacter.strain,0);
});

test("impossible spell difficulty is rejected without Strain, action or RNG expenditure",async()=>{
  const {campaignId,service,pcId}=await newMagicCampaign({intellect:1,spellcasting:0});
  const definition={id:"impossible_flare",name:"Impossible Flare",grade:3,requiredSuccesses:6,actionTime:"main",rangeBands:["Engaged"],targetRule:"self",effect:{type:"utility",description:"A test effect."},duration:{type:"instant"},strainCost:3,components:["verbal"],concentration:false};
  assert.equal((await service.dispatch(campaignId,"defineSpell",{spell:definition})).allowed,true);
  assert.equal((await service.dispatch(campaignId,"learnSpell",{spellId:"impossible_flare",acquisition:"Created for an engine boundary test."})).allowed,true);
  const before=await load(service,campaignId),rng=before.rng.state;
  const rejected=await service.dispatch(campaignId,"beginSpellCast",{spellId:"impossible_flare",targetId:pcId,availableComponents:["verbal"],stakes:"The spell is beyond my ability."});
  assert.equal(rejected.code,"spell-mathematically-impossible");
  const after=await load(service,campaignId);
  assert.equal(after.activeCharacter.strain,0);
  assert.equal(after.rng.state,rng);
});

test("NPC spellcasting and PC counter-magic use the encounter Reaction and preserve the one-PC roster",async()=>{
  const seed=seedForNpcCounter();
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"spellbreak",acquisition:"The PC learned the counterweave from a warding manual."});
  assert.equal(learned.allowed,true);
  const npcAdded=await service.dispatch(campaignId,"addNpc",{name:"Ash Adept",willing:false,capable:true,knownSpells:["ember_bolt"],combat:{rangeFromPc:"Near",passiveGuard:0,armorProtection:0,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{"Spellcasting":6,Defense:0}}});
  assert.equal(npcAdded.allowed,true);
  const npcId=npcAdded.npc.id;
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  while(state.encounter.activeActorId!==npcId) {
    await service.dispatch(campaignId,"advanceCombatTurn",{});
    state=await load(service,campaignId);
  }
  const cast=await service.dispatch(campaignId,"beginSpellCast",{casterId:npcId,spellId:"ember_bolt",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The bolt threatens the sole player character."});
  assert.equal(cast.allowed,true,cast.message);
  assert.equal(cast.roll.outcome,"success");
  const counter=await service.dispatch(campaignId,"counterSpell",{countererId:pcId,spellId:"spellbreak",availableComponents:["verbal","somatic"]});
  assert.equal(counter.code,"spell-countered",counter.message);
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.pendingCast,null);
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.encounter.participants.find(row=>row.id===pcId).actions.reactionAvailable,false);
  assert.equal(saved.party.length,0);
  assert.equal(saved.npcRoster.length,1);
});

test("NPC magical attacks resolve as magical Harm without using physical armor",async()=>{
  const seed=seedForNpcCounter();
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  const npcAdded=await service.dispatch(campaignId,"addNpc",{name:"Ash Adept",willing:false,capable:true,knownSpells:["ember_bolt"],combat:{rangeFromPc:"Near",passiveGuard:0,armorProtection:2,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{"Spellcasting":6,Defense:0}}});
  const npcId=npcAdded.npc.id;
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  while(state.encounter.activeActorId!==npcId) {
    await service.dispatch(campaignId,"advanceCombatTurn",{});
    state=await load(service,campaignId);
  }
  const cast=await service.dispatch(campaignId,"beginSpellCast",{casterId:npcId,spellId:"ember_bolt",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"A magical hit may injure the PC."});
  assert.equal(cast.allowed,true,cast.message);
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:cast.castId});
  assert.equal(resolved.code,"spell-cast-resolved");
  assert.equal(resolved.effect.type,"damage");
  assert.equal(resolved.effect.armorProtectionIgnored,true);
  assert.ok(resolved.effect.harm>=1);
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.injuries.length,1);
  assert.equal(saved.encounter.combatLog[0].type,"spell");
  assert.equal(saved.party.length,0);
});

test("sustained spell interruption can break concentration without refunding Strain",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const first=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:1,rngState:seed});
    if(first.successes<1)continue;
    const interruption=resolvePoolCheck({attributeRank:2,skillRank:0,targetSuccesses:2,rngState:first.rngState});
    if(interruption.successes<2){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:2,learn:["aegis_ward"]});
  const begin=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward must persist through a dangerous distraction."});
  assert.equal(begin.allowed,true);
  await service.dispatch(campaignId,"resolveSpellCast",{castId:begin.castId});
  const interrupted=await service.dispatch(campaignId,"interruptSustainedSpell",{casterId:pcId,severity:"serious",cause:"A violent impact breaks the caster's focus."});
  assert.equal(interrupted.code,"sustained-spell-ended");
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.activeCharacter.sustainedSpell,null);
  assert.equal(saved.activeCharacter.magicEffects.length,0);
});

test("pending cast interruption preserves Strain after Resolve fails",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const first=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:1,rngState:seed});
    if(first.successes<1)continue;
    const interruption=resolvePoolCheck({attributeRank:1,skillRank:0,targetSuccesses:1,rngState:first.rngState});
    if(interruption.successes<1){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:1,learn:["aegis_ward"]});
  const begin=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The casting may be interrupted before completion."});
  assert.equal(begin.allowed,true);
  const interrupted=await service.dispatch(campaignId,"interruptSpellCast",{severity:"minor",cause:"A sudden blow interrupts the phrase."});
  assert.equal(interrupted.code,"spell-cast-interrupted");
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.pendingCast,null);
  assert.equal(saved.activeCharacter.strain,1);
});

test("partial spell outcomes apply only their explicitly recorded reduced effect",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const roll=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:2,partialAllowed:true,rngState:seed});
    if(roll.outcome==="partial"){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,learn:[]});
  const pc=(await load(service,campaignId)).activeCharacter;
  const injury=createInjuryRecord({id:"partial-heal-injury",harm:2,bodyArea:"arm",cause:"Training accident",day:1});
  const current=await load(service,campaignId);
  current.activeCharacter.injuries.push(injury);
  // Seed the test injury through an authoritative test campaign creation update.
  const store=service.store;
  await store.executeCommand({campaignId,commandId:"seed-test-injury",type:"testOnlySeed",payload:{}},async()=>current,()=>({allowed:true,code:"seeded"}));
  const spell={id:"measured_mending",name:"Measured Mending",grade:2,actionTime:"main",rangeBands:["Engaged"],targetRule:"injury",effect:{type:"healing",mode:"recovery",recoveryPoints:2,description:"Restore two recovery points."},partialEffect:{type:"healing",mode:"recovery",recoveryPoints:1},duration:{type:"instant"},strainCost:2,components:["verbal"],concentration:false,counterable:true,surgeOptions:[]};
  assert.equal((await service.dispatch(campaignId,"defineSpell",{spell})).allowed,true);
  assert.equal((await service.dispatch(campaignId,"learnSpell",{spellId:"measured_mending",acquisition:"A careful healer explained the measured incantation."})).allowed,true);
  const begin=await service.dispatch(campaignId,"beginSpellCast",{spellId:"measured_mending",targetId:pcId,injuryId:injury.id,availableComponents:["verbal"],stakes:"A weak casting may only partially mend the injury."});
  assert.equal(begin.allowed,true);
  assert.equal(begin.roll.outcome,"partial");
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begin.castId});
  assert.equal(resolved.code,"spell-cast-partial");
  assert.equal(resolved.effect.partial,true);
  assert.equal(resolved.effect.recoveryPoints,1);
  assert.equal((await load(service,campaignId)).activeCharacter.injuries[0].treatment.recoveryPoints,1);
});

test("PC magical wards enter the combat snapshot and add to Active Defense",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,learn:["aegis_ward"]});
  const ward=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward may protect me when the guard attacks."});
  assert.equal(ward.allowed,true);
  assert.equal((await service.dispatch(campaignId,"resolveSpellCast",{castId:ward.castId})).allowed,true);
  await service.dispatch(campaignId,"addNpc",{name:"Watchman",capable:true,combat:{rangeFromPc:"Engaged",passiveGuard:1,armorProtection:1}});
  await service.dispatch(campaignId,"startEncounter",{});
  const state=await load(service,campaignId);
  const pcActor=state.encounter.participants.find(row=>row.id===pcId);
  assert.equal(pcActor.magicalGuardBonus,1);
  assert.equal(pcActor.magicEffects.length,1);
});

test("a pending cast cannot be bypassed by Strain recovery or encounter turn advancement",async()=>{
  const {campaignId,service,pcId}=await newMagicCampaign({learn:["aegis_ward"]});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The pending casting may be disrupted."});
  assert.equal(begun.allowed,true);
  const recover=await service.dispatch(campaignId,"recoverStrain",{hours:1,quiet:true,uninterrupted:true});
  assert.equal(recover.code,"pending-spell-must-resolve");
  const advance=await service.dispatch(campaignId,"advanceCombatTurn",{});
  assert.equal(advance.code,"pending-spell-must-resolve");
});

test("a staged solo ritual completes its ordered checks, spends its time and resolves its ward",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const research=resolvePoolCheck({attributeRank:5,skillRank:0,targetSuccesses:1,rngState:seed});
    if(research.successes<1)continue;
    const invocation=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:1,rngState:research.rngState});
    if(invocation.successes>=1){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  const ritualSpell={id:"sanctuary_rite",name:"Sanctuary Rite",grade:1,actionTime:"ritual",rangeBands:["Engaged"],targetRule:"self",effect:{type:"ward",guardBonus:1,description:"Establish a protective sanctuary."},duration:{type:"scene"},strainCost:1,components:["verbal","material"],concentration:false,counterable:true,surgeOptions:[],ritualPlan:{singleCasterEligible:true,stages:["research","preparation","invocation","resolution"],durationHours:4,stageHours:{research:1,preparation:1,invocation:1,resolution:1},materialCosts:1,qualifyingInterruptionTags:["disturbance"],stageLossByTag:{disturbance:["research"]},failureConsequences:"The pattern collapses and the site must be prepared again."}};
  const defined=await service.dispatch(campaignId,"defineSpell",{spell:ritualSpell});
  assert.equal(defined.allowed,true,defined.message);
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"sanctuary_rite",acquisition:"The character copied the four-stage sanctuary rite from a sealed folio."});
  assert.equal(learned.allowed,true);
  const begun=await service.dispatch(campaignId,"beginSpellRitual",{spellId:"sanctuary_rite",targetId:pcId,availableComponents:["verbal","material"],stakes:"The ritual may fail before the sanctuary forms."});
  assert.equal(begun.allowed,true,begun.message);
  assert.equal(begun.strain,1);
  const research=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  assert.equal(research.code,"spell-ritual-stage-completed");
  assert.equal((await service.dispatch(campaignId,"protectSpellRitualCheckpoint",{ritualId:begun.ritualId,stageId:"research"})).allowed,true);
  assert.equal((await service.dispatch(campaignId,"beginNextSpellRitualStage",{ritualId:begun.ritualId})).code,"spell-ritual-next-stage");
  const preparation=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId,sitePrepared:true,materialsProvided:true});
  assert.equal(preparation.code,"spell-ritual-stage-completed");
  await service.dispatch(campaignId,"beginNextSpellRitualStage",{ritualId:begun.ritualId});
  const invocation=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  assert.equal(invocation.code,"spell-ritual-stage-completed");
  await service.dispatch(campaignId,"beginNextSpellRitualStage",{ritualId:begun.ritualId});
  const resolution=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  assert.equal(resolution.code,"spell-ritual-resolved");
  const saved=await load(service,campaignId);
  assert.equal(saved.worldTime.elapsedHours,4);
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.activeCharacter.magicEffects[0].durationType,"scene");
  assert.equal(saved.magicState.pendingRitualId,null);
  assert.equal(saved.party.length,0);
});

test("a failed research stage ends a solo ritual without refunding Strain or spent time",async()=>{
  const seed=failureSeed(5,0,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  const ritualSpell={id:"failed_rite",name:"Unsteady Rite",grade:1,actionTime:"ritual",rangeBands:["Engaged"],targetRule:"self",effect:{type:"utility",description:"Create a harmless mote of light."},duration:{type:"instant"},strainCost:1,components:["verbal"],concentration:false,counterable:true,surgeOptions:[],ritualPlan:{singleCasterEligible:true,stages:["research","preparation","invocation","resolution"],durationHours:4,stageHours:{research:1,preparation:1,invocation:1,resolution:1},materialCosts:0,qualifyingInterruptionTags:["disturbance"],stageLossByTag:{disturbance:["research"]},failureConsequences:"The working's pattern disperses."}};
  assert.equal((await service.dispatch(campaignId,"defineSpell",{spell:ritualSpell})).allowed,true);
  assert.equal((await service.dispatch(campaignId,"learnSpell",{spellId:"failed_rite",acquisition:"A damaged page supplied the formula."})).allowed,true);
  const begun=await service.dispatch(campaignId,"beginSpellRitual",{spellId:"failed_rite",targetId:pcId,availableComponents:["verbal"],stakes:"The working may collapse."});
  const result=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  assert.equal(result.code,"spell-ritual-failed");
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.worldTime.elapsedHours,1);
  assert.equal(saved.magicState.pendingRitualId,null);
});
