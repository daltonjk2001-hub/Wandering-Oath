# Master Plan v3.0 — Stage 37 status errata

**Date:** December 3, 2026  
**Scope:** Stage 37 status corrections and verification only. This note does not change locked product requirements or authorize Stage 38.

## Why this errata exists

The supplied 76-page Master Plan v3.0 contains a pre-merge Stage 37 snapshot. Page 23 still labels Stage 37 as current under PR #14; page 24 carries the earlier PR #14 test totals. Those entries are superseded by the final Stage 37 selection and the subsequent integrity remediation.

## Superseding repository status

- The selected native procedural-generation implementation is PR [#15](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/15), squash-merged to `main` as `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`.
- PR #13 (pack-oriented proposal) and PR #14 (superseded native proposal) remain closed and must not be reopened as Stage 37 replacements.
- Follow-up integrity remediation is tracked in [PR #16](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/16). Verified branch head: `afa602903486cf7164efe52a698eaf751b174e63`. The live PR records its review and merge state.
- PR #16 verification: GitHub Actions [workflow #606](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47225410684) succeeded on that exact branch head: **300/300 integrated Node tests**, **64/64 independent Stage 21 regression tests**, production build passed, **101/101 Chromium browser assertions**, and **0 uncaught browser runtime errors** (Chromium 158.0.8127.107).

## Remediated acceptance details

1. The reviewed Campaign Specification feeds a versioned generator profile with observable generation effects. Recognized content boundaries apply to initial and later generated content; nonviolent campaigns cannot generate combat encounters. Generator version is `native-procedural-v1.2.0`, and saved `v1.1.0` worlds remain discoverable.
2. A quest objective requires source evidence allowed by both the quest-wide and active-objective evidence allowlists.
3. Manual AP awards and major milestones require an eligible, previously unused campaign event. Automatic quest/story AP rewards retain their originating source event ID. Legacy quest/story used-event ledgers are checked when upgrading old saves.
4. Purchased-ability requirements are checked in both the canonical command route and low-level persistence dispatcher. Ritual Authority operations all require ownership.
5. Private/secret NPC knowledge is excluded from Director context unless explicitly public, discovered, revealed or player-known.
6. Stage reports, rules documents, the planning index and README document the implementation and its test evidence.

## Requirements that remain unchanged

- The deterministic Director/game engine remains authoritative for mechanics and campaign mutations; narration cannot award AP or fabricate event evidence.
- Hidden information remains unavailable until discovery state authorizes disclosure.
- Stage 37 is a deterministic offline composition engine, not a trained language model.
- Stage 38 remains planned, unstarted and on hold pending explicit project-owner authorization and its own feasibility/ownership design.

## Source authority

Use current source code, the [Stage 37 status update](STAGE37_STATUS_UPDATE.md), [Stage 37 implementation report](../reports/STAGE37_PROCEDURAL_WORLD_AND_STORY_GENERATION.md), and PR #16's verified checks for current implementation status. The supplied PDF remains the product/acceptance blueprint; this errata supersedes only its stale Stage 37 status snapshot.
