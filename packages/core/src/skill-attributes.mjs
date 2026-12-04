// Canonical Director defaults for the Skill most commonly associated with each
// Attribute. This mapping guides recommendations; it does not prohibit contextual
// Attribute + Skill combinations chosen by the player or rules adjudication.
export const DIRECTOR_DEFAULT_ATTRIBUTE_BY_SKILL = Object.freeze({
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

export function defaultAttributeForSkill(skill) {
  return Object.hasOwn(DIRECTOR_DEFAULT_ATTRIBUTE_BY_SKILL, skill)
    ? DIRECTOR_DEFAULT_ATTRIBUTE_BY_SKILL[skill]
    : null;
}

// Campaign rules permit contextual pairings (for example, Might + History).
// Validity is therefore based on both traits being present with numeric ranks,
// not on enforcing the Director's default recommendation mapping.
export function isValidAttributeSkillPair(character, attribute, skill) {
  return Boolean(character) &&
    Number.isInteger(character.attributes?.[attribute]) &&
    Number.isInteger(character.skills?.[skill]);
}
