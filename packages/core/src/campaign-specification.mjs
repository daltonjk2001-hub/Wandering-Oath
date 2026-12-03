export const CAMPAIGN_SPECIFICATION_VERSION = "campaign-specification-v1.0.0";

const GENRES = Object.freeze([
  { id: "fantasy", label: "Fantasy", pattern: /\b(fantasy|magic|mage|wizard|witch|dragon|mythic|enchanted|sorcery)\b/i },
  { id: "scienceFiction", label: "Science fiction", pattern: /\b(science fiction|sci[ -]?fi|space opera|starship|spaceship|orbital|cyberpunk|interstellar|android|cybernetic)\b/i },
  { id: "postApocalyptic", label: "Post-apocalyptic", pattern: /\b(post[ -]?apocalyptic|wasteland|after the fall|ruined world|survival wasteland|collapse)\b/i },
  { id: "modern", label: "Modern", pattern: /\b(modern|contemporary|present day|near future city|urban fantasy|current day)\b/i },
  { id: "mystery", label: "Mystery / horror", pattern: /\b(mystery|detective|noir|whodunit|investigation|horror|haunted|cosmic horror|folk horror)\b/i },
]);

const TONES = new Set(["adventurous", "somber", "hopeful", "gritty", "whimsical", "tense"]);
const DIFFICULTIES = new Set(["easy", "moderate", "difficult", "extreme"]);
const SCALES = new Set(["local", "regional", "continental", "planetary"]);
const TECHNOLOGY = new Set(["none", "low", "industrial", "modern", "advanced"]);
const MAGIC = new Set(["none", "rare", "common", "ubiquitous"]);

