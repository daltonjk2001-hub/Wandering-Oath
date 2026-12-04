import { resolvePoolCheck, buildPool, SKILL_DICE_BY_RANK } from "./dice.mjs";
import { applySpecializationDieUpgrade, findApplicableSpecialization } from "./character-capabilities.mjs";
import { advanceResourceHours } from "./resource-engine.mjs";
import { beginSoloRitual, recordCompletedRitualStage, beginNextRitualStage, protectRitualCheckpoint, applyRitualInterruption, endRitualInstance } from "../../abilities/src/ability-engine.mjs";
import {
  findCombatant, createInjuryRecord, injuryModifierForSkill,
  skillDiceAfterSeriousInjury, addRecoveryPoint,
} from "./combat-injury.mjs";
import {
  CORE_SPELL_LIBRARY, normalizeSpellDefinition,
  strainCapacityForResolve, overextendedThreshold,
  DEFAULT_MAGIC_SETTING_PROFILE, MAGIC_SETTING_PROFILES, MAGIC_TRADITIONS,
  MAGIC_SOURCE_TYPES, MAGIC_SOURCE_QUALITY, magicTraditionById, magicTraditionByName,
  magicTraditionPurchaseCost, spellLearningCostAP, SPELLCASTING_RANK_BY_GRADE,
  checkMagicSettingAccess, evaluateMagicRisk, normalizeMagicSettingProfile, MAGIC_NONE_SETTING_PROFILE,
} from "./magic.mjs";

const ok=(code,message,extra={})=>({allowed:true,code,message,...extra});
const no=(code,message,extra={})=>({allowed:false,code,message,...extra});
const safeText=(value,max=2000)=>typeof value==="string"&&value.trim().length>0&&value.length<=max;

export function initializeMagicState(state) {
 state.magicState??={spellLibrary:structuredClone(CORE_SPELL_LIBRARY),pendingCast:null,castSequence:0};
 state.magicState.spellLibrary??=[];
 if(!Array.isArray(state.magicState.spellLibrary))state.magicState.spellLibrary=[];
 const spellIds=new Set(state.magicState.spellLibrary.map(row=>row.id));
 for(const spell of CORE_SPELL_LIBRARY)if(!spellIds.has(spell.id))state.magicState.spellLibrary.push(structuredClone(spell));
 state.magicState.actionBenefits??=[];
 state.magicState.settingProfile??=structuredClone(DEFAULT_MAGIC_SETTING_PROFILE);
 state.magicState.settingProfile=normalizeMagicSettingProfile(state.magicState.settingProfile);
 if(state.campaignSpecification?.settings?.magicLevel==="none")state.magicState.settingProfile=structuredClone(MAGIC_NONE_SETTING_PROFILE);
 state.magicState.riskLedger??=[];state.magicState.castSequence??=0;
 if(!Object.hasOwn(state.magicState,"pendingCast"))state.magicState.pendingCast=null;
 state.magicState.ritualRecords??={};if(!Object.hasOwn(state.magicState,"pendingRitualId"))state.magicState.pendingRitualId=null;
 const pc=state.activeCharacter;
 if(pc){pc.magicTraditions??=[];pc.spellAcquisitions??={};for(const spellId of pc.knownSpells??[]){
  const spell=state.magicState.spellLibrary.find(row=>row.id===spellId);if(!spell||pc.spellAcquisitions[spellId])continue;
  const tradition=magicTraditionByName(spell.tradition);if(tradition&&!pc.magicTraditions.includes(tradition.id))pc.magicTraditions.push(tradition.id);
  pc.spellAcquisitions[spellId]={legacy:true,costAP:0,traditionId:tradition?.id??"unaligned",acquisition:"Carried forward from Stage 26; no AP charged retroactively."};
 }}
 return state.magicState;
}
export function activeMagicGuardBonus(entity) {
  return (entity?.magicEffects??[]).filter(effect=>effect.active!==false&&effect.type==="ward"&&(effect.remainingRounds===null||effect.remainingRounds>0))
    .reduce((sum,effect)=>sum+(effect.guardBonus??0),0);
}

export function addNpcMagicFields(state,npc,knownSpells=[]) {
  const library=initializeMagicState(state).spellLibrary;
  npc.attributes??={Might:2,Agility:2,Endurance:2,Intellect:1,Awareness:2,Presence:1,Resolve:2};
  npc.skills??={Spellcasting:0,Defense:0};
  npc.strain??=0;
  npc.strainCapacity=strainCapacityForResolve(npc.attributes.Resolve??2);
  npc.knownSpells=[...(Array.isArray(knownSpells)?knownSpells:[])].filter(id=>library.some(spell=>spell.id===id)).slice(0,30);
  npc.magicEffects??=[];
  npc.sustainedSpell??=null;
  return npc;
}

export function advanceMagicScene(state) {
  const entities=[state.activeCharacter,...(state.npcRoster??[])];
  for(const entity of entities) {
    const expired=(entity.magicEffects??[]).filter(effect=>effect.durationType==="scene");
    if(!expired.length)continue;
    const ids=new Set(expired.map(effect=>effect.id));
    entity.magicEffects=entity.magicEffects.filter(effect=>!ids.has(effect.id));
    for(const caster of entities)if(caster.sustainedSpell&&ids.has(caster.sustainedSpell.effectId))caster.sustainedSpell=null;
    event(state,"MagicSceneEffectsExpired","Scene-limited magical effects expire at the scene transition.",{targetId:entity.id,effectIds:[...ids]});
  }
  const currentSceneId=state.scene?.id??null;
  const magic=initializeMagicState(state);
  for(const benefit of magic.actionBenefits)if(benefit.status==="available"&&benefit.sceneId===currentSceneId){benefit.status="expired";benefit.expiredAt=new Date().toISOString();}
  for(const actor of state.encounter?.participants??[])syncActor(state,actor.id);
}

export function advanceMagicRound(state) {
  const entities=[state.activeCharacter,...(state.npcRoster??[])];
  for(const entity of entities) {
    entity.magicEffects??=[];
    const expired=[];
    for(const effect of entity.magicEffects) {
      if(Number.isInteger(effect.remainingRounds)) {
        effect.remainingRounds=Math.max(0,effect.remainingRounds-1);
        if(effect.remainingRounds===0) expired.push(effect.id);
      }
    }
    if(expired.length) {
      entity.magicEffects=entity.magicEffects.filter(effect=>!expired.includes(effect.id));
      for(const caster of entities) if(caster.sustainedSpell&&expired.includes(caster.sustainedSpell.effectId)) caster.sustainedSpell=null;
      event(state,"MagicEffectsExpired","One or more timed magical effects expire.",{targetId:entity.id,effectIds:expired});
    }
  }
  for(const actor of state.encounter?.participants??[]) syncActor(state,actor.id);
}

export function endMagicEncounter(state) {
  const entities=[state.activeCharacter,...(state.npcRoster??[])];
  for(const entity of entities) {
    const expired=(entity.magicEffects??[]).filter(effect=>effect.durationType==="rounds");
    if(!expired.length)continue;
    const ids=new Set(expired.map(effect=>effect.id));
    entity.magicEffects=entity.magicEffects.filter(effect=>!ids.has(effect.id));
    for(const caster of entities)if(caster.sustainedSpell&&ids.has(caster.sustainedSpell.effectId))caster.sustainedSpell=null;
    event(state,"MagicRoundEffectsExpired","Round-duration magical effects end when the structured encounter closes.",{targetId:entity.id,effectIds:[...ids]});
  }
  for(const actor of state.encounter?.participants??[])syncActor(state,actor.id);
}


