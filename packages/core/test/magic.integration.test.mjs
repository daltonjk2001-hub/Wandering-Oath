import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { createCampaignSpecification } from "../src/campaign-specification.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { resolvePoolCheck, normalizeSeed } from "../src/dice.mjs";
import { createInitiative, makeCombatant, normalizeNpcCombatProfile } from "../src/combat-injury.mjs";
import { normalizeSpellDefinition, validateSpellDefinition, strainCapacityForResolve, overextendedThreshold, MAGIC_TRADITIONS, MAGIC_SETTING_PROFILES, DEFAULT_MAGIC_SETTING_PROFILE, spellLearningCostAP, magicTraditionPurchaseCost, checkMagicSettingAccess, evaluateMagicRisk, magicTraditionByName, CORE_SPELL_LIBRARY, SPELLCASTING_RANK_BY_GRADE, MAGIC_UTILITY_SKILLS } from "../src/magic.mjs";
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
  if(options.defense!=null)state.activeCharacter.skills.Defense=options.defense;
  state.activeCharacter.ap=options.ap??100;
  state.activeCharacter.knownSpells=[...(options.learn??[])];
  state.activeCharacter.strain=options.strain??0;
  state.activeCharacter.strainCapacity=3+state.activeCharacter.attributes.Resolve;
  if(options.injuries)state.activeCharacter.injuries=structuredClone(options.injuries);
  const service=buildService();
  const rawDispatch=service.dispatch.bind(service);
  service.dispatch=async(id,type,payload={})=>{
    if(type==="learnSpell"&&!options.strictMagic){
      const current=(await service.load(id)).state;
      const spell=current.magicState.spellLibrary.find(row=>row.id===payload.spellId);
      const tradition=spell?magicTraditionByName(spell.tradition):null;
      if(tradition&&!current.activeCharacter.magicTraditions?.includes(tradition.id)){
        const opened=await rawDispatch(id,"unlockMagicTradition",{traditionId:tradition.id});
        if(!opened.allowed)return opened;
      }
      payload={...payload,sourceType:payload.sourceType??"mentor",sourceQuality:payload.sourceQuality??"rare"};
    }
    return rawDispatch(id,type,payload);
  };
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  await service.dispatch(campaignId,"startSession");
  return {campaignId,service,pcId:state.activeCharacter.id};
}

async function newCanonicalBuildCampaign(archetype,options={}) {
  const campaignId="stage28-"+archetype+"-"+(++serial);
  const state=createCampaignState({campaignId,campaignName:"Stage 28 Build Trial",characterName:"Trial Character",archetype,seed:options.seed??12345});
  state.activeCharacter.ap=100;
  if(options.injury)state.activeCharacter.injuries.push(structuredClone(options.injury));
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  await service.dispatch(campaignId,"startSession");
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  const current=state.activeCharacter.skills.Spellcasting;
  const required=options.requiredRank??1;
  for(let next=current+1;next<=required;next++) {
    const advanced=await service.dispatch(campaignId,"advanceSkill",{skill:"Spellcasting",techniqueChoice:next===4?"Controlled Shaping":next===6?"Sustained Working":undefined});
    assert.equal(advanced.code,"skill-advanced",advanced.message);
  }
  return {campaignId,service,pcId:state.activeCharacter.id,initialSpellcasting:current};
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
  const {campaignId,service,pcId}=await newMagicCampaign({intellect:1,spellcasting:1});
  const definition={id:"impossible_flare",name:"Impossible Flare",grade:1,requiredSuccesses:5,actionTime:"main",rangeBands:["Engaged"],targetRule:"self",effect:{type:"utility",description:"A test effect."},duration:{type:"instant"},strainCost:3,components:["verbal"],concentration:false,counterable:true,surgeOptions:[]};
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
  const injury=createInjuryRecord({id:"partial-heal-injury",harm:2,bodyArea:"arm",cause:"Training accident",day:1});
  const {campaignId,service,pcId}=await newMagicCampaign({seed,learn:[],injuries:[injury]});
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

test("Resolve advancement recalculates persistent Strain Capacity without changing current Strain",async()=>{
  const {campaignId,service}=await newMagicCampaign({resolve:2,strain:3,ap:6});
  const before=await load(service,campaignId);
  assert.equal(before.activeCharacter.strainCapacity,5);
  const advanced=await service.dispatch(campaignId,"advanceAttribute",{attribute:"Resolve",featureChoice:"resolve_3_steady_mind"});
  assert.equal(advanced.allowed,true,advanced.message);
  const after=await load(service,campaignId);
  assert.equal(after.activeCharacter.attributes.Resolve,3);
  assert.equal(after.activeCharacter.strainCapacity,6);
  assert.equal(after.activeCharacter.strain,3);
});

test("Active magical Defense applies Serious injury downgrade and a magical ward bonus",async()=>{
  const injury=createInjuryRecord({id:"defense-arm-injury",harm:2,bodyArea:"arm",cause:"A cracked shield",affectedSkills:["Defense"],day:1});
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:2,defense:3,injuries:[injury]});
  await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"The PC learned a simple personal ward."});
  const ward=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward may blunt an incoming spell."});
  assert.equal(ward.allowed,true);
  const wardResolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:ward.castId});
  assert.equal(wardResolved.code,"spell-cast-resolved");
  const npc=await service.dispatch(campaignId,"addNpc",{name:"Ash Adept",capable:true,knownSpells:["ember_bolt"],combat:{rangeFromPc:"Near",passiveGuard:0,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{Spellcasting:6,Defense:0}}});
  const npcId=npc.npc.id;
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  while(state.encounter.activeActorId!==npcId) {
    await service.dispatch(campaignId,"advanceCombatTurn",{});
    state=await load(service,campaignId);
  }
  const cast=await service.dispatch(campaignId,"beginSpellCast",{casterId:npcId,spellId:"ember_bolt",targetId:pcId,defenseMode:"active",availableComponents:["verbal","somatic"],stakes:"The incoming bolt may injure the PC."});
  assert.equal(cast.allowed,true,cast.message);
  const pendingDefense=(await load(service,campaignId)).magicState.pendingCast;
  assert.equal(pendingDefense.defenseValue>=1,true,"The ward contributes to the active magical defense total.");
  assert.equal(pendingDefense.defenseRoll.rolls.some(row=>row.sides===4),true,"Serious Defense injury downgrades the weakest d6 to d4");
  const saved=await load(service,campaignId);
  assert.equal(saved.encounter.participants.find(row=>row.id===pcId).actions.reactionAvailable,false);
});

