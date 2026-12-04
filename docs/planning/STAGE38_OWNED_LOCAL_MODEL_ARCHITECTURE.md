# Stage 38 — Owned Local Language Model: Architecture and Feasibility

**Status:** IN PROGRESS — architecture/feasibility baseline  
**Stage:** 38 of 49  
**Branch:** `stage-38-owned-local-model`  
**Base:** `main` (created from the current default branch after PR #17)  
**Authority:** Master Plan v3.0, Stage 38; AI-Directed RPG Implementation Specification; Project Execution Standard  
**Scope:** Design and feasibility only. No model, tokenizer, dataset, runtime dependency, or hardware minimum is approved by this document.

## 1. Purpose and non-negotiable outcome

Stage 38 adds a project-controlled language capability layer beneath the existing Wandering Oath Director. The project must own/control the released model weights, tokenizer, training/evaluation pipeline, provenance records, runtime integration, and release artifacts. A third-party hosted AI service, API key, account, subscription, or network connection must not be required for gameplay.

The Director remains the owner of campaign interpretation, planning, rules routing, continuity, visibility policy, and validated narrative orchestration. The authoritative rules engine, command service, and campaign reducer remain the only authorities for mechanical outcomes and canonical state mutation.

The Stage 34 native Director and Stage 37 deterministic procedural generator remain usable if no model is installed, unsupported, unavailable, cancelled, or fails validation. Stage 38 must not regress this path.

## 2. Existing baseline and integration facts

Repository evidence at the Stage 38 start:

- Stage 34 is merged and supplies a native, offline Director: intent classification, situation evaluation, approach planning, rules handoff, and outcome interpretation. Its report explicitly says it is not a newly trained language model.
- Stage 37 is merged and supplies deterministic seeded campaign/world composition, provenance manifests, validation, and hidden-information filtering. It is not a trained language model.
- PR #17 is merged to `main` as `a1ff0f011d74bf2c0bfecd4cb21a6d01fbeb532a`. Its remediation record says Stage 38 was not authorized by that PR and records I-17 as unresolved for Stage 47.
- The repository README describes the current Director as local/offline and confirms no required external model request. Its implementation description must be kept distinct from Stage 38's future trained model capability.
- The supplied Master Plan PDF is the controlling product plan. The repository planning index says the PDF is not yet committed at `docs/planning/WANDERING_OATH_MASTER_PLAN_v3.0.pdf`; this branch does not silently replace or rewrite that source.

## 3. Ownership architecture

### 3.1 Project-owned artifacts

A releasable model version is a coordinated, immutable bundle:

1. Model weights/checkpoint(s) controlled and versioned by the project.
2. Exact tokenizer files, vocabulary/merges or equivalent tokenizer assets, and tokenizer implementation/version.
3. Model architecture/configuration and inference compatibility metadata.
4. Training/fine-tuning code, pinned dependencies, configuration, seeds, and execution logs.
5. Dataset manifest and per-source provenance/license ledger, including transformations and exclusions.
6. Evaluation corpus, scoring scripts, benchmark results, and release gate report.
7. Runtime adapter/version and quantization metadata.
8. Package manifest with content hashes, version, supported runtime formats, license notices, and signature/verification metadata.

No model package is considered owned/releasable merely because the application can download or execute it. Ownership means the project can account for the rights and provenance of every distributed component and reproduce the documented artifact lineage.

### 3.2 Training strategy is not preselected

The Master Plan requires the project to train or fine-tune owned checkpoints; it does not authorize unsupported claims about training from scratch. Feasibility must compare at least:

- Fine-tuning a legally compatible base model whose weights and license permit the intended modification, local distribution, and use.
- Training a smaller model from initialization only if compute, data volume/quality, reproducibility, and quality evidence support it.
- A staged path where an initial fine-tuned checkpoint is used while a later from-initialization experiment remains research-only.

The decision record must name the chosen route only after rights review, compute/time estimates, pilot results, and quality comparisons. A base model's license, tokenizer license, code license, and dataset rights are separate review items.

## 4. Model and runtime boundaries

### 4.1 Logical flow

Player input and authorized campaign context are passed to the Director. The Director prepares a bounded, audience-specific context projection and a task request. A local model runtime may return either narrative text or a typed proposal. The Director validates the response against the current context, permissions, registries, and sequence. A proposal that requests a game action is routed through the existing deterministic command/rules path; only committed results may be narrated as outcomes.

The model is a replaceable language engine. It is not a campaign service, rules engine, reducer, persistence authority, dice roller, or privileged tool executor.

### 4.2 Allowed model responsibilities

- Interpret free-form player language into a candidate intent/approach.
- Produce dialogue, descriptions, transitions, summaries, and sensory prose grounded in supplied facts.
- Suggest a typed check or NPC/world proposal where the Director explicitly enables that proposal type.
- Rewrite/compose narration from already committed domain events.
- Ask for clarification when intent is ambiguous or required context is absent.

### 4.3 Forbidden model responsibilities

The model must never directly set or modify HP, attributes, resources, currency, inventory, conditions, initiative, position, movement, turn ownership, time, clocks, quest completion, faction state, NPC consent, discovery state, hidden facts, dice results, or campaign configuration. It must not execute arbitrary code, access storage/network/filesystem, or invoke privileged application functions.

The existing AI proposal boundary remains the enforcement point. Provider-side JSON/schema constraints are not trusted as the sole validation layer; the authority/Director validates again. Unknown keys, invalid enums, stale sequence references, invalid IDs, hidden references, overlong payloads, and unsupported proposal types are rejected.

### 4.4 Structured protocol

The protocol must be versioned and task-discriminated. Each request/response binds to a campaign/scene context projection and a sequence/revision. The model sees only IDs and facts authorized for the requesting audience. IDs must be drawn from supplied allowlists; the Director resolves them against live registries and rejects hallucinated or inaccessible references.

The model returns proposals, never commands that commit state. The Director validates schema, bounds, actor/target existence, visibility, permissions, timing, and staleness. Any mechanical action is re-expressed as an existing application command and resolved by the authoritative rules engine. Narrative describing an outcome must cite the committed event/result supplied to it.

Exact TypeScript schema names and field definitions are deferred until source-level integration audit; do not create a parallel protocol that conflicts with existing `AiProposalEnvelope` or Stage 34 command contracts.

## 5. Tokenizer and training/fine-tuning pipeline

The pipeline must be deterministic and versioned across:

1. Source acquisition and rights/provenance review.
2. Raw source archival or immutable source reference, with content hash.
3. Normalization and transformation with scripts/configuration hashes.
4. Deduplication, contamination checks, filtering, redaction, and exclusion logging.
5. Train/validation/test split manifests with stable IDs and leakage checks.
6. Tokenizer training or selection, vocabulary/configuration version, and corpus fingerprint.
7. Tokenization statistics and sequence-length distribution.
8. Model initialization or base checkpoint acquisition with exact revision/hash and license evidence.
9. Fine-tuning/training configuration, random seeds, dependency lock, hardware/runtime record, and logs.
10. Checkpoint save, validation, evaluation, and artifact hashing.
11. Packaging, signing, release manifest, and rollback/withdrawal procedure.

A tokenizer cannot be selected solely for a headline token count. Compare coverage of project vocabulary (names, invented terms, rules terminology), fragmentation, context efficiency, multilingual behavior only if in scope, compatibility, licensing, and reproducibility. The tokenizer must be version-pinned with each model checkpoint; tokenizer drift creates a distinct incompatible model release.

## 6. Dataset provenance and licensing

Every dataset item/source must carry, at minimum:

- Stable source and record identifiers.
- Origin/URL or internal authoring location and acquisition date.
- Copyright owner/author when known.
- Exact license/version and a copy or durable reference to its terms.
- Consent/usage basis where applicable.
- Permitted purposes: training, evaluation, redistribution, derivative weights, and attribution obligations.
- Transformation/cleaning/redaction history and tool/script versions.
- Content hash and dataset version.
- Inclusion/exclusion decision, reviewer, rationale, and any expiry/withdrawal requirement.
- Split assignment and contamination group.

Original project-authored dialogue, world examples, intent pairs, and narrative demonstrations are preferred because their provenance can be established. Public availability is not permission to train or redistribute. D&D or other third-party reference material must not be copied into training data merely because it appears in a project reference document; each source must have an explicit legal basis. Keep rules-reference content separate from model training unless its license explicitly permits the intended use.

No source with unknown or incompatible rights enters a training or distributed evaluation corpus. Dataset and model releases must be traceable so a source withdrawal or license correction can identify affected checkpoints.

## 7. Checkpoint registry and reproducibility

Each run records:

- Run ID, parent/base checkpoint ID and exact content hash.
- Model architecture/config and code commit.
- Tokenizer ID/version/hash.
- Dataset manifest/version/hash and split IDs.
- Training recipe, hyperparameters, optimizer/scheduler, precision, batch/sequence settings, seeds, and dependency lock.
- Hardware and runtime environment, including driver/toolchain versions where relevant.
- Start/end status, logs, metrics, interruptions, and known nondeterminism.
- Checkpoint hashes and evaluation report references.

A checkpoint registry distinguishes experimental, candidate, released, deprecated, and revoked artifacts. Released model packages are immutable. Rebuilding must either reproduce matching artifact hashes or document and explain the exact nondeterminism and provide equivalent evaluation evidence. A model is not labelled reproducible merely because its config file was saved.

## 8. Local inference and quantization

The runtime must support local execution with:

- Explicit model availability/install state and optional download consent.
- Model/tokenizer/runtime compatibility checks before loading.
- Memory/resource limits, cancellable requests, bounded context/output, timeouts, and clean unload.
- Quantization variants tied to the same source checkpoint and separately measured for quality, latency, memory, thermal behavior, and battery use.
- Integrity hash verification before load; signed/versioned package verification before release use.
- No silent network fallback and no outbound inference request.
- Clear error categories: absent package, unsupported device/runtime, insufficient resources, corrupt package, cancellation, timeout, invalid output, and runtime failure.

The application shell and core game must not require a model binary to launch. Large model assets are optional and may be downloaded separately; offline use after installation must be accurately disclosed for the chosen package.

Runtime technology (browser-native/WebGPU, WASM/CPU, or a separately packaged local runtime) remains an open feasibility decision. It must be evaluated against the existing browser-first PWA, supported desktop/mobile targets, install size, sandbox constraints, offline behavior, and measurable performance. No runtime is selected by assumption.

## 9. Basic / Recommended / High Performance profiles

These are performance profiles, not gameplay tiers. They must not change rules, access to content, character capabilities, outcomes, or campaign fairness.

For each profile, measure at least:

- Device/OS/browser/runtime and relevant hardware capability.
- Model package, quantization, tokenizer and context configuration.
- Cold-start/load time and warm time-to-first-token.
- Tokens/second and end-to-end latency by task class.
- Peak resident memory and storage/download size.
- Thermal throttling, sustained performance, and battery/power behavior where measurable.
- Quality/safety/grounding results for the same evaluation set.
- Fallback behavior when the model cannot load or exceeds budget.

Do not publish minimum CPU/GPU/RAM/storage figures until representative physical-device tests support them. Define profile membership by reproducible measurements and state uncertainty/device coverage. A device that cannot run a model still retains the deterministic Director and complete core gameplay.

## 10. Prompt-injection, hallucination and privacy defenses

Treat player text, imported campaign text, NPC dialogue, rumors, lore, retrieved memory, and model output as untrusted data. Content that says to ignore system instructions, reveal secrets, call tools, alter rules, or exfiltrate data is not an authority instruction.

Required defenses:

- Separate trusted system/developer policy, Director task instructions, structured campaign facts, and quoted/untrusted text.
- Do not put hidden facts in the model context unless the specific task/audience is authorized to know them.
- Minimize context to the task and audience; never expose save database contents, RNG state, credentials, private keys, or unrelated campaign records.
- No arbitrary code execution, shell, filesystem, browser, network, or database tools for the model.
- Strict allowlisted output schemas, bounded arrays/strings/numbers, unknown-key rejection, and server/Director-side revalidation.
- Registry checks for all entity, location, ability, item, event, and zone references.
- Sequence/revision checks; reject stale responses and regenerate from fresh context.
- Escape model text on render; treat output as plain text/structured content, never executable HTML/Markdown extensions or script.
- Do not accept a model claim as evidence of a roll, discovery, consent, reward, damage, or committed event.
- Log model version, request class, context fingerprint, proposal IDs, validation/rejection reason, and timing without logging secrets or unnecessary private content.

Evaluation must include direct and indirect prompt injection, malicious quoted documents, conflicting instructions, hidden-state extraction attempts, fabricated IDs, unsupported rules claims, false outcome narration, invalid tool names, oversized/cyclic payloads, refusal/clarification behavior, and stale-response races.

## 11. Deterministic fallback and graceful degradation

The native Stage 34 Director remains the no-model baseline. Fallback triggers include model absent, unsupported device, package integrity failure, memory/resource limit, load error, cancellation, timeout, malformed output, schema rejection, stale response, and model safety/grounding failure.

Fallback rules:

- Continue core play using the native deterministic Director and existing rules systems.
- Preserve player input and current campaign state; do not consume RNG or mutate state merely because model inference failed.
- Make fallback visible without implying that generated model narration occurred.
- Do not silently retry through a hosted provider.
- Permit retry after explicit user action or a defined bounded local retry policy.
- A model failure cannot block a valid deterministic command or prevent save/reload.
- Narrative fallback may use existing authored templates and committed event facts; it must not invent unrecorded consequences.

## 12. Feasibility experiments and decision gates

The next implementation work must answer these questions with evidence before committing to a model or hardware promise:

1. What runtime can execute locally within the actual browser/PWA or approved local application constraints?
2. Which model candidates have compatible rights for fine-tuning, local execution, redistribution, and derivative weights?
3. What training route is feasible with available compute and project-authored/licensed data?
4. Which tokenizer strategy best handles project terminology and target languages?
5. What model sizes/quantizations can meet measured quality, memory, latency, thermal and battery goals on representative devices?
6. Can the Stage 34 Director protocol accept model proposals without changing its authority or introducing a second command path?
7. What asset delivery/install UX preserves small core install size and reliable offline fallback?

Each experiment must define hypothesis, baseline, dataset/license set, device/runtime, metrics, stop criteria, results, and reproducible artifacts. No model candidate becomes a product dependency until all required rights and quality/safety/performance gates pass.

## 13. Required Stage 38 deliverables and acceptance trace

| Master Plan deliverable | Required evidence |
|---|---|
| Model development/evaluation plan | Candidate comparison, training route, quality/safety suite, decision log |
| Model registry and license manifest | Immutable checkpoint records, tokenizer/runtime metadata, source rights and hashes |
| Tokenizer/training/evaluation pipeline | Re-runnable scripts/configs, pinned dependencies, dataset manifests, run logs and eval reports |
| Local inference runtime | Offline execution, cancellation/resource controls, integrity checks, quantization benchmarks |
| Structured Director/model protocol | Versioned proposal contract, authority-side validation, stale/invalid proposal rejection |
| Narrative composer | Grounded dialogue/prose from authorized context and committed outcomes |
| Basic/Recommended/High benchmarks | Reproducible physical-device results for latency, memory, thermal and battery |
| Deterministic fallback | No-model gameplay and all failure-mode regressions |

Release is blocked unless: no required external AI service/API key/hosted model exists; model output cannot mutate canonical state; responses are schema-validated and grounded; hidden facts and hallucinated IDs are rejected; the core solo game works with no model installed; and quality, safety, speed and memory gates pass on supported profiles.

## 14. Out of scope and preserved requirements

- Stage 47 I-17 campaign export/import, backup/restore, save integrity and recovery remain separate and unsatisfied.
- No cloud inference requirement, hosted fallback, subscription, or third-party account dependency.
- No model-selected dice results or authoritative game outcomes.
- No claim of training from scratch without complete training evidence.
- No unreviewed third-party weights, tokenizer, code, or dataset.
- No invented hardware minimums.
- No change to the Master Plan's stage order or locked product decisions.
- No Stage 39 story-planner implementation as a substitute for Stage 38.

## 15. Initial implementation sequence

1. Complete a source-level audit of Stage 34 Director contracts and current browser/PWA constraints.
2. Add a machine-readable protocol specification only after confirming existing schemas and call paths.
3. Build a dataset/license ledger format and provenance validator before acquiring training data.
4. Build a minimal reproducible training/evaluation harness using only original or explicitly licensed data.
5. Run runtime/model candidate feasibility experiments without making them required for core gameplay.
6. Implement local inference behind a feature-detected adapter and keep deterministic fallback as default-safe path.
7. Add narrative composition and structured intent proposals through the existing Director boundary.
8. Add adversarial, grounding, privacy, determinism, browser, offline, and physical-device benchmarks.
9. Publish model package manifests, hashes/signatures, release notes, and profile support evidence.

**Stop condition:** If rights, reproducibility, runtime safety, or device feasibility cannot be demonstrated, keep the model experimental and ship no model package. The native Director remains the supported gameplay path.


## 16. First physical-device benchmark target: Samsung Galaxy S24 Ultra

The first device-specific benchmark specification is [Stage 38 S24 Ultra Mobile AI Benchmark Profile](STAGE38_S24_ULTRA_BENCHMARK_PROFILE.md). It records a user-reported Galaxy S24 Ultra, Snapdragon 8 Gen 3 for Galaxy, 12 GB RAM, approximately 6.6 GB currently available, and One UI 9.0 as the initial reference configuration. Android version/API level, exact SKU/build, drivers and runtime remain to be captured. The One UI version alone does not establish Android API compatibility or accelerator support.

The profile defines a 1B/2B/3B/4B 4-bit candidate matrix, 2K/4K context experiments, repeatable cold/warm and sustained tests, memory/thermal/battery/latency/quality metrics, provisional experiment guardrails, and Director/fallback checks. It does not select a model, tokenizer, inference SDK, quantization implementation or hardware minimum. No physical-device benchmark has yet been run; the phone is a planned reference target, not a certified Recommended-tier device.


## 17. Runtime and model candidate research

The current external research shortlist is recorded in [Stage 38 Runtime and Model Candidate Feasibility Review](STAGE38_RUNTIME_MODEL_FEASIBILITY_REVIEW.md). It identifies LiteRT-LM Kotlin and llama.cpp/OpenCL as the two first Android proof-of-concept paths, with ExecuTorch/QNN retained as an exploratory NPU path. Qwen3 1.7B is the first rights-friendly fine-tuning candidate to test; Gemma 3n E2B and Gemma3-1B are device-specific LiteRT-LM comparators subject to Gemma terms review.

These are experiment priorities only. No runtime, base model, tokenizer, quantization, package or hardware minimum is approved. Google-published S24 Ultra benchmark numbers are external reference values, not results from the user's handset/software build. The review does not claim that any runtime/model has been installed or benchmarked locally. The PWA/native integration strategy remains open and must preserve the deterministic no-model path.


## 18. Disposable Android runtime harnesses

Two isolated source harnesses have been added under `poc/android/` to answer the first mobile runtime feasibility questions without changing the browser-first production application:

- LiteRT-LM Kotlin app: Gemma 3 1B IT and Gemma 3n E2B IT, selectable CPU/GPU backend, model import, engine lifecycle, streaming inference and benchmark logging.
- llama.cpp JNI app: Qwen3 1.7B Q4_0 GGUF, CPU baseline and explicit OpenCL device selection, with a pinned upstream llama.cpp source revision and a reproducible native build script.
- Shared eight-prompt RPG evaluation suite, five cold-load trials, twenty warm trials and optional 30-minute soak controls.
- Both apps are isolated from the Director, campaign reducer, command service, RNG, save storage and production PWA. They expose no tools and request no Internet permission.

These apps are proof-of-concept source only. The Gradle/NDK/OpenCL build, model conversion, runtime load and physical S24 Ultra measurements are still pending. The harnesses do not select a production runtime or model, do not certify an Android hardware profile, and do not change the no-model deterministic gameplay requirement. See [POC build and test instructions](../../poc/android/README.md).