function event(state,type,summary,data={}) {
  state.eventSequence=(state.eventSequence??0)+1;
  const row={id:state.campaignId+":event:"+state.eventSequence,sequence:state.eventSequence,type,summary,data:structuredClone(data),at:new Date().toISOString()};
  state.domainEvents??=[];state.domainEvents.push(row);state.meta.updatedAt=row.at;return row;
}
function journal(state,kind,text,details={}) {
  state.journal??=[];
  const row={id:state.campaignId+":journal:"+(state.journal.length+1),kind,text,details:structuredClone(details),at:new Date().toISOString(),sceneId:state.scene?.id??null,chapterId:state.chapter?.id??null};
  state.journal.push(row);if(state.journal.length>1000)state.journal.splice(0,state.journal.length-1000);return row;
}
function casterRecord(state,id) {
  if(id===state.activeCharacter.id)return state.activeCharacter;
  return state.npcRoster.find(row=>row.id===id&&row.present!==false)??null;
}
function syncActor(state,id) {
  const entity=casterRecord(state,id),actor=findCombatant(state.encounter,id);
  if(!entity||!actor)return;
  actor.strain=entity.strain??0;
  actor.strainCapacity=strainCapacityForResolve(entity.attributes?.Resolve??actor.attributes?.Resolve??2);
  actor.knownSpells=structuredClone(entity.knownSpells??[]);
  actor.magicEffects=structuredClone(entity.magicEffects??[]);
  actor.sustainedSpell=structuredClone(entity.sustainedSpell??null);
  actor.magicalGuardBonus=activeMagicGuardBonus(entity);
}
function spellById(state,id) {
  return initializeMagicState(state).spellLibrary.find(spell=>spell.id===id)??null;
}
function knows(caster,id){return (caster?.knownSpells??[]).includes(id);}
function permissionFor(caster,spell,payload={}) {
  if(spell.grade<4)return {allowed:true};
  const p=spell.permission;
  if(!p||!safeText(p.details,300))return {allowed:false,code:"high-grade-permission-required",message:"Grade IV–V magic requires explicit permission recorded in the spell definition."};
  if(p.kind==="ability"&&!(caster.ownedAbilities??[]).includes(p.abilityId))return {allowed:false,code:"spell-ability-gate-missing",message:"The caster does not own the ability required by this spell."};
  if(p.kind==="ritual"&&spell.actionTime!=="ritual")return {allowed:false,code:"spell-ritual-permission-required",message:"This Grade IV–V spell has ritual-only permission and cannot be cast as a Main Action."};
  if(p.kind==="special-opportunity"&&payload.permissionSatisfied!==true)return {allowed:false,code:"spell-opportunity-not-confirmed",message:"The recorded special opportunity must be explicitly present before this spell can be attempted."};
  return {allowed:true};
}
function missingComponents(spell,available) {
  const have=new Set(Array.isArray(available)?available:[]);
  return spell.components.filter(x=>!have.has(x));
}
function allyTarget(state,caster,target) {
  if(caster.id===target.id)return true;
  const targetNpc=state.npcRoster.find(row=>row.id===target.id);
  const casterNpc=state.npcRoster.find(row=>row.id===caster.id);
  if(!casterNpc)return targetNpc?.willing===true;
  return casterNpc.willing===true&&(target.id===state.activeCharacter.id||targetNpc?.willing===true);
}
function validateTarget(state,caster,spell,payload) {
  const targetId=payload.targetId??(spell.targetRule==="enemy"?null:caster.id);
  const target=targetId?casterRecord(state,targetId):null;
  if(!target)return {allowed:false,code:"spell-target-required",message:"Choose a present, valid target for this spell."};
  if(spell.targetRule==="self"&&target.id!==caster.id)return {allowed:false,code:"spell-self-target-only",message:"This spell can target only its caster."};
  if(["ally","selfOrAlly","injury"].includes(spell.targetRule)&&!allyTarget(state,caster,target))return {allowed:false,code:"spell-ally-consent-required",message:"This spell requires the caster or a willing ally as its target."};
  if(spell.targetRule==="enemy") {
    if(!state.encounter?.active)return {allowed:false,code:"hostile-spell-requires-encounter",message:"A hostile magical attack requires a structured encounter."};
    const from=findCombatant(state.encounter,caster.id),to=findCombatant(state.encounter,target.id);
    if(!from||!to||from.kind===to.kind||to.incapacitated)return {allowed:false,code:"invalid-hostile-spell-target",message:"Choose a present, conscious opposing combatant."};
  }
  if(spell.targetRule==="injury") {
    const wound=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
    if(!wound)return {allowed:false,code:"spell-injury-target-required",message:"Choose an active injury for this healing spell."};
    if(wound.severity==="Life-Threatening")return {allowed:false,code:"healing-grade-insufficient",message:"This spell grants Recovery Points; it cannot stabilize a Life-Threatening injury."};
  }
  if(state.encounter?.active) {
    const to=findCombatant(state.encounter,target.id),from=findCombatant(state.encounter,caster.id);
    if(!to||!from)return {allowed:false,code:"spell-target-not-in-encounter",message:"The target must be present in the current encounter."};
    if(target.id!==caster.id&&spell.targetRule!=="enemy"&&spell.targetRule!=="any"&&!allyTarget(state,caster,target))return {allowed:false,code:"spell-target-not-ally",message:"This spell cannot affect that combatant."};
    const band=caster.id===state.activeCharacter.id?to.rangeFromPc:from.rangeFromPc;
    if(target.id!==caster.id&&!spell.rangeBands.includes(band))return {allowed:false,code:"spell-target-out-of-range",message:"The target is at "+band+" range; this spell requires "+spell.rangeBands.join(", ")+ "."};
  } else if(target.id!==caster.id&&spell.targetRule!=="injury"&&!allyTarget(state,caster,target)) {
    return {allowed:false,code:"spell-target-not-ally",message:"Outside combat, this spell can affect only the caster or a willing ally."};
  }
  return {allowed:true,targetId,target};
}
function casterPool(state,caster,spell) {
  const attributeRank=caster.attributes?.[spell.attribute??"Intellect"],skillRank=caster.skills?.Spellcasting,resolveRank=caster.attributes?.Resolve;
  if(!Number.isInteger(attributeRank)||!Number.isInteger(skillRank)||!Number.isInteger(resolveRank))return {allowed:false,code:"spellcasting-traits-missing",message:"Valid Attribute, Resolve, and Spellcasting ranks are required."};
  const injury=injuryModifierForSkill(caster.injuries,"Spellcasting");
  if(injury.blocked)return {allowed:false,code:"spellcasting-injury-restricted",message:injury.reason};
  let dice=[...SKILL_DICE_BY_RANK[skillRank]],specializationRecord=null;
  if(injury.downgradeOneDie)dice=skillDiceAfterSeriousInjury(dice);
  if(caster.id===state.activeCharacter.id){
    const evidence=[spell.name,spell.description,spell.tradition,spell.effect?.element,spell.effect?.type,Array.isArray(spell.tags)?spell.tags.join(" "):spell.tags??""].join(" ");
    const choice=findApplicableSpecialization(caster,"Spellcasting",evidence);
    if(!choice.allowed)return {allowed:false,code:choice.code,message:choice.message};
    if(choice.specialization){
      const applied=applySpecializationDieUpgrade({character:caster,skill:"Spellcasting",specializationId:choice.specialization.id,skillDice:dice,scopeEvidence:evidence});
      if(!applied.allowed)return {allowed:false,code:applied.code,message:applied.message};
      dice=applied.skillDice;specializationRecord=applied.specialization;
    }
  }
  const capacity=strainCapacityForResolve(resolveRank),threshold=overextendedThreshold(resolveRank),strain=caster.strain??0;
  const overextended=strain>threshold&&strain<capacity;
  if(overextended) {
    if(!dice.length)return {allowed:false,code:"overextended-without-skill-die",message:"Strain is above the Overextended threshold, but no Spellcasting Skill Die can be downgraded. Recover Strain or wait before casting."};
    dice=skillDiceAfterSeriousInjury(dice);
  }
  return {allowed:true,attributeRank,skillRank,skillDice:dice,capacity,threshold,overextended,specialization:specializationRecord};
}
function payStrain(state,caster,spell) {
  caster.strain=(caster.strain??0)+spell.strainCost;
  caster.strainCapacity=strainCapacityForResolve(caster.attributes.Resolve);
  syncActor(state,caster.id);
}
function removeSustained(state,caster,reason) {
  if(!caster?.sustainedSpell)return null;
  const prior=caster.sustainedSpell,target=casterRecord(state,prior.targetId);
  if(target)target.magicEffects=(target.magicEffects??[]).filter(effect=>effect.id!==prior.effectId);
  caster.sustainedSpell=null;syncActor(state,prior.targetId);syncActor(state,caster.id);
  event(state,"SustainedSpellEnded",prior.spellName+" ends: "+reason+".",{casterId:caster.id,effectId:prior.effectId,targetId:prior.targetId,reason});
  return prior;
}

