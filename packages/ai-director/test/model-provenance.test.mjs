import test from "node:test";
import assert from "node:assert/strict";
import { validateDatasetProvenanceLedger } from "../src/model-provenance.mjs";

const hash = "a".repeat(64);
function record(overrides = {}) {
  return {
    recordId: "sample-001",
    origin: "internal://wandering-oath/original-examples/dialogue-001",
    acquiredAt: "2026-12-04",
    rightsHolder: "Wandering Oath project author",
    licenseId: "project-authored",
    licenseVersion: "1",
    usageBasis: "Original project-authored material; author approval recorded.",
    permissions: {
      training: true,
      evaluation: true,
      redistribution: false,
      derivativeWeights: true,
      attributionRequired: false,
    },
    contentSha256: hash,
    transformations: [{
      operation: "normalize-line-endings",
      toolVersion: "1",
      configSha256: hash,
    }],
    decision: "include",
    decisionRationale: "Original material with documented rights.",
    reviewer: "project-maintainer",
    split: "train",
    ...overrides,
  };
}
function ledger(records = [record()], overrides = {}) {
  return {
    schemaVersion: "dataset-provenance.v1",
    datasetId: "wo-original-seed",
    version: "0.1.0",
    createdAt: "2026-12-04",
    maintainer: "Wandering Oath project",
    records,
    ...overrides,
  };
}

test("accepts a fully documented source with explicit training and derivative-weight rights", () => {
  const result = validateDatasetProvenanceLedger(ledger());
  assert.equal(result.valid, true);
  assert.equal(result.releaseEligible, true);
  assert.deepEqual(result.eligibleRecordIds, ["sample-001"]);
  assert.deepEqual(result.errors, []);
});

test("does not treat public availability or a license label as training permission", () => {
  const result = validateDatasetProvenanceLedger(ledger([record({
    permissions: { training:false, evaluation:true, redistribution:false, derivativeWeights:false, attributionRequired:false },
  })]));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /explicit training permission/);
});

test("blocks release eligibility when derivative-weight rights are not explicit", () => {
  const result = validateDatasetProvenanceLedger(ledger([record({
    permissions: { training:true, evaluation:true, redistribution:false, derivativeWeights:false, attributionRequired:false },
  })]));
  assert.equal(result.valid, true);
  assert.equal(result.releaseEligible, false);
  assert.deepEqual(result.releaseBlockedRecordIds, ["sample-001"]);
});

test("rejects duplicate stable record identifiers", () => {
  const result = validateDatasetProvenanceLedger(ledger([record(), record()]));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /duplicates sample-001/);
});

test("requires content and transformation configuration hashes", () => {
  const result = validateDatasetProvenanceLedger(ledger([record({
    contentSha256: "not-a-hash",
    transformations: [{ operation:"redact", toolVersion:"1", configSha256:"bad" }],
  })]));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /contentSha256/);
  assert.match(result.errors.join(" "), /configSha256/);
});

test("excludes unapproved sources without treating them as training records", () => {
  const result = validateDatasetProvenanceLedger(ledger([record({
    decision:"exclude",
    decisionRationale:"Rights are unknown.",
    split:"excluded",
    permissions:{ training:false, evaluation:false, redistribution:false, derivativeWeights:false, attributionRequired:false },
  })]));
  assert.equal(result.valid, true);
  assert.equal(result.releaseEligible, true);
  assert.deepEqual(result.eligibleRecordIds, []);
});

test("rejects an excluded record assigned to a live split", () => {
  const result = validateDatasetProvenanceLedger(ledger([record({
    decision:"exclude",
    decisionRationale:"Rights are unknown.",
    split:"test",
    permissions:{ training:false, evaluation:false, redistribution:false, derivativeWeights:false, attributionRequired:false },
  })]));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /excluded but is not assigned/);
});

test("rejects unknown schema versions and malformed ledgers", () => {
  assert.equal(validateDatasetProvenanceLedger(null).valid, false);
  const result = validateDatasetProvenanceLedger(ledger([record()], { schemaVersion:"dataset-provenance.v2" }));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /schemaVersion/);
});
