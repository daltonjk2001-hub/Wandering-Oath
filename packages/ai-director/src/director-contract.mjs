import { characterCapabilitySummary } from "../../core/src/character-capabilities.mjs";
import { isValidSkillAttributePair } from "../../core/src/skill-attributes.mjs";

export const DIRECTOR_DIFFICULTIES = Object.freeze([
  "easy", "moderate", "difficult", "veryDifficult", "extreme", "legendary",
]);

const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value, max, required = false) => {
  if (typeof value !== "string") return required ? null : "";
  const trimmed = value.trim();
  return trimmed.length <= max && (!required || trimmed.length > 0) ? trimmed : null;
};
const pickText = (value, max) => text(value, max) ?? "";
function isPlayerVisibleKnowledge(item) {
  const visibility = String(item?.visibility ?? "").toLowerCase();
  if (["private", "secret", "hidden", "undiscovered"].includes(visibility)) return false;
  if (item?.playerKnown === true || item?.public === true || item?.discovered === true) return true;
  return ["public", "discovered", "revealed"].includes(visibility);
}

function shortList(value, mapper, max = 8) {
  return (Array.isArray(value) ? value : []).slice(-max).map(mapper);
}

export function createDirectorContext(state) {
  if (!isRecord(state) || !isRecord(state.activeCharacter) || !isRecord(state.scene)) {
    throw new TypeError("A loaded campaign with a player character and scene is required.");
  }
  const pc = state.activeCharacter;
  const npcById = new Map((state.npcRoster ?? []).map(npc => [npc.id, npc]));
  return {
    schemaVersion: 1,
    eventSequence: Number.isInteger(state.eventSequence) ? state.eventSequence : 0,
    world: (() => {
      const source = state.world;
      if (!isRecord(source) || !isRecord(source.identity)) return null;
      const current = (source.locations ?? []).find(row => row.id === (state.scene?.locationId ?? source.currentLocationId));
      const main = source.mainStory ?? {};
      const act = (main.acts ?? [])[main.currentActIndex ?? 0];
      return {
        name: pickText(source.identity.name, 120),
        premise: pickText(source.identity.premise, 600),
        style: pickText(source.identity.style, 40),
        campaignSettings: (() => {
          const settings = source.campaignSpecification?.settings ?? {};
          return {
            genres: Array.isArray(source.campaignSpecification?.genres) ? source.campaignSpecification.genres.slice(0, 5) : [],
            tone: pickText(settings.tone, 30),
            difficulty: pickText(settings.difficulty, 30),
            scale: pickText(settings.scale, 30),
            technologyLevel: pickText(settings.technologyLevel, 30),
            magicLevel: pickText(settings.magicLevel, 30),
            themes: shortList((settings.themes ?? []).filter(theme =>
              !(source.generationProfile?.contentPolicy?.forbiddenTerms ?? []).some(term =>
                String(theme).toLowerCase().includes(String(term).toLowerCase())
              )
            ), item => pickText(item, 100), 8),
            contentBoundaries: shortList(settings.contentBoundaries, item => pickText(item, 100), 8),
          };
        })(),
        currentLocation: current ? {
          name: pickText(current.name, 120),
          summary: pickText(current.summary, 320),
          atmosphere: pickText(current.atmosphere, 240),
        } : null,
        knownLocations: shortList((source.locations ?? []).filter(row => row.discovered === true || row.status === "discovered"), row => ({
          name: pickText(row.name, 120), kind: pickText(row.kind, 60), summary: pickText(row.summary, 240),
        }), 8),
        mainStory: {
          title: pickText(main.title, 140),
          status: pickText(main.status, 30),
          currentActTitle: pickText(act?.title, 140),
          currentObjective: pickText(act?.objective, 400),
        },
        activeSideQuests: shortList((source.sideQuests ?? []).filter(row => row.status === "active"), row => ({
          title: pickText(row.title, 140), summary: pickText(row.summary, 240), status: "active",
        }), 5),
        knownRumors: shortList((source.rumorLeads ?? []).filter(row => row.status === "discovered" && row.visibility === "discovered"), row => ({
          title: pickText(row.title, 140), clue: pickText(row.clue, 360),
          sourceDisclosure: pickText(row.sourceDisclosure, 120), reliability: pickText(row.reliability, 30),
        }), 8),
        recentDiscoveries: shortList(source.discoveries, row => ({
          type: pickText(row.type, 30), title: pickText(row.title, 140), summary: pickText(row.summary, 240),
        }), 5),
      };
    })(),
    campaign: {
      name: pickText(state.meta?.name, 120),
      setting: pickText(state.meta?.setting, 160),
      chapterNumber: Number.isInteger(state.chapter?.number) ? state.chapter.number : 1,
      chapterTitle: pickText(state.chapter?.title, 140),
      chapterActive: state.chapter?.active === true,
    },
    scene: {
      id: pickText(state.scene.id, 180),
      number: Number.isInteger(state.scene.number) ? state.scene.number : 1,
      title: pickText(state.scene.title, 140),
      location: pickText(state.scene.location, 160),
      objective: pickText(state.scene.objective, 500),
      pressure: pickText(state.scene.pressure, 500),
      status: pickText(state.scene.status, 30),
    },
    worldTime: {
      day: Number(state.worldTime?.day ?? 1),
      watch: Number(state.worldTime?.watch ?? 1),
      hour: Number(state.worldTime?.hour ?? 8),
      minute: Number(state.worldTime?.minute ?? 0),
      elapsedHours: Number(state.worldTime?.elapsedHours ?? 0),
    },
    playerCharacter: {
      name: pickText(pc.name, 100),
      archetype: pickText(pc.archetype, 80),
      background: pickText(pc.background, 100),
      attributes: { ...(pc.attributes ?? {}) },
      skills: { ...(pc.skills ?? {}) },
      ownedAbilities: shortList(pc.ownedAbilities, value => pickText(value, 80), 30),
      capabilities: characterCapabilitySummary(pc),
      knownSpells: shortList(pc.knownSpells, value => pickText(value, 80), 30),
      strain: Number(pc.strain ?? 0),
      injuries: shortList(pc.injuries, injury => ({
        severity: pickText(injury.severity, 40),
        status: pickText(injury.status, 30),
        affectedSkills: shortList(injury.affectedSkills, value => pickText(value, 60), 10),
      }), 8),
    },
    npcs: shortList((state.npcRoster ?? []).filter(npc => npc.present !== false), npc => ({
      name: pickText(npc.name, 100),
      role: pickText(npc.role, 100),
      willing: npc.willing === true,
      capable: npc.capable === true,
      followingPlan: npc.followingPlan === true,
    }), 12),
    relationships: shortList(state.relationships, relationship => ({
      npcName: pickText(npcById.get(relationship.npcId)?.name, 100),
      attitude: Number.isInteger(relationship.attitude) ? relationship.attitude : null,
      trust: Number.isInteger(relationship.trust) ? relationship.trust : null,
      // Relationship motives/limits are private by default. Only explicit player-visible
      // disclosures may enter the Director projection.
      motives: shortList((relationship.knownMotives ?? []).filter(isPlayerVisibleKnowledge), item => pickText(item.fact, 160), 5),
      limits: shortList((relationship.knownLimits ?? []).filter(isPlayerVisibleKnowledge), item => pickText(item.fact, 160), 5),
      obligations: shortList(relationship.obligations, item => pickText(item.description ?? item, 180), 5),
      knowledge: shortList((relationship.knowledge ?? []).filter(isPlayerVisibleKnowledge), item => ({
        fact: pickText(item.fact, 300), source: pickText(item.source, 180), visibility: pickText(item.visibility, 20)
      }), 8),
    }), 12),
    factions: shortList(state.factions, faction => ({
      name: pickText(faction.name, 120),
      description: pickText(faction.description ?? faction.identity, 300),
      goals: pickText(faction.goals, 420),
      methods: pickText(faction.methods, 320),
      publicReputation: pickText(faction.publicReputation, 220),
      standing: Number.isInteger(faction.standing) ? faction.standing : null,
      constraints: shortList(faction.constraints, item => pickText(item, 160), 5),
      vulnerabilities: shortList(faction.vulnerabilities, item => pickText(item, 160), 5),
    }), 10),
    clocks: shortList(state.clocks, clock => ({
      name: pickText(clock.name, 120),
      progress: Number(clock.progress ?? 0),
      segments: Number(clock.segments ?? 0),
      status: pickText(clock.status, 30),
    }), 10),
    resources: (() => {
      const inventory = state.resourceState?.inventories?.[pc.id] ?? {};
      const fatigue = state.resourceState?.fatigueByOwner?.[pc.id] ?? state.resourceState?.fatigue ?? {};
      return {
        items: shortList(inventory.items, item => ({
          name: pickText(item.name, 100),
          category: pickText(item.category, 30),
          quantity: Number(item.quantity ?? 0),
          condition: pickText(item.condition, 30),
          tags: shortList(item.tags, tag => pickText(tag, 40), 8),
        }), 24),
        currency: Number(inventory.currency ?? 0),
        supplies: {
          food: Number(state.resourceState?.expeditionSupplies?.food ?? 0),
          water: Number(state.resourceState?.expeditionSupplies?.water ?? 0),
          fuel: Number(state.resourceState?.expeditionSupplies?.fuel ?? 0),
          medicine: Number(state.resourceState?.expeditionSupplies?.medicine ?? 0),
        },
        fatigue: pickText(fatigue.level, 30) || "none",
      };
    })(),
    encounter: {
      active: state.encounter?.active === true,
      round: Number(state.encounter?.round ?? 0),
    },
    travel: {
      active: state.travel?.activeLeg?.status === "in-progress",
      status: pickText(state.travel?.activeLeg?.status, 30),
    },
    recentJournal: shortList(state.journal, entry => ({
      kind: pickText(entry.kind, 20),
      text: pickText(entry.text, 420),
      sceneId: pickText(entry.sceneId, 180),
    }), 12),
    recentEvents: shortList(state.domainEvents, event => ({
      type: pickText(event.type, 80),
      summary: pickText(event.summary, 260),
    }), 8),
  };
}

