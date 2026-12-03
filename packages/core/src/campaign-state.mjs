import { createEncounterState, createTravelState, createRitualState } from "../../abilities/src/ability-engine.mjs";
import { normalizeSeed } from "./dice.mjs";
import { CORE_SPELL_LIBRARY, DEFAULT_MAGIC_SETTING_PROFILE, MAGIC_NONE_SETTING_PROFILE, strainCapacityForResolve } from "./magic.mjs";
import { generateProceduralWorld } from "./procedural-world.mjs";
import { createCampaignSpecification, validateCampaignSpecification } from "./campaign-specification.mjs";

// These five templates are the authoritative Stage 13 Early checkpoint sheets (12 AP),
// not the earlier unpriced Stage 4 Advanced snapshots.
export const ARCHETYPES = Object.freeze({
  "vanguard": {
    "label": "Vanguard",
    "background": "Soldier",
    "description": "Front-line resilience, weapon skill, and decisive action.",
    "checkpoint": "Early",
    "cumulativeAP": 12,
    "attributes": {
      "Agility": 3,
      "Awareness": 2,
      "Endurance": 3,
      "Intellect": 1,
      "Might": 3,
      "Presence": 1,
      "Resolve": 2
    },
    "skills": {
      "Animal Handling": 0,
      "Arcane Lore": 0,
      "Athletics": 2,
      "Crafting": 0,
      "Deception": 0,
      "Defense": 2,
      "History": 0,
      "Insight": 0,
      "Investigation": 0,
      "Medicine": 0,
      "Melee Weapons": 4,
      "Navigation": 0,
      "Persuasion": 0,
      "Ranged Weapons": 0,
      "Sleight of Hand": 0,
      "Spellcasting": 0,
      "Stealth": 0,
      "Survival": 1,
      "Tracking": 1
    },
    "attributeFeatures": {
      "Might": {
        "3": "Powerful Leverage"
      }
    },
    "dormantAttributeFeatures": [
      {
        "attribute": "Agility",
        "name": "Sure Footing",
        "unlockRank": 4
      },
      {
        "attribute": "Endurance",
        "name": "Sustained Effort",
        "unlockRank": 4
      }
    ],
    "skillTechniques": {
      "Melee Weapons": {
        "4": "Exploit Opening"
      }
    },
    "specializations": [
      "Swordplay",
      "Shield Defense"
    ],
    "startingAbility": "Combat Readiness",
    "startingAbilityId": "combatReadiness",
    "setupAPLedger": [
      {
        "type": "Skill",
        "skill": "Melee Weapons",
        "fromRank": 3,
        "toRank": 4,
        "costAP": 6
      },
      {
        "type": "Ability",
        "abilityId": "combatReadiness",
        "ability": "Combat Readiness",
        "tier": 1,
        "costAP": 2
      },
      {
        "type": "Specialization",
        "specialization": "Shield Defense",
        "costAP": 4
      },
      {
        "type": "Specialization",
        "specialization": "Swordplay",
        "costAP": 0,
        "reason": "Free starting specialization"
      }
    ]
  },
  "scout": {
    "label": "Scout",
    "background": "Outlander",
    "description": "Stealth, tracking, navigation, and expedition survival.",
    "checkpoint": "Early",
    "cumulativeAP": 12,
    "attributes": {
      "Agility": 3,
      "Awareness": 3,
      "Endurance": 2,
      "Intellect": 2,
      "Might": 2,
      "Presence": 1,
      "Resolve": 2
    },
    "skills": {
      "Animal Handling": 0,
      "Arcane Lore": 0,
      "Athletics": 0,
      "Crafting": 0,
      "Deception": 0,
      "Defense": 0,
      "History": 0,
      "Insight": 0,
      "Investigation": 0,
      "Medicine": 0,
      "Melee Weapons": 0,
      "Navigation": 1,
      "Persuasion": 0,
      "Ranged Weapons": 1,
      "Sleight of Hand": 0,
      "Spellcasting": 0,
      "Stealth": 4,
      "Survival": 2,
      "Tracking": 2
    },
    "attributeFeatures": {
      "Agility": {
        "3": "Sure Footing"
      }
    },
    "dormantAttributeFeatures": [
      {
        "attribute": "Awareness",
        "name": "Alert Senses",
        "unlockRank": 4
      }
    ],
    "skillTechniques": {
      "Stealth": {
        "4": "Silent Crossing"
      }
    },
    "specializations": [
      "Infiltration",
      "Beast Tracking"
    ],
    "startingAbility": "Pack Protocol",
    "startingAbilityId": "packProtocol",
    "setupAPLedger": [
      {
        "type": "Skill",
        "skill": "Stealth",
        "fromRank": 3,
        "toRank": 4,
        "costAP": 6
      },
      {
        "type": "Ability",
        "abilityId": "packProtocol",
        "ability": "Pack Protocol",
        "tier": 1,
        "costAP": 2
      },
      {
        "type": "Specialization",
        "specialization": "Beast Tracking",
        "costAP": 4
      },
      {
        "type": "Specialization",
        "specialization": "Infiltration",
        "costAP": 0,
        "reason": "Free starting specialization"
      }
    ]
  },
  "scholarMage": {
    "label": "Scholar-Mage",
    "background": "Scholar",
    "description": "Spellcasting, arcane structure, research, and controlled magic.",
    "checkpoint": "Early",
    "cumulativeAP": 12,
    "attributes": {
      "Agility": 2,
      "Awareness": 2,
      "Endurance": 2,
      "Intellect": 3,
      "Might": 1,
      "Presence": 2,
      "Resolve": 3
    },
    "skills": {
      "Animal Handling": 0,
      "Arcane Lore": 2,
      "Athletics": 0,
      "Crafting": 0,
      "Deception": 0,
      "Defense": 0,
      "History": 1,
      "Insight": 1,
      "Investigation": 2,
      "Medicine": 0,
      "Melee Weapons": 0,
      "Navigation": 0,
      "Persuasion": 0,
      "Ranged Weapons": 0,
      "Sleight of Hand": 0,
      "Spellcasting": 4,
      "Stealth": 0,
      "Survival": 0,
      "Tracking": 0
    },
    "attributeFeatures": {
      "Intellect": {
        "3": "Practical Recall"
      }
    },
    "dormantAttributeFeatures": [
      {
        "attribute": "Resolve",
        "name": "Steady Mind",
        "unlockRank": 4
      }
    ],
    "skillTechniques": {
      "Spellcasting": {
        "4": "Controlled Shaping"
      }
    },
    "specializations": [
      "Runic Scholarship",
      "Elemental Shaping"
    ],
    "startingAbility": "Spell Shaping",
    "startingAbilityId": "spellShaping",
    "setupAPLedger": [
      {
        "type": "Skill",
        "skill": "Spellcasting",
        "fromRank": 3,
        "toRank": 4,
        "costAP": 6
      },
      {
        "type": "Ability",
        "abilityId": "spellShaping",
        "ability": "Spell Shaping",
        "tier": 1,
        "costAP": 2
      },
      {
        "type": "Specialization",
        "specialization": "Elemental Shaping",
        "costAP": 4
      },
      {
        "type": "Specialization",
        "specialization": "Runic Scholarship",
        "costAP": 0,
        "reason": "Free starting specialization"
      }
    ]
  },
  "envoy": {
    "label": "Envoy",
    "background": "Merchant",
    "description": "Negotiation, social reading, disguise, and faction relationships.",
    "checkpoint": "Early",
    "cumulativeAP": 12,
    "attributes": {
      "Agility": 2,
      "Awareness": 2,
      "Endurance": 2,
      "Intellect": 3,
      "Might": 1,
      "Presence": 3,
      "Resolve": 2
    },
    "skills": {
      "Animal Handling": 0,
      "Arcane Lore": 0,
      "Athletics": 0,
      "Crafting": 0,
      "Deception": 2,
      "Defense": 0,
      "History": 1,
      "Insight": 2,
      "Investigation": 0,
      "Medicine": 0,
      "Melee Weapons": 0,
      "Navigation": 0,
      "Persuasion": 4,
      "Ranged Weapons": 0,
      "Sleight of Hand": 1,
      "Spellcasting": 0,
      "Stealth": 0,
      "Survival": 0,
      "Tracking": 0
    },
    "attributeFeatures": {
      "Presence": {
        "3": "Commanding Bearing"
      }
    },
    "dormantAttributeFeatures": [
      {
        "attribute": "Intellect",
        "name": "Practical Recall",
        "unlockRank": 4
      }
    ],
    "skillTechniques": {
      "Persuasion": {
        "4": "Measured Appeal"
      }
    },
    "specializations": [
      "Bargaining",
      "Empathic Reading"
    ],
    "startingAbility": "Etiquette",
    "startingAbilityId": "etiquette",
    "setupAPLedger": [
      {
        "type": "Skill",
        "skill": "Persuasion",
        "fromRank": 3,
        "toRank": 4,
        "costAP": 6
      },
      {
        "type": "Ability",
        "abilityId": "etiquette",
        "ability": "Etiquette",
        "tier": 1,
        "costAP": 2
      },
      {
        "type": "Specialization",
        "specialization": "Empathic Reading",
        "costAP": 4
      },
      {
        "type": "Specialization",
        "specialization": "Bargaining",
        "costAP": 0,
        "reason": "Free starting specialization"
      }
    ]
  },
  "fieldMedic": {
    "label": "Field Medic",
    "background": "Acolyte / Healer",
    "description": "Medical diagnosis, practical repairs, and field support.",
    "checkpoint": "Early",
    "cumulativeAP": 12,
    "attributes": {
      "Agility": 2,
      "Awareness": 2,
      "Endurance": 3,
      "Intellect": 3,
      "Might": 2,
      "Presence": 1,
      "Resolve": 2
    },
    "skills": {
      "Animal Handling": 1,
      "Arcane Lore": 0,
      "Athletics": 0,
      "Crafting": 2,
      "Deception": 0,
      "Defense": 0,
      "History": 0,
      "Insight": 0,
      "Investigation": 1,
      "Medicine": 4,
      "Melee Weapons": 0,
      "Navigation": 0,
      "Persuasion": 0,
      "Ranged Weapons": 0,
      "Sleight of Hand": 0,
      "Spellcasting": 0,
      "Stealth": 0,
      "Survival": 2,
      "Tracking": 0
    },
    "attributeFeatures": {
      "Intellect": {
        "3": "Practical Recall"
      }
    },
    "dormantAttributeFeatures": [
      {
        "attribute": "Endurance",
        "name": "Sustained Effort",
        "unlockRank": 4
      }
    ],
    "skillTechniques": {
      "Medicine": {
        "4": "Stabilize"
      }
    },
    "specializations": [
      "Trauma Care",
      "Herbal Medicine"
    ],
    "startingAbility": "Improviser",
    "startingAbilityId": "improviser",
    "setupAPLedger": [
      {
        "type": "Skill",
        "skill": "Medicine",
        "fromRank": 3,
        "toRank": 4,
        "costAP": 6
      },
      {
        "type": "Ability",
        "abilityId": "improviser",
        "ability": "Improviser",
        "tier": 1,
        "costAP": 2
      },
      {
        "type": "Specialization",
        "specialization": "Herbal Medicine",
        "costAP": 4
      },
      {
        "type": "Specialization",
        "specialization": "Trauma Care",
        "costAP": 0,
        "reason": "Free starting specialization"
      }
    ]
  }
});

function randomSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const value = new Uint32Array(1); globalThis.crypto.getRandomValues(value); return value[0] || 0x6d2b79f5;
  }
  return normalizeSeed(`${Date.now()}-${Math.random()}`);
}

export function createCampaignState({ campaignId, campaignName, characterName, archetype = "scout", setting = "High fantasy adventure", seed = randomSeed(), campaignSpecification = null }) {
  if (!campaignId || !characterName?.trim()) throw new TypeError("Campaign and character IDs/names are required.");
  const template = ARCHETYPES[archetype];
  if (!template) throw new RangeError(`Unknown archetype: ${archetype}`);
  const now = new Date().toISOString();
  const specification = campaignSpecification
    ? structuredClone(campaignSpecification)
    : createCampaignSpecification({ rawConcept: setting, playerReviewed: true });
  if (campaignSpecification && specification.playerReviewed !== true) {
    throw new TypeError("The Campaign Specification must be explicitly reviewed before campaign creation.");
  }
  const specificationValidation = validateCampaignSpecification(specification);
  if (!specificationValidation.valid) throw new TypeError("Campaign Specification validation failed: " + specificationValidation.errors.join(" "));
  const world = generateProceduralWorld({ seed, campaignName, characterName, archetype, setting: specification.rawConcept, specification });
  const attributes = structuredClone(template.attributes);
  const skills = structuredClone(template.skills);
  const setupAPLedger = structuredClone(template.setupAPLedger);
  const setupAPSpent = setupAPLedger.reduce((sum, item) => sum + item.costAP, 0);
  if (setupAPSpent !== template.cumulativeAP) {
    throw new Error(`Canonical setup AP mismatch for ${template.label}: ledger ${setupAPSpent}, sheet ${template.cumulativeAP}.`);
  }
  const activeCharacter = {
    id: `pc-${campaignId}`, name: characterName.trim(), role: "player-character", archetype,
    background: template.background,
    characterSheetVersion: "stage13-early-v0.1",
    checkpoint: template.checkpoint,
    attributes, skills,
    ranks: {
      attributes: Object.fromEntries(Object.entries(attributes).map(([key, value]) => [key.replaceAll(" ", ""), value])),
      skills: Object.fromEntries(Object.entries(skills).map(([key, value]) => [key.replaceAll(" ", ""), value])),
    },
    ap: template.cumulativeAP - setupAPSpent,
    earnedAP: template.cumulativeAP,
    setupAPSpent,
    setupAPLedger,
    ownedAbilities: [template.startingAbilityId],
    purchaseDisclosuresShown: {},
    majorCampaignMilestone: false, strain: 0, strainCapacity: strainCapacityForResolve(attributes.Resolve), knownSpells: [], magicTraditions: [], spellAcquisitions: {}, magicEffects: [], sustainedSpell: null, injuries: [],
    combatProfile: { passiveGuard:1, shieldGuardBonus:0, armorProtection:0, gearDescription:"Unarmored baseline" },
    specializations: structuredClone(template.specializations),
    skillTechniques: structuredClone(template.skillTechniques),
    attributeFeatures: structuredClone(template.attributeFeatures),
    dormantAttributeFeatures: structuredClone(template.dormantAttributeFeatures),
    startingAbility: template.startingAbility, startingAbilityId: template.startingAbilityId,
  };
  const abilityState = {
    ...createEncounterState({ encounterId: null, opening: null, quickInteractionAvailable: true, mainActionSpent: false }),
    ...createTravelState({ travelLegId: null, travelLegStarted: false }),
    ...createRitualState(),
    encounterId: null, sessionId: null, actors: [],
    ownedAbilities: [...activeCharacter.ownedAbilities],
    useLedger: { encounter: {}, travelLeg: {}, ritual: {}, session: {} },
    ritualInstances: {}, supplyUnits: [], soloContingency: null,
  };
  return {
    schemaVersion: 1, campaignId,
    magicState: { spellLibrary: structuredClone(CORE_SPELL_LIBRARY), settingProfile: structuredClone(specification.settings.magicLevel === "none" ? MAGIC_NONE_SETTING_PROFILE : DEFAULT_MAGIC_SETTING_PROFILE), riskLedger: [], pendingCast: null, castSequence: 0 },
    meta: { name: campaignName?.trim() || `${characterName.trim()}'s Chronicle`, setting: specification.rawConcept, settingPrompt: specification.rawConcept, worldName: world.identity.name, createdAt: now, updatedAt: now, status: "active", rulesVersion: "mixed-dice-v1" },
    campaignSpecification: structuredClone(specification),
    generationManifest: structuredClone(world.generationManifest),
    activeCharacter,
    party: [], // Solo mode starts with exactly one PC; NPCs live in the world roster, never the PC party.
    npcRoster: [],
    worldTime: { day: 1, watch: 1, hour: 8, minute: 0, elapsedHours: 0 },
    world,
    chapter: { number: 1, title: world.mainStory.acts[0].title, active: false, id: `chapter-${campaignId}-1`, startedAt: null, endedAt: null },
    scene: { id: `scene-${campaignId}-1`, number: 1, title: world.openingScene.title, location: world.openingScene.location, locationId: world.openingScene.locationId, description: world.openingScene.description, objective: world.openingScene.objective, pressure: world.openingScene.pressure, status: "ready", startedAt: null, endedAt: null },
    encounter: null,
    travel: { activeLeg: null, supplyLedger: [] },
    resourceState: { inventories: { [`pc-${campaignId}`]: { ownerId:`pc-${campaignId}`, ownerName:characterName.trim(), items:[], currency:0 } }, expeditionSupplies:{food:0,water:0,fuel:0,medicine:0}, operationLedger:{}, travelProvisionLedger:{}, restLedger:{}, fatigue:{level:"none",cause:null,updatedAt:null} },
    projects: [], relationships: [], factions: [], clocks: [], leverage: [], factionTurns: [], socialChecks: [],
    journal: [], domainEvents: [], eventSequence: 0,
    rng: { algorithm: "xorshift32", state: normalizeSeed(seed), drawCount: 0 },
    abilityState,
    capabilityState: { skillTechniqueUses:{} },
    settings: { playMode: "solo", presentation: "theater-of-the-mind", localNarration: true, directorEngine: "local-v1" },
  };
}