function defineSpell(state,payload) {
  const magic=initializeMagicState(state);let spell;
  try{spell=normalizeSpellDefinition(payload.spell);}catch(error){return no("invalid-spell-definition",error.message);}
  if(magic.spellLibrary.some(row=>row.id===spell.id))return no("spell-id-already-defined","A spell with this ID already exists in the campaign library.");
  magic.spellLibrary.push(spell);
  event(state,"SpellDefined",spell.name+" is added to the campaign spell library.",{spellId:spell.id,grade:spell.grade,effectType:spell.effect.type});
  journal(state,"system","Spell defined: "+spell.name+" (Grade "+spell.grade+", "+spell.requiredSuccesses+" successes, "+spell.strainCost+" Strain).");
  return ok("spell-defined",spell.name+" added to the spell library.",{spell});
}
function settingAccess(state,spell,payload={},sourceQuality=null,caster=null) {
 const magic=initializeMagicState(state);
 let authorizationConfirmed=payload.authorizationConfirmed===true;
 let exceptionConfirmed=payload.exceptionConfirmed===true;
 let authorityRecord=payload.authorityRecord??"";
 let profile=state.campaignSpecification?.settings?.magicLevel==="none" ? MAGIC_NONE_SETTING_PROFILE : magic.settingProfile;
 if(sourceQuality===null&&caster&&caster.id!==state.activeCharacter.id){
  const authority=caster.magicAuthorization??{};
  authorizationConfirmed=authorizationConfirmed||authority.authorizationConfirmed===true;
  exceptionConfirmed=exceptionConfirmed||authority.exceptionConfirmed===true;
  if(!authorityRecord&&authority.authorityRecord)authorityRecord=authority.authorityRecord;
 }
 if(sourceQuality===null&&caster?.id===state.activeCharacter.id){
  const acquisition=caster.spellAcquisitions?.[spell.id];
  if(acquisition?.authorization==="confirmed")authorizationConfirmed=true;
  if(acquisition?.authorization==="exception")exceptionConfirmed=true;
  if(!authorityRecord&&acquisition?.authorityRecord)authorityRecord=acquisition.authorityRecord;
  // Stage 26 spellbooks remain usable without retroactive grade or source restrictions;
  // current campaign laws still apply unless that spell already carries recorded authority.
  if(acquisition?.legacy)profile={...profile,gradeCeiling:5,availability:"abundant"};
 }
 return checkMagicSettingAccess(profile,{grade:spell.grade,sourceQuality,authorizationConfirmed,exceptionConfirmed,authorityRecord});
}
function pcHasTradition(state,caster,spell) {
 if(caster.id!==state.activeCharacter.id)return true;
 const tradition=magicTraditionByName(spell.tradition);return Boolean(tradition&&(caster.magicTraditions??[]).includes(tradition.id));
}
function grantMagicActionBenefit(state,spell,target,effect) {
 if(!effect?.bonusSkill||!effect?.bonusDie)return null;
 const magic=initializeMagicState(state);
 for(const prior of magic.actionBenefits)if(prior.status==="available"&&prior.recipientId===target.id){prior.status="superseded";prior.supersededAt=new Date().toISOString();}
 const record={
  id:state.campaignId+":magic-benefit:"+(magic.actionBenefits.length+1),
  recipientId:target.id,recipientName:target.name,spellId:spell.id,spellName:spell.name,
  skill:effect.bonusSkill,bonusDie:effect.bonusDie,sceneId:state.scene?.id??null,
  status:"available",usesRemaining:1,createdAt:new Date().toISOString(),
 };
 magic.actionBenefits.push(record);
 event(state,"MagicActionBenefitGranted",spell.name+" prepares a one-use "+effect.bonusDie+" bonus for "+target.name+"'s next "+effect.bonusSkill+" check.",{benefitId:record.id,recipientId:target.id,skill:record.skill,bonusDie:record.bonusDie});
 journal(state,"system",target.name+" gains one "+effect.bonusDie+" bonus die on their next "+effect.bonusSkill+" check this scene from "+spell.name+".",{benefitId:record.id,spellId:spell.id});
 return record;
}
function replaceActiveWards(state,target,newSpell) {
 const active=(target.magicEffects??[]).filter(effect=>effect.type==="ward"&&effect.active!==false&&(effect.remainingRounds===null||effect.remainingRounds>0));
 if(!active.length)return [];
 const ids=new Set(active.map(effect=>effect.id));
 target.magicEffects=(target.magicEffects??[]).filter(effect=>!ids.has(effect.id));
 const entities=[state.activeCharacter,...(state.npcRoster??[])];
 for(const entity of entities)if(entity.sustainedSpell&&ids.has(entity.sustainedSpell.effectId)){
  entity.sustainedSpell=null;
  syncActor(state,entity.id);
 }
 syncActor(state,target.id);
 event(state,"MagicWardReplaced","An existing ward on "+target.name+" is replaced by "+newSpell.name+"; magical Guard effects do not stack.",{targetId:target.id,newSpellId:newSpell.id,replacedEffectIds:[...ids]});
 journal(state,target.name+"'s previous ward is replaced by "+newSpell.name+"; only the newest ward applies.");
 return [...ids];
}
function registerMagicRisk(state,caster,spell,trigger) {
 const magic=initializeMagicState(state),risk=evaluateMagicRisk(magic.settingProfile,spell,trigger);if(!risk)return null;
 const record={id:state.campaignId+":magic-risk:"+(magic.riskLedger.length+1),casterId:caster?.id??null,casterName:caster?.name??"Unknown caster",spellId:spell.id,spellName:spell.name,sceneId:state.scene?.id??null,createdAt:new Date().toISOString(),status:"open",...structuredClone(risk)};
 magic.riskLedger.push(record);event(state,"MagicRiskTriggered",record.consequence,{riskId:record.id,casterId:record.casterId,spellId:spell.id,trigger,level:record.level,kind:record.kind,scope:record.scope});
 journal(state,"director","Magic risk: "+record.consequence,{riskId:record.id,level:record.level,trigger,spellId:spell.id});return record;
}
function setMagicSettingProfile(state,payload) {
 const magic=initializeMagicState(state);
 if(state.campaignSpecification?.settings?.magicLevel==="none")return no("magic-prohibited-by-setting","The reviewed Campaign Specification sets Magic: None; campaign magic rules cannot be overridden.");
 if(magic.pendingCast||magic.pendingRitualId||state.encounter?.active)return no("magic-setting-change-blocked","Change the magic profile only between encounters and with no pending magical working.");
 const profile=MAGIC_SETTING_PROFILES.find(row=>row.id===payload.profileId);if(!profile)return no("unknown-magic-setting-profile","Choose a published magic setting profile.");
 const before=magic.settingProfile;magic.settingProfile=structuredClone(profile);
 event(state,"MagicSettingProfileChanged","Campaign magic rules change to "+profile.name+".",{from:before.id,to:profile.id,profile});
 journal(state,"system","Campaign magic profile: "+profile.name+". "+profile.description);
 return ok("magic-setting-profile-changed","Campaign magic availability, regulation, and risk rules updated.",{settingProfile:magic.settingProfile});
}
function resolveMagicRisk(state,payload) {
 const magic=initializeMagicState(state);
 const risk=magic.riskLedger.find(row=>row.id===payload.riskId);
 if(!risk)return no("magic-risk-not-found","The selected magical risk record does not exist.");
 if(risk.status!=="open")return no("magic-risk-already-resolved","This magical risk has already been resolved.");
 if(!safeText(payload.resolution,600))return no("magic-risk-resolution-required","Describe how the magical consequence was addressed in the fiction.");
 risk.status="resolved";risk.resolution=payload.resolution.trim();risk.resolvedAt=new Date().toISOString();
 event(state,"MagicRiskResolved",risk.spellName+" magical risk is resolved.",{riskId:risk.id,kind:risk.kind,level:risk.level,resolution:risk.resolution});
 journal(state,"system","Magical risk addressed: "+risk.resolution,{riskId:risk.id,kind:risk.kind,level:risk.level});
 return ok("magic-risk-resolved","The magical consequence is recorded as resolved.",{riskId:risk.id,status:risk.status});
}
function unlockMagicTradition(state,payload) {
 const magic=initializeMagicState(state),pc=state.activeCharacter;
 if(state.campaignSpecification?.settings?.magicLevel==="none")return no("magic-prohibited-by-setting","This campaign's Magic: None setting prohibits magical traditions.");
 if(magic.pendingCast||magic.pendingRitualId||state.encounter?.active)return no("tradition-purchase-blocked","Traditions can be purchased only between encounters and outside pending magical workings.");
 const tradition=magicTraditionById(payload.traditionId)||magicTraditionByName(payload.tradition);
 if(!tradition)return no("unknown-magic-tradition","Choose a published magical tradition.");
 pc.magicTraditions??=[];if(pc.magicTraditions.includes(tradition.id))return no("magic-tradition-already-known","The character already has access to this tradition.");
 if((pc.skills?.Spellcasting??0)<1)return no("tradition-spellcasting-prerequisite","Spellcasting Rank 1 is required to enter a magical tradition.");
 const costAP=magicTraditionPurchaseCost(pc.magicTraditions.length);
 if(!Number.isFinite(pc.ap)||pc.ap<costAP)return no("insufficient-ap","Unlocking this tradition costs "+costAP+" AP.",{costAP,availableAP:pc.ap});
 pc.ap-=costAP;pc.magicTraditions.push(tradition.id);
 event(state,"MagicTraditionUnlocked",pc.name+" enters the "+tradition.name+" tradition.",{characterId:pc.id,traditionId:tradition.id,costAP,remainingAP:pc.ap});
 journal(state,"system",pc.name+" unlocks "+tradition.name+" for "+costAP+" AP.");
 return ok("magic-tradition-unlocked",tradition.name+" tradition unlocked.",{tradition,costAP,remainingAP:pc.ap,traditions:[...pc.magicTraditions]});
}
function learnSpell(state,payload) {
 initializeMagicState(state);
 const caster=casterRecord(state,payload.casterId??state.activeCharacter.id);
 if(!caster)return no("spell-learner-not-found","The named learner is not present.");
 if(caster.id!==state.activeCharacter.id)return no("npc-spellbook-director-assignment","NPC spellbooks are assigned by the campaign Director; NPCs do not spend player AP.");
 const spell=spellById(state,payload.spellId);if(!spell)return no("spell-not-in-library","The selected spell is not in the campaign spell library.");
 if(!safeText(payload.acquisition,300))return no("spell-acquisition-required","Record how the character learned or acquired this spell.");
 caster.knownSpells??=[];caster.magicTraditions??=[];caster.spellAcquisitions??={};
 if(caster.knownSpells.includes(spell.id))return no("spell-already-known","This character has already learned that spell.");
 const tradition=magicTraditionByName(spell.tradition);
 if(!tradition||!caster.magicTraditions.includes(tradition.id))return no("magic-tradition-not-unlocked","Unlock the "+spell.tradition+" tradition first.");
 if(!MAGIC_SOURCE_TYPES.includes(payload.sourceType))return no("spell-source-type-required","Choose a source type.");
 if(!MAGIC_SOURCE_QUALITY.includes(payload.sourceQuality))return no("spell-source-quality-required","Choose common, rare, or unique source quality.");
 const access=settingAccess(state,spell,payload,payload.sourceQuality);if(!access.allowed)return no(access.code,access.message);
 const requiredRank=SPELLCASTING_RANK_BY_GRADE[spell.grade-1],rank=caster.skills?.Spellcasting??0;
 if(rank<requiredRank)return no("spellcasting-rank-insufficient","Grade "+spell.grade+" spells require Spellcasting Rank "+requiredRank+".",{requiredRank,currentRank:rank});
 const permission=permissionFor(caster,spell,payload);if(!permission.allowed)return no(permission.code,permission.message);
 const costAP=spellLearningCostAP(spell.grade);
 if(!Number.isFinite(caster.ap)||caster.ap<costAP)return no("insufficient-ap","Learning a Grade "+spell.grade+" spell costs "+costAP+" AP.",{costAP,availableAP:caster.ap});
 caster.ap-=costAP;caster.knownSpells.push(spell.id);
 caster.spellAcquisitions[spell.id]={legacy:false,costAP,traditionId:tradition.id,sourceType:payload.sourceType,sourceQuality:payload.sourceQuality,acquisition:payload.acquisition.trim(),authorization:payload.authorizationConfirmed===true?"confirmed":payload.exceptionConfirmed===true?"exception":"not-required",authorityRecord:safeText(payload.authorityRecord,300)?payload.authorityRecord.trim():null,learnedAt:new Date().toISOString()};
 syncActor(state,caster.id);
 event(state,"SpellLearned",caster.name+" learns "+spell.name+".",{casterId:caster.id,spellId:spell.id,grade:spell.grade,traditionId:tradition.id,costAP,remainingAP:caster.ap,sourceType:payload.sourceType,sourceQuality:payload.sourceQuality,acquisition:payload.acquisition.trim()});
 journal(state,"system",caster.name+" learns "+spell.name+" from a "+payload.sourceQuality+" "+payload.sourceType+" source for "+costAP+" AP: "+payload.acquisition.trim()+".");
 return ok("spell-learned",spell.name+" is now in "+caster.name+"'s spellbook.",{knownSpells:[...caster.knownSpells],costAP,remainingAP:caster.ap,tradition:tradition.name});
}
function beginSpellCast(state,payload) {
  const magic=initializeMagicState(state);
  if(magic.pendingCast||magic.pendingRitualId)return no("spell-cast-already-pending","Resolve, counter, or interrupt the pending magical working before beginning another cast.");
  if(!state.chapter.active||!state.scene||state.scene.status!=="active")return no("scene-not-active","Spellcasting requires an active chapter and scene.");
  const casterId=payload.casterId??state.activeCharacter.id,caster=casterRecord(state,casterId);
  if(!caster)return no("spell-caster-not-found","The named caster is not present in this campaign.");
  if(!safeText(payload.stakes,600))return no("spell-stakes-required","Declare the risk before beginning the spell.");
  if(caster.incapacitated===true||(caster.injuries??[]).some(row=>row.status==="active"&&row.severity==="Life-Threatening"))return no("spell-caster-incapacitated","An incapacitated character cannot begin a spell.");
  const combat=state.encounter?.active?state.encounter:null,actor=combat?findCombatant(combat,casterId):null;
  if(combat&&(!actor||combat.activeActorId!==casterId))return no("not-caster-turn","Only the active combatant may begin a Main Action spell.");
  if(!combat&&casterId!==state.activeCharacter.id)return no("npc-spellcasting-outside-turn","NPC spellcasting resolves during that NPC's structured encounter turn.");
  if(actor&&!actor.actions.mainActionAvailable)return no("main-action-spent","The caster has already spent the Main Action this turn.");
  const spell=spellById(state,payload.spellId);
  if(!spell||!knows(caster,spell.id))return no("spell-not-known","The caster has not learned this spell.");
  if(!pcHasTradition(state,caster,spell))return no("magic-tradition-not-unlocked","The caster lacks access to this spell tradition.");
  const setting=settingAccess(state,spell,payload,null,caster);if(!setting.allowed)return no(setting.code,setting.message);
  if(spell.actionTime!=="main")return no("spell-action-type-mismatch","Reaction and ritual spells cannot be started as ordinary Main Action casts.");
  const permission=permissionFor(caster,spell,payload);if(!permission.allowed)return no(permission.code,permission.message);
  const missing=missingComponents(spell,payload.availableComponents);
  if(missing.length)return no("spell-components-missing","Required components are unavailable: "+missing.join(", ")+".",{missingComponents:missing});
  const pool=casterPool(state,caster,spell);if(!pool.allowed)return no(pool.code,pool.message);
  caster.strain??=0;caster.strainCapacity=pool.capacity;
  if(caster.strain>=pool.capacity)return no("caster-overloaded","The caster is Overloaded and must reduce Strain below Capacity before starting another spell.",{strain:caster.strain,capacity:pool.capacity});
  if(caster.strain+spell.strainCost>pool.capacity)return no("strain-capacity-exceeded","This spell would exceed the caster's Strain Capacity.",{strain:caster.strain,strainCost:spell.strainCost,capacity:pool.capacity});
  const checkedTarget=validateTarget(state,caster,spell,payload);
  if(!checkedTarget.allowed)return no(checkedTarget.code,checkedTarget.message,checkedTarget);
  const target=checkedTarget.target,targetId=checkedTarget.targetId;
  if(spell.effect.type==="damage"&&!combat)return no("hostile-spell-requires-encounter","Magical attacks require structured combat for defense and damage resolution.");
  if(spell.effect.type==="healing") {
    const wound=(target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
    if(!wound||wound.severity==="Life-Threatening")return no("healing-target-no-longer-eligible","Choose an eligible active injury; this spell cannot treat Life-Threatening harm.");
  }
  const targetActor=combat?findCombatant(combat,targetId):null;
  let defenseValue=0,defenseRoll=null,nextRng=state.rng.state,drawCount=0,wardPierceApplied=0;
  if(spell.effect.type==="damage") {
    if(!targetActor)return no("spell-target-not-in-encounter","A hostile target must be an active combatant.");
    const magicalGuard=targetActor.magicalGuardBonus??0;wardPierceApplied=Math.min(magicalGuard,spell.effect.wardPierce??0);defenseValue=(targetActor.passiveGuard??0)+magicalGuard-wardPierceApplied;
    if(payload.defenseMode==="active") {
      if(!targetActor.actions.reactionAvailable)return no("reaction-unavailable","The target has already spent its Reaction.");
      const defenseModifier=injuryModifierForSkill(targetActor.injuries,"Defense");
      if(defenseModifier.blocked)return no("active-defense-restricted",defenseModifier.reason);
      const defenseAttribute=payload.defenseAttribute==="Might"?"Might":"Agility";
      const defenseRank=targetActor.attributes?.[defenseAttribute],defenseSkill=targetActor.skills?.Defense??0;
      if(!Number.isInteger(defenseRank))return no("defense-attribute-missing","The target has no valid Defense Attribute.");
      const defenseSkillDice=defenseModifier.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[defenseSkill]):undefined;
      defenseRoll=resolvePoolCheck({attributeRank:defenseRank,skillRank:defenseSkill,targetSuccesses:1,rngState:nextRng,skillDiceOverride:defenseSkillDice});
      nextRng=defenseRoll.rngState;drawCount+=defenseRoll.rolls.length;defenseValue=defenseRoll.successes+(targetActor.magicalGuardBonus??0)-wardPierceApplied;
    }
  }
  const gradeMasteryApplied=spell.grade===5&&pool.skillRank>=6?1:0;
  const required=Math.max(1,spell.requiredSuccesses-wardPierceApplied-gradeMasteryApplied,spell.effect.type==="damage"?defenseValue+1:0);
  const dice=buildPool(pool.attributeRank,pool.skillRank,{skillDiceOverride:pool.skillDice});
  if(dice.length*2<required)return no("spell-mathematically-impossible","The target exceeds the caster's maximum possible pool result; no Strain, action slot, Reaction, or RNG is spent.",{maximumPossibleSuccesses:dice.length*2,targetSuccesses:required});
  const roll=resolvePoolCheck({attributeRank:pool.attributeRank,skillRank:pool.skillRank,targetSuccesses:required,partialAllowed:Boolean(spell.partialEffect),rngState:nextRng,skillDiceOverride:pool.skillDice});
  if(!roll.possible)return no("spell-mathematically-impossible","This spell cannot be resolved by the declared pool; no resources are spent.",{maximumPossibleSuccesses:roll.maximumPossibleSuccesses,targetSuccesses:required});
  if(roll.outcome!=="automatic"){nextRng=roll.rngState;drawCount+=roll.rolls.length;}
  state.rng.state=nextRng;state.rng.drawCount+=drawCount;
  payStrain(state,caster,spell);
  if(actor){actor.actions.mainActionAvailable=false;if(payload.defenseMode==="active"&&targetActor)targetActor.actions.reactionAvailable=false;if(actor.kind==="pc")state.abilityState.mainActionSpent=true;}
  if(spell.concentration)removeSustained(state,caster,"replaced by a new sustained spell cast");
  magic.castSequence+=1;
  const castId=state.campaignId+":spell-cast:"+magic.castSequence;
  magic.pendingCast={id:castId,casterId,casterName:caster.name,casterKind:casterId===state.activeCharacter.id?"pc":"npc",spell:structuredClone(spell),targetId,injuryId:payload.injuryId??null,stakes:String(payload.stakes??"").trim(),roll:{outcome:roll.outcome,successes:roll.successes,targetSuccesses:roll.targetSuccesses,rolls:roll.rolls,dice:roll.dice,surgePoints:roll.surgePoints},defenseValue,wardPierceApplied,gradeMasteryApplied,defenseMode:payload.defenseMode==="active"?"active":"passive",defenseRoll:defenseRoll?{successes:defenseRoll.successes,rolls:defenseRoll.rolls}:null,status:"pending",createdRound:combat?.round??null,createdAt:new Date().toISOString(),strainPaid:spell.strainCost};
  event(state,"SpellCastBegun",caster.name+" begins casting "+spell.name+".",{castId,casterId,targetId,spellId:spell.id,grade:spell.grade,strainPaid:spell.strainCost,strain:caster.strain,capacity:pool.capacity,roll:magic.pendingCast.roll,defenseValue,wardPierceApplied,gradeMasteryApplied});
  journal(state,"roll",caster.name+" begins "+spell.name+": "+roll.outcome.toUpperCase()+" ("+roll.successes+"/"+roll.targetSuccesses+" successes); "+spell.strainCost+" Strain paid.",{castId,spellId:spell.id,roll:magic.pendingCast.roll,strain:caster.strain,strainCapacity:pool.capacity});
  return ok("spell-cast-pending",spell.name+" is pending resolution. Strain and the Main Action are already committed.",{castId,roll:magic.pendingCast.roll,strain:caster.strain,strainCapacity:pool.capacity,wardPierceApplied,gradeMasteryApplied});
}

