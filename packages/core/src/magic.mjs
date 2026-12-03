import { RANGE_BANDS } from "./combat-injury.mjs";
import { STAGE28_SPELL_LIBRARY } from "./stage28-spell-catalogue.mjs";

export const SPELL_GRADES = Object.freeze({
  1: Object.freeze({ label:"Minor", successes:1, strain:1 }),
  2: Object.freeze({ label:"Standard", successes:2, strain:2 }),
  3: Object.freeze({ label:"Potent", successes:3, strain:3 }),
  4: Object.freeze({ label:"Greater", successes:4, strain:4 }),
  5: Object.freeze({ label:"Legendary", successes:5, strain:5 }),
});

export const SPELL_COMPONENTS = Object.freeze(["verbal","somatic","material","focus","environmental"]);
export const SPELL_PERMISSION_KINDS = Object.freeze(["ability","ritual","special-opportunity","setting-rule"]);
export const SPELL_SURGE_OPTIONS = Object.freeze(["increaseImpact","extendDuration"]);
export const MAGIC_UTILITY_SKILLS = Object.freeze(["Animal Handling","Arcane Lore","Athletics","Crafting","Deception","Defense","History","Insight","Investigation","Medicine","Melee Weapons","Navigation","Persuasion","Ranged Weapons","Sleight of Hand","Spellcasting","Stealth","Survival","Tracking"]);
export const MAGIC_UTILITY_BONUS_DICE = Object.freeze(["d4","d6","d8","d10"]);
export const MAGIC_TRADITIONS = Object.freeze([
 Object.freeze({id:"unaligned",name:"Unaligned",scope:"Independent or uncategorized workings.",effectTypes:["damage","ward","healing","counter","utility"]}),
 Object.freeze({id:"elemental",name:"Elemental",scope:"Fire, ice, wind, stone, water, and other natural forces.",effectTypes:["damage","utility"]}),
 Object.freeze({id:"evocation",name:"Evocation",scope:"Directly shaped force and projected magical impact.",effectTypes:["damage"]}),
 Object.freeze({id:"warding",name:"Warding",scope:"Protection, barriers, seals, and defensive patterns.",effectTypes:["ward","utility"]}),
 Object.freeze({id:"restoration",name:"Restoration",scope:"Recovery, repair, and preservation of living systems.",effectTypes:["healing","ward"]}),
 Object.freeze({id:"counter-magic",name:"Counter-magic",scope:"Disruption, suppression, and cancellation of hostile workings.",effectTypes:["counter"]}),
 Object.freeze({id:"divination",name:"Divination",scope:"Perception, detection, omen-reading, and information.",effectTypes:["utility"]}),
 Object.freeze({id:"illusion",name:"Illusion",scope:"Deception of sight, sound, and other perceptions.",effectTypes:["utility"]}),
 Object.freeze({id:"transmutation",name:"Transmutation",scope:"Changing the properties or arrangement of matter.",effectTypes:["utility","ward"]}),
 Object.freeze({id:"binding",name:"Binding",scope:"Restraint, containment, and enforcement of magical boundaries.",effectTypes:["ward","utility"]}),
 Object.freeze({id:"creation",name:"Creation",scope:"Forming bounded matter, force, or temporary constructs.",effectTypes:["damage","ward","utility"]}),
]);
export const MAGIC_SETTING_PROFILES = Object.freeze([
 Object.freeze({id:"veiled",name:"Veiled and scarce",visibility:"rumored",availability:"scarce",regulation:"open",risk:"volatile",gradeCeiling:3,description:"Magic is known mainly through rumor and rare sources; practice is not centrally licensed."}),
 Object.freeze({id:"licensed",name:"Public and licensed",visibility:"public",availability:"common",regulation:"licensed",risk:"hazardous",gradeCeiling:4,description:"Magic is visible and taught through institutions; recognized authorization is required."}),
 Object.freeze({id:"open",name:"Open and abundant",visibility:"public",availability:"abundant",regulation:"open",risk:"quiet",gradeCeiling:5,description:"Magic is widely understood, easy to study, and comparatively stable."}),
 Object.freeze({id:"forbidden",name:"Forbidden and perilous",visibility:"hidden",availability:"mythic",regulation:"forbidden",risk:"catastrophic",gradeCeiling:5,description:"Magic is hidden, sources are singular, and practice requires an explicit exceptional opportunity."}),
 Object.freeze({id:"restricted",name:"Rare and restricted",visibility:"recognized",availability:"scarce",regulation:"restricted",risk:"hazardous",gradeCeiling:3,description:"Magic is recognized but tightly controlled; advanced practice requires specific authorization."}),
]);
export const MAGIC_NONE_SETTING_PROFILE=Object.freeze({
 id:"none",name:"No magic",visibility:"absent",availability:"none",regulation:"prohibited",risk:"quiet",gradeCeiling:0,
 description:"Magic does not exist in this campaign. No tradition, spell, ritual, magical effect, or exception is available."
});
export const DEFAULT_MAGIC_SETTING_PROFILE=MAGIC_SETTING_PROFILES[0];
export const SPELL_LEARNING_COST_AP=Object.freeze([0,1,2,4,7,10]);
export const SPELLCASTING_RANK_BY_GRADE=Object.freeze([1,2,3,5,6]);
export const MAGIC_TRADITION_COST_AP=Object.freeze({first:3,additional:2});
export const MAGIC_SOURCE_TYPES=Object.freeze(["mentor","manuscript","institution","artifact","revelation","lineage","self-study","other"]);
export const MAGIC_SOURCE_QUALITY=Object.freeze(["common","rare","unique"]);
export function magicTraditionById(id){return MAGIC_TRADITIONS.find(x=>x.id===id)??null;}
export function magicTraditionByName(name){return MAGIC_TRADITIONS.find(x=>x.name===name)??null;}
export function spellLearningCostAP(grade){if(!Number.isInteger(grade)||grade<1||grade>5)throw new RangeError("Spell grade must be I–V.");return SPELL_LEARNING_COST_AP[grade];}
export function magicTraditionPurchaseCost(count){if(!Number.isInteger(count)||count<0)throw new RangeError("Owned tradition count must be a non-negative integer.");return count===0?3:2;}
export function normalizeMagicSettingProfile(input){if(!input||typeof input!=="object"||Array.isArray(input))throw new TypeError("A magic setting profile is required.");if(input.id===MAGIC_NONE_SETTING_PROFILE.id)return structuredClone(MAGIC_NONE_SETTING_PROFILE);const row=MAGIC_SETTING_PROFILES.find(x=>x.id===input.id);if(!row)throw new RangeError("Choose a published magic setting profile.");return structuredClone(row);}
export function checkMagicSettingAccess(profile,{grade,sourceQuality=null,authorizationConfirmed=false,exceptionConfirmed=false,authorityRecord=""}={}){
 if(!profile||!Number.isInteger(grade)||grade<1||grade>5)return {allowed:false,code:"invalid-magic-access-request",message:"A valid campaign profile and spell grade are required."};
 if(profile.id==="none"||profile.regulation==="prohibited")return {allowed:false,code:"magic-prohibited-by-setting",message:"This campaign's Magic: None setting prohibits traditions, spells, rituals, magical effects, and exceptions."};
 if(grade>profile.gradeCeiling)return {allowed:false,code:"magic-grade-unavailable",message:"This campaign permits spells only through Grade "+profile.gradeCeiling+"."};
 if(sourceQuality!==null){const rank={common:1,rare:2,unique:3}[sourceQuality],required={abundant:1,common:1,scarce:2,mythic:3}[profile.availability];if(!rank||rank<required)return {allowed:false,code:"magic-source-too-common",message:"This setting requires a "+(profile.availability==="mythic"?"unique":profile.availability==="scarce"?"rare or unique":"common or better")+" source."};}
 if(profile.regulation==="licensed"&&!authorizationConfirmed)return {allowed:false,code:"magic-license-required",message:"Recognized magical authorization is required."};
 if(profile.regulation==="restricted"&&grade>=2&&!authorizationConfirmed)return {allowed:false,code:"magic-authorization-required",message:"Grade II and higher magic requires explicit campaign authorization."};
 if(profile.regulation==="forbidden"&&(!exceptionConfirmed||typeof authorityRecord!=="string"||authorityRecord.trim().length<12))return {allowed:false,code:"forbidden-magic-exception-required",message:"Forbidden magic requires an exceptional opportunity and a concrete authority or circumstance record."};
 return {allowed:true,code:"magic-setting-access-granted",message:"The campaign setting permits this magical practice."};
}
export function evaluateMagicRisk(profile,spell,trigger){
 if(!profile||!spell||!["failed","interrupted","ritual-failed","ritual-interrupted"].includes(trigger))return null;
 const levels=["quiet","volatile","hazardous","catastrophic"];let i=levels.indexOf(profile.risk);if(i<=0)return null;if(spell.grade>=4)i=Math.min(3,i+1);
 const rows={
  volatile:{kind:"arcane-trace",scope:"scene",consequence:"A detectable magical trace remains through the scene; witnesses or magical detection may identify the working."},
  hazardous:{kind:"magical-backlash",scope:"until-addressed",consequence:"A magical backlash complicates the current situation and exposes the caster; resolve it through the declared stakes, not automatic damage."},
  catastrophic:{kind:"arcane-incident",scope:"campaign",consequence:"A major magical incident enters the campaign and requires explicit consequential resolution; no unlisted damage or conditions are applied automatically."}
 };
 return {level:levels[i],trigger,grade:spell.grade,...rows[levels[i]]};
}

