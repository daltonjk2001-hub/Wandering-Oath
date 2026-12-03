/** Authoritative mixed-dice pool resolution. No ambient/global RNG is used. */
export const CORE_DIE_BY_ATTRIBUTE_RANK = Object.freeze({ 1: 4, 2: 6, 3: 8, 4: 10, 5: 12 });
export const SKILL_DICE_BY_RANK = Object.freeze({
  0: [], 1: [4], 2: [6], 3: [6, 6], 4: [8, 8], 5: [8, 8, 8], 6: [10, 10, 10],
});
export const DIFFICULTY_TARGETS = Object.freeze({
  trivial: 0, easy: 1, moderate: 2, difficult: 3, veryDifficult: 4, extreme: 5, legendary: 6,
});
export const DICE_FACE_RULES = Object.freeze({
  4: Object.freeze({ success: [4], surge: [] }),
  6: Object.freeze({ success: [5], surge: [6] }),
  8: Object.freeze({ success: [6, 7], surge: [8] }),
  10: Object.freeze({ success: [7, 8, 9], surge: [10] }),
  12: Object.freeze({ success: [8, 9, 10, 11], surge: [12] }),
  20: Object.freeze({ success: [13, 14, 15, 16, 17, 18, 19], surge: [20] }),
});

export function normalizeSeed(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) return (seed >>> 0) || 0x9e3779b9;
  const source = String(seed ?? "campaign-seed");
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash || 0x9e3779b9;
}

/** Xorshift32 stream; state is saved in canonical campaign state after each committed roll. */
export function nextRandomUint32(state) {
  let x = normalizeSeed(state);
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17; x >>>= 0;
  x ^= x << 5; x >>>= 0;
  return { value: x >>> 0, state: x >>> 0 };
}

export function rollDie(sides, rngState) {
  if (!Object.hasOwn(DICE_FACE_RULES, sides)) throw new RangeError(`Unsupported die d${sides}.`);
  const next = nextRandomUint32(rngState);
  const face = (next.value % sides) + 1;
  const rules = DICE_FACE_RULES[sides];
  if (rules.surge.includes(face)) return { sides, face, successes: 2, surgePoints: 1, rngState: next.state };
  if (rules.success.includes(face)) return { sides, face, successes: 1, surgePoints: 0, rngState: next.state };
  return { sides, face, successes: 0, surgePoints: 0, rngState: next.state };
}

export function buildPool(attributeRank, skillRank, options = {}) {
  if (!Number.isInteger(attributeRank) || attributeRank < 1 || attributeRank > 5) throw new RangeError("Attribute rank must be 1–5.");
  if (!Number.isInteger(skillRank) || skillRank < 0 || skillRank > 6) throw new RangeError("Skill rank must be 0–6.");
  const core = CORE_DIE_BY_ATTRIBUTE_RANK[attributeRank];
  const skill = options.skillDiceOverride === undefined
    ? [...SKILL_DICE_BY_RANK[skillRank]]
    : [...options.skillDiceOverride];
  if (skill.some(sides => !Object.hasOwn(DICE_FACE_RULES, sides))) throw new RangeError("Skill die override contains an unsupported die.");
  if (options.specializationUpgradeIndex !== undefined) {
    const index = options.specializationUpgradeIndex;
    if (!Number.isInteger(index) || index < 0 || index >= skill.length) throw new RangeError("Specialization die index is outside the Skill pool.");
    skill[index] = Math.min(12, skill[index] + 2);
  }
  const dice = [core, ...skill];
  const softMaximum = options.softMaximum ?? 12;
  if (dice.length > softMaximum) throw new RangeError(`Pool has ${dice.length} dice, above the standard ${softMaximum}-die soft maximum.`);
  return dice;
}

export function resolvePoolCheck({ attributeRank, skillRank, difficulty = "moderate", targetSuccesses, partialAllowed = false, rngState, specializationUpgradeIndex, skillDiceOverride }) {
  const target = targetSuccesses ?? DIFFICULTY_TARGETS[difficulty];
  if (!Number.isInteger(target) || target < 0) throw new RangeError("A non-negative target success count is required.");
  const dice = buildPool(attributeRank, skillRank, { specializationUpgradeIndex, skillDiceOverride });
  // A die can score one normal success for each success face and one additional
  // success for its Surge face. Do not assume every die has a Surge face (d4 does not).
  const maximumPossibleSuccesses = dice.reduce((total, sides) => {
    const rules = DICE_FACE_RULES[sides];
    return total + rules.success.length + rules.surge.length * 2;
  }, 0);
  if (target > maximumPossibleSuccesses) {
    return {
      possible: false, outcome: "impossible", reason: "target-exceeds-maximum-pool-result", targetSuccesses: target,
      maximumPossibleSuccesses, dice, rolls: [], successes: 0, surgePoints: 0, rngState: normalizeSeed(rngState),
    };
  }
  if (target === 0) {
    return { possible: true, outcome: "automatic", targetSuccesses: 0, maximumPossibleSuccesses, dice, rolls: [], successes: 0, surgePoints: 0, rngState: normalizeSeed(rngState) };
  }
  let state = normalizeSeed(rngState);
  let successes = 0;
  let surgePoints = 0;
  const rolls = [];
  for (const sides of dice) {
    const result = rollDie(sides, state);
    state = result.rngState;
    successes += result.successes;
    surgePoints += result.surgePoints;
    rolls.push({ sides, face: result.face, successes: result.successes, surgePoints: result.surgePoints });
  }
  let outcome = successes >= target ? "success" : "failure";
  if (outcome === "failure" && partialAllowed && successes === target - 1) outcome = "partial";
  return { possible: true, outcome, targetSuccesses: target, maximumPossibleSuccesses, dice, rolls, successes, surgePoints, rngState: state };
}
