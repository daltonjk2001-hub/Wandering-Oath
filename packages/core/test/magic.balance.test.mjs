import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { resolvePoolCheck, normalizeSeed } from "../src/dice.mjs";
import { createInitiative, makeCombatant, normalizeNpcCombatProfile, createInjuryRecord } from "../src/combat-injury.mjs";
import { CORE_SPELL_LIBRARY, MAGIC_TRADITIONS, spellLearningCostAP, SPELLCASTING_RANK_BY_GRADE } from "../src/magic.mjs";
import { activeMagicGuardBonus } from "../src/magic-engine.mjs";

const BUILDS = ["vanguard","scout","scholarMage","envoy","fieldMedic"];
let dir;
let serial=0;

test.beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"wandering-oath-stage29-"));});
test.afterEach(async()=>{await rm(dir,{recursive:true,force:true});});

function buildService() {
  return new RpgCommandService(new JsonFileCampaignStore(dir),{
    initialStateFactory:()=>{throw new Error("Unexpected campaign seed request.");},
  });
}
async function load(service,campaignId){return (await service.load(campaignId)).state;}
function spellById(id) {
  const spell=CORE_SPELL_LIBRARY.find(row=>row.id===id);
  assert.ok(spell,"Missing catalogue spell: "+id);
  return spell;
}
async function newCampaign(archetype,seed,rank=6,{injuries=[]}={}) {
  const campaignId="stage29-"+archetype+"-"+(++serial);
  const state=createCampaignState({campaignId,campaignName:"Stage 29 Balance Trial",characterName:"Balance Tester",archetype,seed});
  state.activeCharacter.ap=500;
  state.activeCharacter.injuries.push(...structuredClone(injuries));
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true,created.message);
  await service.dispatch(campaignId,"startSession");
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  const initialRank=state.activeCharacter.skills.Spellcasting??0;
  for(let next=initialRank+1;next<=rank;next++) {
    const advanced=await service.dispatch(campaignId,"advanceSkill",{
      skill:"Spellcasting",
      techniqueChoice:next===4?"Controlled Shaping":next===6?"Sustained Working":undefined,
    });
    assert.equal(advanced.code,"skill-advanced",archetype+" Spellcasting rank "+next+": "+advanced.message);
  }
  return {campaignId,service,pcId:state.activeCharacter.id,initialRank};
}
async function unlockAndLearn(service,campaignId,traditionId,spellId,options={}) {
  const unlocked=await service.dispatch(campaignId,"unlockMagicTradition",{traditionId});
  assert.equal(unlocked.code,"magic-tradition-unlocked",traditionId+": "+unlocked.message);
  const spell=spellById(spellId);
  const learned=await service.dispatch(campaignId,"learnSpell",{
    spellId,sourceType:options.sourceType??"mentor",sourceQuality:options.sourceQuality??"common",
    acquisition:options.acquisition??"A campaign source teaches "+spell.name+".",
    authorizationConfirmed:options.authorizationConfirmed??false,
    authorityRecord:options.authorityRecord??undefined,
  });
  assert.equal(learned.code,"spell-learned",spellId+": "+learned.message);
  assert.equal(learned.costAP,spellLearningCostAP(spell.grade));
  return spell;
}
async function addOpponent(service,campaignId,{
  name="Armored Sentry",willing=false,knownSpells=[],rangeFromPc="Near",passiveGuard=0,armorProtection=2,
  attributes={},skills={},behavior="aggressive",
}={}) {
  const added=await service.dispatch(campaignId,"addNpc",{
    name,role:"Stage 29 test opponent",willing,capable:true,knownSpells,
    combat:{
      rangeFromPc,passiveGuard,armorProtection,behavior,
      attributes:{Might:2,Agility:2,Endurance:2,Intellect:2,Awareness:2,Presence:1,Resolve:2,...attributes},
      skills:{"Melee Weapons":2,"Ranged Weapons":2,Defense:0,Spellcasting:0,...skills},
    },
  });
  assert.equal(added.allowed,true,added.message);
  return added.npc.id;
}
async function startEncounterWithTurn(service,campaignId,actorId) {
  const started=await service.dispatch(campaignId,"startEncounter",{});
  assert.equal(started.allowed,true,started.message);
  let state=await load(service,campaignId);
  for(let guard=0;state.encounter.activeActorId!==actorId&&guard<4;guard++) {
    const advanced=await service.dispatch(campaignId,"advanceCombatTurn",{});
    assert.equal(advanced.allowed,true,advanced.message);
    state=await load(service,campaignId);
  }
  assert.equal(state.encounter.activeActorId,actorId,"Requested combatant should receive the active turn.");
}
async function castSpell(service,campaignId,spell,targetId,extra={}) {
  const begun=await service.dispatch(campaignId,"beginSpellCast",{
    spellId:spell.id,targetId,availableComponents:spell.components,
    stakes:"The spell may fail, spend Strain, and leave the caster or target exposed.",
    ...extra,
  });
  assert.equal(begun.allowed,true,spell.id+": "+begun.message);
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.ok(["spell-cast-resolved","spell-cast-partial","spell-cast-failed"].includes(resolved.code),spell.id+": "+resolved.message);
  return {begun,resolved};
}
function successSequenceSeed(attributeRank,skillRank,targetSuccessesList) {
  for(let seed=1;seed<200000;seed++) {
    let rngState=normalizeSeed(seed),matched=true;
    for(const targetSuccesses of targetSuccessesList) {
      const roll=resolvePoolCheck({attributeRank,skillRank,targetSuccesses,rngState});
      if(roll.outcome!=="success"){matched=false;break;}
      rngState=roll.rngState;
    }
    if(matched)return seed;
  }
  throw new Error("Could not find a deterministic successful seed for target sequence "+targetSuccessesList.join(",")+".");
}
function counterSeedForBuild(archetype) {
  const probe=createCampaignState({campaignId:"stage29-counter-probe-"+archetype,campaignName:"Probe",characterName:"Probe",archetype,seed:1});
  const pc=makeCombatant({
    id:"pc",name:"Probe PC",kind:"pc",attributes:probe.activeCharacter.attributes,
    skills:{...probe.activeCharacter.skills,Spellcasting:6,Defense:0},
    passiveGuard:1,armorProtection:0,initiativeApproach:"aware",
  });
  const profile=normalizeNpcCombatProfile({
    rangeFromPc:"Near",passiveGuard:0,armorProtection:0,
    attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},
    skills:{Spellcasting:6,Defense:0},
  });
  const npc=makeCombatant({
    id:"npc",name:"Ash Adept",kind:"npc",attributes:profile.attributes,skills:profile.skills,
    passiveGuard:profile.passiveGuard,armorProtection:profile.armorProtection,
    rangeFromPc:profile.rangeFromPc,behavior:profile.behavior,initiativeApproach:profile.initiativeApproach,
  });
  for(let seed=1;seed<200000;seed++) {
    const initiative=createInitiative([pc,npc],normalizeSeed(seed));
    const incoming=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:2,rngState:initiative.rngState});
    if(incoming.outcome==="success"&&incoming.successes>=4)return seed;
  }
  throw new Error("Could not find a deterministic hostile cast with four or more successes for "+archetype+".");
}
function counterResultSeed(attributeRank,targetSuccesses,successes) {
  for(let seed=1;seed<200000;seed++) {
    const roll=resolvePoolCheck({attributeRank,skillRank:6,targetSuccesses,rngState:normalizeSeed(seed)});
    if(roll.successes===successes&&roll.outcome!=="impossible")return seed;
  }
  throw new Error("Could not find a deterministic counter roll at "+successes+"/"+targetSuccesses+" successes.");
}

