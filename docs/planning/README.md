# Project planning

This directory holds the project-wide product blueprint and execution controls for Wandering Oath.

## Master Plan v3.0

The supplied source document is titled **Wandering Oath - Complete Master Plan and Execution Standard**, Version 3.0. It defines a detailed 49-stage implementation-controlled blueprint.

The intended canonical repository path for the original PDF is:

`docs/planning/WANDERING_OATH_MASTER_PLAN_v3.0.pdf`

**PDF status:** The original 76-page Version 3.0 source was revised for the Stage 37 closeout on December 3, 2026. The revised 76-page PDF is supplied with the current project handoff. The PDF binary has not yet been committed at the canonical repository path above, so this planning index does not present a broken in-repository PDF link. Until the binary is committed, use this repository index, the [Stage 37 status update](STAGE37_STATUS_UPDATE.md), the Stage 37 report, and source on `main` as the repository-accessible record.

## How to read project authority

- **Master Plan:** project-wide vision, scope, locked decisions, roadmap, execution standard, and acceptance gates.
- **Architecture docs:** technical construction, module boundaries, and implementation authority.
- **Rules docs:** detailed authoritative RPG mechanics and subsystem specifications.
- **Stage reports:** implementation history, verification evidence, limitations, and outcomes.
- **Source code:** the record of what the application actually implements today.

A capability described as a future stage in the Master Plan must not be reported as implemented until the source code and verification evidence support that claim. Keep planning intent separate from verified implementation status.


## Stage 37 status correction

The status snapshot printed in the supplied Master Plan v3.0 predates the selected PR #15 merge. Page 23 still identifies PR #14 as the current Stage 37 proposal, and page 24 contains earlier PR #14 test totals. PR #16 is also merged. Use [Master Plan v3.0 Stage 37 errata](MASTER_PLAN_V3.0_STAGE37_ERRATA.md), the [current Stage 37 status update](STAGE37_STATUS_UPDATE.md), and current source/CI evidence for the superseding repository status.


## Stage 1–37 integrity follow-up

The current remediation record is [Stages 1–37 integrity remediation](STAGES_1_37_INTEGRITY_REMEDIATION.md). It documents the current follow-up PR and the unresolved Master Plan invariant I-17 save portability requirement. This work does not authorize Stage 38.

## Stage 38 mobile benchmark profile and runtime/model research

- [Samsung Galaxy S24 Ultra Mobile AI Benchmark Profile](STAGE38_S24_ULTRA_BENCHMARK_PROFILE.md): planned first Android reference device; user-reported Snapdragon 8 Gen 3 for Galaxy, 12 GB RAM, approximately 6.6 GB available, One UI 9.0. No physical-device benchmark has yet been run.
- [Local Inference Runtime and Model Candidate Feasibility Review](STAGE38_RUNTIME_MODEL_FEASIBILITY_REVIEW.md): current research shortlist for LiteRT-LM, llama.cpp/OpenCL, ExecuTorch/QNN, MLC, GenieX and candidate model families. It recommends two proof-of-concept paths only; no production runtime/model is selected and no handset test is claimed.

## Stage 37 and Stage 38 completion gates

- [Stage 37 completion gate](STAGE37_COMPLETION_GATE.md): **PASS** — PR #15 is the actual merge path; PR #16 and #17 integrity remediations are included in the verification record.
- [Stage 38 completion gate](STAGE38_COMPLETION_GATE.md): **NOT PASSED** — architecture, privacy boundary, provenance validation and the runtime-agnostic adapter foundation are in progress; an approved dataset, tokenizer, training run, owned checkpoint, concrete local inference runtime, physical-device benchmarks and model-backed safety/quality evidence are still required.

The Stage 38 gate record is intentionally conservative. Passing ordinary application CI does not substitute for model ownership, training, inference, safety, or hardware evidence.

## Stage 38 Android proof-of-concept harnesses

- [Disposable Android inference POCs](../../poc/android/README.md): two isolated Android apps, one using LiteRT-LM with Gemma 3 1B / Gemma 3n E2B and one using llama.cpp with Qwen3 1.7B, CPU baseline and explicit Adreno OpenCL selection. Includes shared benchmark prompts, import/hash logging, cold/warm/soak controls and a dedicated Android build workflow. Source-only; no handset run or model/runtime release is claimed.
