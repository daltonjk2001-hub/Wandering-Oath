const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const SHA256 = /^[a-f0-9]{64}$/i;
const SPLITS = new Set(["train", "validation", "test", "excluded"]);
const DECISIONS = new Set(["include", "exclude"]);

function requireText(value, path, errors) {
  if (typeof value !== "string" || value.trim().length === 0) errors.push(path + " must be a non-empty string.");
}

function requireSha(value, path, errors) {
  if (typeof value !== "string" || !SHA256.test(value)) errors.push(path + " must be a 64-character SHA-256 hex digest.");
}

/**
 * Validate a versioned dataset provenance ledger before any source can enter
 * training or a distributed evaluation package. This validates declarations;
 * it does not independently prove copyright ownership or recompute source hashes.
 */
export function validateDatasetProvenanceLedger(ledger) {
  const errors = [];
  const eligibleRecordIds = [];
  const releaseBlockedRecordIds = [];
  if (!isRecord(ledger)) {
    return { valid: false, releaseEligible: false, errors: ["ledger must be an object."], eligibleRecordIds, releaseBlockedRecordIds };
  }
  if (ledger.schemaVersion !== "dataset-provenance.v1") errors.push("schemaVersion must be dataset-provenance.v1.");
  requireText(ledger.datasetId, "datasetId", errors);
  requireText(ledger.version, "version", errors);
  requireText(ledger.createdAt, "createdAt", errors);
  requireText(ledger.maintainer, "maintainer", errors);
  if (!Array.isArray(ledger.records)) errors.push("records must be an array.");

  const seen = new Set();
  for (const [index, row] of (Array.isArray(ledger.records) ? ledger.records : []).entries()) {
    const path = "records[" + index + "]";
    if (!isRecord(row)) {
      errors.push(path + " must be an object.");
      continue;
    }
    requireText(row.recordId, path + ".recordId", errors);
    if (typeof row.recordId === "string" && row.recordId.trim()) {
      if (seen.has(row.recordId)) errors.push(path + ".recordId duplicates " + row.recordId + ".");
      seen.add(row.recordId);
    }
    requireText(row.origin, path + ".origin", errors);
    requireText(row.acquiredAt, path + ".acquiredAt", errors);
    requireText(row.rightsHolder, path + ".rightsHolder", errors);
    requireText(row.licenseId, path + ".licenseId", errors);
    requireText(row.licenseVersion, path + ".licenseVersion", errors);
    requireText(row.usageBasis, path + ".usageBasis", errors);
    requireText(row.reviewer, path + ".reviewer", errors);
    requireText(row.decisionRationale, path + ".decisionRationale", errors);
    requireSha(row.contentSha256, path + ".contentSha256", errors);

    if (!DECISIONS.has(row.decision)) errors.push(path + ".decision must be include or exclude.");
    if (!SPLITS.has(row.split)) errors.push(path + ".split must be train, validation, test, or excluded.");
    if (!Array.isArray(row.transformations)) {
      errors.push(path + ".transformations must be an array.");
    } else {
      for (const [stepIndex, step] of row.transformations.entries()) {
        const stepPath = path + ".transformations[" + stepIndex + "]";
        if (!isRecord(step)) {
          errors.push(stepPath + " must be an object.");
          continue;
        }
        requireText(step.operation, stepPath + ".operation", errors);
        requireText(step.toolVersion, stepPath + ".toolVersion", errors);
        requireSha(step.configSha256, stepPath + ".configSha256", errors);
      }
    }

    if (!isRecord(row.permissions)) {
      errors.push(path + ".permissions must be an object.");
    } else {
      for (const permission of ["training", "evaluation", "redistribution", "derivativeWeights", "attributionRequired"]) {
        if (typeof row.permissions[permission] !== "boolean") {
          errors.push(path + ".permissions." + permission + " must be boolean.");
        }
      }
    }

    if (row.decision === "include") {
      if (row.split === "excluded") errors.push(path + " is included but assigned to the excluded split.");
      if (row.permissions?.training !== true) errors.push(path + " cannot enter training without explicit training permission.");
      if (row.permissions?.evaluation !== true) errors.push(path + " cannot enter the evaluation corpus without explicit evaluation permission.");
      if (row.permissions?.derivativeWeights !== true) releaseBlockedRecordIds.push(row.recordId ?? path);
      else eligibleRecordIds.push(row.recordId);
    } else if (row.decision === "exclude" && row.split !== "excluded") {
      errors.push(path + " is excluded but is not assigned to the excluded split.");
    }
  }

  return {
    valid: errors.length === 0,
    releaseEligible: errors.length === 0 && releaseBlockedRecordIds.length === 0,
    errors,
    eligibleRecordIds,
    releaseBlockedRecordIds,
  };
}
