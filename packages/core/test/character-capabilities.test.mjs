import test from "node:test";
import assert from "node:assert/strict";
import { createCampaignState } from "../src/campaign-state.mjs";
import {
  SKILL_TECHNIQUE_CATALOGUE, SPECIALIZATION_CATALOGUE,
  applySpecializationDieUpgrade, buildCharacterCapabilityProfile,
  commitSkillTechniqueUse, commitSpecializationPurchase,
  findApplicableSpecialization, previewSpecializationPurchase,
  validateSkillTechniqueSelection, validateSkillTechniqueUse,
} from "../src/character-capabilities.mjs";

function character(archetype="vanguard") {
  return createCampaignState({
    campaignId:"capability-fixture-"+archetype,
    campaignName:"Capability fixture",
    characterName:"Ilyra",
    archetype,
    seed:12345,
  }).activeCharacter;
}

test("the executable Skill Technique catalogue covers all nineteen Skills and both rank gates",()=>{
  assert.equal(SKILL_TECHNIQUE_CATALOGUE.length,76);
  const skills=[...new Set(SKILL_TECHNIQUE_CATALOGUE.map(row=>row.skill))];
  assert.equal(skills.length,19);
  for(const skill of skills){
    const rows=SKILL_TECHNIQUE_CATALOGUE.filter(row=>row.skill===skill);
    assert.equal(rows.filter(row=>row.tier==="Expert"&&row.rankRequired===4).length,2,skill+" Expert options");
    assert.equal(rows.filter(row=>row.tier==="Master"&&row.rankRequired===6).length,2,skill+" Master options");
    assert.ok(rows.every(row=>row.rulesText.length>0),skill+" technique text");
    assert.ok(new Set(rows.map(row=>row.id)).size===4,skill+" stable technique IDs");
  }
});

test("all five Early canonical characters resolve their chosen techniques and two Specializations",()=>{
  for(const archetype of ["vanguard","scout","scholarMage","envoy","fieldMedic"]){
    const pc=character(archetype);
    const profile=buildCharacterCapabilityProfile(pc);
    assert.equal(profile.skillTechniques.length,1,archetype+" starting Expert Technique");
    assert.equal(profile.specializations.length,2,archetype+" starting Specializations");
    for(const technique of profile.skillTechniques){
      assert.equal(technique.rankRequired,4);
      assert.equal(technique.tier,"Expert");
      assert.ok(technique.rulesText.length>0);
    }
    for(const specialization of profile.specializations){
      assert.equal(specialization.dieUpgradeSteps,1);
      assert.equal(specialization.costAP,4);
      assert.ok(specialization.techniqueText.length>0);
      assert.ok(specialization.scope.length>0);
    }
  }
  assert.equal(SPECIALIZATION_CATALOGUE.length,10);
});

test("Skill Technique advancement accepts only the correct Skill and Rank tier",()=>{
  assert.equal(validateSkillTechniqueSelection("Melee Weapons",4,"Exploit Opening").allowed,true);
  assert.equal(validateSkillTechniqueSelection("Melee Weapons",4,"Counterstroke").allowed,false);
  assert.equal(validateSkillTechniqueSelection("Defense",4,"Exploit Opening").allowed,false);
  assert.equal(validateSkillTechniqueSelection("Melee Weapons",6,"Exploit Opening").allowed,false);
  assert.equal(validateSkillTechniqueSelection("Melee Weapons",5,"Exploit Opening").allowed,false);
  assert.equal(validateSkillTechniqueSelection("Melee Weapons",5,undefined).allowed,true);
});

test("a Specialization upgrades one eligible Skill Die by one step and never above d12",()=>{
  const pc=character("vanguard");
  const applied=applySpecializationDieUpgrade({
    character:pc,skill:"Melee Weapons",specializationId:"swordplay",
    skillDice:[8,8],scopeEvidence:"I thrust with my sword and keep the blade between us",
  });
  assert.equal(applied.allowed,true);
  assert.deepEqual(applied.skillDice,[10,8]);
  assert.equal(applied.specialization.dieUpgraded,true);
  assert.equal(applied.specialization.techniqueName,"Guarded Cut");

  const capped=applySpecializationDieUpgrade({
    character:pc,skill:"Melee Weapons",specializationId:"swordplay",
    skillDice:[12,12],scopeEvidence:"sword thrust",
  });
  assert.equal(capped.allowed,true);
  assert.deepEqual(capped.skillDice,[12,12]);
  assert.equal(capped.specialization.dieUpgraded,false);

  const wrongScope=applySpecializationDieUpgrade({
    character:pc,skill:"Melee Weapons",specializationId:"swordplay",
    skillDice:[8,8],scopeEvidence:"I wrestle through the mud",
  });
  assert.equal(wrongScope.allowed,false);
  assert.equal(wrongScope.code,"specialization-scope-not-met");

  const wrongSkill=applySpecializationDieUpgrade({
    character:pc,skill:"Defense",specializationId:"swordplay",
    skillDice:[6],scopeEvidence:"sword thrust",
  });
  assert.equal(wrongSkill.allowed,false);
  assert.equal(wrongSkill.code,"specialization-skill-mismatch");
});