// A deliberately narrower allowlist for any future language capability.
// This projection is separate from the richer native Director context. New fields
// must not reach a model merely because they were added to createDirectorContext.
export function createModelVisibleDirectorContext(state) {
  const context = createDirectorContext(state);
  const world = context.world ? {
    name: context.world.name,
    style: context.world.style,
    currentLocation: context.world.currentLocation,
    knownLocations: context.world.knownLocations,
    knownRumors: context.world.knownRumors,
  } : null;
  const visibleClocks = (state.clocks ?? [])
    .filter(isPlayerVisibleKnowledge)
    .slice(-10)
    .map(clock => ({
      name: pickText(clock.name, 120),
      progress: Number(clock.progress ?? 0),
      segments: Number(clock.segments ?? 0),
      status: pickText(clock.status, 30),
    }));
  return {
    schemaVersion: "model-visible-director.v1",
    world,
    campaign: {
      name: context.campaign.name,
      setting: context.campaign.setting,
    },
    scene: {
      title: context.scene.title,
      location: context.scene.location,
      objective: context.scene.objective,
      status: context.scene.status,
    },
    worldTime: context.worldTime,
    playerCharacter: context.playerCharacter,
    npcs: context.npcs.map(npc => ({ name: npc.name })),
    relationships: context.relationships.map(relationship => ({
      npcName: relationship.npcName,
      motives: relationship.motives,
      limits: relationship.limits,
      knowledge: relationship.knowledge,
    })),
    factions: context.factions.map(faction => ({
      name: faction.name,
      publicReputation: faction.publicReputation,
    })),
    clocks: visibleClocks,
    resources: context.resources,
    encounter: context.encounter,
    travel: context.travel,
  };
}

