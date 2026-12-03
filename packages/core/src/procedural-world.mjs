import { normalizeSeed } from "./dice.mjs";
import { createCampaignSpecification, validateCampaignSpecification } from "./campaign-specification.mjs";
import { WORLD_SCHEMA_VERSION, validateGeneratedWorld, createGenerationManifest, validateGenerationManifest } from "./world-validation.mjs";

export const PROCEDURAL_WORLD_VERSION = "native-procedural-v1.2.0";
const SUPPORTED_PROCEDURAL_WORLD_VERSIONS = new Set(["native-procedural-v1.1.0", PROCEDURAL_WORLD_VERSION]);

const STYLES = Object.freeze({
  fantasy: {
    regions: ["Marches", "Reach", "Vale", "Crownlands", "Shattercoast"],
    places: ["Haven", "Crossing", "Watch", "Archive", "Fen", "Hollow", "Spire", "Ford", "Bastion"],
    sites: ["a weathered market town", "a high pass above an old road", "a half-buried sanctuary", "a forest settlement around a spring", "a fortified crossing", "a sealed vault beneath the hills"],
    signs: ["a bell ringing below the earth", "stars disappearing from a familiar constellation", "rivers flowing against the slope", "old stones repeating words spoken nearby", "a pale light moving beneath the hills"],
    powers: ["an oath-bound engine", "a buried star relic", "a sealed name", "a crown that remembers its dead", "a gate beneath the oldest road"],
    crises: ["the boundary between the living and the lost is thinning", "a buried power is waking beneath inhabited ground", "a peace sworn generations ago is being dismantled", "roads are changing and settlements are vanishing from maps"],
    threats: ["a sworn company that has forgotten its oath", "a thing wearing the face of a trusted messenger", "a rival claimant gathering forgotten titles", "a patient force beneath the old foundations"],
    materials: ["moon-iron", "glasswood", "storm-salt", "emberstone", "silverleaf"]
  },
  scienceFiction: {
    regions: ["Frontier", "Drift", "Outer Ring", "Kepler Span", "Rimward"],
    places: ["Station", "Array", "Colony", "Relay", "Dock", "Habitat", "Vault", "Platform"],
    sites: ["a crowded orbital habitat", "a frontier moon settlement", "a silent research array", "a refueling station beyond mapped lanes", "a sealed industrial complex", "a derelict vessel field"],
    signs: ["a signal arriving before it is transmitted", "a habitat going dark in a repeating pattern", "ships disappearing from verified navigation records", "an extinct beacon answering new transmissions", "a planet-wide pulse with no known source"],
    powers: ["a dormant transit array", "a self-rewriting navigation core", "a lost-generation reactor", "an archive of erased identities", "a machine buried beneath the colony"],
    crises: ["the frontier network is failing in a pattern no single system explains", "a dormant system is rewriting local infrastructure", "a fragile treaty is being manipulated by an unseen actor", "colonies are receiving incompatible histories of the same events"],
    threats: ["a corporate recovery team hiding its real objective", "an autonomous security network with corrupted directives", "a rival expedition claiming salvage rights", "a signal source responding to human decisions"],
    materials: ["adaptive ceramic", "conductive crystal", "reactor glass", "memory alloy", "biofiber"]
  },
  postApocalyptic: {
    regions: ["Ashlands", "Dry March", "Broken Reach", "Rust Belt", "Dust Coast"],
    places: ["Shelter", "Crossing", "Yard", "Silo", "Refuge", "Depot", "Works", "Basin"],
    sites: ["a walled salvage settlement", "a water station on an exposed ridge", "a buried transit hub", "a wind-scoured industrial yard", "a protected valley of small farms", "a sealed pre-fall bunker"],
    signs: ["clean water appearing in a poisoned channel", "an emergency broadcast repeating new names", "supply caravans vanishing along a cleared road", "a storm changing direction around one tower", "a sealed door opening after decades without power"],
    powers: ["a pre-fall control system", "a buried water engine", "a sealed seed archive", "a working weather array", "a vault of old-world records"],
    crises: ["the settlements' last reliable supply routes are being cut", "a dormant system is changing the land around it", "a fragile water agreement is about to collapse", "someone is awakening dangers thought to be dormant"],
    threats: ["a heavily armed salvage syndicate", "a settlement council hiding its failing stores", "a machine patrol following obsolete orders", "a rival convoy that knows more than it admits"],
    materials: ["filter mesh", "salvaged copper", "ceramic plate", "sealed reagents", "polymer cable"]
  },
  modern: {
    regions: ["North Quarter", "Harbor District", "Old County", "West Reach", "River Ward"],
    places: ["Exchange", "Station", "Archive", "Crossing", "Yard", "Annex", "Market", "Tower", "Clinic"],
    sites: ["a riverfront neighborhood under redevelopment", "a transit interchange after closing", "an industrial estate with a private security perimeter", "a rural town outside the main network", "a university archive", "a condemned complex awaiting demolition"],
    signs: ["the same missing-person report appearing in unrelated systems", "cameras showing a street that no longer exists", "an alert sent before the event it describes", "witnesses recalling different versions of the same night", "a dormant phone line receiving calls from active numbers"],
    powers: ["a hidden data exchange", "an erased public record", "a private surveillance network", "a sealed evidence archive", "a system that can alter official histories"],
    crises: ["a chain of disappearances is disguised as unrelated incidents", "a local power network is manipulating evidence and access", "a public investigation is being redirected from within", "a disappearance connects to a much older secret"],
    threats: ["a private intelligence contractor", "a civic group with a concealed agenda", "a fixer controlling access to critical records", "an unknown operator with privileged system access"],
    materials: ["secure storage media", "restricted access tokens", "specialist components", "archival film", "medical supplies"]
  },
  mystery: {
    regions: ["Grey County", "Lantern Ward", "North Reach", "Old Quarter", "Blackwater District"],
    places: ["House", "Archive", "Crossing", "Station", "Hall", "Pier", "Manor", "Market", "Vault"],
    sites: ["a close-knit town with a sealed archive", "a waterfront district with a missing street", "an isolated manor under new ownership", "a railway stop removed from public timetables", "a market where no one agrees on the date", "a closed institution with active lights"],
    signs: ["a witness appearing in records years before their birth", "a locked room changing its contents", "letters arriving in the wrong handwriting", "a missing person leaving fresh evidence", "a local story changing each time it is retold"],
    powers: ["a hidden chain of witnesses", "a suppressed case file", "a family record altered across generations", "an institution protecting a single secret", "a sequence staged to look accidental"],
    crises: ["a long-buried case is being reopened by present events", "the town's shared history is being deliberately rewritten", "someone is eliminating those who can connect the evidence", "a disappearance is connected to an older secret"],
    threats: ["a respected local figure protecting a private truth", "a group bound by an old agreement", "an unknown witness shaping the investigation", "a trusted institution with a hidden purpose"],
    materials: ["archival negatives", "sealed correspondence", "restricted case files", "forensic samples", "unregistered keys"]
  }
});