test("Stage 29 compares low, medium, and high damage progression across all five canonical builds",async()=>{
  const progression=[
    {grade:1,spellId:"force_dart",target:1,impact:1},
    {grade:3,spellId:"arcane_lance",target:3,impact:2},
    {grade:5,spellId:"worldbreaker_beam",target:5,impact:3},
  ];
  const seeds=Array.from({length:60},(_,i)=>1019+i*7919);
  const rows=[];
  for(const archetype of BUILDS)for(const entry of progression) {
    const counts={full:0,partial:0,failed:0,harm:0,attempts:0,strain:0};
    for(const seed of seeds) {
      const {campaignId,service,pcId,initialRank}=await newCampaign(archetype,seed,6);
      const evocation=await unlockAndLearn(service,campaignId,"evocation",entry.spellId);
      assert.equal(evocation.grade,entry.grade);
      const npcId=await addOpponent(service,campaignId,{armorProtection:2,passiveGuard:0,rangeFromPc:"Near"});
      await startEncounterWithTurn(service,campaignId,pcId);
      const begun=await service.dispatch(campaignId,"beginSpellCast",{
        spellId:entry.spellId,targetId:npcId,availableComponents:evocation.components,
        stakes:"The armored non-magical opponent may evade the strike; casting still commits Strain.",
      });
      assert.equal(begun.allowed,true,archetype+" Grade "+entry.grade+": "+begun.message);
      assert.equal(begun.strain,entry.grade,"Stage 29 preserves Grade-based Strain payment.");
      assert.equal(begun.gradeMasteryApplied,entry.grade===5?1:0,"Rank 6 mastery lowers only Grade V spell difficulty.");
      assert.equal(begun.roll.targetSuccesses,entry.grade===5?4:entry.grade,"Grade V mastery improves reliability without changing Grade I–III targets.");
      const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
      const state=await load(service,campaignId);
      assert.equal(state.activeCharacter.skills.Spellcasting,6);
      assert.equal(state.party.length,0,"The trial remains a solo campaign.");
      assert.equal(state.activeCharacter.strain,entry.grade);
      counts.attempts++;
      counts.strain+=state.activeCharacter.strain;
      if(begun.roll.outcome==="success")counts.full++;
      else if(begun.roll.outcome==="partial")counts.partial++;
      else counts.failed++;
      if(resolved.effect?.type==="damage") {
        assert.equal(resolved.effect.armorProtectionIgnored,true,"Magical attacks must not be reduced by physical Armor Protection.");
        counts.harm+=resolved.effect.harm??0;
      }
      assert.ok(["spell-cast-resolved","spell-cast-partial","spell-cast-failed"].includes(resolved.code));
      const npcInjuries=state.npcRoster.find(row=>row.id===npcId).injuries??[];
      if(resolved.effect?.injuryId)assert.ok(npcInjuries.some(injury=>injury.id===resolved.effect.injuryId),archetype+" records the specific injury reported by the spell engine.");
      // The rank-six build must have bought the Grade prerequisite before the spell.
      assert.ok(state.activeCharacter.spellAcquisitions[entry.spellId],"The tested spell purchase records its actual acquisition and AP cost.");
      assert.equal(spellLearningCostAP(entry.grade),entry.grade===1?1:entry.grade===3?4:10);
    }
    rows.push({build:archetype,grade:entry.grade,...counts,usable:counts.full+counts.partial,meanHarm:Number((counts.harm/counts.attempts).toFixed(2))});
  }
  console.log("STAGE29 BUILD × GRADE EFFECTIVENESS — attempts / full / partial / failed / total Harm / mean Harm");
  for(const row of rows)console.log(JSON.stringify(row));
  assert.equal(rows.length,15);
  assert.ok(rows.every(row=>row.attempts===seeds.length&&row.strain===row.grade*seeds.length));
  for(const grade of [1,3,5])assert.ok(rows.filter(row=>row.grade===grade).some(row=>row.usable>0),"At least one build must demonstrate a usable Grade "+grade+" effect in the deterministic sample.");
});