test("Over-severe Resolve interruption auto-fails without rolling an impossible pool",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:1,learn:["aegis_ward"]});
  const cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The working is vulnerable to a severe interruption."});
  assert.equal(cast.allowed,true);
  const afterCast=await load(service,campaignId),rng=afterCast.rng.state;
  const interrupted=await service.dispatch(campaignId,"interruptSpellCast",{severity:"severe",cause:"A sudden collapse throws the caster across the floor."});
  assert.equal(interrupted.code,"spell-cast-interrupted");
  const saved=await load(service,campaignId);
  assert.equal(saved.rng.state,rng,"The impossible Resolve resistance does not consume RNG.");
  assert.equal(saved.magicState.pendingCast,null);
  assert.equal(saved.activeCharacter.strain,1);
});

test("Round-duration wards expire after their rounds and cannot persist past encounter closure",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,learn:["aegis_ward"]});
  const cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward should persist for two combat rounds."});
  await service.dispatch(campaignId,"resolveSpellCast",{castId:cast.castId});
  await service.dispatch(campaignId,"addNpc",{name:"Sentry",capable:true,combat:{rangeFromPc:"Engaged"}});
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  await service.dispatch(campaignId,"advanceCombatTurn",{});
  await service.dispatch(campaignId,"advanceCombatTurn",{});
  state=await load(service,campaignId);
  assert.equal(state.activeCharacter.magicEffects[0].remainingRounds,1);
  await service.dispatch(campaignId,"endEncounter",{});
  state=await load(service,campaignId);
  assert.equal(state.activeCharacter.magicEffects.length,0);
  assert.equal(state.activeCharacter.sustainedSpell,null);
});

test("A non-qualifying ritual interruption does not close an open checkpoint window",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const research=resolvePoolCheck({attributeRank:5,skillRank:0,targetSuccesses:1,rngState:seed});
    if(research.successes<1)continue;
    const interruption=resolvePoolCheck({attributeRank:1,skillRank:0,targetSuccesses:1,rngState:research.rngState});
    if(interruption.successes===0){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:1});
  const spell={id:"quiet_rite",name:"Quiet Rite",grade:1,actionTime:"ritual",rangeBands:["Engaged"],targetRule:"self",effect:{type:"ward",guardBonus:1},duration:{type:"scene"},strainCost:1,components:["verbal"],concentration:false,counterable:true,surgeOptions:[],ritualPlan:{singleCasterEligible:true,stages:["research","preparation","invocation","resolution"],durationHours:4,stageHours:{research:1,preparation:1,invocation:1,resolution:1},materialCosts:0,qualifyingInterruptionTags:["disturbance"],stageLossByTag:{disturbance:["research"]},failureConsequences:"The pattern disperses."}};
  await service.dispatch(campaignId,"defineSpell",{spell});
  await service.dispatch(campaignId,"learnSpell",{spellId:"quiet_rite",acquisition:"A quiet rite learned in a library."});
  const begun=await service.dispatch(campaignId,"beginSpellRitual",{spellId:"quiet_rite",targetId:pcId,availableComponents:["verbal"],stakes:"The rite may be interrupted."});
  assert.equal(begun.allowed,true);
  await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  const before=await load(service,campaignId);
  const interrupted=await service.dispatch(campaignId,"interruptSpellRitual",{ritualId:begun.ritualId,severity:"minor",tag:"noise",cause:"A distant shout breaks concentration."});
  assert.equal(interrupted.code,"spell-ritual-nonqualifying-interruption");
  const after=await load(service,campaignId);
  assert.equal(after.abilityState.ritualInstances[begun.ritualId].checkpointWindowOpen,true);
  assert.deepEqual(after.abilityState.ritualInstances[begun.ritualId].stageProgress,before.abilityState.ritualInstances[begun.ritualId].stageProgress);
});

test("A qualifying ritual interruption can force a completed stage to be repeated at additional time cost",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const a=resolvePoolCheck({attributeRank:5,skillRank:0,targetSuccesses:1,rngState:seed});
    const b=resolvePoolCheck({attributeRank:5,skillRank:0,targetSuccesses:1,rngState:a.rngState});
    if(a.successes>=1&&b.successes>=1){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,resolve:1});
  const spell={id:"disturbed_rite",name:"Disturbed Rite",grade:1,actionTime:"ritual",rangeBands:["Engaged"],targetRule:"self",effect:{type:"ward",guardBonus:1},duration:{type:"scene"},strainCost:1,components:["verbal"],concentration:false,counterable:true,surgeOptions:[],ritualPlan:{singleCasterEligible:true,stages:["research","preparation","invocation","resolution"],durationHours:4,stageHours:{research:1,preparation:1,invocation:1,resolution:1},materialCosts:0,qualifyingInterruptionTags:["disturbance"],stageLossByTag:{disturbance:["research"]},failureConsequences:"The research pattern is lost."}};
  await service.dispatch(campaignId,"defineSpell",{spell});
  await service.dispatch(campaignId,"learnSpell",{spellId:"disturbed_rite",acquisition:"The rite is reconstructed from an old manuscript."});
  const begun=await service.dispatch(campaignId,"beginSpellRitual",{spellId:"disturbed_rite",targetId:pcId,availableComponents:["verbal"],stakes:"The working may be disrupted."});
  await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  const disrupted=await service.dispatch(campaignId,"interruptSpellRitual",{ritualId:begun.ritualId,severity:"severe",tag:"disturbance",cause:"A severe tremor disrupts the research pattern."});
  assert.equal(disrupted.code,"spell-ritual-interrupted");
  const afterInterrupt=await load(service,campaignId);
  assert.equal(afterInterrupt.abilityState.ritualInstances[begun.ritualId].currentStageIndex,0);
  const repeated=await service.dispatch(campaignId,"completeSpellRitualStage",{ritualId:begun.ritualId});
  assert.equal(repeated.code,"spell-ritual-stage-completed");
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.ritualRecords[begun.ritualId].progressHours,2);
  assert.equal(saved.worldTime.elapsedHours,2);
});