const FIRST = ["Ash", "Briar", "Cinder", "Dawn", "Ebon", "Ember", "Gloam", "Hollow", "Iron", "Morrow", "Riven", "Silver", "Star", "Storm", "Thorn", "Vey"];
const LAST = ["fall", "mere", "reach", "ward", "haven", "spire", "watch", "hollow", "ford", "glass", "rest", "deep", "cross", "march", "hold", "wake"];
const GIVEN = ["Ader", "Anwen", "Bren", "Calia", "Daro", "Eris", "Fen", "Ilyra", "Joren", "Kessa", "Lio", "Maren", "Neris", "Orin", "Pella", "Rovan", "Sera", "Tarin", "Veya", "Wren"];
const FAMILY = ["Ashford", "Bellweather", "Crowe", "Dusk", "Edevane", "Fallow", "Grey", "Harrow", "Kest", "Lorn", "Morrow", "North", "Orrel", "Pike", "Quill", "Rook", "Sable", "Vale", "Wick"];
const ROLES = ["itinerant healer", "road warden", "salvage broker", "junior archivist", "ferry keeper", "field naturalist", "disgraced officer", "independent courier", "local guide", "repair specialist", "community organizer", "retired investigator"];
const MOTIVES = ["keep a vulnerable community safe", "repay a debt without exposing its source", "find a missing family member", "protect dangerous evidence", "earn enough to leave this region", "prevent an old conflict from returning", "prove a public account is false", "keep a promise made to someone absent"];
const LIMITS = ["will not endanger an uninvolved bystander", "will not reveal a source who trusted them", "will not work without understanding the risk", "will not abandon someone in immediate danger", "will not knowingly support the opposing faction", "will not discuss the matter in public"];
const SECRETS = ["they have seen one part of the central mystery", "they are protecting someone connected to the opposing side", "they possess evidence but misunderstand what it proves", "they helped create the problem they now oppose", "they know a route absent from every current map"];
const QUEST_TASKS = ["Find who removed the record and why", "Recover missing supplies before the next watch", "Trace the signal to its source", "Learn what happened to the last expedition", "Secure a route before the rival group arrives", "Find proof before the evidence is destroyed"];
const TREASURE_LABELS = ["Field salvage", "A sealed supply case", "Unregistered materials", "A forgotten tool roll", "A protected cache", "A recovered specimen"];
const THREATS = ["territorial scavengers", "a trained patrol", "an unstable security construct", "a desperate rival crew", "a concealed predator", "a dangerous environmental system"];
const STORY_TITLES = ["The Unquiet Signal", "A Map of Ashes", "The Last Oath", "The Hollow Meridian", "Where the Old Roads End", "The Weight of Names", "A Door Without a Key", "The Distant Alarm", "The Names Beneath"];
const OPENING_PRESSURES = ["Someone has noticed the same sign and is moving to erase it.", "A local deadline is approaching and people are running out of safe choices.", "The next change in weather, power, or tide will make the evidence harder to reach.", "A nearby group is acting on an explanation that may be wrong.", "Another party is almost ready to take control of the situation."];