test("Stage 29 long-adventure Strain pressure, overextension, recovery, and safe-rest clearing work for every canonical build",async()=>{
  const rows=[];
  for(const archetype of BUILDS) {
    const probe=createCampaignState({campaignId:"stage29-long-probe-"+archetype,campaignName:"Probe",characterName:"Probe",archetype,seed:1});
    const seed=successSequenceSeed(probe.activeCharacter.attributes.Intellect,6,[1,3]);
    const {campaignId,service,pcId}=await newCampaign(archetype,seed,6);
    await unlockAndLearn(service,campaignId,"unaligned","measured_insight");
    const ward=spellById("discordant_aegis");
    await service.dispatch(campaignId,"learnSpell",{spellId:ward.id,sourceType:"mentor",sourceQuality:"common",acquisition:"A field mentor taught the defensive pattern."});
    const utility=spellById("measured_insight");
    const first=await castSpell(service,campaignId,utility,pcId);
    assert.ok(["success","partial"].includes(first.begun.roll.outcome),"A partial Sanctuary Sigil still forms its explicitly bounded ward.");
    const baselineDice=first.begun.roll.dice;
    const second=await castSpell(service,campaignId,ward,pcId);
    assert.ok(["success","partial"].includes(second.begun.roll.outcome),"A partial Discordant Aegis still forms its explicitly bounded ward.");
    assert.equal((await load(service,campaignId)).activeCharacter.strain,4);
    assert.equal(activeMagicGuardBonus((await load(service,campaignId)).activeCharacter),1);

    let state=await load(service,campaignId),overextendedDice=null;
    const threshold=state.activeCharacter.attributes.Resolve+1;
    const capacity=3+state.activeCharacter.attributes.Resolve;
    while(state.activeCharacter.strain<capacity) {
      const before=state.activeCharacter.strain;
      const cast=await castSpell(service,campaignId,utility,pcId);
      if(before>threshold)overextendedDice=cast.begun.roll.dice;
      state=await load(service,campaignId);
    }
    assert.equal(state.activeCharacter.strain,capacity,archetype+" can reach, but not exceed, Strain Capacity.");
    assert.ok(overextendedDice,archetype+" must enter the Overextended state before capacity.");
    assert.ok(overextendedDice.slice(1).some((sides,index)=>sides<baselineDice.slice(1)[index]),archetype+" has a Spellcasting Skill die downgraded while Overextended.");

    const blocked=await service.dispatch(campaignId,"beginSpellCast",{
      spellId:utility.id,targetId:pcId,availableComponents:utility.components,stakes:"The caster attempts another working while Overloaded.",
    });
    assert.equal(blocked.code,"caster-overloaded",archetype+" cannot cast again at Capacity.");
    const shortRest=await service.dispatch(campaignId,"recoverStrain",{hours:1,quiet:true,uninterrupted:true});
    assert.equal(shortRest.strain,capacity-1);
    const afterShort=await castSpell(service,campaignId,utility,pcId);
    assert.ok(afterShort.begun.roll.dice.slice(1).some((sides,index)=>sides<baselineDice.slice(1)[index]),archetype+" remains Overextended after only one hour.");
    await service.dispatch(campaignId,"recoverStrain",{hours:2,quiet:true,uninterrupted:true});
    const atThreshold=await load(service,campaignId);
    assert.equal(atThreshold.activeCharacter.strain,threshold);
    const recoveredCast=await castSpell(service,campaignId,utility,pcId);
    assert.deepEqual(recoveredCast.begun.roll.dice,baselineDice,archetype+" returns to its normal pool at the Overextended threshold.");
    const safeRest=await service.dispatch(campaignId,"recoverStrain",{hours:8,quiet:true,uninterrupted:true,safeLongRest:true});
    assert.equal(safeRest.strain,0);
    state=await load(service,campaignId);
    assert.equal(state.worldTime.elapsedHours,11);
    assert.equal(state.party.length,0);
    assert.equal(activeMagicGuardBonus(state.activeCharacter),1,"Quiet rest does not silently consume combat-round ward duration.");
    rows.push({build:archetype,resolve:state.activeCharacter.attributes.Resolve,capacity,threshold,casts:state.magicState.castSequence,recoveredStrain:state.activeCharacter.strain,hours:state.worldTime.elapsedHours});
  }
  console.log("STAGE29 LONG ADVENTURE STRAIN / RECOVERY");
  for(const row of rows)console.log(JSON.stringify(row));
  assert.equal(rows.length,5);
});

