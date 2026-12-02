# AI Dungeon Master RPG — Integrated Application Build Report v0.1

**Project:** Original mixed-dice AI Dungeon Master RPG  
**Build:** 0.1.0  
**Status:** Repository-published application foundation; browser-tested solo vertical slice  
**Separation:** This project is independent of `signal-wandering-oath`.

## Delivered

- Root project configuration with dependency-free Node.js 20+ scripts, source development server, static production build, preview server, and GitHub Actions verification workflow.
- Solo-first PWA shell with campaign creation, local campaign list, one-PC campaign setup, independent NPC roster, chapter/scene lifecycle, freeform player action entry, declared check stakes, journal, world-time progression, and responsive layout.
- Canonical campaign state containing metadata, one active player character, NPC roster, seven Attributes, nineteen Skills, chapter/scene state, travel/supply/ritual/encounter ability state, deterministic RNG checkpoint, purchase ledger, journal, and ordered domain-event history.
- Deterministic command pipeline: UI → command ID/outbox → Stage 22 transaction/receipt/revision validation → Stage 21 ability command or campaign reducer → committed state → UI reload.
- Stage 21 ability engine integrated as the shared ability-effect authority. Stage 20 fixtures and ability catalogue are retained with the source.
- Stage 22 persistence core and browser IndexedDB adapter integrated with campaign state, including stable command IDs, payload fingerprints, expected revision checks, durable pending-command outbox, and replay/acknowledgement.
- Mixed-dice pool checks with deterministic persisted Xorshift32 RNG, pre-roll impossibility checks, success/surge totals, target numbers, and stakes requirement.
- AP awards, Attribute/Skill rank advancement, rank milestone feature/technique selection, generic ability purchase prerequisites, and Stage 21 gated purchase disclosures.
- Offline-first PWA manifest and service worker with a core-module precache; static `dist/` build output.
- Real-Chrome browser smoke suite and GitHub Actions integration for repeatable browser and offline-cache checks.
- Preserved rules documents and test fixtures under `docs/rules/` and `packages/abilities/fixtures/`.

## Verified execution

| Check | Result |
|---|---:|
| Integrated Node test suite | **109 passed / 109** |
| Stage 20 / Stage 21 ability regression fixtures | **64 passed / 64** |
| JavaScript syntax checks | **All modules pass** |
| Production static build | **Pass** |
| Built preview HTTP smoke | **Pass** — HTML shell, core module, Stage 21 engine, manifest and service-worker routes returned successfully |
| Stage 23 browser smoke | **24 passed / 24** — Chrome 158, campaign create/play/save/reopen, reload, service-worker control and offline shell |

The Stage 23 run is [available in GitHub Actions](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46818314101). Detailed browser assertions are recorded in `STAGE23_BROWSER_AND_SAVE_VALIDATION.md`; the original syntax and verification outputs remain in this directory.

## Root commands

```bash
npm test
npm run regression
npm run build
npm run dev
npm run preview
npm run verify
npm run test:browser
```

- `npm run dev` serves source at `http://127.0.0.1:4173`.
- `npm run build` assembles the deployable PWA and runtime modules in `dist/`.
- `npm run preview` serves the built `dist/` output at `http://127.0.0.1:4173`.
- `npm run test:browser` needs Chrome/Chromium and tests the live app in a clean browser profile.

## Stage 23 browser validation

Stage 23 exercised a real Chrome tab against the running app. It verified campaign creation, one-PC solo state, chapter activation, mixed-dice action resolution, journal entries, IndexedDB persistence of the roll/RNG checkpoint, four-hour world-time advancement, reopen and hard reload, service-worker activation/control, and offline reload of the shell plus saved campaign list. It found and fixed a control-state defect: the app rendered controls while the save flag was still busy, leaving buttons disabled after a write. The create and command completion paths now rerender after clearing that flag.

The offline test uses a normal reload after worker activation; a cache-busting hard reload deliberately bypasses service-worker behavior and is tested separately for save restoration.

## Explicit product limitations

1. The local Director is a deterministic, bounded fallback. No language-model provider or API key is connected.
2. The five starting archetypes are **bootstrap presets**, not certified exact reproductions of the Stage 13 canonical character sheets. Their stats and starting package need a field-by-field reconciliation against the canonical paid ledgers before claiming exact canonical build parity.
3. Stage 21's full ability logic is present, but not every one of the 25 catalogue entries has an executable effect. The core UI exposes the current integrated subset.
4. Full spell resolution/Strain lifecycle, full tactical damage and injury resolution, all crafting procedure resolution, social/faction clock simulation, and campaign content tooling are not yet end-to-end features. Their governing design specifications are preserved.
5. The browser save is local to the current origin/profile. Cloud sync, co-op transport, server authority, save import/export, backup/restore UX, and migration from future campaign schemas are not implemented.
6. Stage 23 validates ordinary browser persistence and offline shell restoration. It does not yet simulate a real browser-process crash midway through an IndexedDB write, test mobile-specific browser behavior, or validate cross-device recovery.
7. The persistence record stores canonical campaign state, ordered in-record domain events, receipts, and an outbox. It is not yet a separate immutable event-ledger plus snapshot/replay architecture; that is a later durability/scalability enhancement.
8. The command fingerprint is a non-cryptographic duplicate-detection fingerprint, not an authentication or security primitive.

## Repository

The source tree is committed to [daltonjk2001-hub/Wandering-Oath](https://github.com/daltonjk2001-hub/Wandering-Oath), branch `main`. Generated `dist/` output is recreated with `npm run build`.
