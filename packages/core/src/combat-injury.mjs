import { resolvePoolCheck } from "./dice.mjs";

export const RANGE_BANDS = Object.freeze(["Engaged", "Close", "Near", "Far", "Distant"]);
export const ACTION_SLOTS = Object.freeze(["mainActionAvailable", "moveAvailable", "quickInteractionAvailable", "reactionAvailable"]);
export const RECOVERY_POINTS_REQUIRED = Object.freeze({ Minor:1, Serious:3, Critical:6, "Life-Threatening":8 });
export const INJURY_SEVERITY_BY_HARM = Object.freeze({ 0:null, 1:"Minor", 2:"Serious", 3:"Critical" });
const SKILL_NAMES = Object.freeze([
  "Melee Weapons", "Defense", "Survival", "Tracking", "Investigation", "Spellcasting", "Arcane Lore",
  "Persuasion", "Insight", "Deception", "Athletics", "History", "Medicine", "Ranged Weapons",
  "Stealth", "Navigation", "Animal Handling", "Crafting", "Sleight of Hand",
]);
const ATTRIBUTE_NAMES = Object.freeze(["Might","Agility","Endurance","Intellect","Awareness","Presence","Resolve"]);
const DEFAULT_NPC_ATTRIBUTES = Object.freeze({ Might:2, Agility:2, Endurance:2, Intellect:1, Awareness:2, Presence:1, Resolve:2 });
const DEFAULT_NPC_SKILLS = Object.freeze({ "Melee Weapons":1, Defense:1, "Ranged Weapons":1, Medicine:0 });
const WEAPON_PROFILES = Object.freeze({
  light: Object.freeze({ name:"Light weapon", impact:1, damageType:"physical", range:"melee", attribute:"Agility", skill:"Melee Weapons" }),
  standard: Object.freeze({ name:"Standard weapon", impact:2, damageType:"physical", range:"melee", attribute:"Might", skill:"Melee Weapons" }),
  heavy: Object.freeze({ name:"Heavy weapon", impact:3, damageType:"physical", range:"melee", attribute:"Might", skill:"Melee Weapons" }),
  bow: Object.freeze({ name:"Ordinary bow", impact:2, damageType:"physical", range:"ranged", attribute:"Agility", skill:"Ranged Weapons" }),
});

export function normalizeNpcCombatProfile(input = {}) {
  const attributes = { ...DEFAULT_NPC_ATTRIBUTES };
  for (const name of ATTRIBUTE_NAMES) {
    const value = input.attributes?.[name];
    if (Number.isInteger(value) && value >= 1 && value <= 5) attributes[name] = value;
  }
  const skills = { ...DEFAULT_NPC_SKILLS };
  for (const name of SKILL_NAMES) {
    const value = input.skills?.[name];
    if (Number.isInteger(value) && value >= 0 && value <= 6) skills[name] = value;
  }
  const weaponKey = Object.hasOwn(WEAPON_PROFILES, input.weaponProfile) ? input.weaponProfile : "standard";
  const sourceWeapon = input.weapon && typeof input.weapon === "object" ? input.weapon : WEAPON_PROFILES[weaponKey];
  const weapon = {
    name: typeof sourceWeapon.name === "string" && sourceWeapon.name.trim() ? sourceWeapon.name.trim().slice(0,80) : WEAPON_PROFILES[weaponKey].name,
    impact: Number.isInteger(sourceWeapon.impact) && sourceWeapon.impact >= 1 && sourceWeapon.impact <= 3 ? sourceWeapon.impact : WEAPON_PROFILES[weaponKey].impact,
    damageType: sourceWeapon.damageType === "physical" ? "physical" : "other",
    range: sourceWeapon.range === "ranged" ? "ranged" : "melee",
    attribute: ATTRIBUTE_NAMES.includes(sourceWeapon.attribute) ? sourceWeapon.attribute : WEAPON_PROFILES[weaponKey].attribute,
    skill: SKILL_NAMES.includes(sourceWeapon.skill) ? sourceWeapon.skill : WEAPON_PROFILES[weaponKey].skill,
  };
  const rangeFromPc = RANGE_BANDS.includes(input.rangeFromPc) ? input.rangeFromPc : "Engaged";
  return {
    attributes, skills,
    passiveGuard: Number.isInteger(input.passiveGuard) && input.passiveGuard >= 0 && input.passiveGuard <= 4 ? input.passiveGuard : 1,
    shieldGuardBonus: input.shieldGuardBonus === 1 ? 1 : 0,
    armorProtection: Number.isInteger(input.armorProtection) && input.armorProtection >= 0 && input.armorProtection <= 2 ? input.armorProtection : 0,
    weapon, rangeFromPc,
    behavior: ["aggressive","defensive","withdraw"].includes(input.behavior) ? input.behavior : "aggressive",
    initiativeApproach: input.initiativeApproach === "prepared" ? "prepared" : "aware",
    surprised: input.surprised === true,
    lethalStakesAcknowledged: input.lethalStakesAcknowledged === true,
  };
}

