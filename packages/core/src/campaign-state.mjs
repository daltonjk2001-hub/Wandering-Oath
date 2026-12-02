import { createEncounterState, createTravelState, createRitualState } from "../../abilities/src/ability-engine.mjs";
import { normalizeSeed } from "./dice.mjs";

export const ARCHETYPES = Object.freeze({
  vanguard: {
    label: "Vanguard", description: "Front-line resilience, weapon skill, and decisive action.",
    attributes: { Might: 4, Agility: 2, Endurance: 3, Intellect: 2, Awareness: 2, Presence: 3, Resolve: 2 },
    skills: { "Melee Weapons": 3, Defense: 2, Athletics: 2, "Ranged Weapons": 0, Survival: 1 },
    startingAbility: "Combat Readiness", startingAbilityId: "combatReadiness",
  },
  scout: {
    label: "Scout", description: "Stealth, tracking, navigation, and expedition survival.",
    attributes: { Might: 2, Agility: 4, Endurance: 3, Intellect: 2, Awareness: 4, Presence: 2, Resolve: 2 },
    skills: { Stealth: 3, Tracking: 2, Survival: 2, Navigation: 2, "Ranged Weapons": 1 },
    startingAbility: "Pack Protocol", startingAbilityId: "packProtocol",
  },
  scholarMage: {
    label: "Scholar-Mage", description: "Spellcasting, arcane structure, research, and controlled magic.",
    attributes: { Might: 1, Agility: 2, Endurance: 2, Intellect: 4, Awareness: 3, Presence: 2, Resolve: 3 },
    skills: { Spellcasting: 3, "Arcane Lore": 3, Investigation: 2, History: 2, Medicine: 0 },
    startingAbility: "Spell Shaping", startingAbilityId: "spellShaping",
  },
  envoy: {
    label: "Envoy", description: "Negotiation, social reading, disguise, and faction relationships.",
    attributes: { Might: 1, Agility: 2, Endurance: 2, Intellect: 3, Awareness: 3, Presence: 4, Resolve: 3 },
    skills: { Persuasion: 3, Insight: 2, Deception: 2, History: 1, Investigation: 1 },
    startingAbility: "Etiquette", startingAbilityId: "etiquette",
  },
  fieldMedic: {
    label: "Field Medic", description: "Medical diagnosis, practical repairs, and field support.",
    attributes: { Might: 2, Agility: 2, Endurance: 3, Intellect: 4, Awareness: 3, Presence: 2, Resolve: 3 },
    skills: { Medicine: 3, Crafting: 2, Survival: 2, Investigation: 1, "Arcane Lore": 0 },
    startingAbility: "Improviser", startingAbilityId: "improviser",
  },
});

function randomSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const value = new Uint32Array(1); globalThis.crypto.getRandomValues(value); return value[0] || 0x6d2b79f5;
  }
  return normalizeSeed(`${Date.now()}-${Math.random()}`);
}

export function createCampaignState({ campaignId, campaignName, characterName, archetype = "scout", setting = "The Meridian Coast", seed = randomSeed() }) {
  if (!campaignId || !characterName?.trim()) throw new TypeError("Campaign and character IDs/names are required.");
  const template = ARCHETYPES[archetype];
  if (!template) throw new RangeError(`Unknown archetype: ${archetype}`);
  const now = new Date().toISOString();
  const attributes = structuredClone(template.attributes);
  const skillNames = ["Melee Weapons", "Defense", "Survival", "Tracking", "Investigation", "Spellcasting", "Arcane Lore", "Persuasion", "Insight", "Deception", "Athletics", "History", "Medicine", "Ranged Weapons", "Stealth", "Navigation", "Animal Handling", "Crafting", "Sleight of Hand"];
  const skills = Object.fromEntries(skillNames.map(name => [name, template.skills[name] ?? 0]));
  const activeCharacter = {
    id: `pc-${campaignId}`, name: characterName.trim(), role: "player-character", archetype,
    attributes, skills,
    ranks: {
      attributes: Object.fromEntries(Object.entries(attributes).map(([key, value]) => [key.replaceAll(" ", ""), value])),
      skills: Object.fromEntries(Object.entries(skills).map(([key, value]) => [key.replaceAll(" ", ""), value])),
    },
    ap: 0, earnedAP: 12, setupAPSpent: 12, ownedAbilities: [template.startingAbilityId], purchaseDisclosuresShown: {},
    majorCampaignMilestone: false, strain: 0, strainCapacity: 6, injuries: [],
    specializations: [], skillTechniques: {}, attributeFeatures: {},
    startingAbility: template.startingAbility, startingAbilityId: template.startingAbilityId,
  };
  const abilityState = {
    ...createEncounterState({ encounterId: null, opening: null, quickInteractionAvailable: true, mainActionSpent: false }),
    ...createTravelState({ travelLegId: null, travelLegStarted: false }),
    ...createRitualState(),
    encounterId: null, sessionId: null, actors: [],
    useLedger: { encounter: {}, travelLeg: {}, ritual: {}, session: {} },
    ritualInstances: {}, supplyUnits: [], soloContingency: null,
  };
  return {
    schemaVersion: 1, campaignId,
    meta: { name: campaignName?.trim() || `${characterName.trim()}'s Chronicle`, setting: setting.trim(), createdAt: now, updatedAt: now, status: "active", rulesVersion: "mixed-dice-v1" },
    activeCharacter,
    party: [], // Solo mode starts with exactly one PC; NPCs live in the world roster, never the PC party.
    npcRoster: [],
    worldTime: { day: 1, watch: 1, hour: 8, minute: 0, elapsedHours: 0 },
    chapter: { number: 1, title: "The Bell at Lantern Quay", active: false, id: `chapter-${campaignId}-1`, startedAt: null, endedAt: null },
    scene: { id: `scene-${campaignId}-1`, number: 1, title: "The Bell at Lantern Quay", location: "Lantern Quay", objective: "Find out why the harbor bell is ringing out of sequence.", pressure: "A crowd is gathering as the tide turns.", status: "ready", startedAt: null, endedAt: null },
    encounter: null,
    travel: { activeLeg: null, supplyLedger: [] },
    projects: [], relationships: [], factions: [], clocks: [],
    journal: [], domainEvents: [], eventSequence: 0,
    rng: { algorithm: "xorshift32", state: normalizeSeed(seed), drawCount: 0 },
    abilityState,
    settings: { playMode: "solo", presentation: "theater-of-the-mind", localNarration: true, aiProvider: "not-configured" },
  };
}
