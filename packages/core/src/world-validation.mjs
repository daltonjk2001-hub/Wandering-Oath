export const WORLD_SCHEMA_VERSION = 2;
export const GENERATION_MANIFEST_VERSION = "generation-manifest-v1.0.0";

const WORLD_ENTITY_STATUSES = new Set(["hidden", "rumored", "discovered", "offered", "active", "completed", "failed", "abandoned", "prepared", "resolved", "available", "claimed", "locked"]);
const KNOWLEDGE_VISIBILITY = new Set(["public", "private", "secret"]);
const EVIDENCE_TYPES = new Set([
  "MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed",
  "TravelLegCompleted", "NpcRelationshipCreated", "NpcRelationshipEventRecorded",
  "FactionStandingChanged", "CraftingProjectCompleted", "EncounterEnded",
  "MajorMilestoneRecorded", "MagicCastResolved", "SpellCastResolved", "WorldSideQuestCompleted"
]);

function hashText(value) {
  let h = 2166136261;
  for (const ch of String(value ?? "")) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function nonEmpty(value) { return typeof value === "string" && value.trim().length > 0; }
function isRecord(value) { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function hasStatus(value) { return WORLD_ENTITY_STATUSES.has(value); }

export function validateGeneratedWorld(world, specification) {
  const errors = [];
  const checks = [];
  const check = (name, passed, message) => {
    checks.push({ name, passed: Boolean(passed) });
    if (!passed) errors.push(message || name + " validation failed.");
  };
  check("world-schema", world?.schemaVersion === WORLD_SCHEMA_VERSION, "Unsupported generated world schema version.");
  check("generator-version", nonEmpty(world?.generatorVersion), "Generated world is missing a generator version.");
  check("seed", Number.isInteger(world?.seed) && world.seed !== 0, "Generated world seed is invalid.");
  check("identity", nonEmpty(world?.identity?.id) && nonEmpty(world?.identity?.name) && nonEmpty(world?.identity?.regionName) &&
    nonEmpty(world?.identity?.provenance?.templateId) && world.identity.provenance.generatorVersion === world.generatorVersion,
    "World identity or content provenance is incomplete.");
  check("campaign-specification", specification?.schemaVersion === 1 && specification?.specificationVersion, "Campaign Specification is missing or unsupported.");
  check("manifest-settings", ["tone", "difficulty", "scale", "technologyLevel", "magicLevel"].every(key => nonEmpty(specification?.settings?.[key])), "Campaign Specification settings are incomplete.");
  check("difficulty-bounds", ["easy", "moderate", "difficult", "extreme"].includes(specification?.settings?.difficulty), "Generated difficulty is outside the supported bounds.");
  const profile = world?.generationProfile;
  const settings = specification?.settings ?? {};
  check("generation-profile-settings",
    profile?.version === "generation-profile-v1" &&
    profile?.tone === settings.tone && profile?.difficulty === settings.difficulty &&
    profile?.scale === settings.scale && profile?.technologyLevel === settings.technologyLevel &&
    profile?.magicLevel === settings.magicLevel &&
    JSON.stringify(profile?.themes ?? []) === JSON.stringify(settings.themes ?? []) &&
    JSON.stringify(profile?.contentBoundaries ?? []) === JSON.stringify(settings.contentBoundaries ?? []),
    "Generated content does not carry the complete approved setting profile.");
  check("faction-scale",
    (world?.factions ?? []).length >= 3 && (world?.factions ?? []).every(faction => faction.reach === settings.scale),
    "Generated faction reach does not match the approved campaign scale.");
  check("setting-details",
    nonEmpty(world?.identity?.premise) &&
    [profile?.technologyDescription, profile?.magicDescription, profile?.scaleDescription, profile?.toneDescription]
      .every(description => nonEmpty(description) && world.identity.premise.includes(description)),
    "Generated world identity does not apply technology, magic, scale, and tone.");
  check("theme-application",
    !(settings.themes ?? []).length || (world?.sideQuests ?? []).some(quest => Boolean(quest.themeFocus)),
    "Selected themes are not represented in generated quest material.");
  check("difficulty-profile",
    profile?.encounterThreatBudget === ({ easy: 1, moderate: 2, difficult: 3, extreme: 4 })[settings.difficulty],
    "Generated encounter pressure does not match the selected difficulty.");
  const narrativeStrings = [
    world?.identity?.name, world?.identity?.premise,
    ...(world?.worldFacts ?? []),
    ...(world?.locations ?? []).flatMap(row => [row.name, row.summary, row.atmosphere, row.landmark, row.environment?.description]),
    ...(world?.factions ?? []).flatMap(row => [row.name, row.description, row.identity, row.goal, row.methods]),
    ...(world?.npcs ?? []).flatMap(row => [row.name, row.role, row.summary, row.motivation, row.publicDescription]),
    ...(world?.mainStory?.acts ?? []).flatMap(row => [row.title, row.objective]),
    world?.mainStory?.title, world?.mainStory?.premise, world?.mainStory?.centralQuestion,
    ...(world?.sideQuests ?? []).flatMap(row => [row.title, row.summary, row.themeFocus, row.discoveryClue, ...(row.objectives ?? []).map(objective => objective.description)]),
    world?.openingScene?.title, world?.openingScene?.description, world?.openingScene?.objective, world?.openingScene?.pressure
  ].filter(value => typeof value === "string").join(" ").toLowerCase();
  const boundaryTerms = profile?.contentPolicy?.forbiddenTerms ?? [];
  const containsWholeTerm = (source, term) => {
    const lowered = source.toLowerCase();
    const target = String(term).toLowerCase();
    let offset = 0;
    while (offset < lowered.length) {
      const index = lowered.indexOf(target, offset);
      if (index < 0) return false;
      const before = lowered[index - 1] ?? "";
      const after = lowered[index + target.length] ?? "";
      const isWordCharacter = value => Boolean(value) && /[a-z0-9]/i.test(value);
      if (!isWordCharacter(before) && !isWordCharacter(after)) return true;
      offset = index + target.length;
    }
    return false;
  };
  const boundaryTextClean = boundaryTerms.every(term => !containsWholeTerm(narrativeStrings, term));
  check("content-boundaries",
    boundaryTextClean && (!profile?.contentPolicy?.nonviolent || (world?.encounters ?? []).length === 0),
    "Generated player-facing content violates a selected content boundary.");

  const collections = [
    ["world", [world?.identity]],
    ["location", world?.locations],
    ["faction", world?.factions],
    ["npc", world?.npcs],
    ["quest", world?.sideQuests],
    ["rumor", world?.rumorLeads],
    ["story", [world?.mainStory]],
    ["act", world?.mainStory?.acts],
    ["treasure", world?.treasureCaches ?? []],
    ["encounter", world?.encounters ?? []]
  ];
  const ids = new Map();
  let identitiesValid = true;
  for (const [kind, rows] of collections) {
    for (const row of rows ?? []) {
      if (!nonEmpty(row?.id) || ids.has(row.id)) {
        identitiesValid = false;
        errors.push("Missing or duplicate stable ID in " + kind + " records.");
      } else ids.set(row.id, kind);
    }
  }
  checks.push({ name: "stable-identities", passed: identitiesValid });

  const locations = world?.locations ?? [];
  const locationIds = new Set(locations.map(row => row.id));
  const factionIds = new Set((world?.factions ?? []).map(row => row.id));
  const npcIds = new Set((world?.npcs ?? []).map(row => row.id));
  const locationRefsValid = locations.length >= 6 && locations.every(row =>
    nonEmpty(row.name) && nonEmpty(row.summary) && row.region === world.identity.regionName &&
    (row.parentLocationId == null || locations.some(parent => parent.id === row.parentLocationId)) &&
    nonEmpty(row.provenance?.templateId) && row.provenance.generatorVersion === world.generatorVersion &&
    Array.isArray(row.connections) && Array.isArray(row.exits) &&
    isRecord(row.environment) && Array.isArray(row.hazards) &&
    hasStatus(row.status) && (row.discovered === true) === (row.status === "discovered")
  );
  check("location-records-and-region", locationRefsValid, "A location is missing identity, description, region membership, or a valid discovery state.");
  const graphEdgesValid = locations.length >= 2 && locations.every(row =>
    row.connections.length > 0 && row.exits.length > 0 &&
    row.connections.every(id => id !== row.id && locationIds.has(id) &&
      (locations.find(other => other.id === id)?.connections ?? []).includes(row.id)) &&
    row.exits.every(id => locationIds.has(id) && row.connections.includes(id))
  );
  const reachable = new Set();
  const queue = [world?.currentLocationId];
  while (queue.length) {
    const currentId = queue.shift();
    if (!currentId || reachable.has(currentId)) continue;
    reachable.add(currentId);
    const current = locations.find(row => row.id === currentId);
    for (const nextId of current?.connections ?? []) if (!reachable.has(nextId)) queue.push(nextId);
  }
  const graphValid = graphEdgesValid && reachable.size === locations.length;
  check("geographic-graph", graphValid, "Location graph contains a missing, one-way, self, or disconnected link.");
  const startValid = locations.filter(row => row.id === world.currentLocationId && row.discovered === true).length === 1 &&
    locations.filter(row => row.discovered === true).length === 1;
  check("starting-visibility", startValid, "Only the selected starting location may be initially discovered.");
  const opening = world?.openingScene;
  const openingLocation = locations.find(row => row.id === opening?.locationId);
  check("opening-scene-reference", Boolean(openingLocation) && opening.location === openingLocation.name &&
    nonEmpty(opening.title) && nonEmpty(opening.description) && nonEmpty(opening.objective) && nonEmpty(opening.pressure),
    "Generated opening scene is missing required content or its starting-location reference.");

  const factions = world?.factions ?? [];
  check("faction-records", factions.length >= 3 && factions.every(row =>
    nonEmpty(row.name) && nonEmpty(row.goal) && Array.isArray(row.goals) && row.goals.length &&
    nonEmpty(row.methods) && ["opposition", "independent", "potential ally"].includes(row.role) &&
    nonEmpty(row.reach) && Array.isArray(row.leadership) && Array.isArray(row.members) &&
    Array.isArray(row.memberNpcIds) && row.memberNpcIds.every(id => npcIds.has(id)) &&
    Array.isArray(row.assets) && row.assets.every(asset => isRecord(asset) && nonEmpty(asset.type)) &&
    Array.isArray(row.constraints) && row.constraints.length &&
    Array.isArray(row.vulnerabilities) && Array.isArray(row.relatedFactionIds) &&
    row.relatedFactionIds.every(id => factionIds.has(id) && id !== row.id) &&
    nonEmpty(row.provenance?.templateId) && row.discovered === false && row.status === "hidden"
  ), "Faction dossier, member/reference, asset, constraint, provenance, or hidden-state validation failed.");
  const npcs = world?.npcs ?? [];
  check("npc-records-and-knowledge", npcs.length >= 5 && npcs.every(row =>
    nonEmpty(row.name) && nonEmpty(row.role) && locationIds.has(row.locationId) &&
    Array.isArray(row.motives) && row.motives.length && Array.isArray(row.limits) && row.limits.length &&
    Array.isArray(row.capabilities) && isRecord(row.schedule) && Array.isArray(row.resources) &&
    (row.relationshipRef == null || nonEmpty(row.relationshipRef)) &&
    Array.isArray(row.knowledge) && row.knowledge.length &&
    row.knowledge.every(item => nonEmpty(item.fact) && nonEmpty(item.source) && KNOWLEDGE_VISIBILITY.has(item.visibility)) &&
    nonEmpty(row.provenance?.templateId) && row.discovered === false && row.status === "hidden"
  ), "NPC dossier, location, motive/limit, knowledge provenance, or hidden-visibility validation failed.");

  const main = world?.mainStory;
  check("main-story-references", nonEmpty(main?.id) && nonEmpty(main?.provenance?.templateId) && factionIds.has(main?.antagonistFactionId) &&
    Array.isArray(main?.acts) && main.acts.length === 3 &&
    main.acts.every((act, index) => nonEmpty(act.id) && nonEmpty(act.provenance?.templateId) && nonEmpty(act.title) && nonEmpty(act.objective) &&
      locationIds.has(act.locationId) && ["active", "locked"].includes(act.status) && act.status === (index === 0 ? "active" : "locked")) &&
    Array.isArray(main?.endingPaths) && main.endingPaths.length >= 2,
    "Main-story act, location, antagonist faction, or ending references are invalid.");

  const quests = world?.sideQuests ?? [];
  const questIds = new Set(quests.map(row => row.id));
  check("quest-evidence-rewards", quests.length >= 3 && quests.every(quest =>
    nonEmpty(quest.id) && npcIds.has(quest.giverNpcId) && locationIds.has(quest.locationId) &&
    Array.isArray(quest.prerequisites) && quest.prerequisites.every(id => questIds.has(id) && id !== quest.id) &&
    quest.origin?.sourceType === "npc" && quest.origin.sourceId === quest.giverNpcId && locationIds.has(quest.origin.locationId) &&
    quest.visibility === "hidden" && quest.status === "undiscovered" && nonEmpty(quest.provenance?.templateId) &&
    quest.evidenceConditions?.distinctEventsRequired === true && Array.isArray(quest.evidenceConditions.allowedTypes) &&
    quest.evidenceConditions.allowedTypes.every(type => EVIDENCE_TYPES.has(type)) &&
    Array.isArray(quest.objectives) && quest.objectives.length >= 2 &&
    quest.objectives.every(objective => nonEmpty(objective.id) && nonEmpty(objective.description) &&
      Array.isArray(objective.evidenceTypes) && objective.evidenceTypes.length &&
      objective.evidenceTypes.every(type => EVIDENCE_TYPES.has(type))) &&
    Number.isInteger(quest.rewardIntent?.advancementPoints) &&
    quest.rewardIntent.advancementPoints >= 1 && quest.rewardIntent.advancementPoints <= 3 &&
    quest.status === "undiscovered"
  ), "Side quest giver/location/source, objective evidence predicates, reward bounds, or hidden state is invalid.");

  const rumors = world?.rumorLeads ?? [];
  check("rumor-lead-contract", rumors.length >= 3 && rumors.every(rumor =>
    nonEmpty(rumor.id) && nonEmpty(rumor.title) && nonEmpty(rumor.clue) &&
    locationIds.has(rumor.locationId) &&
    (rumor.sourceType === "npc" ? npcIds.has(rumor.sourceId) :
      rumor.sourceType === "faction" ? factionIds.has(rumor.sourceId) :
      rumor.sourceType === "location" ? locationIds.has(rumor.sourceId) : false) &&
    nonEmpty(rumor.provenance?.templateId) && rumor.visibility === "hidden" && rumor.status === "hidden"
  ), "Rumor source, location, provenance, identity, or initial hidden state is invalid.");

  const valid = errors.length === 0;
  return {
    schemaVersion: 1,
    status: valid ? "passed" : "failed",
    valid,
    checks,
    errorCount: errors.length,
    errors
  };
}

export function createGenerationManifest(world, specification, validationReport) {
  const categories = {
    world: [world.identity.id],
    locations: world.locations.map(row => row.id),
    factions: world.factions.map(row => row.id),
    npcs: world.npcs.map(row => row.id),
    quests: world.sideQuests.map(row => row.id),
    rumors: (world.rumorLeads ?? []).map(row => row.id),
    mainStory: [world.mainStory.id, ...world.mainStory.acts.map(row => row.id)]
  };
  return {
    manifestVersion: GENERATION_MANIFEST_VERSION,
    templateId: "native-campaign-foundation-v1",
    campaignSpecificationVersion: specification.specificationVersion,
    worldSchemaVersion: world.schemaVersion,
    generatorVersion: world.generatorVersion,
    modelVersion: null,
    seed: world.seed,
    contextReferences: [
      "campaign-specification:" + specification.specificationVersion,
      "genre-vocabulary:" + specification.genres.join("+"),
      "character-archetype:" + (world.generationNotes?.archetype ?? "scout")
    ],
    promptHash: hashText(specification.rawConcept),
    settings: {
      genres: [...specification.genres],
      tone: specification.settings.tone,
      difficulty: specification.settings.difficulty,
      scale: specification.settings.scale,
      technologyLevel: specification.settings.technologyLevel,
      magicLevel: specification.settings.magicLevel,
      themes: [...specification.settings.themes],
      contentBoundaries: [...specification.settings.contentBoundaries],
      startingRegion: specification.settings.startingRegion
    },
    initialRecordIds: categories,
    contentProvenance: [
      { category: "world", records: [world.identity] },
      { category: "locations", records: world.locations },
      { category: "factions", records: world.factions },
      { category: "npcs", records: world.npcs },
      { category: "quests", records: world.sideQuests },
      { category: "rumors", records: world.rumorLeads ?? [] },
      { category: "mainStory", records: [world.mainStory, ...(world.mainStory.acts ?? [])] }
    ].map(group => ({
      category: group.category,
      records: group.records.map(record => ({
        id: record.id,
        source: record.provenance?.sourceType ?? "seeded-procedural-grammar",
        templateId: record.provenance?.templateId ?? "native-campaign-foundation-v1",
        generatorVersion: record.provenance?.generatorVersion ?? world.generatorVersion,
        seed: world.seed
      }))
    })),
    validationReport: {
      ...structuredClone(validationReport),
      checkCount: validationReport.checks.length,
      generatorVersion: world.generatorVersion,
      worldSchemaVersion: world.schemaVersion
    }
  };
}

export function validateGenerationManifest(manifest, world, specification) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  check(manifest?.manifestVersion === GENERATION_MANIFEST_VERSION, "Generation manifest version is missing or unsupported.");
  check(manifest?.worldSchemaVersion === world?.schemaVersion, "Manifest world schema version does not match the generated world.");
  check(manifest?.generatorVersion === world?.generatorVersion, "Manifest generator version does not match the generated world.");
  check(manifest?.seed === world?.seed, "Manifest seed does not match the campaign seed.");
  check(manifest?.campaignSpecificationVersion === specification?.specificationVersion, "Manifest Campaign Specification version does not match.");
  check(manifest?.promptHash === hashText(specification?.rawConcept), "Manifest prompt fingerprint does not match the preserved concept.");
  check(Array.isArray(manifest?.contextReferences) && manifest.contextReferences.includes("campaign-specification:" + specification?.specificationVersion), "Manifest context references are incomplete.");
  const expected = {
    world: [world?.identity?.id],
    locations: (world?.locations ?? []).map(row => row.id),
    factions: (world?.factions ?? []).map(row => row.id),
    npcs: (world?.npcs ?? []).map(row => row.id),
    quests: (world?.sideQuests ?? []).map(row => row.id),
    rumors: (world?.rumorLeads ?? []).map(row => row.id),
    mainStory: [world?.mainStory?.id, ...(world?.mainStory?.acts ?? []).map(row => row.id)]
  };
  for (const [category, ids] of Object.entries(expected)) {
    const recorded = manifest?.initialRecordIds?.[category];
    check(Array.isArray(recorded) && JSON.stringify(recorded) === JSON.stringify(ids), "Manifest initial record IDs do not match " + category + ".");
  }
  check(Array.isArray(manifest?.contentProvenance) && manifest.contentProvenance.length >= 7, "Manifest content provenance is incomplete.");
  const provenanceIds = new Set((manifest?.contentProvenance ?? []).flatMap(group => (group.records ?? []).map(row => row.id)));
  const allIds = Object.values(expected).flat();
  check(allIds.every(id => provenanceIds.has(id)), "Manifest content provenance omits one or more initial records.");
  check(manifest?.validationReport?.status === "passed" && manifest.validationReport.errorCount === 0, "Manifest does not contain a passing initial-world validation report.");
  check(!Object.hasOwn(manifest ?? {}, "rawConcept") && !Object.hasOwn(manifest ?? {}, "secrets"), "Manifest must not duplicate raw prompt text or hidden secret payloads.");
  return { schemaVersion: 1, status: errors.length ? "failed" : "passed", valid: errors.length === 0, errors };
}

export function validateGeneratedDiscovery(world, discovery) {
  const errors = [];
  const locations = new Set((world?.locations ?? []).map(row => row.id));
  const factions = new Set((world?.factions ?? []).map(row => row.id));
  const npcs = new Set((world?.npcs ?? []).map(row => row.id));
  if (!discovery || !nonEmpty(discovery.id) || !nonEmpty(discovery.title) || !nonEmpty(discovery.summary)) errors.push("Discovery identity or text is missing.");
  if (!discovery || !["location", "sideQuest", "npc", "faction", "rumor", "treasure", "encounter"].includes(discovery.type)) errors.push("Discovery type is unsupported.");
  if (discovery && discovery.locationId != null && !locations.has(discovery.locationId) && discovery.type !== "location") errors.push("Discovery location reference is invalid.");
  const record = discovery?.location ?? discovery?.quest ?? discovery?.npc ?? discovery?.faction ??
    discovery?.rumor ?? discovery?.cache ?? discovery?.encounter;
  if (record && !nonEmpty(record.provenance?.templateId)) errors.push("Generated record is missing content provenance.");
  if (discovery?.type === "location") {
    const row = discovery.location;
    if (!row || !nonEmpty(row.id) || !nonEmpty(row.name) || !nonEmpty(row.summary) ||
        row.discovered !== true || row.status !== "discovered" ||
        row.region !== world.identity.regionName || !Array.isArray(row.connections) ||
        !Array.isArray(row.exits) || row.connections.some(id => !locations.has(id) && id !== discovery.id) ||
        row.connections.includes(row.id)) errors.push("Generated location schema or graph references are invalid.");
  }
  if (discovery?.type === "sideQuest") {
    const quest = discovery.quest;
    const giverValid = Boolean(quest) && (npcs.has(quest.giverNpcId) || discovery.giverNpc?.id === quest.giverNpcId);
    if (!quest || !giverValid || !locations.has(quest.locationId) ||
        quest.status !== "discovered" || quest.visibility !== "discovered" ||
        !Array.isArray(quest.objectives) || !quest.objectives.length ||
        !Number.isInteger(quest.rewardIntent?.advancementPoints) ||
        quest.rewardIntent.advancementPoints < 1 || quest.rewardIntent.advancementPoints > 3) errors.push("Generated side-quest references, objectives, or reward are invalid.");
  }
  if (discovery?.type === "npc") {
    const npc = discovery.npc;
    if (!npc || !locations.has(npc.locationId) || npc.discovered !== true || npc.status !== "discovered" ||
        !Array.isArray(npc.motives) || !Array.isArray(npc.limits) ||
        !Array.isArray(npc.knowledge) || npc.knowledge.some(item => !nonEmpty(item.source) || !KNOWLEDGE_VISIBILITY.has(item.visibility))) errors.push("Generated NPC dossier or knowledge provenance is invalid.");
  }
  if (discovery?.type === "faction") {
    const faction = discovery.faction;
    if (!faction || faction.discovered !== true || faction.status !== "discovered" ||
        !nonEmpty(faction.goal) || !Array.isArray(faction.constraints) || !Array.isArray(faction.assets)) errors.push("Generated faction dossier is incomplete.");
  }
  if (discovery?.type === "rumor") {
    const rumor = discovery.rumor;
    const sourceValid = rumor?.sourceType === "npc" ? npcs.has(rumor.sourceId) :
      rumor?.sourceType === "faction" ? factions.has(rumor.sourceId) :
      rumor?.sourceType === "location" ? locations.has(rumor.sourceId) : false;
    if (!rumor || !nonEmpty(rumor.id) || !nonEmpty(rumor.clue) || !locations.has(rumor.locationId) ||
        rumor.status !== "discovered" || rumor.visibility !== "discovered" ||
        !sourceValid || !nonEmpty(rumor.provenance?.templateId)) errors.push("Generated rumor lead is invalid.");
  }
  if (discovery?.type === "treasure") {
    const cache = discovery.cache;
    if (!cache || !locations.has(cache.locationId) || !nonEmpty(cache.item?.itemId) ||
        !nonEmpty(cache.item?.name) || !Number.isInteger(cache.item?.quantity) || cache.item.quantity < 1) errors.push("Generated treasure cache or item ownership data is invalid.");
  }
  if (discovery?.type === "encounter") {
    const encounter = discovery.encounter;
    if (!encounter || !locations.has(encounter.locationId) || encounter.status !== "prepared" ||
        encounter.startStatus !== "prepared" || !nonEmpty(encounter.intent) ||
        !Array.isArray(encounter.capabilities) || !Number.isInteger(encounter.threatBudget)) errors.push("Generated encounter schema or prepared-state boundary is invalid.");
    if (world?.generationProfile?.contentPolicy?.nonviolent) errors.push("A nonviolent campaign cannot contain a generated combat encounter.");
  }
  return { schemaVersion: 1, status: errors.length ? "failed" : "passed", valid: errors.length === 0, errors };
}