test("A new ward replaces a prior concentration ward after an out-of-combat rest instead of stacking Guard",async()=>{
  const seed=successSequenceSeed(3,6,[3,3]);
  const {campaignId,service,pcId}=await newCampaign("scholarMage",seed,6);
  await unlockAndLearn(service,campaignId,"warding","sanctuary_sigil");
  await service.dispatch(campaignId,"unlockMagicTradition",{traditionId:"unaligned"});
  const secondWard=spellById("discordant_aegis");
  const learned=await service.dispatch(campaignId,"learnSpell",{spellId:secondWard.id,sourceType:"mentor",sourceQuality:"common",acquisition:"A separate source teaches the unaligned aegis."});
  assert.equal(learned.code,"spell-learned");
  const firstSpell=spellById("sanctuary_sigil");
  await service.dispatch(campaignId,"setMagicSettingProfile",{profileId:"open"});
  const first=await castSpell(service,campaignId,firstSpell,pcId);
  assert.equal(first.begun.roll.outcome,"success");
  assert.equal((await load(service,campaignId)).activeCharacter.sustainedSpell.spellId,"sanctuary_sigil");
  const rest=await service.dispatch(campaignId,"recoverStrain",{hours:8,quiet:true,uninterrupted:true,safeLongRest:true});
  assert.equal(rest.strain,0);
  const second=await castSpell(service,campaignId,secondWard,pcId);
  assert.equal(second.begun.roll.outcome,"success");
  const saved=await load(service,campaignId);
  const wards=saved.activeCharacter.magicEffects.filter(effect=>effect.type==="ward"&&effect.active!==false);
  assert.equal(wards.length,1,"A recipient can have only one active magical ward; the newer effect replaces the older one.");
  assert.equal(wards[0].spellId,"discordant_aegis");
  assert.equal(activeMagicGuardBonus(saved.activeCharacter),1);
  assert.equal(saved.activeCharacter.sustainedSpell,null,"Replacing a concentration ward clears its stale concentration record.");
  assert.ok(seed>0);
});