test("NPC counter-magic can spend its Reaction to cancel the PC's pending hostile spell",async()=>{
  const seed=seedForNpcCounter();
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  await service.dispatch(campaignId,"learnSpell",{spellId:"ember_bolt",acquisition:"The PC studied the basic ember pattern."});
  const npc=await service.dispatch(campaignId,"addNpc",{name:"Ash Adept",willing:false,capable:true,knownSpells:["spellbreak"],combat:{rangeFromPc:"Near",passiveGuard:0,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{Spellcasting:6,Defense:0}}});
  const npcId=npc.npc.id;
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  while(state.encounter.activeActorId!==pcId) {
    await service.dispatch(campaignId,"advanceCombatTurn",{});
    state=await load(service,campaignId);
  }
  const cast=await service.dispatch(campaignId,"beginSpellCast",{casterId:pcId,spellId:"ember_bolt",targetId:npcId,availableComponents:["verbal","somatic"],stakes:"The bolt may strike the adept before they can react."});
  assert.equal(cast.allowed,true,cast.message);
  assert.equal(cast.roll.outcome,"success");
  const counter=await service.dispatch(campaignId,"counterSpell",{countererId:npcId,spellId:"spellbreak",availableComponents:["verbal","somatic"]});
  assert.equal(counter.code,"spell-countered",counter.message);
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.pendingCast,null);
  assert.equal(saved.npcRoster[0].strain,1);
  assert.equal(saved.encounter.participants.find(row=>row.id===npcId).actions.reactionAvailable,false);
  assert.equal(saved.party.length,0);
});

test("Spellbook, pending cast and Strain survive a new campaign service instance",async()=>{
  const {campaignId,service,pcId}=await newMagicCampaign({learn:["aegis_ward"]});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The pending ward must survive an app reload."});
  assert.equal(begun.allowed,true);
  const secondService=buildService();
  const reopened=await secondService.load(campaignId);
  assert.equal(reopened.state.magicState.pendingCast.id,begun.castId);
  assert.deepEqual(reopened.state.activeCharacter.knownSpells,["aegis_ward"]);
  assert.equal(reopened.state.activeCharacter.strain,1);
});

test("spell-defined strong and exceptional margin enhancements apply only above the declared target",async()=>{
  let seed=1,matched=false,expected=null;
  for(;seed<200000;seed++) {
    const result=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:1,rngState:seed});
    if(result.successes>=4){matched=true;expected=result;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed});
  const spell={
    id:"deep_aegis",name:"Deep Aegis",grade:1,actionTime:"main",
    rangeBands:["Engaged"],targetRule:"self",
    effect:{type:"ward",guardBonus:1,description:"A fixed-round ward strengthened by excess successes."},
    duration:{type:"rounds",rounds:1},strainCost:1,
    components:["verbal","somatic"],concentration:false,counterable:true,
    surgeOptions:[],
    marginEnhancements:{strong:"extendDuration",exceptional:"extendDuration"},
  };
  const defined=await service.dispatch(campaignId,"defineSpell",{spell});
  assert.equal(defined.allowed,true,defined.message);
  await service.dispatch(campaignId,"learnSpell",{spellId:"deep_aegis",acquisition:"The character learned a more disciplined form of Aegis."});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"deep_aegis",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward may be too brief to protect me."});
  assert.equal(begun.allowed,true,begun.message);
  assert.equal(begun.roll.successes,expected.successes);
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.equal(resolved.code,"spell-cast-resolved");
  assert.deepEqual(resolved.effect.marginEnhancementsUsed,["extendDuration","extendDuration"]);
  assert.equal(resolved.effect.remainingRounds,3);
});

test("margin enhancements cannot be invented for the wrong effect type",()=>{
  const invalid={
    id:"ward_damage_boost",name:"Invalid Ward",grade:1,actionTime:"main",
    rangeBands:["Engaged"],targetRule:"self",
    effect:{type:"ward",guardBonus:1},duration:{type:"rounds",rounds:1},
    strainCost:1,components:["verbal"],concentration:false,counterable:true,
    surgeOptions:[],marginEnhancements:{strong:"increaseImpact"},
  };
  const result=validateSpellDefinition(invalid);
  assert.equal(result.valid,false);
  assert.match(result.errors.join(" "),/magical damage/i);
});


test("Stage 27 publishes stable tradition, spell, and setting costs",()=>{
  assert.deepEqual([1,2,3,4,5].map(spellLearningCostAP),[1,2,4,7,10]);
  assert.equal(magicTraditionPurchaseCost(0),3);
  assert.equal(magicTraditionPurchaseCost(1),2);
  assert.equal(magicTraditionPurchaseCost(5),2);
  assert.equal(MAGIC_TRADITIONS.length,11);
  assert.deepEqual(DEFAULT_MAGIC_SETTING_PROFILE,{id:"veiled",name:"Veiled and scarce",visibility:"rumored",availability:"scarce",regulation:"open",risk:"volatile",gradeCeiling:3,description:"Magic is known mainly through rumor and rare sources; practice is not centrally licensed."});
  assert.deepEqual(MAGIC_SETTING_PROFILES.map(row=>row.id),["veiled","licensed","open","forbidden","restricted"]);
});

test("A tradition must be purchased before learning a spell and individual spell costs are paid once",async()=>{
  const {campaignId,service}=await newMagicCampaign({ap:10,strictMagic:true});
  const before=await load(service,campaignId);
  const blocked=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A keeper teaches the ward.",sourceType:"mentor",sourceQuality:"rare"});
  assert.equal(blocked.code,"magic-tradition-not-unlocked");
  assert.equal((await load(service,campaignId)).activeCharacter.ap,before.activeCharacter.ap);
  const unlock=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"warding"});
  assert.equal(unlock.code,"magic-tradition-unlocked");
  assert.equal(unlock.costAP,3);
  const repeat=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"warding"});
  assert.equal(repeat.code,"magic-tradition-already-known");
  const common=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A keeper teaches the ward.",sourceType:"mentor",sourceQuality:"common"});
  assert.equal(common.code,"magic-source-too-common");
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A keeper teaches the ward.",sourceType:"mentor",sourceQuality:"rare"});
  assert.equal(learned.code,"spell-learned");
  assert.equal(learned.costAP,1);
  assert.equal(learned.remainingAP,6);
  const saved=await load(service,campaignId);
  assert.deepEqual(saved.activeCharacter.magicTraditions,["warding"]);
  assert.equal(saved.activeCharacter.spellAcquisitions.aegis_ward.costAP,1);
  assert.equal(saved.activeCharacter.ap,6);
});