function resolveSpellCast(state,payload) {
  const magic=initializeMagicState(state),pending=magic.pendingCast;
  if(!pending)return no("no-pending-spell","There is no spell waiting to resolve.");
  if(payload.castId&&payload.castId!==pending.id)return no("pending-cast-mismatch","The requested cast is not the pending spell.");
  const caster=casterRecord(state,pending.casterId);
  if(!caster)return no("spell-caster-not-found","The caster no longer exists.");
  const spell=pending.spell,roll=pending.roll;
  const wardPierceApplied=pending.wardPierceApplied??0;
  const fullSuccess=roll.outcome==="success"||roll.outcome==="automatic";
  const partial=roll.outcome==="partial"&&Boolean(spell.partialEffect);
  if(!fullSuccess&&!partial) {
    magic.pendingCast=null;
    const riskRecord=registerMagicRisk(state,caster,spell,"failed");
    event(state,"SpellCastFailed",caster.name+"'s "+spell.name+" fails; its Strain cost remains paid.",{castId:pending.id,spellId:spell.id,casterId:caster.id,targetId:pending.targetId,roll,strainPaid:pending.strainPaid,riskRecord});
    journal(state,"director",spell.name+" fails. Its "+pending.strainPaid+" Strain remains spent; no magical effect occurs."+(riskRecord?" "+riskRecord.consequence:""));
    return ok("spell-cast-failed","The spell fails. Its Strain and Main Action are not refunded."+(riskRecord?" "+riskRecord.consequence:""),{strain:caster.strain,riskRecord});
  }
  const effect=partial?spell.partialEffect:spell.effect;
  let impactSurge=0,durationBonus=0,surgeUsed=null;
  const marginEnhancementsUsed=[];
  const marginAboveTarget=roll.successes-roll.targetSuccesses;
  const applyMarginEnhancement=option=>{
    if(option==="increaseImpact"&&effect.type==="damage"){impactSurge+=1;marginEnhancementsUsed.push(option);}
    else if(option==="extendDuration"&&effect.type==="ward"){durationBonus+=1;marginEnhancementsUsed.push(option);}
  };
  if(fullSuccess&&marginAboveTarget>=1&&spell.marginEnhancements?.strong)applyMarginEnhancement(spell.marginEnhancements.strong);
  if(fullSuccess&&marginAboveTarget>=3&&spell.marginEnhancements?.exceptional)applyMarginEnhancement(spell.marginEnhancements.exceptional);
  if(payload.surgeOption) {
    if(!fullSuccess||(roll.surgePoints??0)<1||!spell.surgeOptions.includes(payload.surgeOption))return no("invalid-spell-surge-option","That Surge option is unavailable for this outcome or no Surge Point was rolled.");
    surgeUsed=payload.surgeOption;
    if(surgeUsed==="increaseImpact"&&effect.type==="damage")impactSurge+=1;
    else if(surgeUsed==="extendDuration"&&effect.type==="ward")durationBonus+=1;
    else return no("spell-surge-effect-mismatch","The selected Surge option does not match this spell's effect.");
  }
  const target=casterRecord(state,pending.targetId);
  if(!target)return no("spell-target-disappeared","The spell target is no longer present; the pending cast remains unresolved.");
  let effectResult={type:effect.type,partial};
  if(effect.type==="damage") {
    const defender=findCombatant(state.encounter,pending.targetId);
    if(!defender||defender.incapacitated)return no("spell-target-incapacitated","The target is no longer a valid combatant; the cast remains pending.");
    const hit=roll.successes>pending.defenseValue,margin=hit?roll.successes-pending.defenseValue:0;
    const impactBonus=0,harm=hit?Math.max(0,effect.impact+impactSurge):0;
    let injury=null;
    if(harm>0) {
      const injuryId=state.campaignId+":injury:"+(state.eventSequence+1);
      injury=createInjuryRecord({id:injuryId,harm,bodyArea:"magical",tags:["magical"],affectedSkills:[],cause:spell.name,day:state.worldTime.day,sceneId:state.scene?.id??null});
      if(injury){target.injuries??=[];target.injuries.push(injury);defender.injuries=target.injuries;if(injury.severity==="Life-Threatening"){defender.incapacitated=true;defender.conscious=false;if(defender.kind==="pc")target.incapacitated=true;}}
    }
    effectResult={type:"damage",partial,hit,margin,impact:effect.impact+impactSurge,impactBonus,harm,wardPierceApplied,marginEnhancementsUsed:[...marginEnhancementsUsed],injuryId:injury?.id??null,injurySeverity:injury?.severity??null,armorProtectionIgnored:true};
    state.encounter.combatLog.push({type:"spell",castId:pending.id,casterId:caster.id,casterName:caster.name,targetId:target.id,targetName:target.name,spellId:spell.id,spellName:spell.name,damageType:"magical",defenseValue:pending.defenseValue,defenseMode:pending.defenseMode,roll,hit,margin,harm,wardPierceApplied,injuryId:injury?.id??null,surgeUsed,marginEnhancementsUsed:[...marginEnhancementsUsed],partial,armorProtectionIgnored:true});
    if(injury?.severity==="Life-Threatening")journal(state,"system",target.name+" is incapacitated by a Life-Threatening magical injury.");
  } else if(effect.type==="ward") {
    const prior=spell.concentration?caster.sustainedSpell:null;
    if(prior)removeSustained(state,caster,"recast");
    replaceActiveWards(state,target,spell);
    const effectId=pending.id+":effect";
    target.magicEffects??=[];
    const duration=spell.duration;
    const remainingRounds=duration.type==="rounds"?Math.max(1,(partial?1:duration.rounds)+durationBonus):null;
    target.magicEffects.push({id:effectId,type:"ward",sourceCasterId:caster.id,spellId:spell.id,spellName:spell.name,targetId:target.id,guardBonus:effect.guardBonus,remainingRounds,durationType:duration.type,active:true,concentration:spell.concentration});
    if(spell.concentration)caster.sustainedSpell={effectId,spellId:spell.id,spellName:spell.name,targetId:target.id,startedRound:state.encounter?.round??null};
    syncActor(state,target.id);syncActor(state,caster.id);
    effectResult={type:"ward",partial,effectId,targetId:target.id,guardBonus:effect.guardBonus,remainingRounds,durationType:duration.type,concentration:spell.concentration,marginEnhancementsUsed:[...marginEnhancementsUsed]};
  } else if(effect.type==="healing") {
    const wound=(target.injuries??[]).find(row=>row.id===pending.injuryId&&row.status==="active");
    if(!wound||wound.severity==="Life-Threatening")return no("healing-target-no-longer-eligible","The selected injury cannot receive this recovery effect; the cast remains pending.");
    effectResult={type:"healing",partial,targetId:target.id,injuryId:wound.id,...addRecoveryPoint(wound,effect.recoveryPoints,state.worldTime.day)};
  } else if(effect.type==="utility") {
    const benefit=grantMagicActionBenefit(state,spell,target,effect);
    effectResult={type:"utility",partial,description:effect.description,targetId:target.id,benefitId:benefit?.id??null,bonusSkill:effect.bonusSkill??null,bonusDie:effect.bonusDie??null};
  } else return no("spell-effect-requires-special-resolution","Counter-magic must use the counter command.");
  magic.pendingCast=null;
  const partialPrefix=partial?"A limited partial result: ":"";
  let resultText;
  if(effectResult.type==="damage")resultText=partialPrefix+spell.name+(effectResult.hit?" hits for "+effectResult.harm+" Harm.":" does not overcome the target's defense.");
  else if(effectResult.type==="ward")resultText=partialPrefix+spell.name+" raises Guard by "+effectResult.guardBonus+(effectResult.durationType==="scene"?" until the scene ends.":" for "+effectResult.remainingRounds+" rounds.");
  else if(effectResult.type==="healing")resultText=partialPrefix+spell.name+" advances injury recovery to "+effectResult.recoveryPoints+"/"+effectResult.requiredRecoveryPoints+".";
  else resultText=partialPrefix+spell.name+" resolves: "+(effectResult.description??"its defined effect occurs")+".";
  event(state,"SpellCastResolved",resultText,{castId:pending.id,casterId:caster.id,targetId:target.id,spellId:spell.id,roll,effect:effectResult,surgeUsed,marginEnhancementsUsed,surgePointsExpired:Math.max(0,(roll.surgePoints??0)-(surgeUsed?1:0))});
  journal(state,"director",resultText,{castId:pending.id,spellId:spell.id,effect:effectResult,surgeUsed});
  return ok(partial?"spell-cast-partial":"spell-cast-resolved",resultText,{effect:effectResult});
}

