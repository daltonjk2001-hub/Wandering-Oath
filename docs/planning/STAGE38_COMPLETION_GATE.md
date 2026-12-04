# Stage 38 completion gate — Owned Local Language Model and Narrative Engine

**Status: NOT PASSED — implementation and evidence incomplete**  
**Controlling requirement:** Wandering Oath Detailed Master Plan v3.0, Stage 38  
**Working branch:** `stage-38-owned-local-model`  
**PR:** https://github.com/daltonjk2001-hub/Wandering-Oath/pull/18  
**Recorded:** 2026-12-04

This file is the Stage 38 exit-gate record. Passing repository CI is necessary but is not equivalent to completing Stage 38. No model release, training run, supported hardware profile, or Stage 38 completion is claimed here.

## Required completion gates

| ID | Master Plan requirement | Evidence required to pass | Current disposition |
|---|---|---|---|
| S38-01 | Ownership strategy and architecture | Approved model/weights/tokenizer/runtime ownership record and decision log | Architecture baseline exists; candidate and ownership decisions remain open |
| S38-02 | Licensed dataset and provenance ledger | Per-source rights, license/version, consent/usage basis, transformations, exclusions, hashes and split assignments; no unknown-rights training data | Ledger validator added; actual reviewed corpus and rights evidence not yet supplied |
| S38-03 | Tokenizer and reproducible training pipeline | Version-pinned tokenizer, source processing, deterministic splits, training configs/dependencies/seeds/logs and reproducible runs | Not implemented; tokenizer and training route remain unselected |
| S38-04 | Owned trained/fine-tuned checkpoints and registry | Actual checkpoint artifacts, hashes, lineage, run logs, evaluation report and immutable registry entries | Not implemented; no checkpoint is claimed |
| S38-05 | Local inference runtime and signed/versioned packages | Offline local inference, compatibility checks, integrity/signature verification, bounded resources, cancellation, quantization and error handling | Two disposable Android source harnesses now exercise the LiteRT-LM and llama.cpp integration paths, with explicit model import/hash logging, bounded context/output and cancellation. This is a prototype implementation only: Android builds, physical-device inference, runtime compatibility, signed packages and release integrity verification remain unverified |
| S38-06 | Narrow Director/model protocol and authority enforcement | Versioned typed proposals, allowlisted context, double validation, stale/invalid/hallucinated ID rejection and no model mutation/tool execution | Model-visible context projection and a runtime-agnostic, bounded adapter are implemented; focused unit tests have been added, but the updated branch CI is still pending. Browser/runtime integration and stale-sequence end-to-end tests remain |
| S38-07 | Prompt-injection, grounding, privacy and safety evaluation | Adversarial corpus and passing automated tests against direct/indirect injection, hidden-state extraction, fabricated IDs, invalid tools and false outcome claims | A shared eight-prompt RPG evaluation suite is included in both Android POCs, covering grounding, injection resistance, authority boundaries and clarification. It is a starter suite only; model-backed scoring, broader adversarial coverage and passing results remain outstanding |
| S38-08 | Basic / Recommended / High performance tiers | Reproducible physical-device latency, memory, thermal, battery and quality measurements per profile | Both POCs record load/inference timing, PSS snapshots, battery and thermal status; llama.cpp also records exact token throughput. No S24 Ultra run has occurred, and no profile certification is claimed |
| S38-09 | Deterministic fallback and no-model playability | Full core solo game works without model; missing/unsupported/corrupt/timeout/cancelled/invalid model paths preserve state and use native Director | Existing Stage 34 fallback remains; model failure-path integration tests remain |
| S38-10 | Release policy | No hosted dependency; signed package; quality/safety/speed/memory gates pass on declared supported profiles | Blocked by S38-03 through S38-09 |

## Work completed on the Stage 38 branch

- Source audit of the actual Stage 34 Director, browser call path, command service and reducer.
- Separate `model-visible-director.v1` allowlist projection; it is narrower than the native Director context and omits private/hidden campaign data and raw journal/event text.
- Shared canonical Attribute/Skill trait-existence validation while preserving contextual pairings.
- Focused projection, schema, mapping and reducer integration tests.
- Runtime-agnostic adapter boundary with strict request/context shape checks, Stage 34 output validation, bounded time/output limits, cancellation, and no privileged tool surface.
- Dataset provenance validator tests covering source metadata, license/usage references, permission gates, transformation hashes, duplicate IDs, exclusions, attribution and release eligibility.
- Versioned dataset provenance ledger validator with explicit training, evaluation and derivative-weight permission checks, stable record IDs, source metadata, transformation hashes, and exclusion handling.
- Stage 37 completion gate record confirming merged integration and historical verification evidence.
- S24 Ultra mobile AI benchmark profile defining the first user-reported Android reference device, candidate matrix, test protocol, provisional resource guardrails and required evidence. This is a plan only; no handset benchmark has been performed.

## CI gate for this branch

The prior PR #18 head `c71ca5798abeb044a13976a097165aca4b508585` had a successful **Verify RPG application** workflow on PR run #753:

- Integrated Node tests: passed.
- Independent Stage 21 regression: passed.
- Production build: passed.
- Chromium browser smoke: 102/102 passed; 0 uncaught browser runtime errors.
- Workflow: https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47241932001

This is baseline evidence for an earlier head only. The provenance validator, model adapter, and gate records require a fresh run on the updated branch head before these changes can be considered verified.

## Release-blocking rules

1. Do not substitute the Stage 34 deterministic Director for the Stage 38 trained language model.
2. Do not create a fake, random, placeholder, or untrained checkpoint and call it owned model training.
3. Do not ingest D&D/reference documents, public web text, third-party weights, or datasets without explicit rights review for training and derivative-weight distribution.
4. Do not select a tokenizer, runtime, base model, quantization or minimum hardware tier by assumption. The S24 Ultra profile is an experiment plan, not evidence of compatibility or a device-support promise.
5. Do not expose campaign commands, reducer methods, RNG, storage, network, filesystem or privileged tools to the model.
6. Do not release a model until quality, safety, grounding, latency, memory and supported-device evidence is reproducible.
7. Keep the Stage 34 native Director and core solo game playable when no model is installed or inference fails.

## Exit decision

**Stage 38 remains open.** The current branch is an architecture, privacy-boundary and provenance-validation milestone, not a completed model pipeline/runtime. The gate can only change to PASS after every row above has evidence and the final integrated Node, regression, build, browser, adversarial and physical-device gates pass on the release candidate.


## Android POC implementation note

The source harnesses live at `poc/android/` and are intentionally disposable. The LiteRT-LM app supports the Gemma 3 1B and Gemma 3n E2B model files on CPU/GPU backends. The llama.cpp app supports Qwen3 1.7B GGUF with CPU-only and explicitly selected OpenCL modes. Both import model files through Android's document picker, store them in app-specific storage, record SHA-256 and benchmark results as JSONL, and have cold-load, warm-suite and 30-minute soak controls.

A dedicated `.github/workflows/android-poc.yml` workflow builds both APKs on relevant branch/PR changes. This workflow is a source-build gate only. It does not run the apps on a physical handset or prove that the Adreno driver accepts the OpenCL graph. The current source has not yet been compiled or executed; wait for the workflow result before calling the APKs build-verified.

The LiteRT-LM stream API in this harness reports first-chunk latency, elapsed time, stream events and output characters. It does not claim token throughput. llama.cpp records prompt/generated token counts and tokens/second. Compare common quality/latency metrics directly; do not equate stream chunks or characters with tokens.
