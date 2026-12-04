# Stages 1–37 integrity remediation — follow-up record

**Date:** December 3, 2026  
**Base:** main at PR #16 merge commit `bf4b7f5d0e2f27b0541f2024a7f8ad8f16082abc`  
**Branch:** `stage-1-37-integrity-remediation-2`  
**Status:** Merged via [PR #17](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/17) on 2026-12-04. Merge commit: `a1ff0f011d74bf2c0bfecd4cb21a6d01fbeb532a`. This record does not authorize Stage 38.

## Master Plan acceptance references

This follow-up is driven by Master Plan v3.0:
- I-07: impossible checks are rejected before RNG consumption.
- I-09: hidden content remains hidden until a valid discovery/reveal event.
- I-12: NPC/faction/world changes are explicit, eligible and event-grounded.
- Stage 12: Attribute Features provide distinct, bounded progression capabilities.
- Stages 26–28: campaign magic restrictions are enforced for acquisition and use.
- I-17 / Stage 47: campaign saves are player-owned and exportable, with restore and recovery.

## Implemented in this branch

1. Dice maximum now sums actual success faces plus twice the Surge-face count for each die. This accounts for d4 having no Surge face. Direct d4/mixed-pool tests and a command-level no-RNG test were added.
2. Generated NPC dossiers retain private motives and limits outside the player-facing relationship record. The Director receives only explicitly disclosed `knownMotives` and `knownLimits`; the people panel displays only those disclosed fields.
3. NPC relationship changes require a new eligible recorded campaign event. Faction turns require a new eligible source event and the canonical current in-world interval `day:<day>:watch:<watch>`; each faction can act only once in that interval. Browser forms expose these inputs.
4. A dedicated no-magic profile is initialized from Campaign Specification `magicLevel: "none"`. The magic command boundary rejects traditions, spell learning, casts, rituals and profile overrides; NPC spellbooks and Ritual Authority purchases/direct ritual lifecycle commands are also blocked for such campaigns.
5. The Attribute Feature catalogue contains 21 published entries covering seven Attributes at Ranks 3, 4 and 5. Each entry has a stable ID, trigger, narrow scope, one-application-per-declared-action limit and explicit non-stacking rule. The reducer validates the selected catalogue ID/name before spending AP, and the UI offers only published choices. Definitions are bounded narrative permissions; they do not grant automatic dice/success bonuses or bypass authoritative checks.
6. Status documents and architecture notes are refreshed. The remaining save portability requirement is explicitly tracked below.

## Explicit unresolved product invariant: I-17

The application still uses browser-origin IndexedDB saves without a player-facing portable export/import format, backup/restore, integrity manifest, or recovery UX. This branch does **not** implement those Stage 47 deliverables.

Therefore:
- I-17 remains unsatisfied.
- Local IndexedDB persistence is not a portable backup.
- Browser-origin storage is not cross-device synchronization.
- A clean-install export/restore test cannot pass until Stage 47 is implemented.

## Verification state

PR #17 push workflow [#47234986550](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47234986550) and pull-request workflow [#47234996449](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47234996449) both passed on the exact final PR head `460dc79561f3e3642bab552e8e15d6fb02d30272`: 308/308 integrated Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium browser assertions, and zero uncaught browser runtime errors. Post-merge main workflow [#47235258447](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47235258447) also passed on merge commit `a1ff0f011d74bf2c0bfecd4cb21a6d01fbeb532a`: 308/308 integrated Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium browser assertions, and zero uncaught browser runtime errors.