test("Grade I–V counter-magic has distinct thresholds against magical opponents",async()=>{
  const rows=[];
  const cases=[
    {spellId:"sever_thread",grade:1,bonus:0},
    {spellId:"null_weave",grade:3,bonus:1},
    {spellId:"grand_counterseal",grade:4,bonus:2},
    {spellId:"absolute_censure",grade:5,bonus:3},
  ];
  for(const archetype of BUILDS) {
    const comparisons=[];
    const seed=counterSeedForBuild(archetype);
    for(const gap of [1,2,3]) {
      let counterSeedForGap=null;
      let hostileSuccessesForGap=null;
      for(const entry of cases) {
        const {campaignId,service,pcId}=await newCampaign(archetype,seed,6);
        const counterSpell=await unlockAndLearn(service,campaignId,"counter-magic",entry.spellId);
        const npcId=await addOpponent(service,campaignId,{
          name:"Ash Adept",willing:false,knownSpells:["ember_bolt"],rangeFromPc:"Near",
          passiveGuard:0,armorProtection:0,
          attributes:{Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2},
          skills:{Spellcasting:6,Defense:0},
        });
        await startEncounterWithTurn(service,campaignId,npcId);
        const incoming=spellById("ember_bolt");
        const hostile=await service.dispatch(campaignId,"beginSpellCast",{
          casterId:npcId,spellId:incoming.id,targetId:pcId,availableComponents:incoming.components,
          stakes:"The hostile spell threatens the sole player character.",
        });
        assert.equal(hostile.allowed,true,hostile.message);
        assert.equal(hostile.roll.outcome,"success");
        assert.ok(hostile.roll.successes>=gap,"The hostile spell must have enough successes for the tested counter gap.");
        if(counterSeedForGap===null) {
          const current=(await service.load(campaignId)).state;
          counterSeedForGap=counterResultSeed(current.activeCharacter.attributes.Intellect,hostile.roll.successes,hostile.roll.successes-gap);
          hostileSuccessesForGap=hostile.roll.successes;
        } else {
          assert.equal(hostile.roll.successes,hostileSuccessesForGap,"The same build/gap fixture must reproduce the same incoming spell roll.");
        }
        const stored=await service.store.readRecord(campaignId);
        stored.state.rng.state=normalizeSeed(counterSeedForGap);
        await writeFile(service.store.pathFor(campaignId),JSON.stringify(stored,null,2),"utf8");
        const counter=await service.dispatch(campaignId,"counterSpell",{
          countererId:pcId,spellId:counterSpell.id,availableComponents:counterSpell.components,
        });
        const saved=await load(service,campaignId);
        const expectedCounter=entry.bonus>=gap;
        assert.equal(counter.counterBonus,entry.bonus);
        assert.equal(saved.activeCharacter.strain,entry.grade,"Counter reaction commits the spell Grade Strain cost.");
        assert.equal(counter.code,expectedCounter?"spell-countered":"spell-counter-failed",archetype+" Grade "+entry.grade+" should "+(expectedCounter?"cover":"miss")+" a "+gap+"-success counter gap.");
        comparisons.push({gap,spellId:entry.spellId,code:counter.code,strain:saved.activeCharacter.strain,bonus:counter.counterBonus});
        if(expectedCounter) {
          assert.equal(saved.magicState.pendingCast,null);
          assert.equal(saved.activeCharacter.injuries.length,0);
        } else {
          assert.ok(saved.magicState.pendingCast,"A failed counter leaves the successful hostile spell pending.");
          const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:hostile.castId});
          assert.equal(resolved.code,"spell-cast-resolved");
          assert.ok((await load(service,campaignId)).activeCharacter.injuries.length>0,"An uncountered hostile magical attack has an actual consequence.");
        }
      }
    }
    rows.push({build:archetype,comparisons});
  }
  console.log("STAGE29 MAGICAL OPPONENT / COUNTER THRESHOLDS — Grade I/III/IV/V bonuses 0/1/2/3");
  for(const row of rows)console.log(JSON.stringify(row));
  assert.equal(rows.length,5);
});
test("Worldbreaker Beam reduces its success threshold against a high-grade magical ward",async()=>{
  const probe=createCampaignState({campaignId:"stage29-pierce-probe",campaignName:"Probe",characterName:"Probe",archetype:"scholarMage",seed:1});
  const pcAttributes=probe.activeCharacter.attributes;
  const npcAttributes={Might:2,Agility:2,Endurance:2,Intellect:5,Awareness:1,Presence:1,Resolve:2};
  const pcCombat=makeCombatant({id:"pc",name:"Probe PC",kind:"pc",attributes:pcAttributes,skills:{...probe.activeCharacter.skills,Spellcasting:6},passiveGuard:1,initiativeApproach:"aware"});
  const npcProfile=normalizeNpcCombatProfile({rangeFromPc:"Near",passiveGuard:0,armorProtection:0,attributes:npcAttributes,skills:{Spellcasting:6,Defense:0}});
  const npcCombat=makeCombatant({id:"npc",name:"Bastion Adept",kind:"npc",attributes:npcProfile.attributes,skills:npcProfile.skills,passiveGuard:0,rangeFromPc:"Near",behavior:"aggressive",initiativeApproach:"aware"});
  let seed;
  for(let candidate=1;candidate<200000;candidate++) {
    const initiative=createInitiative([pcCombat,npcCombat],normalizeSeed(candidate));
    const ward=resolvePoolCheck({attributeRank:5,skillRank:6,targetSuccesses:5,rngState:initiative.rngState});
    if(ward.outcome!=="success")continue;
    const beam=resolvePoolCheck({attributeRank:pcAttributes.Resolve,skillRank:6,targetSuccesses:2,rngState:ward.rngState});
    if(beam.outcome==="success"){seed=candidate;break;}
  }
  assert.ok(seed,"A deterministic ward / ward-piercing success seed should exist.");
  const {campaignId,service,pcId}=await newCampaign("scholarMage",seed,6);
  await unlockAndLearn(service,campaignId,"evocation","worldbreaker_beam");
  const npcId=await addOpponent(service,campaignId,{
    name:"Bastion Adept",willing:true,knownSpells:["unbroken_bastion"],rangeFromPc:"Near",passiveGuard:0,armorProtection:0,
    attributes:npcAttributes,skills:{Spellcasting:6,Defense:0},
  });
  await startEncounterWithTurn(service,campaignId,npcId);
  const bastion=spellById("unbroken_bastion");
  const ward=await service.dispatch(campaignId,"beginSpellCast",{
    casterId:npcId,spellId:bastion.id,targetId:npcId,availableComponents:bastion.components,
    stakes:"The hostile adept raises a bastion before the player character attacks.",
  });
  assert.equal(ward.allowed,true,ward.message);
  assert.equal(ward.roll.outcome,"success");
  assert.equal((await service.dispatch(campaignId,"resolveSpellCast",{castId:ward.castId})).code,"spell-cast-resolved");
  assert.equal(activeMagicGuardBonus((await load(service,campaignId)).npcRoster[0]),3);
  await service.dispatch(campaignId,"advanceCombatTurn",{});
  assert.equal((await load(service,campaignId)).encounter.activeActorId,pcId);
  const beam=spellById("worldbreaker_beam");
  const begun=await service.dispatch(campaignId,"beginSpellCast",{
    spellId:beam.id,targetId:npcId,availableComponents:beam.components,
    stakes:"The beam must pierce the hostile bastion or fail against its layered protection.",
  });
  assert.equal(begun.allowed,true,begun.message);
  assert.equal(begun.roll.targetSuccesses,2,"Ward Pierce 2 plus Rank 6 Grade V mastery reduce the target from five to two against Guard +3.");
  const resolved=await service.dispatch(campaignId,"resolveSpellCast",{castId:begun.castId});
  assert.equal(resolved.code,"spell-cast-resolved");
  assert.equal(resolved.effect.wardPierceApplied,2);
  assert.ok(resolved.effect.harm>=3);
});