test("Spellcasting rank gates each Grade I–V catalogue purchase without spending AP on rejection",async()=>{
  const {campaignId,service}=await newMagicCampaign({ap:40,spellcasting:1,strictMagic:true});
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"warding"});
  const gradeOne=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A formal lesson.",sourceType:"mentor",sourceQuality:"common"});
  assert.equal(gradeOne.code,"spell-learned","Spellcasting Rank 1 can learn a Grade I spell.");
  const cases=[
    {grade:2,spellId:"hearthveil",requiredRank:2},
    {grade:3,spellId:"sanctuary_sigil",requiredRank:3},
    {grade:4,spellId:"citadel_rite",requiredRank:5},
    {grade:5,spellId:"unbroken_bastion",requiredRank:6},
  ];
  for(const row of cases) {
    const before=(await load(service,campaignId)).activeCharacter.ap;
    const rejected=await service.dispatch(campaignId,"learnSpell",{spellId:row.spellId,acquisition:"A formal lesson for Grade "+row.grade+".",sourceType:"mentor",sourceQuality:"common",authorityRecord:"The open campaign permits this high-grade source."});
    assert.equal(rejected.code,"spellcasting-rank-insufficient","Grade "+row.grade+" must be blocked below its prerequisite.");
    assert.equal(rejected.requiredRank,row.requiredRank);
    assert.equal(rejected.currentRank,1);
    assert.equal((await load(service,campaignId)).activeCharacter.ap,before,"A rejected Grade "+row.grade+" purchase spends no AP.");
  }
});

test("Setting-level visibility, source scarcity, licensing, and forbidden exceptions are enforced",async()=>{
  const {campaignId,service}=await newMagicCampaign({ap:30,strictMagic:true});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"warding"});
  assert.equal((await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"licensed"})).allowed,true);
  const noLicense=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A mentor taught the ward.",sourceType:"mentor",sourceQuality:"common"});
  assert.equal(noLicense.code,"magic-license-required");
  const licensed=await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A registered tutor teaches the ward.",sourceType:"mentor",sourceQuality:"common",authorizationConfirmed:true});
  assert.equal(licensed.code,"spell-learned");
  const authorizedCast=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:(await load(service,campaignId)).activeCharacter.id,availableComponents:["verbal","somatic"],stakes:"The licensed ward may fail to protect the caster."});
  assert.equal(authorizedCast.allowed,true,authorizedCast.message);
  assert.equal((await service.dispatch(campaignId,"resolveSpellCast",{castId:authorizedCast.castId})).allowed,true);
  assert.equal((await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"forbidden"})).allowed,true);
  const forbidden=await service.dispatch(campaignId,"learnSpell",{spellId:"mending_light",acquisition:"A forbidden relic revealed the restoration pattern.",sourceType:"artifact",sourceQuality:"unique"});
  assert.equal(forbidden.code,"magic-tradition-not-unlocked");
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"restoration"});
  const missingException=await service.dispatch(campaignId,"learnSpell",{spellId:"mending_light",acquisition:"A forbidden relic revealed the restoration pattern.",sourceType:"artifact",sourceQuality:"unique"});
  assert.equal(missingException.code,"forbidden-magic-exception-required");
  const authorizedException=await service.dispatch(campaignId,"learnSpell",{spellId:"mending_light",acquisition:"A forbidden relic revealed the restoration pattern.",sourceType:"artifact",sourceQuality:"unique",exceptionConfirmed:true,authorityRecord:"The relic awakened during the eclipse."});
  assert.equal(authorizedException.code,"spell-learned");
});

test("A campaign can change its magic profile only outside encounters and pending work",async()=>{
  const {campaignId,service}=await newMagicCampaign();
  const changed=await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  assert.equal(changed.code,"magic-setting-profile-changed");
  await service.dispatch(campaignId,"addNpc",{name:"Guard",capable:true,combat:{rangeFromPc:"Near"}});
  await service.dispatch(campaignId,"startEncounter",{});
  const blocked=await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"forbidden"});
  assert.equal(blocked.code,"magic-setting-change-blocked");
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.settingProfile.id,"open");
});

test("Legacy Stage 26 spellbooks migrate without retroactive AP costs or lost access",async()=>{
  const campaignId="legacy-magic-"+(++serial);
  const state=createCampaignState({campaignId,campaignName:"Legacy Magic",characterName:"Aster",archetype:"scholarMage",seed:71});
  state.activeCharacter.knownSpells=["aegis_ward"];
  state.activeCharacter.magicTraditions=undefined;
  state.activeCharacter.spellAcquisitions=undefined;
  state.magicState.settingProfile=undefined;
  state.magicState.riskLedger=undefined;
  const service=buildService();
  assert.equal((await service.createCampaign(state)).allowed,true);
  await service.dispatch(campaignId,"startSession");
  const before=(await load(service,campaignId)).activeCharacter.ap;
  const initialized=await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"veiled"});
  assert.equal(initialized.code,"magic-setting-profile-changed");
  const migrated=await load(service,campaignId);
  assert.ok(migrated.activeCharacter.magicTraditions.includes("warding"));
  assert.equal(migrated.activeCharacter.spellAcquisitions.aegis_ward.legacy,true);
  assert.equal(migrated.activeCharacter.spellAcquisitions.aegis_ward.costAP,0);
  assert.equal(migrated.activeCharacter.ap,before);
  assert.equal(migrated.magicState.settingProfile.id,"veiled");
  assert.deepEqual(migrated.magicState.riskLedger,[]);
});

