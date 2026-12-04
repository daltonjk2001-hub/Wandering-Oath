# Stage 36 — Skill Techniques, Specializations, and Character Capability Integration

**Status:** Merged into `main` via [PR #12](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/12) on 2026-12-03. Merge commit: `40acec01c273dfbbab76abc73ab123173b80b33f`. Original branch verification remains historical evidence.  
**Base:** Stage 35 merge commit 152d4e575acdf2bb966d5cca4163972774a5fa37.

## Objective

Complete the character capability path so the campaign engine and native offline AI Director receive a structured view of selected Attribute Features, Rank 4/6 Skill Techniques, owned Specializations, and purchased Abilities. Preserve the five Stage 13 Early canonical character builds and existing AP economy.

## Implemented scope

- Structured all 76 existing Skill Technique choices across the 19 current Skills, including stable IDs, parent Skill, tier, unlock Rank, exact authored rule text, and once-per-scene/session metadata.
- Validated Rank 4 Expert and Rank 6 Master selections against the exact Skill and tier. Character technique use is ownership-gated, rank-gated, pre-declared, trigger-recorded, and limited by the persisted scene/chapter use ledger where the catalogue states a use limit.
- Added ten Specialization packages matching the five canonical Early characters. New purchases cost 4 AP, require Rank 1+ in the parent Skill, and are non-duplicable. One in-scope Specialization can upgrade one eligible Skill Die one step, never beyond d12. Multiple matching packages require explicit selection.
- Kept canonical sheet strings and starting AP ledgers intact; existing starting Specializations are normalized to their executable definitions without rewriting the original fixture.
- Integrated Specialization checks into general actions, combat, Medicine treatment/recovery, social checks, travel checks, spellcasting, and ritual research.
- Added a unified capability profile to the native Director context. Director hints and Specialization recommendations are validated against IDs and parent Skills the active character actually owns; the campaign reducer repeats this validation before saving narration.
- Added in-game controls to declare an owned Specialization/Skill Technique, purchase eligible Specializations, select published Rank 4/6 techniques, and inspect the character's capability layers.
- Added dedicated catalogue, canonical-build, advancement, ownership, scope, die-cap, usage-limit, Director-hint, and campaign persistence integration tests.

## Explicit mechanical boundaries

Skill Techniques do not grant a universal numeric bonus. The engine records their authored rule text, trigger status, and adjudication requirement; the native Director may interpret only the published effect and cannot invent additional dice, actions, resources, consent, or success. Specializations grant at most one focused Skill Die step plus their own separate narrow technique. Unknown/custom labels remain recorded but do not acquire inferred effects.

No existing AP price, Skill Dice rank, Stage 20 solo alternative, starting build, or purchased Ability price is changed. Multiplayer, external AI providers, and trained model inference are outside this stage.

## Verification

GitHub Actions run [47135343741](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47135343741) completed successfully on commit 870970ad0a655150c6ad9a7619c4818a679647f5:

- 272/272 integrated Node tests passed.
- 64/64 independent Stage 20/21 executable regression cases passed.
- Production build passed.
- 82/82 Chromium browser smoke assertions passed.
- Zero uncaught browser runtime errors.

The CI workflow is the authoritative test environment for this implementation. The browser suite also confirmed PWA loading, offline native Director readiness, campaign creation, and the solo one-PC model.