test("Grade IV Restoration can complete a Serious injury while Grade III remains a partial recovery",async()=>{
  const serious=createInjuryRecord({id:"stage29-serious-injury",harm:2,bodyArea:"torso",cause:"A severe expedition wound",day:1});
  assert.equal(serious.severity,"Serious");
  assert.equal(serious.treatment.requiredRecoveryPoints,3);
  const probe=createCampaignState({campaignId:"stage29-healing-probe",campaignName:"Probe",characterName:"Probe",archetype:"scholarMage",seed:1});
  const seed=successSequenceSeed(probe.activeCharacter.attributes.Intellect,6,[4]);
  const {campaignId,service,pcId}=await newCampaign("scholarMage",seed,6,{injuries:[serious]});
  await unlockAndLearn(service,campaignId,"restoration","deep_restoration_rite");
  const heal=spellById("deep_restoration_rite");
  assert.equal(heal.effect.recoveryPoints,3);
  const result=await castSpell(service,campaignId,heal,pcId,{injuryId:serious.id});
  assert.equal(result.begun.roll.outcome,"success");
  assert.equal(result.resolved.effect.recoveryPoints,3);
  assert.equal(result.resolved.effect.requiredRecoveryPoints,3);
  assert.equal(result.resolved.effect.healed,true);
  const saved=await load(service,campaignId);
  assert.equal(saved.activeCharacter.injuries[0].status,"healed");
});