test("Failed spellcasting creates a persistent setting-risk record without automatic injury",async()=>{
  const seed=failureSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:10});
  await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",acquisition:"A ward keeper teaches the pattern.",sourceType:"mentor",sourceQuality:"rare"});
  const begin=await service.dispatch(campaignId,"beginSpellCast",{spellId:"aegis_ward",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The ward may fail and leave me exposed."});
  assert.equal(begin.allowed,true);
  assert.equal(begin.roll.outcome,"failure");
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begin.castId});
  assert.equal(resolved.code,"spell-cast-failed");
  assert.equal(resolved.riskRecord.kind,"arcane-trace");
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.riskLedger.length,1);
  assert.equal(saved.magicState.riskLedger[0].status,"open");
  assert.equal(saved.magicState.riskLedger[0].scope,"scene");
  assert.equal(saved.activeCharacter.strain,1);
  assert.equal(saved.activeCharacter.injuries.length,0);
  const addressed=await service.dispatch(campaignId,"resolveMagicRisk",{riskId:saved.magicState.riskLedger[0].id,resolution:"The caster traced the residue to a false sigil and safely dispelled it."});
  assert.equal(addressed.code,"magic-risk-resolved");
  assert.equal((await load(service,campaignId)).magicState.riskLedger[0].status,"resolved");
});

test("Campaign risk escalation is predictable by profile and spell Grade",()=>{
  const spell={id:"test-grade-four",name:"Test Grade Four",grade:4};
  const volatile={risk:"volatile"};
  const hazardous={risk:"hazardous"};
  const catastrophic={risk:"catastrophic"};
  assert.equal(evaluateMagicRisk({...volatile},spell,"failed").level,"hazardous");
  assert.equal(evaluateMagicRisk({...hazardous},{...spell,grade:1},"failed").level,"hazardous");
  assert.equal(evaluateMagicRisk({...catastrophic},{...spell,grade:1},"failed").level,"catastrophic");
  assert.equal(evaluateMagicRisk({risk:"quiet"},spell,"failed"),null);
  assert.equal(evaluateMagicRisk({risk:"catastrophic"},spell,"failed").kind,"arcane-incident");
});

test("Tradition definitions reject effect types outside their declared scope",()=>{
  const invalid={id:"healing_bolt",name:"Healing Bolt",tradition:"Elemental",grade:1,actionTime:"main",rangeBands:["Engaged"],targetRule:"self",effect:{type:"healing",recoveryPoints:1},duration:{type:"instant"},strainCost:1,components:["verbal"],concentration:false,counterable:true,surgeOptions:[]};
  assert.equal(validateSpellDefinition(invalid).valid,false);
  assert.equal(magicTraditionByName("Restoration").effectTypes.includes("healing"),true);
});

function partialSeed(attributeRank=5,skillRank=6,target=1) {
  for(let seed=1;seed<200000;seed++) {
    const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:target,partialAllowed:true,rngState:seed});
    if(result.possible&&result.outcome==="partial")return seed;
  }
  throw new Error("Could not find a deterministic partial-result seed.");
}

test("Stage 28 catalogue contains exactly one validated spell per grade in all eleven traditions",()=>{
  assert.equal(CORE_SPELL_LIBRARY.length,55);
  const ids=CORE_SPELL_LIBRARY.map(spell=>spell.id);
  assert.equal(new Set(ids).size,55,"Catalogue spell IDs are unique.");
  assert.equal(MAGIC_TRADITIONS.length,11);
  for(const tradition of MAGIC_TRADITIONS) {
    const rows=CORE_SPELL_LIBRARY.filter(spell=>spell.tradition===tradition.name);
    assert.equal(rows.length,5,tradition.name+" has five grade entries.");
    assert.deepEqual(rows.map(spell=>spell.grade).sort((a,b)=>a-b),[1,2,3,4,5]);
  }
  for(const spell of CORE_SPELL_LIBRARY) {
    const result=validateSpellDefinition(spell);
    assert.equal(result.valid,true,spell.id+": "+result.errors.join("; "));
    assert.ok(spell.rangeBands.length>0,spell.id+" has a range declaration.");
    assert.ok(Array.isArray(spell.components),spell.id+" has explicit components.");
    assert.equal(Object.hasOwn(result.spell,"partialEffect"),true,spell.id+" normalizes an explicit partial-effect policy (a bounded effect or null).");
    assert.equal(typeof result.spell.partialResult,"boolean",spell.id+" explicitly records whether a one-below result is supported.");
    assert.equal(typeof spell.counterable,"boolean",spell.id+" declares counterability.");
    assert.equal(spell.strainCost,spell.id==="spellbreak"?1:spell.grade,spell.id+" uses its defined Grade-based Strain cost (with the Stage 26 counter-reaction exception).");
    assert.equal(spell.requiredSuccesses,spell.grade,spell.id+" uses its Grade success target.");
    assert.ok(traditionFor(spell.tradition).effectTypes.includes(spell.effect.type),spell.id+" respects tradition effect limits.");
    if(spell.grade>=4)assert.ok(spell.permission?.details,spell.id+" records its high-grade permission.");
    if(spell.effect.type==="utility") {
      assert.ok(MAGIC_UTILITY_SKILLS.includes(spell.effect.bonusSkill),spell.id+" grants a defined Skill benefit.");
      assert.equal(spell.effect.bonusDie,spell.grade>=5?"d10":spell.grade>=4?"d8":"d6",spell.id+" scales utility die by grade.");
      assert.equal(spell.duration.type,"instant",spell.id+" resolves an immediate one-use benefit.");
      assert.equal(spell.partialEffect?.bonusDie??"none",spell.partialEffect?"d4":"none");
    }
  }
});

function traditionFor(name){return MAGIC_TRADITIONS.find(row=>row.name===name);}

test("All 55 spells can be acquired through the finalized AP, rank, tradition, and open-setting rules",async()=>{
  const {campaignId,service}=await newMagicCampaign({ap:400,spellcasting:0,strictMagic:true});
  assert.equal((await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"})).allowed,true);
  for(let next=1;next<=6;next++) {
    const result=await service.dispatch(campaignId,"advanceSkill",{skill:"Spellcasting",techniqueChoice:next===4?"Controlled Shaping":next===6?"Sustained Working":undefined});
    assert.equal(result.code,"skill-advanced",result.message);
  }
  for(const tradition of MAGIC_TRADITIONS) {
    const result=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:tradition.id});
    assert.equal(result.code,"magic-tradition-unlocked",tradition.name+" unlocks.");
  }
  for(const spell of CORE_SPELL_LIBRARY) {
    const result=await service.dispatch(campaignId,"learnSpell",{
      spellId:spell.id,sourceType:"mentor",sourceQuality:"common",
      acquisition:"A recorded tutor or published source teaches the defined "+spell.name+" working.",
    });
    assert.equal(result.code,"spell-learned",spell.id+": "+result.message);
    assert.equal(result.costAP,spellLearningCostAP(spell.grade));
  }
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.knownSpells.length,55);
  assert.equal(saved.activeCharacter.magicTraditions.length,11);
  const spellCosts=Object.values(saved.activeCharacter.spellAcquisitions).filter(row=>!row.legacy).reduce((sum,row)=>sum+row.costAP,0);
  assert.equal(spellCosts,264);
  assert.equal(saved.activeCharacter.ap,80,"400 AP minus 33 for Spellcasting Rank 0→6, 23 for eleven traditions, and 264 for the 55 spells.");
});