function interruptSpellCast(state,payload) {
  const pending=initializeMagicState(state).pendingCast;
  if(!pending)return no("no-pending-spell","There is no spell in the process of being cast.");
  if(!safeText(payload.cause,300))return no("interruption-cause-required","Describe the concrete event disrupting the cast.");
  const caster=casterRecord(state,pending.casterId);if(!caster)return no("spell-caster-not-found","The caster no longer exists.");
  const target={minor:1,serious:2,severe:3}[payload.severity];
  if(!target)return no("invalid-interruption-severity","Choose a minor, serious, or severe interruption.");
  const result=resolvePoolCheck({attributeRank:caster.attributes.Resolve,skillRank:0,targetSuccesses:target,rngState:state.rng.state});
  if(result.possible&&result.outcome!=="automatic"){state.rng.state=result.rngState;state.rng.drawCount+=result.rolls.length;}
  const maintained=result.possible&&(result.outcome==="success"||result.outcome==="automatic");
  let riskRecord=null;if(!maintained){initializeMagicState(state).pendingCast=null;riskRecord=registerMagicRisk(state,caster,pending.spell,"interrupted");}
  event(state,maintained?"SpellCastInterruptionResisted":"SpellCastInterrupted",maintained?caster.name+" maintains focus despite "+payload.cause.trim()+".":pending.spell.name+" is interrupted by "+payload.cause.trim()+".",{castId:pending.id,cause:payload.cause.trim(),severity:payload.severity,roll:result,strainPaid:pending.strainPaid,riskRecord});
  journal(state,"roll","Resolve "+(maintained?"resists":"fails to resist")+" the interruption ("+result.successes+"/"+target+"). "+(maintained?"The spell remains pending.":"The spell is lost; Strain is not refunded."),{rolls:result.rolls,successes:result.successes,targetSuccesses:target});
  return ok(maintained?"spell-interruption-resisted":"spell-cast-interrupted",maintained?"The caster maintains focus; resolve the pending spell when ready.":"The pending spell is lost; Strain and the spent Main Action are not refunded."+(riskRecord?" "+riskRecord.consequence:""),{roll:result,strain:caster.strain,riskRecord});
}
function interruptSustainedSpell(state,payload) {
  const caster=casterRecord(state,payload.casterId??state.activeCharacter.id);
  if(!caster?.sustainedSpell)return no("no-sustained-spell","This caster is not maintaining a sustained spell.");
  if(!safeText(payload.cause,300))return no("interruption-cause-required","Describe the concrete distraction or interference.");
  const target={minor:1,serious:2,severe:3}[payload.severity];
  if(!target)return no("invalid-interruption-severity","Choose a minor, serious, or severe interruption.");
  const result=resolvePoolCheck({attributeRank:caster.attributes.Resolve,skillRank:0,targetSuccesses:target,rngState:state.rng.state});
  if(result.possible&&result.outcome!=="automatic"){state.rng.state=result.rngState;state.rng.drawCount+=result.rolls.length;}
  const maintained=result.possible&&(result.outcome==="success"||result.outcome==="automatic");
  if(!maintained)removeSustained(state,caster,"failed concentration check: "+payload.cause.trim());
  event(state,maintained?"SustainedSpellMaintained":"SustainedSpellBroken",maintained?caster.name+" maintains concentration.":caster.name+" loses concentration after "+payload.cause.trim()+".",{casterId:caster.id,cause:payload.cause.trim(),severity:payload.severity,roll:result});
  journal(state,"roll","Concentration "+(maintained?"holds":"breaks")+" ("+result.successes+"/"+target+" successes).",{rolls:result.rolls,successes:result.successes,targetSuccesses:target});
  return ok(maintained?"sustained-spell-maintained":"sustained-spell-ended",maintained?"The sustained spell remains active.":"The sustained spell ends.",{maintained,roll:result});
}
function spellRangeIncludesPendingCounter(state,spellId,range) { const definition=spellById(state,spellId); return Boolean(definition?.rangeBands?.includes(range)); }
function counterSpell(state,payload) {
  const pending=initializeMagicState(state).pendingCast;
  if(!pending)return no("no-pending-spell","There is no spell available to counter.");
  if(pending.roll.outcome!=="success")return no("failed-cast-needs-no-counter","The pending spell has not succeeded; there is no successful effect to counter.");
  if(!state.encounter?.active)return no("counter-magic-requires-encounter","Counter-magic requires an active structured encounter.");
  if(pending.spell.counterable===false)return no("spell-cannot-be-countered","The pending spell is explicitly protected from counter-magic.");
  const countererId=payload.countererId??state.activeCharacter.id,counterer=casterRecord(state,countererId),actor=findCombatant(state.encounter,countererId);
  if(!counterer||!actor||!actor.actions.reactionAvailable)return no("counter-reaction-unavailable","The counterer must be a present combatant with an available Reaction.");
  const sourceActor=findCombatant(state.encounter,pending.casterId);
  const counterRange=countererId===state.activeCharacter.id?sourceActor?.rangeFromPc:actor.rangeFromPc;
  if(counterRange&&!spellRangeIncludesPendingCounter(state,payload.spellId,counterRange))return no("counter-target-out-of-range","The incoming spell is outside the known counter-spell range.");
  if(countererId===pending.casterId||(actor.kind===pending.casterKind))return no("cannot-counter-ally","Counter-magic cannot target an allied caster in this solo encounter.");
  const spell=spellById(state,payload.spellId);
  if(!spell||spell.effect.type!=="counter"||spell.actionTime!=="reaction"||!knows(counterer,spell.id))return no("counter-spell-not-known","The counterer must know a defined counter-magic spell.");
  if(!pcHasTradition(state,counterer,spell))return no("magic-tradition-not-unlocked","The counterer lacks access to counter-magic.");
  const setting=settingAccess(state,spell,payload,null,counterer);if(!setting.allowed)return no(setting.code,setting.message);
  const permission=permissionFor(counterer,spell,payload);if(!permission.allowed)return no(permission.code,permission.message);
  const missing=missingComponents(spell,payload.availableComponents);
  if(missing.length)return no("spell-components-missing","Required counter components are unavailable: "+missing.join(", ")+".",{missingComponents:missing});
  const pool=casterPool(state,counterer,spell);if(!pool.allowed)return no(pool.code,pool.message);
  counterer.strain??=0;counterer.strainCapacity=pool.capacity;
  if(counterer.strain>=pool.capacity||counterer.strain+spell.strainCost>pool.capacity)return no("counter-strain-capacity-exceeded","The counterer lacks enough Strain Capacity.");
  const result=resolvePoolCheck({attributeRank:pool.attributeRank,skillRank:pool.skillRank,targetSuccesses:pending.roll.successes,rngState:state.rng.state,skillDiceOverride:pool.skillDice});
  if(!result.possible)return no("counter-magic-impossible","The counterer cannot match the spell's successes; no Reaction, Strain, or RNG is spent.");
  if(result.outcome!=="automatic"){state.rng.state=result.rngState;state.rng.drawCount+=result.rolls.length;}
  counterer.strain+=spell.strainCost;actor.actions.reactionAvailable=false;syncActor(state,countererId);
  const counterBonus=spell.effect.counterBonus??0,effectiveSuccesses=result.successes+counterBonus;
  const cancelled=effectiveSuccesses>=pending.roll.successes;
  if(cancelled)initializeMagicState(state).pendingCast=null;
  event(state,cancelled?"SpellCountered":"SpellCounterFailed",counterer.name+(cancelled?" counters ":" fails to counter ")+pending.spell.name+".",{countererId,targetCasterId:pending.casterId,spellId:spell.id,targetSpellId:pending.spell.id,roll:result,counterBonus,effectiveSuccesses,targetSuccesses:pending.roll.successes,strainPaid:spell.strainCost,cancelled});
  journal(state,"roll","Counter-magic "+(cancelled?"succeeds":"fails")+" ("+result.successes+" rolled"+(counterBonus?" + "+counterBonus+" counter bonus":"")+"/"+pending.roll.successes+"); "+spell.strainCost+" Strain is spent.",{rolls:result.rolls,successes:result.successes,counterBonus,effectiveSuccesses,targetSuccesses:pending.roll.successes});
  return ok(cancelled?"spell-countered":"spell-counter-failed",cancelled?"The pending spell is cancelled.":"The counter fails; the pending spell remains available to resolve.",{cancelled,roll:result,counterBonus,effectiveSuccesses,strain:counterer.strain});
}