test("Grade IV and V utility spells provide distinct, usable d8 and d10 benefits in the action pipeline",async()=>{
  const cases=[
    {spellId:"oracles_vigil",skill:"Investigation",die:"d8",grade:4},
    {spellId:"thread_of_destiny",skill:"Insight",die:"d10",grade:5},
  ];
  for(const entry of cases) {
    const spell=spellById(entry.spellId);
    const probe=createCampaignState({campaignId:"stage29-utility-probe-"+entry.spellId,campaignName:"Probe",characterName:"Probe",archetype:"scholarMage",seed:1});
    const seed=successSequenceSeed(probe.activeCharacter.attributes[spell.attribute??"Intellect"],6,[entry.grade]);
    const {campaignId,service,pcId}=await newCampaign("scholarMage",seed,6);
    await unlockAndLearn(service,campaignId,"divination",entry.spellId);
    assert.equal(spell.effect.bonusDie,entry.die);
    const cast=await castSpell(service,campaignId,spell,pcId);
    assert.equal(cast.begun.roll.outcome,"success");
    assert.equal(cast.resolved.effect.bonusDie,entry.die);
    const action=await service.dispatch(campaignId,"submitPlayerAction",{
      action:"I use the prepared divination to make a precise "+entry.skill+" attempt.",
      stakes:"The clue may be misunderstood or lost.",
      check:{attribute:"Intellect",skill:entry.skill,difficulty:"moderate"},
    });
    assert.equal(action.code,"action-resolved");
    assert.equal(action.check.magicBenefit.bonusDie,entry.die);
    const saved=await load(service,campaignId);
    assert.equal(saved.magicState.actionBenefits.find(row=>row.spellId===entry.spellId).status,"consumed");
  }
});

test("The eleven traditions retain distinct tactical families and utility domains",async()=>{
  const expected={
    "Unaligned":["healing","utility","ward"],
    "Elemental":["damage","utility"],
    "Evocation":["damage"],
    "Warding":["ward"],
    "Restoration":["healing","ward"],
    "Counter-magic":["counter"],
    "Divination":["utility"],
    "Illusion":["utility"],
    "Transmutation":["utility","ward"],
    "Binding":["utility","ward"],
    "Creation":["damage","utility","ward"],
  };
  const signatures=new Set();
  for(const tradition of MAGIC_TRADITIONS) {
    const actual=CORE_SPELL_LIBRARY.filter(spell=>spell.tradition===tradition.name).map(spell=>spell.effect.type);
    const actualFamilies=[...new Set(actual)].sort();
    assert.deepEqual(actualFamilies,[...expected[tradition.name]].sort(),tradition.name+" retains its declared tactical families.");
    signatures.add(actualFamilies.join(","));
  }
  const utilityCases=[
    {tradition:"Unaligned",id:"measured_insight",skill:"Insight"},
    {tradition:"Divination",id:"whisper_of_direction",skill:"Navigation"},
    {tradition:"Illusion",id:"veil_of_quiet",skill:"Stealth"},
    {tradition:"Transmutation",id:"soften_stone",skill:"Crafting"},
    {tradition:"Binding",id:"binding_knot",skill:"Athletics"},
    {tradition:"Creation",id:"makers_touch",skill:"Crafting"},
  ];
  const {campaignId,service,pcId}=await newCampaign("scholarMage",49201,6);
  for(const entry of utilityCases) {
    const unlocked=await service.dispatch(campaignId,"unlockMagicTradition",{
      traditionId:entry.tradition.toLowerCase().replace(" ","-"),
    });
    assert.equal(unlocked.code,"magic-tradition-unlocked",entry.tradition+": "+unlocked.message);
    const spell=spellById(entry.id);
    const learned=await service.dispatch(campaignId,"learnSpell",{
      spellId:spell.id,sourceType:"mentor",sourceQuality:"common",
      acquisition:"A specialist mentor teaches "+spell.name+".",
    });
    assert.equal(learned.code,"spell-learned",learned.message);
    const cast=await castSpell(service,campaignId,spell,pcId);
    assert.equal(cast.resolved.effect.type,"utility");
    assert.equal(cast.resolved.effect.bonusSkill,entry.skill);
    const action=await service.dispatch(campaignId,"submitPlayerAction",{
      action:"I apply "+spell.name+" to a deliberate "+entry.skill+" check.",
      stakes:"The attempt may fail or expose a flaw in my approach.",
      check:{attribute:spell.attribute??"Intellect",skill:entry.skill,difficulty:"easy"},
    });
    assert.equal(action.code,"action-resolved");
    assert.equal(action.check.magicBenefit.bonusDie,cast.resolved.effect.bonusDie);
  }
  assert.ok(signatures.size>=6,"The catalogue offers at least six distinct combinations of tactical effect families.");
  const uniqueDomains=new Set(utilityCases.map(row=>row.skill));
  assert.ok(uniqueDomains.size>=5,"Specialist utility traditions address distinct Skill domains.");
});