export function makeCombatant({ id, name, kind, attributes, skills, passiveGuard = 1, shieldGuardBonus = 0, armorProtection = 0, magicalGuardBonus = 0, weapon = null, rangeFromPc = "Engaged", behavior = "aggressive", initiativeApproach = "aware", surprised = false, injuries = [], knownSpells = [], strain = 0, strainCapacity = 4, magicEffects = [], sustainedSpell = null }) {
  const injuryRecords = structuredClone(injuries ?? []);
  const incapacitated = injuryRecords.some(injury => injury.status === "active" && injury.severity === "Life-Threatening");
  return {
    id, name, kind,
    attributes: structuredClone(attributes ?? DEFAULT_NPC_ATTRIBUTES),
    skills: structuredClone(skills ?? {}),
    passiveGuard, shieldGuardBonus, armorProtection, magicalGuardBonus,
    knownSpells:structuredClone(knownSpells ?? []), strain, strainCapacity,
    magicEffects:structuredClone(magicEffects ?? []), sustainedSpell:structuredClone(sustainedSpell ?? null),
    weapon: weapon ? structuredClone(weapon) : null,
    rangeFromPc: RANGE_BANDS.includes(rangeFromPc) ? rangeFromPc : "Engaged",
    behavior, initiativeApproach: initiativeApproach === "prepared" ? "prepared" : "aware", surprised,
    conscious: !incapacitated, incapacitated,
    injuries: injuryRecords,
    initiative: null,
    actions: {
      mainActionAvailable: !incapacitated,
      moveAvailable: !incapacitated,
      quickInteractionAvailable: !incapacitated,
      reactionAvailable: !incapacitated && !surprised,
    },
  };
}

export function createInitiative(participants, rngState) {
  let nextState = rngState;
  let drawCount = 0;
  const rows = participants.map((participant, index) => {
    const attribute = participant.initiativeApproach === "prepared" ? "Agility" : "Awareness";
    const result = resolvePoolCheck({
      attributeRank: participant.attributes?.[attribute] ?? 1,
      skillRank: 0,
      targetSuccesses: 1,
      rngState: nextState,
    });
    if (result.outcome !== "impossible" && result.outcome !== "automatic") {
      nextState = result.rngState;
      drawCount += result.rolls.length;
    }
    return {
      participantId: participant.id,
      attribute,
      successes: result.successes,
      rolls: result.rolls,
      outcome: result.outcome,
      sourceOrder: index,
    };
  });
  rows.sort((a,b) => b.successes-a.successes || a.sourceOrder-b.sourceOrder);
  const order = rows.map(row => row.participantId);
  const ties = [];
  for (let i=0;i<rows.length;) {
    let j=i+1;
    while (j<rows.length && rows[j].successes===rows[i].successes) j++;
    if (j-i>1) ties.push(rows.slice(i,j).map(row=>row.participantId));
    i=j;
  }
  return { order, rows, ties, rngState:nextState, drawCount };
}

export function impactBonusForMargin(margin) {
  if (margin >= 5) return 2;
  if (margin >= 3) return 1;
  return 0;
}

export function injurySeverityForHarm(harm) {
  if (!Number.isInteger(harm) || harm <= 0) return null;
  if (harm === 1) return "Minor";
  if (harm === 2) return "Serious";
  if (harm === 3) return "Critical";
  return "Life-Threatening";
}