export const CORE_SPELL_LIBRARY = Object.freeze([
  {
    id:"ember_bolt", name:"Ember Bolt", tradition:"Elemental", grade:1, requiredSuccesses:1,
    actionTime:"main", rangeBands:["Close","Near","Far"], targetRule:"enemy", area:null,
    effect:{type:"damage",impact:1,damageType:"magical",description:"A compact bolt of flame strikes one visible enemy."},
    duration:{type:"instant"}, strainCost:1, components:["verbal","somatic"], concentration:false,
    counterable:true, surgeOptions:["increaseImpact"], permission:null,
  },
  {
    id:"aegis_ward", name:"Aegis Ward", tradition:"Warding", grade:1, requiredSuccesses:1,
    actionTime:"main", rangeBands:["Engaged","Close","Near"], targetRule:"selfOrAlly", area:null,
    effect:{type:"ward",guardBonus:1,description:"A brief magical ward turns aside one level of incoming pressure."},
    duration:{type:"rounds",rounds:2}, strainCost:1, components:["verbal","somatic"],
    concentration:true, counterable:true, surgeOptions:["extendDuration"], permission:null,
  },
  {
    id:"mending_light", name:"Mending Light", tradition:"Restoration", grade:2, requiredSuccesses:2,
    actionTime:"main", rangeBands:["Engaged","Close"], targetRule:"injury",
    effect:{type:"healing",mode:"recovery",recoveryPoints:1,description:"Mending light aids recovery but cannot stabilize a Life-Threatening injury."},
    duration:{type:"instant"}, strainCost:2, components:["verbal","somatic"], concentration:false,
    counterable:true, surgeOptions:[], permission:null,
  },
  {
    id:"spellbreak", name:"Spellbreak", tradition:"Counter-magic", grade:2, requiredSuccesses:2,
    actionTime:"reaction", rangeBands:["Engaged","Close","Near","Far"], targetRule:"enemy",
    effect:{type:"counter",description:"Contest and cancel one currently resolving hostile spell."},
    duration:{type:"instant"}, strainCost:1, components:["verbal","somatic"], concentration:false,
    counterable:false, surgeOptions:[], permission:null,
  },
  {
    id:"arcane_lance", name:"Arcane Lance", tradition:"Evocation", grade:3, requiredSuccesses:3,
    actionTime:"main", rangeBands:["Close","Near","Far"], targetRule:"enemy",
    effect:{type:"damage",impact:2,damageType:"magical",description:"A focused lance of force strikes one visible enemy."},
    duration:{type:"instant"}, strainCost:3, components:["verbal","somatic"], concentration:false,
    counterable:true, surgeOptions:["increaseImpact"], permission:null,
  },
  ...STAGE28_SPELL_LIBRARY,
]);