test("All five builds can progress through Grade I, III, and V acquisition gates and cast each spell at its reached rank",async()=>{
  const progression=[
    {grade:1,requiredRank:1,tradition:"evocation",spellId:"force_dart",target:1},
    {grade:3,requiredRank:3,tradition:"evocation",spellId:"arcane_lance",target:3},
    {grade:5,requiredRank:6,tradition:"evocation",spellId:"worldbreaker_beam",target:4},
  ];
  const rows=[];
  for(const archetype of BUILDS)for(const entry of progression) {
    const spell=spellById(entry.spellId);
    const probe=createCampaignState({campaignId:"stage29-progression-probe-"+archetype+"-"+entry.grade,campaignName:"Probe",characterName:"Probe",archetype,seed:1});
    const startingRank=probe.activeCharacter.skills.Spellcasting??0;
    const reachedRank=Math.max(startingRank,entry.requiredRank);
    const attribute=spell.attribute??"Intellect";
    const seed=successSequenceSeed(probe.activeCharacter.attributes[attribute],reachedRank,[entry.target]);
    const {campaignId,service,pcId}=await newCampaign(archetype,seed,entry.requiredRank);
    const beforeLearning=await load(service,campaignId);
    assert.equal(beforeLearning.activeCharacter.skills.Spellcasting,reachedRank,archetype+" reaches the correct Rank for Grade "+entry.grade);
    const purchased=await unlockAndLearn(service,campaignId,entry.tradition,entry.spellId);
    assert.equal(purchased.grade,entry.grade);
    const npcId=await addOpponent(service,campaignId,{name:"Progression Trial Sentry",rangeFromPc:"Near",passiveGuard:0,armorProtection:0});
    await startEncounterWithTurn(service,campaignId,pcId);
    const cast=await castSpell(service,campaignId,spell,npcId);
    assert.ok(["success","partial","failure"].includes(cast.begun.roll.outcome),"The acquired spell executes its declared casting roll and resolves through the campaign engine.");
    assert.equal(cast.begun.roll.targetSuccesses,entry.target);
    assert.equal(cast.begun.strain,entry.grade);
    const saved=await load(service,campaignId);
    assert.ok(saved.activeCharacter.spellAcquisitions[entry.spellId]);
    assert.equal(saved.party.length,0);
    rows.push({build:archetype,grade:entry.grade,startingRank,reachedRank,spellId:entry.spellId,apCost:spellLearningCostAP(entry.grade),target:cast.begun.roll.targetSuccesses,outcome:cast.begun.roll.outcome,strain:saved.activeCharacter.strain});
  }
  console.log("STAGE29 PROGRESSION GATES — five builds × Grades I/III/V");
  for(const row of rows)console.log(JSON.stringify(row));
  assert.equal(rows.length,15);
});

test("Grade V d10 utility replaces Grade IV d8 advantage instead of stacking and then applies once",async()=>{
  const seed=successSequenceSeed(3,6,[4,4]);
  const {campaignId,service,pcId}=await newCampaign("scholarMage",seed,6);
  await unlockAndLearn(service,campaignId,"divination","oracles_vigil");
  const gradeFive=spellById("thread_of_destiny");
  const learned=await service.dispatch(campaignId,"learnSpell",{
    spellId:gradeFive.id,sourceType:"mentor",sourceQuality:"rare",
    acquisition:"A master diviner teaches the culminating thread of destiny.",
  });
  assert.equal(learned.code,"spell-learned",learned.message);
  const gradeFour=spellById("oracles_vigil");
  const first=await castSpell(service,campaignId,gradeFour,pcId);
  assert.equal(first.begun.roll.outcome,"success");
  assert.equal(first.resolved.effect.bonusDie,"d8");
  await service.dispatch(campaignId,"recoverStrain",{hours:8,quiet:true,uninterrupted:true,safeLongRest:true});
  const second=await castSpell(service,campaignId,gradeFive,pcId);
  assert.equal(second.begun.gradeMasteryApplied,1);
  assert.equal(second.begun.roll.outcome,"success");
  assert.equal(second.resolved.effect.bonusDie,"d10");
  let saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.filter(row=>row.status==="available").length,1);
  assert.equal(saved.magicState.actionBenefits.filter(row=>row.status==="superseded").length,1);
  const action=await service.dispatch(campaignId,"submitPlayerAction",{
    action:"I follow the thread of destiny to interpret the keeper's hidden intent.",
    stakes:"The omen may be misunderstood and the lead could disappear.",
    check:{attribute:"Awareness",skill:"Insight",difficulty:"moderate"},
  });
  assert.equal(action.code,"action-resolved");
  assert.equal(action.check.magicBenefit.bonusDie,"d10");
  saved=await load(service,campaignId);
  assert.equal(saved.magicState.actionBenefits.filter(row=>row.status==="available").length,0);
  assert.equal(saved.magicState.actionBenefits.find(row=>row.spellId==="thread_of_destiny").status,"consumed");
  assert.equal(saved.magicState.actionBenefits.find(row=>row.spellId==="oracles_vigil").status,"superseded");
});