function advanceRitualTime(state,hours) {
  if(!Number.isInteger(hours)||hours<0||hours>72)throw new RangeError("Ritual time increment must be 0–72 hours.");
  state.worldTime.elapsedHours+=hours;
  state.worldTime.hour+=hours;
  while(state.worldTime.hour>=24){state.worldTime.hour-=24;state.worldTime.day+=1;}
  state.worldTime.watch=Math.floor(state.worldTime.hour/4)+1;
}

function ritualRecord(state,ritualId) {
  initializeMagicState(state);
  return state.magicState.ritualRecords[ritualId]??null;
}

function beginSpellRitual(state,payload) {
  const magic=initializeMagicState(state);
  if(magic.pendingCast||magic.pendingRitualId)return no("magic-work-already-pending","Resolve or interrupt the current magical action before beginning another.");
  if(state.encounter?.active)return no("ritual-during-encounter","A staged solo ritual cannot begin during structured combat.");
  if(!state.chapter.active||!state.scene||state.scene.status!=="active")return no("scene-not-active","The ritual requires an active chapter and scene.");
  if(!safeText(payload.stakes,600))return no("spell-stakes-required","Declare the ritual's risk before beginning the working.");
  const caster=casterRecord(state,state.activeCharacter.id);
  if(!caster)return no("spell-caster-not-found","The player character is unavailable.");
  if(caster.incapacitated===true||(caster.injuries??[]).some(row=>row.status==="active"&&row.severity==="Life-Threatening"))return no("spell-caster-incapacitated","An incapacitated character cannot begin a ritual.");
  const spell=spellById(state,payload.spellId);
  if(!spell||!knows(caster,spell.id))return no("spell-not-known","The character has not learned this ritual spell.");
  if(spell.actionTime!=="ritual"||!spell.ritualPlan)return no("ritual-plan-required","This spell does not define a complete ritual plan.");
  if(!pcHasTradition(state,caster,spell))return no("magic-tradition-not-unlocked","The caster lacks access to this spell tradition.");
  const setting=settingAccess(state,spell,payload,null,caster);if(!setting.allowed)return no(setting.code,setting.message);
  const permission=permissionFor(caster,spell,payload);if(!permission.allowed)return no(permission.code,permission.message);
  const missing=missingComponents(spell,payload.availableComponents);
  if(missing.length)return no("spell-components-missing","Required ritual components are unavailable: "+missing.join(", ")+".",{missingComponents:missing});
  const targetCheck=validateTarget(state,caster,spell,payload);
  if(!targetCheck.allowed)return no(targetCheck.code,targetCheck.message,targetCheck);
  if(spell.effect.type==="healing") {
    const wound=(targetCheck.target.injuries??[]).find(row=>row.id===payload.injuryId&&row.status==="active");
    if(!wound||wound.severity==="Life-Threatening")return no("healing-target-no-longer-eligible","The ritual cannot stabilize a Life-Threatening injury; select an eligible active injury.");
  }
  const pool=casterPool(state,caster,spell);if(!pool.allowed)return no(pool.code,pool.message);
  if((caster.strain??0)>=pool.capacity)return no("caster-overloaded","The caster is Overloaded and must reduce Strain below Capacity before beginning another working.");
  if((caster.strain??0)+spell.strainCost>pool.capacity)return no("strain-capacity-exceeded","The ritual would exceed the caster's Strain Capacity.",{strain:caster.strain??0,strainCost:spell.strainCost,capacity:pool.capacity});
  magic.castSequence+=1;
  const ritualId=state.campaignId+":spell-ritual:"+magic.castSequence;
  const plan=spell.ritualPlan;
  const ritual={
    id:ritualId,name:spell.name,singleCasterEligible:true,stages:[...plan.stages],
    qualifyingInterruptionTags:[...plan.qualifyingInterruptionTags],
    stageLossByTag:structuredClone(plan.stageLossByTag),
    durationHours:plan.durationHours,strain:spell.strainCost,components:[...spell.components],
    materialCosts:plan.materialCosts,targetSuccesses:spell.requiredSuccesses,difficulty:"spell-grade-"+spell.grade,
    effect:spell.effect.description??spell.name,
  };
  const begun=beginSoloRitual(state.abilityState,ritual);
  if(!begun.allowed)return no(begun.code,begun.message,begun);
  payStrain(state,caster,spell);
  magic.ritualRecords[ritualId]={
    id:ritualId,casterId:caster.id,spellId:spell.id,spell:structuredClone(spell),
    targetId:targetCheck.targetId,injuryId:payload.injuryId??null,stakes:payload.stakes.trim(),
    ritual,progressHours:0,materialCostsSpent:0,status:"active",startedAt:new Date().toISOString(),
  };
  magic.pendingRitualId=ritualId;
  event(state,"SpellRitualBegun",caster.name+" begins the solo ritual "+spell.name+".",{ritualId,casterId:caster.id,spellId:spell.id,strainPaid:spell.strainCost,strain:caster.strain,ritualPlan:ritual});
  journal(state,"system",caster.name+" begins "+spell.name+" as a staged solo ritual. "+spell.strainCost+" Strain is committed; its cost is not refunded if the working fails.");
  return ok("spell-ritual-begun","The solo ritual begins. Research, preparation, invocation, and resolution must be completed in order.",{ritualId,currentStage:"research",strain:caster.strain,strainCapacity:pool.capacity,durationHours:plan.durationHours});
}

