# Master Plan v3.0 — Stage 37 status errata

**Date:** December 3, 2026  
**Scope:** Stage 37 status corrections and verification only. This note does not change locked product requirements or authorize Stage 38.

## Why this errata exists

The supplied 76-page Master Plan v3.0 contains a pre-merge Stage 37 snapshot. Page 23 still labels Stage 37 as current under PR #14; page 24 carries the earlier PR #14 test totals. Those entries are superseded by the final Stage 37 selection and the subsequent integrity remediation.

## Superseding repository status

- The selected native procedural-generation implementation is PR [#15](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/15), squash-merged to `main` as `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`.
- PR #13 (pack-oriented proposal) and PR #14 (superseded native proposal) remain closed and must not be reopened as Stage 37 replacements.
- Follow-up integrity remediation [PR #16](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/16) was squash-merged to main as `bf4b7f5d0e2f27b0541f2024a7f8ad8f16082abc` on 2026-12-03.
- PR #16 branch verification: GitHub Actions [workflow #606](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47225410684) succeeded on its earlier code head. The post-merge main workflow [#620](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47226404910) then passed on the merge commit: **300/300 integrated Node tests**, **64/64 independent Stage 21 regression tests**, production build, **101/101 Chromium assertions**, and **0 uncaught browser runtime errors**.

## Remediated acceptance details

1. The reviewed Campaign Specification feeds a versioned generator profile with observable generation effects. Recognized content boundaries apply to initial and later generated content; nonviolent campaigns cannot generate combat encounters. Generator version is `native-procedural-v1.2.0`, and saved `v1.1.0` worlds remain discoverable.
2. A quest objective requires source evidence allowed by both the quest-wide and active-objective evidence allowlists.
3. Manual AP awards and major milestones require an eligible, previously unused campaign event. Automatic quest/story AP rewards retain their originating source event ID. Legacy quest/story used-event ledgers are checked when upgrading old saves.
4. Purchased-ability requirements are checked in both the canonical command route and low-level persistence dispatcher. Ritual Authority operations all require ownership.
5. Private/secret NPC knowledge is excluded from Director context unless explicitly public, discovered, revealed or player-known. The follow-up audit found that separate motive/limit fields still needed disclosure gating; that is addressed in the current Stage 1–37 integrity follow-up.
6. Stage reports, rules documents, the planning index and README document the implementation and its test evidence.

## Requirements that remain unchanged

- The deterministic Director/game engine remains authoritative for mechanics and campaign mutations; narration cannot award AP or fabricate event evidence.
- Hidden information remains unavailable until discovery state authorizes disclosure.
- Stage 37 is a deterministic offline composition engine, not a trained language model.
- Stage 38 remains planned, unstarted and on hold pending explicit project-owner authorization and its own feasibility/ownership design.

## Source authority

Use current source code, the [Stage 37 status update](STAGE37_STATUS_UPDATE.md), [Stage 37 implementation report](../reports/STAGE37_PROCEDURAL_WORLD_AND_STORY_GENERATION.md), and PR #16's verified checks for current implementation status. The supplied PDF remains the product/acceptance blueprint; this errata supersedes only its stale Stage 37 status snapshot.


## Stage 1–37 integrity follow-up — current branch

A fresh audit against the Master Plan identified additional defects not covered by the previous green suite. The remediation branch stage-1-37-integrity-remediation-2 addresses:
- exact dice-face maximum calculation and d4 no-RNG regression coverage;
- explicit disclosure gating for NPC motives and limits in Director context and the people panel;
- event-sourced NPC relationship changes and faction turns restricted to the canonical current day/Watch interval;
- enforcement of the Campaign Specification's Magic: None setting at the magic command boundary;
- a published 21-entry Attribute Feature catalogue (seven Attributes × Ranks 3–5) and command-level selection validation;
- current status-document corrections and an explicit unresolved I-17 save portability gap.

The follow-up [PR #17](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/17) was squash-merged to main as `a1ff0f011d74bf2c0bfecd4cb21a6d01fbeb532a` on 2026-12-04. Its exact-head push workflow [#47234986550](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47234986550) and pull-request workflow [#47234996449](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47234996449) passed: 308/308 integrated Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium assertions, and zero uncaught browser runtime errors. Post-merge main workflow [#47235258447](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47235258447) also passed on the merge commit: 308/308 integrated Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium assertions, and zero uncaught browser runtime errors. Portable save export/import, backup/restore and recovery remain planned Stage 47 work; invariant I-17 is **not yet satisfied**. IndexedDB local persistence must not be described as exportable or cross-device synchronized.