function clean(value, max, fallback = "") {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) || fallback : fallback;
}
function list(value, maxItems = 12) {
  const raw = Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]/);
  return [...new Set(raw.map(item => clean(String(item), 100)).filter(Boolean))].slice(0, maxItems);
}
function hashText(value) {
  let h = 2166136261;
  for (const ch of String(value ?? "")) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function validOr(value, choices, fallback) { return choices.has(value) ? value : fallback; }

export function createCampaignSpecification(input = {}) {
  const rawConcept = clean(input.rawConcept ?? input.setting, 800, "High fantasy adventure");
  const detected = GENRES.filter(genre => genre.pattern.test(rawConcept)).map(genre => genre.id);
  const genres = detected.length ? detected : ["fantasy"];
  const toneGuess = /\b(dark|grim|horror|noir|bleak)\b/i.test(rawConcept) ? "somber"
    : /\b(hope|bright|cozy|optimistic)\b/i.test(rawConcept) ? "hopeful" : "adventurous";
  const tone = validOr(input.tone, TONES, toneGuess);
  const difficulty = validOr(input.difficulty, DIFFICULTIES, "moderate");
  const scale = validOr(input.scale, SCALES, "regional");
  const technologyLevel = validOr(input.technologyLevel, TECHNOLOGY, genres.includes("scienceFiction") ? "advanced" : "low");
  const magicLevel = validOr(input.magicLevel, MAGIC, genres.includes("fantasy") ? "common" : "none");
  const themes = list(input.themes ?? input.requestedThemes);
  const contentBoundaries = list(input.contentBoundaries, 16);
  const startingRegion = clean(input.startingRegion, 120);
  const blockingContradictions = [];
  if (magicLevel === "none" && /\b(mandatory spellcasting|spellcasting is required|magic must exist|wizard.only|magic is essential)\b/i.test(rawConcept)) {
    blockingContradictions.push({
      code: "magic-level-conflict",
      message: "The concept requires magic or spellcasting, but the selected magic level is None.",
      alternatives: ["Change magic level to Rare or Common.", "Revise the premise so spellcasting is not required."]
    });
  }
  if (technologyLevel === "none" && /\b(starship|spaceship|laser|cybernetic implant|advanced computer|faster than light)\b/i.test(rawConcept)) {
    blockingContradictions.push({
      code: "technology-level-conflict",
      message: "The concept requires advanced technology, but the selected technology level is None.",
      alternatives: ["Raise the technology level.", "Replace the advanced technology element with a non-technological equivalent."]
    });
  }
  if (contentBoundaries.some(item => /no violence|nonviolent|no combat/i.test(item)) &&
      /\b(combat.only|war campaign|arena combat|mandatory battle|violence is unavoidable)\b/i.test(rawConcept)) {
    blockingContradictions.push({
      code: "violence-boundary-conflict",
      message: "The premise requires violence or combat, but the content boundaries prohibit it.",
      alternatives: ["Allow bounded or non-lethal conflict.", "Revise the premise to use investigation, negotiation, or environmental obstacles."]
    });
  }
  const labels = genres.map(id => GENRES.find(item => item.id === id)?.label ?? id);
  const genreDescription = genres.length > 1 ? "Hybrid " + labels.join(" + ") : labels[0];
  const interpretation = [
    genreDescription + " world",
    "tone: " + tone,
    "difficulty: " + difficulty,
    "scale: " + scale,
    "technology: " + technologyLevel,
    "magic: " + magicLevel,
    themes.length ? "themes: " + themes.join(", ") : "themes drawn from the premise",
    contentBoundaries.length ? "content boundaries: " + contentBoundaries.join(", ") : "no additional content boundaries"
  ].join("; ");
  return {
    schemaVersion: 1,
    specificationVersion: CAMPAIGN_SPECIFICATION_VERSION,
    rawConcept,
    rawConceptHash: hashText(rawConcept),
    genres,
    genreMode: genres.length > 1 ? "hybrid" : "single",
    settings: { tone, difficulty, scale, technologyLevel, magicLevel, themes, contentBoundaries, startingRegion },
    interpretation,
    validation: {
      blockingContradictions,
      warnings: genres.length === 1 && !detected.length ? ["No explicit genre markers were found; the premise will be interpreted as fantasy unless edited."] : []
    },
    playerReviewed: input.playerReviewed === true
  };
}

export function validateCampaignSpecification(specification) {
  const errors = [];
  if (!specification || specification.specificationVersion !== CAMPAIGN_SPECIFICATION_VERSION) {
    errors.push("A supported Campaign Specification is required.");
    return { valid: false, errors, warnings: [] };
  }
  if (!specification.rawConcept || specification.rawConcept.length > 800) errors.push("The original world concept must contain 1–800 characters.");
  if (!Array.isArray(specification.genres) || !specification.genres.length || specification.genres.some(id => !GENRES.some(item => item.id === id))) {
    errors.push("Choose at least one supported genre profile.");
  }
  const settings = specification.settings ?? {};
  if (!TONES.has(settings.tone)) errors.push("The campaign tone is outside the supported range.");
  if (!DIFFICULTIES.has(settings.difficulty)) errors.push("The campaign difficulty is outside the supported range.");
  if (!SCALES.has(settings.scale)) errors.push("The campaign scale is outside the supported range.");
  if (!TECHNOLOGY.has(settings.technologyLevel)) errors.push("The technology level is outside the supported range.");
  if (!MAGIC.has(settings.magicLevel)) errors.push("The magic level is outside the supported range.");
  if (specification.rawConceptHash !== hashText(specification.rawConcept)) {
    errors.push("The Campaign Specification raw-concept fingerprint does not match the preserved original concept.");
  }
  const expected = createCampaignSpecification({
    rawConcept: specification.rawConcept,
    ...settings,
    playerReviewed: specification.playerReviewed === true
  });
  if (JSON.stringify(expected.genres) !== JSON.stringify(specification.genres)) {
    errors.push("The selected genre profiles do not match the parsed original concept.");
  }
  if (expected.genreMode !== specification.genreMode) errors.push("The Campaign Specification genre mode is inconsistent.");
  const contradictions = expected.validation?.blockingContradictions ?? [];
  for (const item of contradictions) errors.push(item.message);
  return { valid: errors.length === 0, errors, warnings: expected.validation?.warnings ?? [] };
}

export function approveCampaignSpecification(specification) {
  const result = validateCampaignSpecification(specification);
  if (!result.valid) throw new TypeError("Campaign Specification cannot be approved: " + result.errors.join(" "));
  return { ...structuredClone(specification), playerReviewed: true };
}

export function campaignSpecificationOverview(specification) {
  const settings = specification.settings;
  const labels = specification.genres.map(id => GENRES.find(item => item.id === id)?.label ?? id);
  return {
    concept: specification.rawConcept,
    genre: labels.join(" + "),
    tone: settings.tone,
    difficulty: settings.difficulty,
    scale: settings.scale,
    technologyLevel: settings.technologyLevel,
    magicLevel: settings.magicLevel,
    themes: [...settings.themes],
    contentBoundaries: [...settings.contentBoundaries],
    startingRegion: settings.startingRegion || "Chosen from the campaign seed",
    interpretation: specification.interpretation,
    warnings: [...(specification.validation?.warnings ?? [])],
    contradictions: structuredClone(specification.validation?.blockingContradictions ?? [])
  };
}
