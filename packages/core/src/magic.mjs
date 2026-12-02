import { RANGE_BANDS } from "./combat-injury.mjs";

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
]);

const textOk = (value, max=240) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

export function normalizeSpellDefinition(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("A spell definition object is required.");
  const grade = input.grade;
  if (!Number.isInteger(grade) || !SPELL_GRADES[grade]) throw new RangeError("Spell grade must be an integer from I to V (1–5).");
  const id = textOk(input.id,64) ? input.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"_") : "";
  if (!id) throw new TypeError("Spell ID must contain 1–64 safe characters.");
  if (!textOk(input.name,80)) throw new TypeError("Spell name is required (maximum 80 characters).");
  const actionTime = input.actionTime ?? "main";
  if (!["main","reaction","ritual"].includes(actionTime)) throw new RangeError("Spell actionTime must be main, reaction, or ritual.");
  const targetRule = input.targetRule ?? "self";
  if (!["enemy","self","ally","selfOrAlly","injury","any"].includes(targetRule)) throw new RangeError("Spell targetRule is not supported.");
  const effect = structuredClone(input.effect ?? {});
  const effectType = effect.type;
  if (!["damage","ward","healing","counter","utility"].includes(effectType)) throw new RangeError("Spell effect type must be damage, ward, healing, counter, or utility.");
  if (effectType === "damage" && (!Number.isInteger(effect.impact) || effect.impact < 1 || effect.impact > 3)) throw new RangeError("Magical damage Impact must be 1–3.");
  if (effectType === "ward" && (!Number.isInteger(effect.guardBonus) || effect.guardBonus < 1 || effect.guardBonus > 2)) throw new RangeError("Ward Guard bonus must be 1–2.");
  if (effectType === "healing" && (effect.mode !== "recovery" || !Number.isInteger(effect.recoveryPoints) || effect.recoveryPoints < 1 || effect.recoveryPoints > 2)) throw new RangeError("Healing currently supports only a defined 1–2 point recovery effect.");
  if (effectType === "counter" && actionTime !== "reaction") throw new RangeError("Counter-magic must use a Reaction.");
  if (effectType !== "counter" && actionTime === "reaction") throw new RangeError("Only counter-magic may currently be authored as a Reaction spell.");
  const duration = structuredClone(input.duration ?? {type:"instant"});
  if (duration.type === "rounds") {
    if (!Number.isInteger(duration.rounds) || duration.rounds < 1 || duration.rounds > 10) throw new RangeError("Round duration must be 1–10 rounds.");
  } else if (duration.type !== "instant" && duration.type !== "scene") {
    throw new RangeError("Duration must be instant, scene, or a fixed number of rounds.");
  }
  const concentration = input.concentration === true;
  if (concentration && (effectType !== "ward" || duration.type !== "rounds")) throw new RangeError("Concentration currently applies to fixed-duration ward spells only.");
  const components = [...new Set(Array.isArray(input.components) ? input.components : [])];
  if (components.some(value => !SPELL_COMPONENTS.includes(value))) throw new RangeError("Spell contains an unsupported component tag.");
  const rangeBands = [...new Set(Array.isArray(input.rangeBands) ? input.rangeBands : [])];
  if (rangeBands.some(value => !RANGE_BANDS.includes(value)) || rangeBands.length === 0) throw new RangeError("Spell must define one or more valid range bands.");
  const requiredSuccesses = input.requiredSuccesses ?? SPELL_GRADES[grade].successes;
  if (!Number.isInteger(requiredSuccesses) || requiredSuccesses < SPELL_GRADES[grade].successes || requiredSuccesses > 6) throw new RangeError("Required successes must be at least the grade target and no more than 6.");
  const strainCost = input.strainCost ?? SPELL_GRADES[grade].strain;
  if (!Number.isInteger(strainCost) || strainCost < SPELL_GRADES[grade].strain || strainCost > 10) throw new RangeError("Strain cost must be at least the grade cost and no more than 10.");
  const permission = input.permission == null ? null : structuredClone(input.permission);
  if (grade >= 4) {
    if (!permission || !SPELL_PERMISSION_KINDS.includes(permission.kind) || !textOk(permission.details,300)) {
      throw new TypeError("Grade IV–V spells require an explicit ability, ritual, special-opportunity, or setting-rule permission with details.");
    }
    if (permission.kind === "ability" && !textOk(permission.abilityId,80)) throw new TypeError("An ability-gated spell must name its required abilityId.");
  }
  const surgeOptions = [...new Set(Array.isArray(input.surgeOptions) ? input.surgeOptions : [])];
  if (surgeOptions.some(value => !SPELL_SURGE_OPTIONS.includes(value))) throw new RangeError("Spell contains an unsupported Surge option.");
  return {
    id, name:input.name.trim(), tradition:textOk(input.tradition,80)?input.tradition.trim():"Unaligned",
    grade, requiredSuccesses, actionTime, rangeBands, targetRule,
    area:textOk(input.area,200)?input.area.trim():null,
    effect:{...effect,description:textOk(effect.description,500)?effect.description.trim():"A defined magical effect."},
    duration, strainCost, components, concentration, counterable:input.counterable!==false,
    surgeOptions, permission,
    attribute:["Intellect","Presence","Resolve","Awareness"].includes(input.attribute)?input.attribute:"Intellect",
    partialResult:input.partialResult===true,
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