const textOk = (value, max=240) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

export function normalizeSpellDefinition(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("A spell definition object is required.");
  const grade = input.grade;
  if (!Number.isInteger(grade) || !SPELL_GRADES[grade]) throw new RangeError("Spell grade must be an integer from I to V (1–5).");
  const id = textOk(input.id,64) ? input.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"_") : "";
  if (!id) throw new TypeError("Spell ID must contain 1–64 safe characters.");
  if (!textOk(input.name,80)) throw new TypeError("Spell name is required (maximum 80 characters).");
  if (!["main","reaction","ritual"].includes(input.actionTime)) throw new RangeError("Spell actionTime must be explicitly main, reaction, or ritual.");
  const actionTime = input.actionTime;
  if (!["enemy","self","ally","selfOrAlly","injury","any"].includes(input.targetRule)) throw new RangeError("Spell targetRule must be explicitly defined.");
  const targetRule = input.targetRule;
  if (!input.effect || typeof input.effect !== "object" || Array.isArray(input.effect)) throw new TypeError("Spell effect must be an explicitly bounded effect object.");
  const effect = structuredClone(input.effect);
  const effectType = effect.type;
  const allowedEffectKeys = {
    damage:["type","impact","damageType","wardPierce","description"],
    ward:["type","guardBonus","description"],
    healing:["type","mode","recoveryPoints","description"],
    counter:["type","counterBonus","description"],
    utility:["type","description","bonusSkill","bonusDie"],
  };
  if(allowedEffectKeys[effectType] && Object.keys(effect).some(key=>!allowedEffectKeys[effectType].includes(key)))throw new RangeError("The spell effect contains fields that are not implemented for its effect type.");
  if (!["damage","ward","healing","counter","utility"].includes(effectType)) throw new RangeError("Spell effect type must be damage, ward, healing, counter, or utility.");
  const traditionName=textOk(input.tradition,80)?input.tradition.trim():"Unaligned";
  const traditionRecord=magicTraditionByName(traditionName);
  if(!traditionRecord)throw new RangeError("Spell tradition must be one of the published traditions.");
  if(!traditionRecord.effectTypes.includes(effectType))throw new RangeError("The "+traditionName+" tradition does not support "+effectType+" effects.");
  if (effectType === "damage" && (!Number.isInteger(effect.impact) || effect.impact < 1 || effect.impact > 3 || (effect.damageType??"magical") !== "magical" || (effect.wardPierce!==undefined&&(!Number.isInteger(effect.wardPierce)||effect.wardPierce<0||effect.wardPierce>2)))) throw new RangeError("Magical damage must define Impact 1–3, magical damageType, and optional wardPierce 0–2.");
  if (effectType === "ward" && (!Number.isInteger(effect.guardBonus) || effect.guardBonus < 1 || effect.guardBonus > 3)) throw new RangeError("Ward Guard bonus must be 1–3.");
  if (effectType === "healing" && (effect.mode !== "recovery" || !Number.isInteger(effect.recoveryPoints) || effect.recoveryPoints < 1 || effect.recoveryPoints > 3)) throw new RangeError("Healing currently supports only a defined 1–3 point recovery effect.");
  if(effectType==="utility"&&((effect.bonusSkill!==undefined&&!MAGIC_UTILITY_SKILLS.includes(effect.bonusSkill))||(effect.bonusDie!==undefined&&!MAGIC_UTILITY_BONUS_DICE.includes(effect.bonusDie))||(effect.bonusSkill===undefined)!==(effect.bonusDie===undefined)))throw new RangeError("A mechanical utility effect must pair a valid bonusSkill with a d4, d6, d8, or d10 bonusDie.");
  if(effectType==="counter"&&(effect.counterBonus!==undefined&&(!Number.isInteger(effect.counterBonus)||effect.counterBonus<0||effect.counterBonus>3)))throw new RangeError("Counter-magic counterBonus must be 0–3.");
  if(effectType==="counter"&&effect.counterBonus===undefined)effect.counterBonus=0;
  if(effectType==="damage"&&effect.wardPierce===undefined)effect.wardPierce=0;
  if (effectType === "counter" && actionTime !== "reaction") throw new RangeError("Counter-magic must use a Reaction.");
  if (effectType !== "counter" && actionTime === "reaction") throw new RangeError("Only counter-magic may currently be authored as a Reaction spell.");
  if (effectType === "counter" && targetRule !== "enemy") throw new RangeError("Counter-magic must target a hostile caster.");
  if(effectType==="utility"&&input.duration?.type!=="instant")throw new RangeError("The current utility effect slice is instantaneous; persistent utility effects need a dedicated effect handler.");
  if (!input.duration || typeof input.duration !== "object" || Array.isArray(input.duration)) throw new TypeError("Spell duration must be explicitly defined.");
  const duration = structuredClone(input.duration);
  if (duration.type === "rounds") {
    if (!Number.isInteger(duration.rounds) || duration.rounds < 1 || duration.rounds > 10) throw new RangeError("Round duration must be 1–10 rounds.");
  } else if (duration.type !== "instant" && duration.type !== "scene") {
    throw new RangeError("Duration must be instant, scene, or a fixed number of rounds.");
  }
  if (typeof input.concentration !== "boolean") throw new TypeError("Spell concentration must be explicitly true or false.");
  const concentration = input.concentration;
  if (concentration && (effectType !== "ward" || duration.type !== "rounds")) throw new RangeError("Concentration currently applies to fixed-duration ward spells only.");
  if(effectType==="ward"&&duration.type!=="rounds"&&duration.type!=="scene")throw new RangeError("A ward must have a fixed-round or scene duration; instant Guard bonuses cannot persist.");
  if((effectType==="damage"||effectType==="counter")&&duration.type!=="instant")throw new RangeError("Magical attacks and counter-magic must resolve instantly.");
  if (!Array.isArray(input.components)) throw new TypeError("Spell components must be an explicit array (use [] when none are required).");
  const components = [...new Set(input.components)];
  if (components.some(value => !SPELL_COMPONENTS.includes(value))) throw new RangeError("Spell contains an unsupported component tag.");
  if (!Array.isArray(input.rangeBands)) throw new TypeError("Spell rangeBands must be an explicit array.");
  const rangeBands = [...new Set(input.rangeBands)];
  if (rangeBands.some(value => !RANGE_BANDS.includes(value)) || rangeBands.length === 0) throw new RangeError("Spell must define one or more valid range bands.");
  if(input.area!=null&&input.area!=="")throw new RangeError("Area-targeted spells are outside the current single-target Stage 26 implementation; define a single target instead.");
  if (typeof input.counterable !== "boolean") throw new TypeError("Spell counterable must be explicitly true or false.");
  const requiredSuccesses = input.requiredSuccesses ?? SPELL_GRADES[grade].successes;
  if (!Number.isInteger(requiredSuccesses) || requiredSuccesses < SPELL_GRADES[grade].successes || requiredSuccesses > 6) throw new RangeError("Required successes must be at least the grade target and no more than 6.");
  const strainCost = input.strainCost ?? SPELL_GRADES[grade].strain;
  if (!Number.isInteger(strainCost) || strainCost < 1 || strainCost > 10) throw new RangeError("Strain cost must be 1–10.");
  const surgeOptions = [...new Set(Array.isArray(input.surgeOptions) ? input.surgeOptions : [])];
  if (surgeOptions.some(value => !SPELL_SURGE_OPTIONS.includes(value))) throw new RangeError("Spell contains an unsupported Surge option.");
  if (surgeOptions.includes("increaseImpact") && effectType !== "damage") throw new RangeError("increaseImpact is only valid for a magical damage spell.");
  if (surgeOptions.includes("extendDuration") && (effectType !== "ward" || duration.type !== "rounds")) throw new RangeError("extendDuration requires a fixed-round ward spell.");
  const marginEnhancements=input.marginEnhancements==null?{}:structuredClone(input.marginEnhancements);
  if(!marginEnhancements||typeof marginEnhancements!=="object"||Array.isArray(marginEnhancements)||Object.keys(marginEnhancements).some(key=>!["strong","exceptional"].includes(key)))throw new TypeError("Margin enhancements must use only strong and exceptional outcome entries.");
  for(const [tier,option] of Object.entries(marginEnhancements)) {
    if(!["increaseImpact","extendDuration"].includes(option))throw new RangeError("Margin enhancement must be increaseImpact or extendDuration.");
    if(option==="increaseImpact"&&effectType!=="damage")throw new RangeError("increaseImpact margin enhancement requires a magical damage spell.");
    if(option==="extendDuration"&&(effectType!=="ward"||duration.type!=="rounds"))throw new RangeError("extendDuration margin enhancement requires a fixed-round ward.");
  }

  let partialEffect = input.partialEffect == null ? null : structuredClone(input.partialEffect);
  if (partialEffect) {
    if(actionTime==="ritual")throw new RangeError("Ritual stages do not yet support a partial spell effect; use a bounded full ritual effect.");
    if (effectType === "damage" && (partialEffect.type !== "damage" || !Number.isInteger(partialEffect.impact) || partialEffect.impact < 1 || partialEffect.impact >= effect.impact)) throw new RangeError("A partial damage result must define lower Impact than the full spell.");
    else if (effectType === "ward" && (partialEffect.type !== "ward" || !Number.isInteger(partialEffect.guardBonus) || partialEffect.guardBonus < 1 || partialEffect.guardBonus > effect.guardBonus)) throw new RangeError("A partial ward result must define a bounded Guard bonus no greater than the full effect.");
    else if (effectType === "healing" && (partialEffect.type !== "healing" || partialEffect.mode !== "recovery" || !Number.isInteger(partialEffect.recoveryPoints) || partialEffect.recoveryPoints < 1 || partialEffect.recoveryPoints > effect.recoveryPoints)) throw new RangeError("A partial healing result must define fewer or equal Recovery Points.");
    else if (effectType === "utility" && (partialEffect.type !== "utility" || !textOk(partialEffect.description,500) || !MAGIC_UTILITY_SKILLS.includes(partialEffect.bonusSkill) || partialEffect.bonusSkill!==effect.bonusSkill || partialEffect.bonusDie!=="d4")) throw new RangeError("A partial utility result must grant a bounded d4 benefit to the same defined Skill.");
    else if (effectType === "counter") throw new RangeError("Counter-magic cannot define a partial cancellation unless a dedicated counter ability is authored.");
  }
  let ritualPlan = null;
  if (actionTime === "ritual") {
    const plan=input.ritualPlan;
    if(!plan||typeof plan!=="object"||Array.isArray(plan))throw new TypeError("Ritual spells require an explicit solo ritual plan.");
    const expectedStages=["research","preparation","invocation","resolution"];
    if(plan.singleCasterEligible!==true||!Array.isArray(plan.stages)||plan.stages.join("|")!==expectedStages.join("|"))throw new TypeError("Solo ritual stages must be explicitly ordered: research, preparation, invocation, resolution.");
    if(!Number.isInteger(plan.durationHours)||plan.durationHours<1||plan.durationHours>72)throw new RangeError("Ritual duration must be 1–72 hours.");
    if(!plan.stageHours||typeof plan.stageHours!=="object"||expectedStages.some(stage=>!Number.isInteger(plan.stageHours[stage])||plan.stageHours[stage]<0)||expectedStages.reduce((sum,stage)=>sum+plan.stageHours[stage],0)!==plan.durationHours)throw new TypeError("Ritual stageHours must allocate the full duration across all four stages.");
    if(!Number.isInteger(plan.materialCosts)||plan.materialCosts<0||plan.materialCosts>1000)throw new RangeError("Ritual materialCosts must be an explicit amount from 0 to 1000.");
    if(!Array.isArray(plan.qualifyingInterruptionTags)||plan.qualifyingInterruptionTags.length===0||!plan.stageLossByTag||typeof plan.stageLossByTag!=="object")throw new TypeError("Ritual interruption tags and stage-loss metadata are required.");
    const eligible=plan.qualifyingInterruptionTags.some(tag=>Array.isArray(plan.stageLossByTag[tag])&&plan.stageLossByTag[tag].some(stage=>expectedStages.includes(stage)));
    if(!eligible)throw new TypeError("At least one qualifying ritual interruption must name a stage that can be lost.");
    if(!textOk(plan.failureConsequences,500))throw new TypeError("Ritual failure consequences must be explicitly described.");
    if(effectType==="damage"||effectType==="counter")throw new RangeError("The current solo ritual slice supports warding, healing, and utility effects; hostile damage and counter-magic use encounter actions.");
    ritualPlan={
      singleCasterEligible:true,stages:[...expectedStages],durationHours:plan.durationHours,
      stageHours:{...plan.stageHours},materialCosts:plan.materialCosts,
      qualifyingInterruptionTags:[...new Set(plan.qualifyingInterruptionTags)],
      stageLossByTag:structuredClone(plan.stageLossByTag),
      failureConsequences:plan.failureConsequences.trim(),
    };
  } else if(input.ritualPlan!=null) {
    throw new TypeError("ritualPlan is valid only when actionTime is ritual.");
  }
  const permission = input.permission == null ? null : structuredClone(input.permission);
  if (grade >= 4) {
    if (!permission || !SPELL_PERMISSION_KINDS.includes(permission.kind) || !textOk(permission.details,300)) {
      throw new TypeError("Grade IV–V spells require an explicit ability, ritual, special-opportunity, or setting-rule permission with details.");
    }
    if (permission.kind === "ability" && !textOk(permission.abilityId,80)) throw new TypeError("An ability-gated spell must name its required abilityId.");
  }
  return {
    id, name:input.name.trim(), tradition:traditionName,
    grade, requiredSuccesses, actionTime, rangeBands, targetRule,
    area:textOk(input.area,200)?input.area.trim():null,
    effect:{...effect,description:textOk(effect.description,500)?effect.description.trim():"A defined magical effect."},
    duration, strainCost, components, concentration, counterable:input.counterable, ritualPlan,
    surgeOptions, marginEnhancements, partialEffect, permission,
    attribute:["Intellect","Presence","Resolve","Awareness"].includes(input.attribute)?input.attribute:"Intellect",
    partialResult:Boolean(partialEffect),
  };
}

export function validateSpellDefinition(input) {
  try { return {valid:true, errors:[], spell:normalizeSpellDefinition(input)}; }
  catch (error) { return {valid:false, errors:[error.message], spell:null}; }
}

export function strainCapacityForResolve(resolveRank) {
  if (!Number.isInteger(resolveRank) || resolveRank < 1 || resolveRank > 5) throw new RangeError("Resolve Rank must be 1–5.");
  return 3 + resolveRank;
}

export function overextendedThreshold(resolveRank) {
  if (!Number.isInteger(resolveRank) || resolveRank < 1 || resolveRank > 5) throw new RangeError("Resolve Rank must be 1–5.");
  return resolveRank + 1;
}