export function validateDirectorOutput(candidate, context, { checkResolution = null } = {}) {
  let value = candidate;
  if (typeof value === "string") {
    try { value = JSON.parse(value); }
    catch { throw new TypeError("AI Director response was not valid JSON."); }
  }
  if (!isRecord(value)) throw new TypeError("AI Director response must be a JSON object.");
  const allowedKeys = new Set(["narration", "sceneFocus", "choices", "suggestedCheck", "capabilityHints"]);
  if (Object.keys(value).some(key => !allowedKeys.has(key))) {
    throw new TypeError("AI Director response included an unsupported field.");
  }
  const narration = text(value.narration, 4000, true);
  if (!narration) throw new TypeError("AI Director narration must contain 1–4000 characters.");
  const sceneFocus = value.sceneFocus === undefined ? "" : text(value.sceneFocus, 800);
  if (sceneFocus === null) throw new TypeError("AI Director scene focus exceeds 800 characters.");
  const rawChoices = value.choices === undefined ? [] : value.choices;
  if (!Array.isArray(rawChoices) || rawChoices.length > 3) throw new TypeError("AI Director may offer at most three choices.");
  const choices = rawChoices.map((choice, index) => {
    if (!isRecord(choice) || Object.keys(choice).some(key => !["label", "approach", "risk"].includes(key))) {
      throw new TypeError("AI Director choice " + (index + 1) + " has an unsupported shape.");
    }
    const label = text(choice.label, 100, true);
    const approach = text(choice.approach, 500, true);
    const risk = choice.risk === undefined ? "" : text(choice.risk, 240);
    if (!label || !approach || risk === null) throw new TypeError("AI Director choices contain missing or oversized text.");
    return { label, approach, risk };
  });
  let suggestedCheck = null;
  if (value.suggestedCheck !== undefined && value.suggestedCheck !== null) {
    if (checkResolution !== null) throw new TypeError("A resolved check cannot be replaced by a second AI check suggestion.");
    const suggestion = value.suggestedCheck;
    if (!isRecord(suggestion) || Object.keys(suggestion).some(key => !["attribute", "skill", "difficulty", "stakes", "rationale", "partialAllowed", "specializationId"].includes(key))) {
      throw new TypeError("AI Director check suggestion has an unsupported shape.");
    }
    const attribute = text(suggestion.attribute, 60, true);
    const skill = text(suggestion.skill, 60, true);
    const difficulty = text(suggestion.difficulty, 40, true);
    const stakes = text(suggestion.stakes, 600, true);
    const rationale = suggestion.rationale === undefined ? "" : text(suggestion.rationale, 500);
    if (!attribute || !Object.hasOwn(context.playerCharacter.attributes, attribute)) {
      throw new TypeError("AI Director suggested an Attribute the character does not have.");
    }
    if (!skill || !Object.hasOwn(context.playerCharacter.skills, skill)) {
      throw new TypeError("AI Director suggested a Skill the character does not have.");
    }
    if (!isValidSkillAttributePair(attribute, skill)) {
      throw new TypeError("AI Director suggested an Attribute that does not govern this Skill.");
    }
    if (!DIRECTOR_DIFFICULTIES.includes(difficulty) || !stakes || rationale === null || typeof suggestion.partialAllowed !== "boolean") {
      throw new TypeError("AI Director check suggestion is incomplete or invalid.");
    }
    const specializationId = suggestion.specializationId === undefined ? null : text(suggestion.specializationId,180,true);
    if (suggestion.specializationId !== undefined && (!specializationId ||
        !context.playerCharacter.capabilities.specializations.some(row=>row.id===specializationId && row.skill===skill))) {
      throw new TypeError("AI Director suggested a Specialization the character does not own for this Skill.");
    }
    suggestedCheck = { attribute, skill, difficulty, stakes, rationale, partialAllowed: suggestion.partialAllowed, ...(specializationId ? {specializationId} : {}) };
  }
  const rawHints = value.capabilityHints === undefined ? [] : value.capabilityHints;
  if (!Array.isArray(rawHints) || rawHints.length > 4) throw new TypeError("AI Director may reference at most four character capabilities.");
  const capabilityIds = new Set(context.playerCharacter.capabilities.capabilities.map(row=>row.id));
  const capabilityHints = rawHints.map((hint,index)=>{
    if (!isRecord(hint) || Object.keys(hint).some(key=>!["id","reason"].includes(key))) throw new TypeError("AI Director capability hint "+(index+1)+" has an unsupported shape.");
    const id = text(hint.id,180,true), reason = hint.reason === undefined ? "" : text(hint.reason,240);
    if (!id || !capabilityIds.has(id) || reason === null) throw new TypeError("AI Director referenced a capability the character does not own.");
    return {id,reason:reason??""};
  });
  if (new Set(capabilityHints.map(row=>row.id)).size !== capabilityHints.length) throw new TypeError("AI Director capability hints must be unique.");
  return { narration, sceneFocus: sceneFocus ?? "", choices, suggestedCheck, capabilityHints };
}