test("Utility spells grant one matching Skill die, preserve it on unrelated checks, and consume it once",async()=>{
  const seed=successSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:40,spellcasting:6,strictMagic:true});
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"divination"});
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"whisper_of_direction",sourceType:"mentor",sourceQuality:"common",acquisition:"A navigator taught the omen of the north wind."});
  assert.equal(learned.code,"spell-learned");
  const begin=await service.dispatch(campaignId,"beginSpellCast",{spellId:"whisper_of_direction",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The omen may fail to reveal the safest route."});
  assert.equal(begin.allowed,true,begin.message);
  assert.equal((await service.dispatch(campaignId,"resolveSpellCast",{castId:begin.castId})).code,"spell-cast-resolved");
  let saved=await load(service,campaignId);
  const benefit=saved.magicState.actionBenefits.find(row=>row.status==="available");
  assert.equal(benefit.skill,"Navigation");
  assert.equal(benefit.bonusDie,"d6");
  const unrelated=await service.dispatch(campaignId,"submitPlayerAction",{action:"I inspect the carved marker for signs of tampering.",stakes:"The trail may be misread.",check:{attribute:"Intellect",skill:"Investigation",difficulty:"moderate"}});
  assert.equal(unrelated.code,"action-resolved");
  assert.equal(unrelated.check.magicBenefit,null);
  saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.id===benefit.id).status,"available");
  const matching=await service.dispatch(campaignId,"submitPlayerAction",{action:"I follow the wind's shift toward the safer ridge.",stakes:"The route may lead into dangerous ground.",check:{attribute:"Awareness",skill:"Navigation",difficulty:"moderate"}});
  assert.equal(matching.code,"action-resolved");
  assert.equal(matching.check.magicBenefit.bonusDie,"d6");
  saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.id===benefit.id).status,"consumed");
});

test("A one-below utility spell result grants only its defined d4 benefit",async()=>{
  const seed=partialSeed(5,6,1);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:40,spellcasting:6,strictMagic:true});
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"divination"});
  await service.dispatch(campaignId,"learnSpell",{spellId:"whisper_of_direction",sourceType:"mentor",sourceQuality:"common",acquisition:"A partial transcription of the navigator's omen."});
  const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId:"whisper_of_direction",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The omen may only partially reveal the route."});
  assert.equal(begun.roll.outcome,"partial");
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.equal(resolved.code,"spell-cast-partial");
  assert.equal(resolved.effect.bonusDie,"d4");
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.status==="available").bonusDie,"d4");
});

test("A later utility spell replaces the earlier unused benefit and scene transition expires it",async()=>{
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    const first=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:1,rngState:seed});
    if(first.successes<1)continue;
    const second=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:2,rngState:first.rngState});
    if(second.successes>=2){matched=true;break;}
  }
  assert.equal(matched,true);
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:60,spellcasting:6,strictMagic:true});
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"divination"});
  await service.dispatch(campaignId,"learnSpell",{spellId:"whisper_of_direction",sourceType:"mentor",sourceQuality:"common",acquisition:"A navigator taught the wind omen."});
  await service.dispatch(campaignId,"learnSpell",{spellId:"echo_of_evidence",sourceType:"mentor",sourceQuality:"common",acquisition:"An investigator taught the evidence reading."});
  let cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:"whisper_of_direction",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The route omen may fail."});
  await service.dispatch(campaignId,"resolveSpellCast",{castId:cast.castId});
  const first=(await load(service,campaignId)).magicState.actionBenefits.find(row=>row.status==="available");
  cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:"echo_of_evidence",targetId:pcId,availableComponents:["verbal","somatic"],stakes:"The evidence reading may be incomplete."});
  await service.dispatch(campaignId,"resolveSpellCast",{castId:cast.castId});
  let saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.id===first.id).status,"superseded");
  const current=saved.magicState.actionBenefits.find(row=>row.status==="available");
  await service.dispatch(campaignId,"beginScene",{title:"The northern archive",objective:"Trace the source of the forged map.",location:"Archive",confirmTransition:true});
  saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.id===current.id).status,"expired");
});

