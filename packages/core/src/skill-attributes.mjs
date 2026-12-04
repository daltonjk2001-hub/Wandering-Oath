// Canonical Attribute governing each Skill. This is campaign-rules data,
// shared by the Director, browser UI, and authoritative reducer.
export const SKILL_ATTRIBUTE = Object.freeze({
  "Animal Handling": "Awareness",
  "Arcane Lore": "Intellect",
  Athletics: "Might",
  Crafting: "Intellect",
  Deception: "Presence",
  Defense: "Agility",
  History: "Intellect",
  Insight: "Awareness",
  Investigation: "Intellect",
  Medicine: "Intellect",
  "Melee Weapons": "Might",
  Navigation: "Awareness",
  Persuasion: "Presence",
  "Ranged Weapons": "Agility",
  "Sleight of Hand": "Agility",
  Spellcasting: "Intellect",
  Stealth: "Agility",
  Survival: "Endurance",
  Tracking: "Awareness",
});

export function attributeForSkill(skill) {
  return Object.hasOwn(SKILL_ATTRIBUTE, skill) ? SKILL_ATTRIBUTE[skill] : null;
}

export function isValidSkillAttributePair(attribute, skill) {
  return attributeForSkill(skill) === attribute;
}