function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) {
    result ^= character.codePointAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
function randomFor(seed) {
  let state = normalizeSeed(seed);
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}
function choose(random, list) { return list[random() % list.length]; }
function stableId(prefix, seed, index) { return prefix + "-" + hash(String(seed) + "|" + String(index)).toString(36); }
function cleanPrompt(value) {
  return typeof value === "string" && value.trim() ? value.trim().replace(/\s+/g, " ").slice(0, 800) : "High fantasy adventure";
}
const GENRE_STYLE = Object.freeze({
  fantasy: "fantasy", scienceFiction: "scienceFiction", postApocalyptic: "postApocalyptic", modern: "modern", mystery: "mystery"
});
const TONE_PROFILES = Object.freeze({
  adventurous: { description: "The story favors bold choices, discovery, and forward momentum.", atmosphere: "Signs of opportunity sit beside uncertainty." },
  somber: { description: "The story carries loss, restraint, and the weight of consequences.", atmosphere: "Quiet traces of earlier losses remain visible." },
  hopeful: { description: "The story emphasizes renewal, cooperation, and the possibility of repair.", atmosphere: "Small signs of care suggest that improvement is possible." },
  gritty: { description: "The story emphasizes hard trade-offs, scarce resources, and practical consequences.", atmosphere: "Wear, repairs, and resource limits are part of everyday life." },
  whimsical: { description: "The story allows oddity, warmth, and unexpected turns without abandoning continuity.", atmosphere: "An unusual detail gives the place its own character." },
  tense: { description: "The story sustains uncertainty and mounting pressure while leaving choices open.", atmosphere: "People notice changes quickly and hesitate before committing." }
});
const DIFFICULTY_PROFILES = Object.freeze({
  easy: { description: "Hazards are clearly signposted and leave room to prepare.", encounterThreatBudget: 1 },
  moderate: { description: "Hazards demand attention but allow several viable approaches.", encounterThreatBudget: 2 },
  difficult: { description: "Hazards compound and require deliberate preparation or trade-offs.", encounterThreatBudget: 3 },
  extreme: { description: "Hazards are unforgiving, tightly timed, and carry severe consequences.", encounterThreatBudget: 4 }
});
const SCALE_PROFILES = Object.freeze({
  local: { description: "The campaign's consequences are concentrated in a community and its immediate surroundings.", factionReach: "local" },
  regional: { description: "The campaign's consequences span a connected region and its routes.", factionReach: "regional" },
  continental: { description: "The campaign's consequences can affect multiple regions and distant powers.", factionReach: "continental" },
  planetary: { description: "The campaign's consequences can reach across the world and its major powers.", factionReach: "planetary" }
});
const TECHNOLOGY_PROFILES = Object.freeze({
  none: "Only basic hand tools and natural materials shape daily life; organized technology is absent.",
  low: "Hand tools, simple mechanisms, and preindustrial craft dominate practical life.",
  industrial: "Steam power, factories, and mechanical production are established features of society.",
  modern: "Electric power, engines, and contemporary communications shape daily life.",
  advanced: "Advanced computing, automation, and high-end engineered systems are established features."
});
const MAGIC_PROFILES = Object.freeze({
  none: "Magic has no objective presence in this world.",
  rare: "Magic exists only as an exceptional and uncommon occurrence.",
  common: "Magic is an established practice known to trained specialists.",
  ubiquitous: "Magic is woven into everyday work, institutions, and public life."
});
function contentPolicyFor(settings = {}) {
  const boundaries = Array.isArray(settings.contentBoundaries) ? settings.contentBoundaries : [];
  const normalized = boundaries.map(value => String(value).trim().toLowerCase());
  const nonviolent = normalized.some(value =>
    ["nonviolent", "non-violent"].includes(value) ||
    ["no violence", "avoid violence", "without violence", "exclude violence", "do not include violence", "do not depict violence",
      "no combat", "avoid combat", "without combat", "exclude combat"].some(prefix => value.startsWith(prefix))
  );
  const noHorror = normalized.some(value => ["no horror", "avoid horror", "without horror"].some(prefix => value.startsWith(prefix)));
  const noGore = normalized.some(value => ["no gore", "avoid gore", "without gore"].some(prefix => value.startsWith(prefix)));
  const forbiddenTerms = new Set();
  const prefixes = ["do not include ", "do not depict ", "exclude ", "without ", "avoid ", "no "];
  for (const boundary of boundaries) {
    const raw = String(boundary).trim();
    const lower = raw.toLowerCase();
    const prefix = prefixes.find(value => lower.startsWith(value));
    if (!prefix) continue;
    let term = raw.slice(prefix.length).trim();
    const delimiters = [" in ", " during ", " within ", " throughout ", " across ", " from ", " for "];
    for (const delimiter of delimiters) {
      const index = term.toLowerCase().indexOf(delimiter);
      if (index >= 0) term = term.slice(0, index).trim();
    }
    term = term.replace(/[.!?]+$/, "").trim();
    if (term.length > 0 && term.length <= 48 && !["violence", "combat", "horror", "gore"].includes(term.toLowerCase())) {
      forbiddenTerms.add(term.toLowerCase());
    }
  }
  if (nonviolent) ["violence", "violent", "combat", "armed", "weapon", "weapons", "attack", "attacks", "kill", "killing", "blood", "force", "battle", "war", "raid", "murder", "assault", "fight"].forEach(term => forbiddenTerms.add(term));
  if (noHorror) ["horror", "horrific", "haunted", "ghost", "terror", "dread", "nightmare"].forEach(term => forbiddenTerms.add(term));
  if (noGore) ["gore", "blood", "graphic injury"].forEach(term => forbiddenTerms.add(term));
  return { nonviolent, noHorror, noGore, forbiddenTerms: [...forbiddenTerms] };
}
function generationProfileForSpecification(specification) {
  const settings = specification?.settings ?? {};
  const tone = TONE_PROFILES[settings.tone] ?? TONE_PROFILES.adventurous;
  const difficulty = DIFFICULTY_PROFILES[settings.difficulty] ?? DIFFICULTY_PROFILES.moderate;
  const scale = SCALE_PROFILES[settings.scale] ?? SCALE_PROFILES.regional;
  const themes = Array.isArray(settings.themes) ? settings.themes.slice(0, 12) : [];
  return {
    version: "generation-profile-v1",
    tone: settings.tone, toneDescription: tone.description, toneAtmosphere: tone.atmosphere,
    difficulty: settings.difficulty, difficultyDescription: difficulty.description,
    encounterThreatBudget: difficulty.encounterThreatBudget,
    scale: settings.scale, scaleDescription: scale.description, factionReach: scale.factionReach,
    technologyLevel: settings.technologyLevel,
    technologyDescription: TECHNOLOGY_PROFILES[settings.technologyLevel] ?? TECHNOLOGY_PROFILES.low,
    magicLevel: settings.magicLevel,
    magicDescription: MAGIC_PROFILES[settings.magicLevel] ?? MAGIC_PROFILES.none,
    themes, themeFocus: themes.length ? themes.join(", ") : "the premise's emerging concerns",
    contentBoundaries: Array.isArray(settings.contentBoundaries) ? [...settings.contentBoundaries] : [],
    contentPolicy: contentPolicyFor(settings)
  };
}
function sanitizeGeneratedWorld(world, profile) {
  const terms = profile?.contentPolicy?.forbiddenTerms ?? [];
  const skippedKeys = new Set(["campaignSpecification", "generationProfile", "generationNotes", "provenance", "id", "sourceId", "generatorVersion", "contentBoundaries", "forbiddenTerms", "rawConcept", "rawConceptHash"]);
  const isWordCharacter = character => Boolean(character) && /[a-z0-9]/i.test(character);
  const replaceTerm = (input, term) => {
    let result = input;
    let startAt = 0;
    const loweredTerm = term.toLowerCase();
    while (startAt < result.length) {
      const index = result.toLowerCase().indexOf(loweredTerm, startAt);
      if (index < 0) break;
      const before = result[index - 1] ?? "";
      const after = result[index + term.length] ?? "";
      if (!isWordCharacter(before) && !isWordCharacter(after)) {
        result = result.slice(0, index) + "restricted subject" + result.slice(index + term.length);
        startAt = index + "restricted subject".length;
      } else {
        startAt = index + term.length;
      }
    }
    return result;
  };
  const scrub = (value, key = "") => {
    if (typeof value === "string") {
      return terms.reduce((result, term) => replaceTerm(result, term), value);
    }
    if (Array.isArray(value)) return value.map(item => scrub(item));
    if (value && typeof value === "object") {
      for (const [childKey, child] of Object.entries(value)) {
        if (!skippedKeys.has(childKey)) value[childKey] = scrub(child, childKey);
      }
    }
    return value;
  };
  return scrub(world);
}
function styleForSpecification(specification) {
  const keys = [...new Set((specification?.genres ?? ["fantasy"]).map(id => GENRE_STYLE[id]).filter(Boolean))];
  const selected = keys.length ? keys.map(key => STYLES[key]) : [STYLES.fantasy];
  const merge = key => [...new Set(selected.flatMap(profile => profile[key] ?? []))];
  return {
    regions: merge("regions"), places: merge("places"), sites: merge("sites"), signs: merge("signs"),
    powers: merge("powers"), crises: merge("crises"), threats: merge("threats"), materials: merge("materials")
  };
}
function styleIdForSpecification(specification) {
  return (specification?.genres?.length ?? 0) > 1 ? "hybrid" : GENRE_STYLE[specification?.genres?.[0]] ?? "fantasy";
}
function sourceMetadata(seed, kind, index) {
  return { sourceType: "procedural", generatorVersion: PROCEDURAL_WORLD_VERSION, seed, templateId: "native-" + kind + "-v1", recordIndex: index };
}
function uniqueName(random, used, create) {
  let value = create();
  let suffix = 2;
  while (used.has(value)) { value = create() + " " + suffix; suffix += 1; }
  used.add(value);
  return value;
}
function makeWorldName(random) { return choose(random, FIRST) + choose(random, LAST); }
function makeLocationName(random, style, used) {
  return uniqueName(random, used, () => choose(random, FIRST) + choose(random, style.places));
}
function makePersonName(random, used) {
  return uniqueName(random, used, () => choose(random, GIVEN) + " " + choose(random, FAMILY));
}
function makeFaction(random, seed, index, role, used) {
  const name = uniqueName(random, used, () => "The " + choose(random, ["Quiet", "Brass", "Open", "Ashen", "Cinder", "North", "Pale", "Silver", "Glass", "Hidden"]) + " " + choose(random, ["Concord", "Exchange", "Compact", "Company", "Assembly", "Wardens", "Collective", "Circle", "League"]));
  const goals = role === "opposition"
    ? ["control the hidden power", "monopolize regional routes", "erase records of its original purpose"]
    : role === "independent"
      ? ["secure its members' independence", "trade access and information without becoming dependent on either side"]
      : ["keep ordinary people safe while the conflict grows", "prevent any one group from controlling the region"];
  const goal = choose(random, goals);
  const constraint = role === "opposition" ? "Its members disagree about acceptable costs." : "Its influence depends on local trust and cooperation.";
  return {
    id: stableId("faction", seed, index), name, role,
    goal, goals: [goal],
    methods: choose(random, ["bargains and carefully limited force", "quiet observation and control of access", "public promises backed by private pressure", "specialist teams and local knowledge"]),
    publicFace: choose(random, ["a mutual-aid network", "a respected trade association", "a civic council", "a technical or scholarly institution"]),
    reach: "regional", leadership: [], members: [], memberNpcIds: [], assets: [{ type: "knowledge", description: "Local information and access" }],
    constraints: [constraint], vulnerabilities: ["Its public interests and private goals are not perfectly aligned."],
    relatedFactionIds: [], standing: 0, clockIds: [], relations: [],
    status: "hidden",
    stance: role === "opposition" ? "hostile" : role === "independent" ? "uncertain" : "potential ally"
  };
}
function makeNpc(random, seed, index, locationId, used) {
  return {
    id: stableId("world-npc", seed, index),
    name: makePersonName(random, used),
    role: choose(random, ROLES),
    locationId,
    motives: [choose(random, MOTIVES)],
    limits: [choose(random, LIMITS)],
    capabilities: [],
    schedule: { type: "local-routine", autonomy: "independent", details: "Routine follows established local responsibilities; no automatic action is assumed." },
    resources: [],
    relationshipRef: null,
    status: "hidden",
    secret: choose(random, SECRETS),
    knowledge: [{
      fact: choose(random, ["A witness left before the official account was written.", "A route is still usable under specific conditions.", "The same symbol appears in unrelated records.", "Someone has asked for a person who officially does not exist."]),
      source: "first-hand observation or a source the NPC trusts",
      visibility: "private"
    }],
    provenance: sourceMetadata(seed, "npc", index),
    discovered: false
  };
}
function makeQuest(random, seed, index, npcs, locations, status, generationProfile = null) {
  const giver = choose(random, npcs);
  const location = choose(random, locations);
  const theme = generationProfile?.themes?.length ? choose(random, generationProfile.themes) : null;
  return {
    id: stableId("side-quest", seed, index),
    title: choose(random, ["The Missing", "A Debt Beneath", "The Last", "A Message from", "The Unclaimed", "The Quiet", "A Name for", "The Broken"]) + " " + choose(random, ["the old road", "the winter store", "the watch station", "the sealed record", "the river crossing", "the forgotten signal", "the empty workshop"]),
    summary: giver.name + " has a reason to ask for help, but the full situation is not yet clear." + (theme ? " The request is shaped by the theme of " + theme + "." : ""),
    themeFocus: theme,
    giverNpcId: giver.id, giverName: giver.name, locationId: location.id,
    discoveryClue: choose(random, ["a repeated mark on local notices", "a guarded conversation in a public place", "an item found where it does not belong", "a request passed through a trusted intermediary"]),
    origin: { sourceType: "npc", sourceId: giver.id, locationId: location.id },
    prerequisites: [],
    visibility: "hidden",
    evidenceConditions: { distinctEventsRequired: true, allowedTypes: ["WorldDiscoveryGenerated", "NpcRelationshipEventRecorded", "MixedDiceCheckResolved", "TravelLegCompleted"] },
    outcome: null,
    objectives: [
      { id: stableId("quest-objective", seed, index * 10 + 1), description: choose(random, QUEST_TASKS), evidenceTypes: ["WorldDiscoveryGenerated", "NpcRelationshipEventRecorded", "MixedDiceCheckResolved"], status: "active" },
      { id: stableId("quest-objective", seed, index * 10 + 2), description: choose(random, ["Return with evidence and decide who should receive it", "Resolve the immediate danger without creating a new obligation", "Choose what to do with the recovered item or information"]), evidenceTypes: ["WorldDiscoveryGenerated", "TravelLegCompleted", "WorldTreasureClaimed", "MixedDiceCheckResolved"], status: "locked" }
    ],
    rewardIntent: { advancementPoints: 1, description: "A meaningful reward appropriate to the risk, offered only after the work is completed." },
    provenance: sourceMetadata(seed, "quest", index),
    status
  };
}
function makeRumorLead(random, seed, index, npcs, factions, locations, usedTitles = new Set()) {
  const sourceNpc = choose(random, npcs);
  const location = choose(random, locations);
  const rumorTemplates = [
    ["A light beneath the old route", "Someone saw a steady light moving below ground where no tunnel is recorded."],
    ["The missing names", "Several unrelated records omit the same people, but no one agrees who removed them."],
    ["A route that changes", "Travelers describe a path that appears only under particular conditions."],
    ["The warning nobody signed", "A warning has been copied and circulated, but every version has a different author."],
    ["A second account", "A witness is said to hold an account that contradicts the accepted public story."]
  ];
  const template = choose(random, rumorTemplates);
  let title = template[0];
  let suffix = 2;
  while (usedTitles.has(title)) { title = template[0] + " " + suffix; suffix += 1; }
  usedTitles.add(title);
  return {
    id: stableId("rumor", seed, index),
    title,
    clue: template[1],
    summary: "An unverified lead points toward " + location.name + ".",
    sourceType: "npc",
    sourceId: sourceNpc.id,
    sourceProvenance: "A local account attributed to a source not yet identified to the player.",
    locationId: location.id,
    reliability: "unverified",
    visibility: "hidden",
    status: "hidden",
    provenance: sourceMetadata(seed, "rumor", index)
  };
}

function openingFor(random, archetype, location, style, mainStory, generationProfile = null) {
  const hooks = {
    scout: "Fresh tracks cross a route that should be impassable.",
    vanguard: "A group is preparing to seize a position before anyone understands what it protects.",
    scholarMage: "A repeating pattern appears in records created centuries apart.",
    envoy: "Two groups are about to make a public decision based on incompatible accounts.",
    fieldMedic: "A sudden cluster of injuries points toward a cause no one has identified."
  };
  const sign = choose(random, style.signs);
  return {
    title: sign.charAt(0).toUpperCase() + sign.slice(1) + " at " + location.name,
    location: location.name, locationId: location.id,
    description: location.summary + " The first sign of the wider crisis is already visible here. " + (generationProfile?.toneDescription ?? "") + " " + (generationProfile?.technologyDescription ?? "") + " " + (generationProfile?.magicDescription ?? ""),
    objective: hooks[archetype] || "A small detail does not fit the accepted account. Find out why before it disappears.",
    pressure: choose(random, OPENING_PRESSURES) + " " + (generationProfile?.difficultyDescription ?? ""),
    openingHook: "The first lead points toward " + mainStory.acts[0].title + ", but it does not explain who benefits."
  };
}

/** Seeded, offline campaign generation. No pack registry or remote provider is consulted. */
export function generateProceduralWorld({ seed, campaignName = "", characterName = "", archetype = "scout", setting = "High fantasy adventure", specification = null } = {}) {
  const worldSeed = normalizeSeed(seed);
  const random = randomFor(worldSeed);
  const campaignSpecification = specification ?? createCampaignSpecification({ rawConcept: setting, playerReviewed: true });
  const generationProfile = generationProfileForSpecification(campaignSpecification);
  const specificationValidation = validateCampaignSpecification(campaignSpecification);
  if (!specificationValidation.valid) throw new TypeError("Campaign Specification is invalid: " + specificationValidation.errors.join(" "));
  const settingPrompt = cleanPrompt(campaignSpecification.rawConcept);
  const styleId = styleIdForSpecification(campaignSpecification);
  const style = styleForSpecification(campaignSpecification);
  const worldName = makeWorldName(random);
  const generatedRegionName = choose(random, style.regions) + " of " + choose(random, FIRST) + choose(random, LAST);
  const regionName = campaignSpecification.settings.startingRegion || generatedRegionName;
  const usedLocations = new Set();
  const templates = [
    { kind: "Settlement", discovered: true, rumored: false },
    { kind: "Frontier", discovered: false, rumored: true },
    { kind: "Archive or ruin", discovered: false, rumored: true },
    { kind: "Stronghold", discovered: false, rumored: false },
    { kind: "Wild region", discovered: false, rumored: false },
    { kind: "Deep site", discovered: false, rumored: false }
  ];
  const locationConnections = [[1, 2], [0, 3], [0, 3], [1, 2, 4], [3, 5], [4]];
  const locations = templates.map((template, index) => ({
    id: stableId("location", worldSeed, index),
    name: makeLocationName(random, style, usedLocations),
    kind: template.kind,
    summary: "A " + choose(random, style.sites) + " in the " + regionName + ". " + generationProfile.technologyDescription + " " + generationProfile.magicDescription,
    atmosphere: choose(random, ["The place feels watched, though no observer is obvious.", "Old repairs and newer damage tell different stories.", "People keep their routines but avoid one subject.", "The landscape is quiet around one particular landmark.", "Fresh traces appear where no one admits to traveling."]) + " " + generationProfile.toneAtmosphere,
    landmark: choose(random, style.places) + " " + choose(random, ["Gate", "Steps", "Works", "Marker", "Hall", "Spur"]),
    region: regionName,
    parentLocationId: null,
    connections: locationConnections[index].map(otherIndex => stableId("location", worldSeed, otherIndex)),
    exits: locationConnections[index].map(otherIndex => stableId("location", worldSeed, otherIndex)),
    environment: { description: "A distinct " + choose(random, style.sites) + " environment. " + generationProfile.technologyDescription + " " + generationProfile.magicDescription, hazards: [] },
    hazards: [],
    provenance: sourceMetadata(worldSeed, "location", index),
    discovered: template.discovered,
    rumored: template.rumored,
    status: template.discovered ? "discovered" : template.rumored ? "rumored" : "hidden"
  }));
  const factionNames = new Set();
  const factions = [
    makeFaction(random, worldSeed, 0, "opposition", factionNames),
    makeFaction(random, worldSeed, 1, "independent", factionNames),
    makeFaction(random, worldSeed, 2, "potential ally", factionNames)
  ].map((faction, index) => ({
    ...faction,
    reach: generationProfile.factionReach,
    methods: generationProfile.contentPolicy.nonviolent
      ? choose(random, ["public negotiation and reciprocal obligations", "careful mediation and control of access", "mutual-aid networks and nonviolent pressure"])
      : faction.methods,
    provenance: sourceMetadata(worldSeed, "faction", index),
    discovered: false
  }));
  const usedPeople = new Set();
  const npcs = Array.from({ length: 5 }, (_, index) => makeNpc(random, worldSeed, index, locations[index % locations.length].id, usedPeople));
  const sign = choose(random, style.signs);
  const power = choose(random, style.powers);
  const crisis = choose(random, style.crises);
  const antagonist = factions[0];
  const storyTitle = choose(random, STORY_TITLES);
  const mainStory = {
    id: stableId("main-story", worldSeed, 1),
    provenance: sourceMetadata(worldSeed, "main-story", 1),
    title: storyTitle,
    premise: crisis.charAt(0).toUpperCase() + crisis.slice(1) + ". The recurring sign is " + sign + "; " + antagonist.name + " is trying to " + antagonist.goal + ". " + generationProfile.toneDescription + " " + generationProfile.difficultyDescription + " " + generationProfile.scaleDescription + " " + generationProfile.technologyDescription + " " + generationProfile.magicDescription + (generationProfile.themes.length ? " Themes shaping this story include " + generationProfile.themes.join(", ") + "." : ""),
    centralQuestion: "What causes the pattern, who is directing it, and how will the campaign's themes of " + generationProfile.themeFocus + " shape the region's future?",
    antagonistFactionId: antagonist.id,
    centralPower: power,
    status: "active",
    currentActIndex: 0,
    acts: [
      { id: stableId("main-act", worldSeed, 1), provenance: sourceMetadata(worldSeed, "main-act", 1), title: "Act I — Follow the First Sign", objective: "Establish what the recurring sign means and identify a reliable lead.", locationId: locations[0].id, status: "active", completedAt: null },
      { id: stableId("main-act", worldSeed, 2), provenance: sourceMetadata(worldSeed, "main-act", 2), title: "Act II — Uncover the Hidden Hand", objective: "Trace the opposing group's plan and learn what the central power can do.", locationId: locations[2].id, status: "locked", completedAt: null },
      { id: stableId("main-act", worldSeed, 3), provenance: sourceMetadata(worldSeed, "main-act", 3), title: "Act III — Decide the Fate of " + worldName, objective: "Reach the source, confront the central choice, and determine the region's future.", locationId: locations[5].id, status: "locked", completedAt: null }
    ],
    endingPaths: ["destroy or dismantle the source", "claim control and accept its obligations", "change the conditions that created the crisis", "negotiate a resolution with lasting costs"],
    completedObjectiveIds: []
  };
  const sideQuests = Array.from({ length: 3 }, (_, index) => makeQuest(random, worldSeed, index + 1, npcs, locations, "undiscovered", generationProfile));
  const usedRumorTitles = new Set();
  const rumorLeads = Array.from({ length: 3 }, (_, index) => makeRumorLead(random, worldSeed, index + 1, npcs, factions, locations, usedRumorTitles));
  const world = {
    schemaVersion: WORLD_SCHEMA_VERSION,
    generatorVersion: PROCEDURAL_WORLD_VERSION,
    seed: worldSeed,
    discoverySequence: 0,
    identity: {
      id: stableId("world", worldSeed, 1),
      provenance: sourceMetadata(worldSeed, "world", 1),
      name: worldName,
      regionName,
      settingPrompt,
      style: styleId,
      genres: [...campaignSpecification.genres],
      tone: campaignSpecification.settings.tone,
      difficulty: campaignSpecification.settings.difficulty,
      scale: campaignSpecification.settings.scale,
      technologyLevel: campaignSpecification.settings.technologyLevel,
      magicLevel: campaignSpecification.settings.magicLevel,
      themes: [...generationProfile.themes],
      contentBoundaries: [...generationProfile.contentBoundaries],
      premise: "A " + styleId + " story unfolds across " + regionName + ". " + generationProfile.toneDescription + " " + generationProfile.scaleDescription + " " + generationProfile.technologyDescription + " " + generationProfile.magicDescription + (generationProfile.themes.length ? " Its themes include " + generationProfile.themes.join(", ") + "." : "")
    },
    generationProfile: structuredClone(generationProfile),
    worldFacts: [
      "Technology: " + generationProfile.technologyDescription,
      "Magic: " + generationProfile.magicDescription,
      "Scope: " + generationProfile.scaleDescription,
      "Difficulty: " + generationProfile.difficultyDescription,
      ...(generationProfile.themes.length ? ["Themes: " + generationProfile.themes.join(", ")] : []),
      "At least one public account of the crisis is incomplete.",
      generationProfile.contentPolicy.nonviolent ? "Conflicts are framed through dialogue, negotiation, and environmental obstacles." : "The opposing group has a practical objective and is not acting at random."
    ],
    locations,
    factions,
    npcs,
    mainStory,
    sideQuests,
    rumorLeads,
    campaignSpecification: structuredClone(campaignSpecification),
    treasureCaches: [],
    encounters: [],
    discoveries: [],
    currentLocationId: locations[0].id,
    openingScene: null,
    generationNotes: {
      method: "Seeded procedural grammar and bounded content composition",
      externalProvider: false,
      contentPackRequired: false,
      campaignName: String(campaignName).slice(0, 80),
      characterName: String(characterName).slice(0, 60),
      archetype,
      campaignSpecificationVersion: campaignSpecification.specificationVersion,
      generationProfileVersion: generationProfile.version
    }
  };
  world.openingScene = openingFor(random, archetype, locations[0], style, mainStory, generationProfile);
  world.mainStory.centralPower = power;
  sanitizeGeneratedWorld(world, generationProfile);
  const validationReport = validateGeneratedWorld(world, campaignSpecification);
  if (!validationReport.valid) throw new TypeError("Generated campaign failed validation: " + validationReport.errors.join(" "));
  world.generationManifest = createGenerationManifest(world, campaignSpecification, validationReport);
  const manifestValidation = validateGenerationManifest(world.generationManifest, world, campaignSpecification);
  if (!manifestValidation.valid) throw new TypeError("Generation manifest failed validation: " + manifestValidation.errors.join(" "));
  world.generationManifest.manifestValidation = manifestValidation;
  world.generationManifest.discoveryRecords = [];
  return world;
}

/** Create one new saved campaign discovery from the world seed and monotonic sequence. */
function generateProceduralDiscoveryUnchecked({ world, type, sequence, anchorLocationId = null } = {}) {
  if (!world || !SUPPORTED_PROCEDURAL_WORLD_VERSIONS.has(world.generatorVersion) || !Number.isInteger(world.seed)) {
    throw new TypeError("A world created by the supported procedural generator is required.");
  }
  if (!["location", "sideQuest", "npc", "faction", "rumor", "treasure", "encounter"].includes(type)) {
    throw new RangeError("Unsupported discovery type.");
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 10000) throw new RangeError("Discovery sequence is invalid.");
  const random = randomFor(normalizeSeed(world.seed ^ Math.imul(sequence, 0x9e3779b1)));
  const style = styleForSpecification(world.campaignSpecification) || STYLES.fantasy;
  const generationProfile = world.generationProfile ?? generationProfileForSpecification(world.campaignSpecification);
  if (type === "encounter" && generationProfile.contentPolicy.nonviolent) {
    throw new RangeError("Encounter generation is disabled by this campaign's nonviolent content boundary.");
  }
  const anchor = (world.locations || []).find(row => row.id === anchorLocationId) ||
    (world.locations || []).find(row => row.id === world.currentLocationId) || (world.locations || [])[0];
  const locationId = anchor ? anchor.id : null;
  const id = stableId("discovery", world.seed, sequence);

  if (type === "location") {
    const hidden = (world.locations || []).filter(row => row.discovered !== true && row.status !== "discovered");
    if (hidden.length) {
      const location = structuredClone(hidden[(sequence - 1) % hidden.length]);
      location.discovered = true;
      location.rumored = false;
      location.status = "discovered";
      location.discoveredFromLocationId = locationId;
      return { id, type, title: location.name, summary: location.summary, locationId, status: "discovered", location };
    }
    const name = makeLocationName(random, style, new Set((world.locations || []).map(row => row.name)));
    const location = {
      id, name, kind: choose(random, ["Settlement", "Ruin", "Landmark", "Frontier site", "Hazard zone"]),
      summary: "A newly mapped site beyond " + (anchor?.name || "the known route") + ": " + choose(random, style.sites) + ".",
      atmosphere: choose(random, ["A low rhythm can be heard from a distance.", "Fresh traces suggest someone reached the site recently.", "The safest approach is not obvious.", "A local landmark appears to have been altered deliberately."]),
      landmark: choose(random, style.places) + " " + choose(random, ["Gate", "Steps", "Works", "Marker", "Hall"]),
      region: world.identity.regionName, parentLocationId: locationId, discovered: true, rumored: false, status: "discovered",
      connections: locationId ? [locationId] : [], exits: locationId ? [locationId] : [],
      environment: { description: "A newly explored environment.", hazards: [] }, hazards: [],
      provenance: sourceMetadata(world.seed, "location", 10000 + sequence),
      discoveredFromLocationId: locationId
    };
    return { id, type, title: name, summary: location.summary, locationId, status: "discovered", location };
  }
  if (type === "sideQuest") {
    const hidden = (world.sideQuests || []).filter(row => row.status === "undiscovered");
    if (hidden.length) {
      const quest = structuredClone(hidden[(sequence - 1) % hidden.length]);
      quest.status = "discovered";
      quest.visibility = "discovered";
      quest.discoveredAtLocationId = locationId;
      quest.summary = quest.giverName + " has a specific request connected to events near " + (anchor?.name || "the current area") + ".";
      const dossier = (world.npcs ?? []).find(row => row.id === quest.giverNpcId);
      let giverNpc = null;
      if (dossier && dossier.discovered !== true) {
        giverNpc = structuredClone(dossier);
        giverNpc.discovered = true;
        giverNpc.status = "discovered";
        giverNpc.present = true;
        giverNpc.locationId = locationId;
      }
      return { id, type, title: quest.title, summary: quest.summary, locationId, status: "discovered", quest, giverNpc };
    }
    const knownNpcs = (world.npcs ?? []).filter(row => row.discovered === true);
    let generatedGiver = null;
    let questNpcs = knownNpcs;
    if (!questNpcs.length) {
      const used = new Set((world.npcs ?? []).map(row => row.name));
      generatedGiver = makeNpc(random, world.seed, 40000 + sequence, locationId, used);
      generatedGiver.id = id + "-giver";
      generatedGiver.discovered = true;
      generatedGiver.status = "discovered";
      questNpcs = [generatedGiver];
    }
    const questLocations = anchor ? [anchor] : world.locations;
    const quest = makeQuest(random, world.seed, 10000 + sequence, questNpcs, questLocations, "discovered", generationProfile);
    quest.id = id;
    quest.visibility = "discovered";
    quest.discoveredAtLocationId = locationId;
    quest.summary = quest.giverName + " has a specific request connected to events near " + (anchor?.name || "the current area") + ".";
    return { id, type, title: quest.title, summary: quest.summary, locationId, status: "discovered", quest, giverNpc: generatedGiver };
  }
  if (type === "rumor") {
    const hidden = (world.rumorLeads ?? []).filter(row => row.status === "hidden" && row.visibility === "hidden");
    let rumor;
    if (hidden.length) {
      rumor = structuredClone(hidden[0]);
      rumor.status = "discovered";
      rumor.visibility = "discovered";
      rumor.discoveredAtLocationId = locationId;
    } else {
      const knownNpc = (world.npcs ?? []).find(row => row.discovered === true);
      const knownFaction = (world.factions ?? []).find(row => row.discovered === true);
      const sourceType = knownNpc ? "npc" : knownFaction ? "faction" : "location";
      const sourceId = knownNpc?.id ?? knownFaction?.id ?? locationId;
      rumor = {
        id, title: choose(random, ["A second-hand warning", "A pattern in the notices", "The route nobody claims", "An unsigned account"]),
        clue: choose(random, ["A witness describes a detail omitted from the public account.", "The same mark has appeared in places with no known connection.", "A traveler heard the warning from someone who refused to give a name.", "A local record points toward an event that has not yet occurred."]),
        summary: "A newly surfaced, unverified lead points toward " + (anchor?.name || "the current area") + ".",
        sourceType, sourceId, sourceProvenance: "The source is recorded but its reliability remains unverified.",
        locationId, reliability: "unverified", visibility: "discovered", status: "discovered",
        discoveredAtLocationId: locationId, provenance: sourceMetadata(world.seed, "rumor", 20000 + sequence)
      };
    }
    const sourceNpc = (world.npcs ?? []).find(row => row.id === rumor.sourceId);
    const sourceFaction = (world.factions ?? []).find(row => row.id === rumor.sourceId);
    rumor.sourceDisclosure = sourceNpc?.discovered ? sourceNpc.name : sourceFaction?.discovered ? sourceFaction.name : "Unidentified source";
    return { id: rumor.id, type, title: rumor.title, summary: rumor.clue, locationId: rumor.locationId, status: "discovered", rumor };
  }
  if (type === "npc") {
    const undiscovered = (world.npcs || []).filter(row => row.discovered !== true);
    let npc;
    if (undiscovered.length) {
      npc = structuredClone(undiscovered[(sequence - 1) % undiscovered.length]);
    } else {
      const used = new Set((world.npcs || []).map(row => row.name));
      npc = makeNpc(random, world.seed, 20000 + sequence, locationId, used);
      npc.id = id;
    }
    npc.discovered = true;
    npc.status = "discovered";
    npc.present = true;
    npc.locationId = locationId;
    return { id, type, title: npc.name, summary: npc.role + " with a motive that may not be obvious.", locationId, status: "discovered", npc };
  }
  if (type === "faction") {
    const hidden = (world.factions ?? []).filter(row => row.discovered !== true);
    let faction;
    if (hidden.length) {
      faction = structuredClone(hidden[(sequence - 1) % hidden.length]);
    } else {
      const used = new Set((world.factions ?? []).map(row => row.name));
      faction = makeFaction(random, world.seed, 30000 + sequence, choose(random, ["independent", "potential ally", "opposition"]), used);
    }
    faction.discovered = true;
    faction.status = "discovered";
    faction.provenance ??= sourceMetadata(world.seed, "faction", 30000 + sequence);
    return { id: faction.id, type, title: faction.name, summary: faction.publicFace + ". Its aims include: " + faction.goal + ".", locationId, status: "discovered", faction };
  }
  if (type === "treasure") {
    const material = choose(random, style.materials);
    const category = choose(random, ["material", "tool", "consumable", "treasure"]);
    const item = {
      itemId: id + "-item",
      provenance: sourceMetadata(world.seed, "item", sequence),
      name: choose(random, TREASURE_LABELS) + ": " + material,
      category,
      bulk: category === "tool" ? 2 : 1,
      quantity: category === "material" ? 2 : 1,
      quality: choose(random, ["Serviceable", "Fine", "Unusual"]),
      description: "A discovered cache. It enters inventory only when explicitly collected.",
      materialType: category === "material" ? material : undefined,
      materialGrade: category === "material" ? choose(random, ["Common", "Fine", "Rare"]) : undefined,
      toolKind: category === "tool" ? choose(random, ["field tool", "repair tool", "survey tool"]) : undefined,
      tags: ["world-discovery", world.identity.style],
      condition: "intact"
    };
    const cache = { id, name: item.name, summary: "A cache lies near " + (anchor?.name || "the current area") + ".", locationId, status: "available", provenance: sourceMetadata(world.seed, "treasure", sequence), item };
    return { id, type, title: cache.name, summary: cache.summary, locationId, status: "available", cache };
  }
  const encounter = {
    id, provenance: sourceMetadata(world.seed, "encounter", sequence),
    title: choose(random, ["A Sudden Threat", "The Watchers Move", "A Dangerous Crossing", "The Wrong Ones Arrive", "Something Stirs"]),
    summary: "A prepared encounter: " + choose(random, THREATS) + " are active near " + (anchor?.name || "the current area") + ".",
    threat: choose(random, THREATS),
    intent: "Protect a location, route, person, or resource through bounded opposition.",
    capabilities: ["movement", "threat display", "one bounded combat role"],
    threatBudget: generationProfile.encounterThreatBudget,
    difficulty: generationProfile.difficulty,
    behavior: choose(random, ["hold a narrow approach and force exposure", "withdraw toward cover and test resolve", "protect a route, cache, or person rather than pursue a kill", "use noise and false movement as a distraction"]),
    stakes: choose(random, ["A poor approach may cost position or time.", "The threat may block access to a route or resource.", "The danger may draw attention from another group."]),
    locationId, startStatus: "prepared", status: "prepared", initiated: false
  };
  return { id, type, title: encounter.title, summary: encounter.summary, locationId, status: "prepared", encounter };
}
export function generateProceduralDiscovery(options = {}) {
  const discovery = generateProceduralDiscoveryUnchecked(options);
  const world = options?.world;
  const profile = world?.generationProfile ?? generationProfileForSpecification(world?.campaignSpecification);
  return sanitizeGeneratedWorld(discovery, profile);
}
