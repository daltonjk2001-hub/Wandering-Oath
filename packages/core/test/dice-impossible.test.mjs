import test from "node:test";
import assert from "node:assert/strict";
import { resolvePoolCheck } from "../src/dice.mjs";

test("a d4-only pool cannot produce two successes and preserves RNG", () => {
  const seed = 0x12345678;
  const result = resolvePoolCheck({ attributeRank:1, skillRank:0, targetSuccesses:2, rngState:seed });
  assert.equal(result.possible,false);
  assert.equal(result.outcome,"impossible");
  assert.equal(result.maximumPossibleSuccesses,1);
  assert.deepEqual(result.rolls,[]);
  assert.equal(result.rngState,seed);
});

test("mixed pools calculate the exact face-rule maximum", () => {
  const result = resolvePoolCheck({ attributeRank:1, skillRank:1, targetSuccesses:3, rngState:0x12345678 });
  assert.equal(result.maximumPossibleSuccesses,3); // d4: 1; d4: 1 (no Surge on either die)
  assert.equal(result.possible,true);
  const impossible = resolvePoolCheck({ attributeRank:1, skillRank:1, targetSuccesses:4, rngState:0x12345678 });
  assert.equal(impossible.possible,false);
  assert.equal(impossible.maximumPossibleSuccesses,3);
  assert.deepEqual(impossible.rolls,[]);
  assert.equal(impossible.rngState,0x12345678);
});
