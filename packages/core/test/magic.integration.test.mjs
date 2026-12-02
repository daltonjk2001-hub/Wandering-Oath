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
  const incomplete={id:"world_breaker",name:"World Breaker",grade:4,actionTime:"main",rangeBands:["Far"],targetRule:"enemy",effect:{type:"damage",impact:3},duration:{type:"instant"},strainCost:4,components:["verbal"],concentration:false};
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
