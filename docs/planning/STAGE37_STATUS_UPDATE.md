# Stage 37 completion status — December 3, 2026

## Final state

**Stage 37 is complete and merged into `main`. Stage 38 is planned but has not started.**

The selected implementation is [PR #15 — Hybrid Campaign Specification and validated procedural world generation](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/15).

- Actual squash merge commit: `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`
- Final PR head verified: `2b6d1c3e18a416e28f4b3f88075105889c905adc`
- Corrected PR workflow: [run #595](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47199511928), completed successfully on that exact PR head.
- PR #13 (pack-oriented proposal) and PR #14 (superseded native-generation proposal) are closed without merging. PR #15 is the selected Stage 37 implementation.

## Verified completion evidence

- Integrated Node suite: **293/293 passed**
- Independent Stage 21 regression suite: **64/64 passed**
- Production build: **passed**
- Chromium browser assertions: **101/101 passed**
- Uncaught browser runtime errors: **0**
- Browser coverage included Campaign Specification review and confirmation, generation-manifest validation, structured rumor discovery, hidden-rumor filtering, and offline reload.

The full implementation record and test breakdown are in [STAGE37_PROCEDURAL_WORLD_AND_STORY_GENERATION.md](../reports/STAGE37_PROCEDURAL_WORLD_AND_STORY_GENERATION.md).

## Delivered scope

Stage 37 adds a player-reviewed Campaign Specification that retains the freeform world concept and supports hybrid genre vocabulary, tone, difficulty, scale, technology, magic, themes, content boundaries, and a starting-region preference. The player reviews the non-spoiler foundation preview and confirms it before persistence; the same preview seed is reused for the saved campaign.

The local deterministic generator creates a connected six-location foundation, hidden faction and NPC dossiers, side-quest leads, structured rumor leads, a central crisis, a three-act story, ending paths, and a campaign-specific opening. Generated records use stable IDs and provenance. A generation manifest records generator/template versions, seed, context, concept fingerprint, settings, record IDs, provenance, and validation evidence.

Schema, graph/reference, visibility, evidence/reward, and manifest validation run before campaign creation. Later discoveries are validated before reducer mutation and append provenance/validation evidence. Discovered rumor clues are exposed to the Director; undiscovered leads and hidden sources remain protected. Generated content integrates with the existing authoritative campaign, NPC, faction, quest, inventory, encounter, scene/travel, event, and persistence paths.

## Boundaries preserved

- The generator is an offline deterministic grammar/composition engine. It is **not** a trained language model.
- The Director does not become a rules authority. Mechanics and campaign state changes remain controlled by the authoritative subsystem, command service, and reducers.
- Treasure enters inventory only through validated claim commands; prepared encounters do not begin automatically.
- Main-story and side-quest progress uses player confirmation and recorded campaign evidence.
- PR #13 and PR #14 must not be reopened or merged as replacements for PR #15.

## Handoff

The revised 76-page Master Plan Version 3.0 is supplied with the December 3, 2026 project handoff. The PDF binary is not yet committed to `docs/planning/WANDERING_OATH_MASTER_PLAN_v3.0.pdf`; the planning index records that limitation.

**Do not begin Stage 38 as part of this closeout.** Stage 38 remains planned and unstarted. A later transition requires explicit project-owner authorization and must begin with the architecture and feasibility design required by the Master Plan.


## Integrity-remediation verification — PR #16

The follow-up integrity remediation [PR #16](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/16) was squash-merged to main as `bf4b7f5d0e2f27b0541f2024a7f8ad8f16082abc`.

Its post-merge workflow [#620](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47226404910) passed on the merge commit: **300/300 integrated Node tests**, **64/64 independent Stage 21 regression cases**, production build, **101/101 Chromium assertions**, and **0 uncaught browser runtime errors**.

The PR #16 remediation applied campaign settings during generation, enforced content boundaries for later discoveries, validated quest evidence against both applicable allowlists, prevented evidence reuse for progression, tied manual AP/milestone entries to source events, enforced purchased ability ownership at both command layers, and filtered private NPC knowledge from Director context. A subsequent fresh Stages 1–37 audit found further issues; see [Master Plan v3.0 Stage 37 errata](MASTER_PLAN_V3.0_STAGE37_ERRATA.md) for the current follow-up and the still-open I-17 save portability gap.