export function createInjuryRecord({ id, harm, bodyArea = "unspecified", tags = [], affectedSkills = [], cause, deteriorationMechanism = null, lethalStakesAcknowledged = false, day = 1, sceneId = null }) {
  const severity = injurySeverityForHarm(harm);
  if (!severity) return null;
  const safeSkills = [...new Set(affectedSkills.filter(name => SKILL_NAMES.includes(name)))];
  const safeTags = [...new Set(tags.filter(tag => typeof tag === "string" && tag.trim()).map(tag => tag.trim().slice(0,50)))];
  const requiresClock = severity === "Life-Threatening" && typeof deteriorationMechanism === "string" && deteriorationMechanism.trim().length>0;
  return {
    id, severity, harm, bodyArea:String(bodyArea || "unspecified").slice(0,80), tags:safeTags,
    affectedSkills:safeSkills, cause:String(cause || "Unspecified injury").slice(0,240),
    status:"active", treatment:{ status:"untreated", recoveryPoints:0, requiredRecoveryPoints:RECOVERY_POINTS_REQUIRED[severity], lastRecoveryDay:null, recoveryLedger:{} },
    deterioration: requiresClock ? {
      mechanism:deteriorationMechanism.trim().slice(0,160), steps:0, maximumSteps:3,
      active:true, paused:false, terminalState:null, deathPossible:lethalStakesAcknowledged===true,
      lethalStakesAcknowledged:lethalStakesAcknowledged===true, intervalIds:[],
    } : null,
    createdAtDay:day, sceneId,
  };
}

export function skillDiceAfterSeriousInjury(skillDice) {
  const dice = [...skillDice];
  if (!dice.length) return dice;
  const weakestIndex = dice.length - 1;
  const sides = dice[weakestIndex];
  const downgraded = ({ 12:10, 10:8, 8:6, 6:4, 4:null })[sides];
  if (downgraded === null) dice.splice(weakestIndex,1);
  else dice[weakestIndex] = downgraded;
  return dice;
}

export function injuryModifierForSkill(injuries, skill) {
  const active = (injuries ?? []).filter(injury => injury.status === "active" && injury.affectedSkills?.includes(skill));
  if (active.some(injury => injury.severity === "Life-Threatening")) {
    return { blocked:true, reason:"Life-Threatening injury incapacitates the character." };
  }
  if (active.some(injury => injury.severity === "Critical")) {
    return { blocked:true, reason:`A Critical injury currently prevents normal use of ${skill}; assistance or a suitable workaround is required.` };
  }
  if (active.some(injury => injury.severity === "Serious")) return { blocked:false, downgradeOneDie:true, reason:`One ${skill} Skill die is downgraded by a Serious injury.` };
  return { blocked:false, downgradeOneDie:false, reason:null };
}

export function addRecoveryPoint(injury, amount = 1, currentDay = injury?.createdAtDay ?? 1) {
  if (!injury || injury.status !== "active" || !injury.treatment) return { healed:false, recoveryPoints:0 };
  injury.treatment.recoveryPoints = Math.min(injury.treatment.requiredRecoveryPoints, injury.treatment.recoveryPoints + amount);
  const healed = injury.treatment.recoveryPoints >= injury.treatment.requiredRecoveryPoints;
  if (healed) {
    injury.status = injury.treatment.lastingComplication ? "complication" : "healed";
    injury.treatment.healedAtDay = currentDay;
  }
  return { healed, recoveryPoints:injury.treatment.recoveryPoints, requiredRecoveryPoints:injury.treatment.requiredRecoveryPoints };
}

export function findCombatant(encounter, id) {
  return encounter?.participants?.find(participant => participant.id === id) ?? null;
}

export function nextRangeBand(current, direction) {
  const index = RANGE_BANDS.indexOf(current);
  if (index < 0 || !["closer","farther"].includes(direction)) return null;
  const next = index + (direction === "closer" ? -1 : 1);
  return next >= 0 && next < RANGE_BANDS.length ? RANGE_BANDS[next] : null;
}

export function recoveryThreshold(severity) {
  return RECOVERY_POINTS_REQUIRED[severity] ?? null;
}

export function weaponProfile(key = "standard") {
  return structuredClone(WEAPON_PROFILES[key] ?? WEAPON_PROFILES.standard);
}