function completeSpellRitualStage(state,payload) {
  const magic=initializeMagicState(state),ritualId=payload.ritualId??magic.pendingRitualId;
  if(!ritualId||ritualId!==magic.pendingRitualId)return no("no-pending-spell-ritual","There is no active spell ritual to advance.");
  const record=ritualRecord(state,ritualId),caster=record?casterRecord(state,record.casterId):null;
  if(!record||record.status!=="active"||!caster)return no("spell-ritual-not-active","The recorded spell ritual or its caster is unavailable.");
  const instance=state.abilityState?.ritualInstances?.[ritualId];
  if(!instance||instance.ended)return no("spell-ritual-not-active","The solo ritual stage tracker is no longer active.");
  const stage=instance.stageOrder?.[instance.currentStageIndex];
  if(!stage)return no("ritual-stages-complete","All ritual stages are already complete.");
  if(instance.checkpointWindowOpen)return no("ritual-checkpoint-window-open","Protect or close the completed stage checkpoint before attempting the next stage.");
  let roll=null;
  if(stage==="preparation") {
    if(payload.sitePrepared!==true)return no("ritual-site-not-prepared","Record that the required site and safeguards are prepared before completing this stage.");
    if(record.ritual.materialCosts>0&&payload.materialsProvided!==true)return no("ritual-materials-missing","The recorded material costs must be provided; a roll cannot substitute for missing components.");
  } else if(stage==="research"||stage==="invocation") {
    const skillName=stage==="research"?"Arcane Lore":"Spellcasting";
    const attributeName=stage==="research"?"Intellect":record.spell.attribute??"Intellect";
    const skillRank=caster.skills?.[skillName]??0,attributeRank=caster.attributes?.[attributeName];
    if(!Number.isInteger(attributeRank)||!Number.isInteger(skillRank))return no("ritual-check-traits-missing","The caster lacks a valid Attribute or Skill rank for this ritual stage.");
    const injury=injuryModifierForSkill(caster.injuries,skillName);
    if(injury.blocked)return no("ritual-check-injury-restricted",injury.reason);
    let skillDice=[...SKILL_DICE_BY_RANK[skillRank]],researchSpecialization=null;
    if(injury.downgradeOneDie)skillDice=skillDiceAfterSeriousInjury(skillDice);
    if(stage==="research"&&caster.id===state.activeCharacter.id){
      const evidence=[record.spell.name,record.spell.description,record.spell.tradition,JSON.stringify(record.spell.effect??{})].join(" ");
      const choice=findApplicableSpecialization(caster,"Arcane Lore",evidence);
      if(!choice.allowed)return no(choice.code,choice.message);
      if(choice.specialization){
        const applied=applySpecializationDieUpgrade({character:caster,skill:"Arcane Lore",specializationId:choice.specialization.id,skillDice,scopeEvidence:evidence});
        if(!applied.allowed)return no(applied.code,applied.message);
        skillDice=applied.skillDice;researchSpecialization=applied.specialization;
      }
    }
    if(stage==="invocation") {
      const pool=casterPool(state,caster,record.spell);
      if(!pool.allowed)return no(pool.code,pool.message);
      skillDice=pool.skillDice;
    }
    roll=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:record.spell.requiredSuccesses,rngState:state.rng.state,skillDiceOverride:skillDice});
    if(researchSpecialization)roll.specialization=researchSpecialization;
    if(!roll.possible)return no("ritual-stage-mathematically-impossible","The current ritual stage cannot reach its recorded target; no time or RNG is spent.",{stage,maximumPossibleSuccesses:roll.maximumPossibleSuccesses,targetSuccesses:record.spell.requiredSuccesses});
  }
  const hours=record.spell.ritualPlan.stageHours[stage];
  if(roll&&roll.outcome!=="automatic"){state.rng.state=roll.rngState;state.rng.drawCount+=roll.rolls.length;}
  advanceRitualTime(state,hours);
  record.progressHours+=hours;
  if(roll&&(roll.outcome!=="success"&&roll.outcome!=="automatic")) {
    record.status="failed";record.failedStage=stage;record.completedAt=new Date().toISOString();
    endRitualInstance(state.abilityState,ritualId);magic.pendingRitualId=null;
    const riskRecord=registerMagicRisk(state,caster,record.spell,"ritual-failed");
    event(state,"SpellRitualFailed",record.spell.name+" fails during "+stage+".",{ritualId,stage,roll,strainPaid:record.spell.strainCost,consequences:record.spell.ritualPlan.failureConsequences,riskRecord});
    journal(state,"director","The "+record.spell.name+" ritual fails during "+stage+". "+record.spell.ritualPlan.failureConsequences+" Strain and spent time are not refunded."+(riskRecord?" "+riskRecord.consequence:""));
    return ok("spell-ritual-failed","The ritual fails during "+stage+". Strain, consumed materials, and spent time are not refunded."+(riskRecord?" "+riskRecord.consequence:""),{stage,roll,strain:caster.strain,progressHours:record.progressHours,riskRecord});
  }
  if(stage==="invocation"&&roll)record.invocationRoll=structuredClone(roll);
  const progress=recordCompletedRitualStage(state.abilityState,ritualId,stage);
  if(!progress.allowed)return no(progress.code,progress.message,progress);
  if(stage==="preparation"&&record.ritual.materialCosts>0)record.materialCostsSpent+=record.ritual.materialCosts;
  event(state,"SpellRitualStageCompleted",record.spell.name+" completes its "+stage+" stage.",{ritualId,stage,roll,progressHours:record.progressHours,materialCostsSpent:stage==="preparation"?record.ritual.materialCosts:0,totalMaterialCostsSpent:record.materialCostsSpent});
  journal(state,roll?"roll":"system",record.spell.name+" completes ritual stage "+stage+". Time spent: "+hours+" hour(s)."+(stage==="preparation"&&record.ritual.materialCosts>0?" Recorded material cost: "+record.ritual.materialCosts+" units.":""),{ritualId,stage,roll,progressHours:record.progressHours,materialCostsSpent:record.materialCostsSpent});
  if(stage!=="resolution")return ok("spell-ritual-stage-completed","Ritual stage "+stage+" is complete. Protect its checkpoint or begin the next stage.",{ritualId,stage,checkpointWindowOpen:true,nextStage:instance.stageOrder[instance.currentStageIndex+1]??null,progressHours:record.progressHours});
  // Repeated stages after an interruption consume additional time; they do not invalidate the ritual.
  const target=casterRecord(state,record.targetId);
  if(!target)return no("spell-target-disappeared","The ritual target is no longer present.");
  const spell=record.spell,effect=spell.effect;
  let effectResult;
  const invocationMargin=(record.invocationRoll?.successes??0)-(record.invocationRoll?.targetSuccesses??spell.requiredSuccesses);
  let ritualDurationBonus=0;
  const ritualMarginEnhancements=[];
  if(invocationMargin>=1&&spell.marginEnhancements?.strong==="extendDuration"){ritualDurationBonus+=1;ritualMarginEnhancements.push("extendDuration");}
  if(invocationMargin>=3&&spell.marginEnhancements?.exceptional==="extendDuration"){ritualDurationBonus+=1;ritualMarginEnhancements.push("extendDuration");}
  if(effect.type==="ward") {
    if(spell.concentration)removeSustained(state,caster,"new ritual ward");
    replaceActiveWards(state,target,spell);
    const effectId=ritualId+":effect",remainingRounds=spell.duration.type==="rounds"?spell.duration.rounds+ritualDurationBonus:null;
    target.magicEffects??=[];
    target.magicEffects.push({id:effectId,type:"ward",sourceCasterId:caster.id,spellId:spell.id,spellName:spell.name,targetId:target.id,guardBonus:effect.guardBonus,remainingRounds,durationType:spell.duration.type,active:true,concentration:spell.concentration});
    if(spell.concentration)caster.sustainedSpell={effectId,spellId:spell.id,spellName:spell.name,targetId:target.id,startedRound:null};
    syncActor(state,target.id);syncActor(state,caster.id);
    effectResult={type:"ward",guardBonus:effect.guardBonus,durationType:spell.duration.type,remainingRounds,marginEnhancementsUsed:ritualMarginEnhancements};
  } else if(effect.type==="healing") {
    const wound=(target.injuries??[]).find(row=>row.id===record.injuryId&&row.status==="active");
    if(!wound||wound.severity==="Life-Threatening")return no("healing-target-no-longer-eligible","The injury changed during the ritual and cannot receive this recovery effect.");
    effectResult={type:"healing",...addRecoveryPoint(wound,effect.recoveryPoints,state.worldTime.day)};
  } else if(effect.type==="utility"){const benefit=grantMagicActionBenefit(state,spell,target,effect);effectResult={type:"utility",description:effect.description,benefitId:benefit?.id??null,bonusSkill:effect.bonusSkill??null,bonusDie:effect.bonusDie??null};}
  else return no("ritual-effect-not-supported","The ritual effect is outside the bounded solo ritual implementation.");
  record.status="resolved";record.completedAt=new Date().toISOString();record.effect=structuredClone(effectResult);
  endRitualInstance(state.abilityState,ritualId);magic.pendingRitualId=null;
  const summary=record.spell.name+" ritual resolves: "+effectResult.type+".";
  event(state,"SpellRitualResolved",summary,{ritualId,casterId:caster.id,targetId:target.id,spellId:spell.id,effect:effectResult,progressHours:record.progressHours});
  journal(state,"director",summary,{ritualId,effect:effectResult});
  return ok("spell-ritual-resolved",summary,{effect:effectResult,progressHours:record.progressHours});
}

