# AI Dungeon Master RPG — v0.1 Application Foundation

A repository-ready, offline-first, solo-first PWA for the original mixed-dice RPG project. This is separate from `signal-wandering-oath`.

## Run locally

Requirements: Node.js 20 or newer. No npm dependencies are required.

```bash
npm test
npm run regression
npm run dev
```

Open `http://127.0.0.1:4173`. For phone testing on the same Wi-Fi, run `npm start` and open the host machine's LAN IP on port 4173. Browser IndexedDB is keyed to the origin, so changing host/port may appear as a separate local save location.

## Included now

- Browser PWA shell with responsive solo play view, home/save list, campaign creation, chapter/scene lifecycle, player freeform actions with pre-declared stakes, journal, local Director fallback, and four-hour world-time advancement. Core ES modules are included in the service-worker precache for offline launch after installation.
- Five starting archetype presets; exactly one PC per solo campaign, with NPCs kept in a separate autonomous roster. The presets are application bootstrap templates and still need a field-by-field reconciliation against the Stage 13 canonical character ledgers before being labeled exact canonical sheets.
- Authoritative mixed-dice check resolution: Attribute Core Die + one Skill pool, die-face success/Surge rules, explicit impossible-target detection, one-below partial results only when declared, and persisted deterministic RNG stream.
- Advancement AP awards, Attribute/Skill rank purchases with feature/technique choices at milestone ranks, and ability purchase/prerequisite checks.
- Stage 21 ability engine as the single shared ability authority.
- Stage 22 persistence service, IndexedDB campaign store, command receipts/fingerprints, revision checks, durable pending command outbox, and replay on startup.
- Stage 20's original 64 fixtures and Stage 21/22 regression tests, plus new application-level campaign tests.
- Design/rules documentation preserved under `docs/rules/`.

## Commands and persistence

The UI sends every state change through `RpgCommandService`. It does not mutate campaign state directly. The command service writes the request to the pending outbox, then calls the Stage 22 service. Stage 22 commits accepted state and a command receipt together. Replays with the same ID/payload return the original result; ID reuse with another payload and stale revisions are rejected.

The campaign state lives locally in browser IndexedDB. It does not yet synchronize to a server or another device.

## Important boundaries

- The local Director is a bounded rules-aware fallback, not a live LLM. No AI provider key or external provider is connected.
- Stage 21's executable ability logic is integrated; the full twenty-five-ability catalogue remains partly descriptive. Purchase prerequisites and the four gated Stage 21 purchases are wired, but not every ability has an executable effect.
- The app currently resolves general mixed-dice checks and the Stage 21 ability slice. Full spell execution, all combat damage/injury rules, full crafting, social/faction simulation, and co-op are not yet end-to-end implemented.
- Repository: https://github.com/daltonjk2001-hub/Wandering-Oath. The initial source package is being published to this repository; GitHub Actions will expand the bootstrap archive into the browsable project tree and run verification.

## Project layout

```text
apps/web/                 PWA interface, assets, manifest, service worker
packages/core/             canonical campaign state, reducer, command service, dice and progression
packages/abilities/        Stage 21 executable ability engine and Stage 20 regression fixtures
packages/persistence/      Stage 22 persistence core, IndexedDB adapter, test file store
scripts/                   dependency-free development server
docs/architecture/         app architecture and authority boundaries
docs/rules/                preserved authoritative subsystem and progression documents
```

## Verification

Run `npm run verify` to execute the full Node test suite and the independent 64-case Stage 20 deterministic regression runner.