test("All five canonical builds can acquire and use a distinct solo magic approach",async()=>{
  const cases=[
    {archetype:"vanguard",requiredRank:1,spellId:"binding_knot",traditionId:"binding",skill:"Athletics",attribute:"Might"},
    {archetype:"scout",requiredRank:1,spellId:"whisper_of_direction",traditionId:"divination",skill:"Navigation",attribute:"Awareness"},
    {archetype:"scholarMage",requiredRank:4,spellId:"fateful_glimpse",traditionId:"divination",skill:"Insight",attribute:"Awareness"},
    {archetype:"envoy",requiredRank:2,spellId:"borrowed_face",traditionId:"illusion",skill:"Deception",attribute:"Presence"},
    {archetype:"fieldMedic",requiredRank:1,spellId:"stitching_grace",traditionId:"restoration",injury:true},
  ];
  for(const entry of cases) {
    const injury=entry.injury?createInjuryRecord({id:"stage28-field-medic-injury",harm:1,bodyArea:"arm",cause:"A field dressing exercise",day:1}):null;
    const spell=CORE_SPELL_LIBRARY.find(row=>row.id===entry.spellId);
    const probe=createCampaignState({campaignId:"stage28-probe-"+entry.archetype,campaignName:"Probe",characterName:"Probe",archetype:entry.archetype,seed:1});
    const attributeRank=probe.activeCharacter.attributes[spell.attribute??"Intellect"];
    const seed=successSeed(attributeRank,entry.requiredRank,spell.requiredSuccesses);
    const {campaignId,service,pcId,initialSpellcasting}=await newCanonicalBuildCampaign(entry.archetype,{requiredRank:entry.requiredRank,seed,injury});
    assert.ok((await load(service,campaignId)).activeCharacter.skills.Spellcasting>=SPELLCASTING_RANK_BY_GRADE[CORE_SPELL_LIBRARY.find(row=>row.id===entry.spellId).grade-1],entry.archetype+" meets the spell prerequisite.");
    const unlock=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:entry.traditionId});
    assert.equal(unlock.code,"magic-tradition-unlocked",entry.archetype);
    const learned=await service.dispatch(campaignId,"learnSpell",{spellId:entry.spellId,sourceType:"mentor",sourceQuality:"common",acquisition:"The character acquired "+entry.spellId+" through a fitting solo-campaign source."});
    assert.equal(learned.code,"spell-learned",entry.archetype+": "+learned.message);
    const cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:entry.spellId,targetId:pcId,injuryId:injury?.id,availableComponents:spell.components,stakes:"The working may fail and leave the character without its intended advantage."});
    assert.equal(cast.allowed,true,entry.archetype+": "+cast.message);
    const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:cast.castId});
    assert.equal(resolved.code,"spell-cast-resolved",entry.archetype);
    if(entry.injury) {
      assert.equal(resolved.effect.type,"healing");
      assert.equal((await load(service,campaignId)).activeCharacter.injuries[0].treatment.recoveryPoints,1);
    } else {
      const action=await service.dispatch(campaignId,"submitPlayerAction",{action:"I use the magical opening to make a focused "+entry.skill+" attempt.",stakes:"The attempt may expose the character or lose valuable time.",check:{attribute:entry.attribute,skill:entry.skill,difficulty:"moderate"}});
      assert.equal(action.code,"action-resolved",entry.archetype);
      assert.equal(action.check.magicBenefit.bonusDie,"d6",entry.archetype+" uses the spell in its intended skill domain.");
    }
    const saved=await load(service,campaignId);
    assert.equal(saved.party.length,0,entry.archetype+" remains a genuinely solo PC.");
    assert.equal(saved.activeCharacter.magicTraditions.includes(entry.traditionId),true);
    assert.ok(saved.activeCharacter.ap<100,entry.archetype+" pays actual advancement AP.");
    assert.ok(initialSpellcasting<=entry.requiredRank);
  }
});

test("High-grade counter-magic obeys setting ceilings, licensing, and the reaction command",async()=>{
  const seed=seedForNpcCounter();
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:100,spellcasting:6,strictMagic:true});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"counter-magic"});
  const sealed=await service.dispatch(campaignId,"learnSpell",{spellId:"grand_counterseal",sourceType:"institution",sourceQuality:"rare",acquisition:"A rare counter-magic school teaches the counterseal.",authorizationConfirmed:true});
  assert.equal(sealed.code,"magic-grade-unavailable");
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"licensed"});
  const noLicense=await service.dispatch(campaignId,"learnSpell",{spellId:"grand_counterseal",sourceType:"institution",sourceQuality:"common",acquisition:"A licensed college teaches the counterseal."});
  assert.equal(noLicense.code,"magic-license-required");
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:"grand_counterseal",sourceType:"institution",sourceQuality:"common",acquisition:"A licensed college teaches the counterseal.",authorizationConfirmed:true,authorityRecord:"Licensed counter-magic faculty."});
  assert.equal(learned.code,"spell-learned");
  await service.dispatch(campaignId,"addNpc",{name:"Ash Adept",willing:false,capable:true,knownSpells:["ember_bolt"],combat:{rangeFromPc:"Near",passiveGuard:0,attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},skills:{Spellcasting:6,Defense:0}}});
  const npcId=(await load(service,campaignId)).npcRoster[0].id;
  await service.dispatch(campaignId,"startEncounter",{});
  let state=await load(service,campaignId);
  while(state.encounter.activeActorId!==npcId){await service.dispatch(campaignId,"advanceCombatTurn",{});state=await load(service,campaignId);}
  const cast=await service.dispatch(campaignId,"beginSpellCast",{casterId:npcId,spellId:"ember_bolt",targetId:pcId,availableComponents:["verbal","somatic"],authorizationConfirmed:true,stakes:"The incoming bolt may injure the sole PC."});
  assert.equal(cast.allowed,true,cast.message);
  const countered=await service.dispatch(campaignId,"counterSpell",{countererId:pcId,spellId:"grand_counterseal",availableComponents:["verbal","somatic"]});
  assert.equal(countered.code,"spell-countered",countered.message);
  const saved=await load(service,campaignId);
  assert.equal(saved.magicState.pendingCast,null);
  assert.equal(saved.activeCharacter.strain,4);
  assert.equal(saved.encounter.participants.find(row=>row.id===pcId).actions.reactionAvailable,false);
  assert.equal(saved.party.length,0);
});