function beginNextSpellRitualStage(state,payload) {
  const magic=initializeMagicState(state),ritualId=payload.ritualId??magic.pendingRitualId;
  if(!ritualId||ritualId!==magic.pendingRitualId)return no("no-pending-spell-ritual","There is no active spell ritual.");
  const record=ritualRecord(state,ritualId),instance=state.abilityState?.ritualInstances?.[ritualId];
  if(!record||record.status!=="active"||!instance)return no("spell-ritual-not-active","The ritual stage tracker is unavailable.");
  const begun=beginNextRitualStage(state.abilityState,ritualId);
  if(!begun.allowed)return no(begun.code,begun.message,begun);
  event(state,"SpellRitualStageBegun",record.spell.name+" begins "+begun.nextStageId+".",{ritualId,stage:begun.nextStageId});
  return ok("spell-ritual-next-stage",begun.message,{ritualId,currentStage:begun.nextStageId});
}

function protectSpellRitualCheckpoint(state,payload) {
  const magic=initializeMagicState(state),ritualId=payload.ritualId??magic.pendingRitualId;
  if(!ritualId||ritualId!==magic.pendingRitualId)return no("no-pending-spell-ritual","There is no active spell ritual.");
  const record=ritualRecord(state,ritualId),instance=state.abilityState?.ritualInstances?.[ritualId];
  if(!record||!instance)return no("spell-ritual-not-active","The ritual stage tracker is unavailable.");
  const stageId=payload.stageId??instance.lastCompletedStageId;
  const protectedResult=protectRitualCheckpoint(state.abilityState,record.ritual,{stageId,afterStageBeforeNext:true});
  if(!protectedResult.allowed)return no(protectedResult.code,protectedResult.message,protectedResult);
  event(state,"SpellRitualCheckpointProtected",record.spell.name+" protects its "+stageId+" checkpoint.",{ritualId,stageId});
  return ok("spell-ritual-checkpoint-protected",protectedResult.message,{ritualId,stageId});
}

function interruptSpellRitual(state,payload) {
  const magic=initializeMagicState(state),ritualId=payload.ritualId??magic.pendingRitualId;
  if(!ritualId||ritualId!==magic.pendingRitualId)return no("no-pending-spell-ritual","There is no active spell ritual.");
  const record=ritualRecord(state,ritualId),caster=record?casterRecord(state,record.casterId):null;
  if(!record||!caster)return no("spell-ritual-not-active","The ritual or its caster is unavailable.");
  if(!safeText(payload.cause,300))return no("interruption-cause-required","Describe the concrete event that interrupts the ritual.");
  if(!safeText(payload.tag,80))return no("ritual-interruption-tag-required","Select an explicit interruption tag before resolving the Resolve check.");
  const target={minor:1,serious:2,severe:3}[payload.severity];
  if(!target)return no("invalid-interruption-severity","Choose minor, serious, or severe interruption.");
  const roll=resolvePoolCheck({attributeRank:caster.attributes.Resolve,skillRank:0,targetSuccesses:target,rngState:state.rng.state});
  if(roll.possible&&roll.outcome!=="automatic"){state.rng.state=roll.rngState;state.rng.drawCount+=roll.rolls.length;}
  const resisted=roll.possible&&(roll.outcome==="success"||roll.outcome==="automatic");
  let interruption=null;
  if(!resisted) {
    const tag=payload.tag;
    if(typeof tag!=="string"||!safeText(tag,80))return no("ritual-interruption-tag-required","A failed Resolve check requires an explicit interruption tag.");
    interruption=applyRitualInterruption(state.abilityState,record.ritual,{tag});
    const instance=state.abilityState.ritualInstances[ritualId];
    if(interruption.code!=="interruption-not-qualifying") {
      let nextIndex=0;
      while(nextIndex<instance.stageOrder.length&&instance.stageProgress.includes(instance.stageOrder[nextIndex]))nextIndex++;
      instance.currentStageIndex=nextIndex;
      instance.lastCompletedStageId=nextIndex>0?instance.stageOrder[nextIndex-1]:null;
      instance.checkpointWindowOpen=false;
    }
  }
  const nonQualifying=!resisted&&interruption?.code==="interruption-not-qualifying";
  const riskRecord=!resisted&&!nonQualifying?registerMagicRisk(state,caster,record.spell,"ritual-interrupted"):null;
  const eventType=resisted?"SpellRitualInterruptionResisted":nonQualifying?"SpellRitualInterruptionNotQualifying":"SpellRitualInterrupted";
  const summary=resisted?record.spell.name+" ritual withstands "+payload.cause.trim()+".":nonQualifying?payload.cause.trim()+" does not meet the ritual's recorded qualifying interruption conditions.":record.spell.name+" ritual is disrupted by "+payload.cause.trim()+".";
  event(state,eventType,summary,{ritualId,cause:payload.cause.trim(),severity:payload.severity,tag:payload.tag??null,roll,interruption,riskRecord});
  journal(state,"roll","Resolve "+(resisted?"holds":"fails to hold")+" against the ritual interruption ("+roll.successes+"/"+target+" successes). "+(interruption?.message??"The ritual continues."),{ritualId,roll,interruption});
  const code=resisted?"spell-ritual-interruption-resisted":nonQualifying?"spell-ritual-nonqualifying-interruption":"spell-ritual-interrupted";
  const message=resisted?"The ritual remains on its current stage.":nonQualifying?"The tag does not qualify; ritual progress and its open checkpoint remain unchanged.":"The listed interruption effects apply; resume from the earliest lost stage.";
  return ok(code,message+(riskRecord?" "+riskRecord.consequence:""),{roll,interruption,ritualId,riskRecord});
}

function abandonSpellRitual(state,payload) {
  const magic=initializeMagicState(state),ritualId=payload.ritualId??magic.pendingRitualId;
  if(!ritualId||ritualId!==magic.pendingRitualId)return no("no-pending-spell-ritual","There is no active spell ritual to abandon.");
  const record=ritualRecord(state,ritualId);
  if(!safeText(payload.reason,300))return no("ritual-abandon-reason-required","Record why the ritual is being abandoned.");
  endRitualInstance(state.abilityState,ritualId);magic.pendingRitualId=null;
  record.status="abandoned";record.completedAt=new Date().toISOString();
  event(state,"SpellRitualAbandoned",record.spell.name+" ritual is abandoned.",{ritualId,reason:payload.reason.trim(),strainPaid:record.spell.strainCost,materialCostsSpent:record.materialCostsSpent??0,progressHours:record.progressHours});
  journal(state,"system",record.spell.name+" ritual is abandoned: "+payload.reason.trim()+". Spent time, recorded materials, and Strain are not refunded.");
  return ok("spell-ritual-abandoned","Ritual abandoned; time and Strain are not refunded.");
}

function recoverStrain(state,payload) {
  if(state.magicState?.pendingCast||state.magicState?.pendingRitualId)return no("pending-spell-must-resolve","Resolve or abandon the pending magical working before resting or recovering Strain.");
  if(state.encounter?.active)return no("strain-recovery-during-combat","Strain recovery requires time outside structured combat.");
  const caster=casterRecord(state,payload.casterId??state.activeCharacter.id);
  if(!caster)return no("strain-caster-not-found","Choose a present character whose Strain can recover.");
  const hours=payload.hours??1;
  if(!Number.isInteger(hours)||hours<1||hours>8)return no("invalid-strain-rest-duration","Strain recovery accepts one to eight uninterrupted hours.");
  if(payload.quiet!==true||payload.uninterrupted!==true)return no("quiet-rest-required","Strain recovery requires quiet, uninterrupted rest or meditation.");
  if(caster.incapacitated===true)return no("incapacitated-caster-rest","An incapacitated caster must first receive appropriate care.");
  const before=caster.strain??0,cleared=hours>=8&&payload.safeLongRest===true;
  caster.strain=cleared?0:Math.max(0,before-hours);caster.strainCapacity=strainCapacityForResolve(caster.attributes.Resolve);
  const time=advanceResourceHours(state,hours);syncActor(state,caster.id);
  event(state,"StrainRecovered",caster.name+" recovers "+(before-caster.strain)+" Strain over "+hours+" quiet hour(s).",{casterId:caster.id,before,after:caster.strain,hours,cleared,from:time.from,to:time.to});
  journal(state,"system",cleared?caster.name+" completes a safe long rest; Strain is fully cleared.":caster.name+" recovers "+(before-caster.strain)+" Strain after "+hours+" quiet hour(s).");
  return ok("strain-recovered",cleared?"Safe long rest clears all Strain.":(before-caster.strain)+" Strain recovered.",{strain:caster.strain,strainCapacity:caster.strainCapacity,worldTime:state.worldTime});
}

export function reduceMagicCommand(state,type,payload={}) {
  if(state.campaignSpecification?.settings?.magicLevel==="none" && type!=="recoverStrain") {
    return no("magic-prohibited-by-setting","This campaign's Magic: None setting prohibits magical traditions, spells, rituals, magical effects, and profile overrides.");
  }
  switch(type) {
    case "defineSpell":return defineSpell(state,payload);
    case "setMagicSettingProfile":return setMagicSettingProfile(state,payload);
    case "resolveMagicRisk":return resolveMagicRisk(state,payload);
    case "unlockMagicTradition":return unlockMagicTradition(state,payload);
    case "learnSpell":return learnSpell(state,payload);
    case "beginSpellCast":return beginSpellCast(state,payload);
    case "beginSpellRitual":return beginSpellRitual(state,payload);
    case "completeSpellRitualStage":return completeSpellRitualStage(state,payload);
    case "beginNextSpellRitualStage":return beginNextSpellRitualStage(state,payload);
    case "protectSpellRitualCheckpoint":return protectSpellRitualCheckpoint(state,payload);
    case "interruptSpellRitual":return interruptSpellRitual(state,payload);
    case "abandonSpellRitual":return abandonSpellRitual(state,payload);
    case "resolveSpellCast":return resolveSpellCast(state,payload);
    case "interruptSpellCast":return interruptSpellCast(state,payload);
    case "interruptSustainedSpell":return interruptSustainedSpell(state,payload);
    case "counterSpell":return counterSpell(state,payload);
    case "recoverStrain":return recoverStrain(state,payload);
    default:return no("unknown-magic-command","Unsupported magic command: "+String(type));
  }
}