test("Specialization selection is scope-aware and rejects ambiguous packages",()=>{
  const medic=character("fieldMedic");
  const herb=findApplicableSpecialization(medic,"Medicine","identify an herbal plant and prepare a known remedy");
  assert.equal(herb.allowed,true);
  assert.equal(herb.specialization.id,"herbal-medicine");
  const triage=findApplicableSpecialization(medic,"Medicine","triage a serious injury and stop the bleeding");
  assert.equal(triage.allowed,true);
  assert.equal(triage.specialization.id,"trauma-care");
  const ambiguous=findApplicableSpecialization(medic,"Medicine","use herbal medical treatment for a bleeding injury");
  assert.equal(ambiguous.allowed,false);
  assert.equal(ambiguous.code,"specialization-choice-required");
});

test("Skill Technique use requires ownership, follows its trigger and enforces once-per-scene limits",()=>{
  const pc=character("vanguard");
  const valid=validateSkillTechniqueUse(pc,"Melee Weapons","Exploit Opening",{scene:{id:"scene-1"},chapter:{id:"chapter-1"}});
  assert.equal(valid.allowed,true);
  assert.equal(validateSkillTechniqueUse(pc,"Defense","Exploit Opening",{scene:{id:"scene-1"}}).allowed,false);
  assert.equal(validateSkillTechniqueUse(pc,"Melee Weapons","Counterstroke",{scene:{id:"scene-1"}}).allowed,false);

  const master=structuredClone(pc);
  master.skills["Melee Weapons"]=6;
  master.skillTechniques["Melee Weapons"][6]="Counterstroke";
  const state={scene:{id:"scene-1"},chapter:{id:"chapter-1"},capabilityState:{skillTechniqueUses:{}}};
  const choice=validateSkillTechniqueUse(master,"Melee Weapons","Counterstroke",state);
  assert.equal(choice.allowed,true);
  const notTriggered=commitSkillTechniqueUse(state,choice,{outcome:"failure",successes:0,targetSuccesses:1},"I defend and counter");
  assert.equal(notTriggered.triggerMet,false);
  assert.deepEqual(state.capabilityState.skillTechniqueUses,{});
  const retry=validateSkillTechniqueUse(master,"Melee Weapons","Counterstroke",state);
  assert.equal(retry.allowed,true);
  const triggered=commitSkillTechniqueUse(state,retry,{outcome:"success",successes:1,targetSuccesses:1},"I defend and counter");
  assert.equal(triggered.triggerMet,true);
  assert.equal(state.capabilityState.skillTechniqueUses[triggered.id][0],"scene-1");
  assert.equal(validateSkillTechniqueUse(master,"Melee Weapons","Counterstroke",state).code,"skill-technique-use-limit");
});

test("Specialization purchases cost four AP, require a trained parent Skill, and cannot be duplicated",()=>{
  const pc=character("vanguard");
  pc.ap=4;
  pc.skills.Insight=1;
  const preview=previewSpecializationPurchase(pc,"empathic-reading");
  assert.equal(preview.allowed,true);
  assert.equal(preview.costAP,4);
  const purchased=commitSpecializationPurchase(pc,"empathic-reading");
  assert.equal(purchased.allowed,true);
  assert.equal(pc.ap,0);
  assert.ok(pc.specializations.includes("empathic-reading"));
  assert.equal(previewSpecializationPurchase(pc,"Empathic Reading").allowed,false);

  const untrained=character("vanguard");
  untrained.ap=10;
  const blocked=previewSpecializationPurchase(untrained,"herbal-medicine");
  assert.equal(blocked.allowed,false);
  assert.ok(blocked.missing.some(item=>item.includes("Medicine Rank 1+")));
});