test("Warding and utility combinations preserve one sustained ward and one non-stacking Skill benefit",async()=>{
  // Find one deterministic seed that succeeds for all four sequential casts:
  // Grade I ward, Grade II ward, Grade I utility, then Grade II utility.
  const targetSequence=[1,2,1,2];
  let seed=1,matched=false;
  for(;seed<200000;seed++) {
    let rngState=seed,allSuccessful=true;
    for(const targetSuccesses of targetSequence) {
      const result=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses,rngState});
      if(result.outcome!=="success"){allSuccessful=false;break;}
      rngState=result.rngState;
    }
    if(allSuccessful){matched=true;break;}
  }
  assert.equal(matched,true);
  // The four casts cost six Strain total; Resolve 5 gives Capacity 8 so this
  // combination test isolates effect stacking from the separate capacity gate.
  const {campaignId,service,pcId}=await newMagicCampaign({seed,ap:80,spellcasting:6,resolve:5,strictMagic:true});
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"warding"});
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"divination"});
  await service.dispatch(campaignId,"learnSpell",{spellId:"aegis_ward",sourceType:"mentor",sourceQuality:"common",acquisition:"A warding tutor taught Aegis."});
  await service.dispatch(campaignId,"learnSpell",{spellId:"hearthveil",sourceType:"mentor",sourceQuality:"common",acquisition:"A warding college taught Hearthveil."});
  await service.dispatch(campaignId,"learnSpell",{spellId:"whisper_of_direction",sourceType:"mentor",sourceQuality:"common",acquisition:"A diviner taught the route omen."});
  await service.dispatch(campaignId,"learnSpell",{spellId:"echo_of_evidence",sourceType:"mentor",sourceQuality:"common",acquisition:"A diviner taught the evidence reading."});
  for(const spellId of ["aegis_ward","hearthveil"]) {
    const spell=CORE_SPELL_LIBRARY.find(row=>row.id===spellId);
    const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId,targetId:pcId,availableComponents:spell.components,stakes:"The protective ward may fail."});
    assert.equal(begun.allowed,true,begun.message);
    const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
    assert.equal(resolved.code,"spell-cast-resolved",spellId);
  }
  let saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.magicEffects.length,1,"The second sustained ward replaces the first rather than stacking concentration.");
  assert.equal(saved.activeCharacter.sustainedSpell.spellId,"hearthveil");
  for(const spellId of ["whisper_of_direction","echo_of_evidence"]) {
    const begun=await service.dispatch(campaignId,"beginSpellCast",{spellId,targetId:pcId,availableComponents:CORE_SPELL_LIBRARY.find(row=>row.id===spellId).components,stakes:"The utility reading may be incomplete."});
    assert.equal(begun.allowed,true,begun.message);
    const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
    assert.equal(resolved.code,"spell-cast-resolved",spellId);
  }
  saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.filter(row=>row.status==="available").length,1);
  assert.equal(saved.magicState.actionBenefits.filter(row=>row.status==="superseded").length,1);
  assert.equal(saved.activeCharacter.magicEffects.length,1,"Utility benefits do not erase or stack defensive effects.");
});

test("Grade IV and V catalogue access respects each finalized campaign ceiling",()=>{
  const gradeFour=CORE_SPELL_LIBRARY.find(row=>row.grade===4);
  const gradeFive=CORE_SPELL_LIBRARY.find(row=>row.grade===5);
  const veiled=MAGIC_SETTING_PROFILES.find(row=>row.id==="veiled");
  const licensed=MAGIC_SETTING_PROFILES.find(row=>row.id==="licensed");
  const open=MAGIC_SETTING_PROFILES.find(row=>row.id==="open");
  const forbidden=MAGIC_SETTING_PROFILES.find(row=>row.id==="forbidden");
  assert.equal(checkMagicSettingAccess(veiled,{grade:4}).code,"magic-grade-unavailable");
  assert.equal(checkMagicSettingAccess(licensed,{grade:5}).code,"magic-grade-unavailable");
  assert.equal(checkMagicSettingAccess(licensed,{grade:4,sourceQuality:"common"}).code,"magic-license-required");
  assert.equal(checkMagicSettingAccess(licensed,{grade:4,sourceQuality:"common",authorizationConfirmed:true}).allowed,true);
  assert.equal(checkMagicSettingAccess(open,{grade:5,sourceQuality:"common"}).allowed,true);
  assert.equal(checkMagicSettingAccess(forbidden,{grade:5,sourceQuality:"unique"}).code,"forbidden-magic-exception-required");
  assert.equal(checkMagicSettingAccess(forbidden,{grade:5,sourceQuality:"unique",exceptionConfirmed:true,authorityRecord:"The eclipse revealed the only surviving source."}).allowed,true);
  assert.ok(gradeFour&&gradeFive);
});

test("Magic: None prohibits tradition purchases, spell learning, and magic-profile overrides",async()=>{
  const campaignId="magic-none-"+(++serial);
  const specification=createCampaignSpecification({rawConcept:"A grounded historical mystery with no supernatural elements",magicLevel:"none",playerReviewed:true});
  const state=createCampaignState({campaignId,campaignName:"No Magic",characterName:"Aster",archetype:"scout",seed:123,campaignSpecification:specification});
  state.activeCharacter.ap=100;
  state.activeCharacter.skills.Spellcasting=6;
  const service=buildService();
  assert.equal((await service.createCampaign(state)).allowed,true);
  let loaded=await service.load(campaignId);
  assert.equal(loaded.state.magicState.settingProfile.id,"none");
  const tradition=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"elemental"},loaded.revision);
  assert.equal(tradition.allowed,false);
  assert.equal(tradition.code,"magic-prohibited-by-setting");
  loaded=await service.load(campaignId);
  const override=await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"},loaded.revision);
  assert.equal(override.allowed,false);
  assert.equal(override.code,"magic-prohibited-by-setting");
  loaded=await service.load(campaignId);
  const spell=loaded.state.magicState.spellLibrary[0];
  const learn=await service.dispatch(campaignId,"learnSpell",{spellId:spell.id,acquisition:"A found manuscript",sourceType:"manuscript",sourceQuality:"unique"},loaded.revision);
  assert.equal(learn.allowed,false);
  assert.equal(learn.code,"magic-prohibited-by-setting");
  loaded=await service.load(campaignId);
  const npcSpellbook=await service.dispatch(campaignId,"addNpc",{name:"The Ash Scholar",knownSpells:[spell.id]},loaded.revision);
  assert.equal(npcSpellbook.allowed,false);
  assert.equal(npcSpellbook.code,"magic-prohibited-by-setting");
  loaded=await service.load(campaignId);
  const mundaneNpc=await service.dispatch(campaignId,"addNpc",{name:"The Ferryman"},loaded.revision);
  assert.equal(mundaneNpc.allowed,true);
  assert.deepEqual(mundaneNpc.npc.knownSpells,[]);
  loaded=await service.load(campaignId);
  const cast=await service.dispatch(campaignId,"beginSpellCast",{spellId:spell.id,targetId:state.activeCharacter.id},loaded.revision);
  assert.equal(cast.allowed,false);
  assert.equal(cast.code,"magic-prohibited-by-setting");
  loaded=await service.load(campaignId);
  const ritual=await service.dispatch(campaignId,"beginSpellRitual",{spellId:spell.id},loaded.revision);
  assert.equal(ritual.allowed,false);
  assert.equal(ritual.code,"magic-prohibited-by-setting");
  const after=await service.load(campaignId);
  assert.equal(after.state.activeCharacter.ap,100);
  assert.deepEqual(after.state.activeCharacter.magicTraditions,[]);
  assert.deepEqual(after.state.activeCharacter.knownSpells,[]);
});
