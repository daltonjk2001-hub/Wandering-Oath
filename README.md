# AI Dungeon Master RPG — v0.1 Application Foundation

A repository-ready, offline-first, solo-first PWA for the original mixed-dice RPG project. This is separate from `signal-wandering-oath`.

## Run locally

Requirements: Node.js 20 or newer. The application has no runtime npm dependencies.

```bash
npm run dev
```

Open `http://127.0.0.1:4173`. For phone testing on the same Wi-Fi, run `npm start` and open the host machine's LAN IP on port 4173. Browser IndexedDB is keyed to the origin, so changing host/port may appear as a separate local save location.

The app stays in local-only mode until the server is configured. To enable the optional AI Director, set AI_DIRECTOR_API_KEY and AI_DIRECTOR_MODEL in the server environment before starting Node. AI_DIRECTOR_BASE_URL is optional and may point to an HTTPS OpenAI-compatible chat-completions endpoint (default: OpenAI API). Keep credentials on the server; never add them to apps/web, browser storage, or a committed file. For example, in PowerShell:

```powershell
$env:AI_DIRECTOR_API_KEY = "your-provider-key"
$env:AI_DIRECTOR_MODEL = "your-model-id"
npm run dev
```

The provider is called only when the player presses **Ask AI Director**. GitHub Pages/static-only hosting does not provide the Node /api/director/* routes; AI narration requires this Node server or an equivalent trusted server adapter.

For automated verification:

```bash
npm run verify
npm run test:browser
```

The browser test requires Chrome or Chromium. Set `CHROME_PATH` if its executable is not on `PATH`. GitHub Actions installs Chrome and runs both verification commands automatically.

## Included now

- Browser PWA shell with responsive solo play view, home/save list, campaign creation, chapter/scene lifecycle, player freeform actions with pre-declared stakes, journal, local Director fallback, and four-hour world-time advancement. Stage 34 adds an optional server-side AI Director adapter with structured narration, scene focus, possible approaches, and player-confirmed check suggestions. Core ES modules are included in the service-worker precache for offline launch after installation.
- Five canonical Stage 13 Early checkpoint archetypes (Vanguard, Scout, Scholar-Mage, Envoy, Field Medic), reconciled against all seven Attributes, all nineteen Skills, chosen/dormant Attribute Features, Rank 4 Skill Technique, Specializations, Tier I Ability, and itemized 12-AP setup ledger. The canonical seed fixture is checked on every test run. Every solo campaign still has exactly one PC; NPCs stay in a separate autonomous roster.
- Authoritative mixed-dice check resolution: Attribute Core Die + one Skill pool, die-face success/Surge rules, explicit impossible-target detection, one-below partial results only when declared, and persisted deterministic RNG stream.
- Advancement AP awards, Attribute/Skill rank purchases with feature/technique choices at milestone ranks, and ability purchase/prerequisite checks.
- Stage 21 ability engine as the single shared ability authority.
- Stage 22 persistence service, IndexedDB campaign store, command receipts/fingerprints, revision checks, durable pending command outbox, and replay on startup.
- Stage 32 social-world engine: NPC Attitude and Trust, motives, limits, obligations, sourced knowledge, contact access, faction profiles and Standing, narrowly scoped leverage, 4/6/8-segment faction/world goal clocks, strategic faction turns, and mixed-dice social/contested checks. These records use the same deterministic reducer, campaign event history, command receipt, and IndexedDB persistence path.
- Stage 20's original 64 fixtures and Stage 21/22 regression tests, application-level campaign tests, a five-profile Stage 13 canonical seed fixture, and two Stage 33 cross-subsystem campaign arcs: a five-archetype social/faction expedition through travel, supplies, crafting and repairs, plus a magic/combat/injury/rest/recovery campaign.
- Stage 34 AI Director boundary: explicit player requests only, compact context without campaign identifiers or RNG state, server-held provider credentials, strict output validation, stale-response rejection, and separate player confirmation for suggested checks.
- Design/rules documentation preserved under `docs/rules/`.

## Commands and persistence

The UI sends every state change through `RpgCommandService`. It does not mutate campaign state directly. The command service writes the request to the pending outbox, then calls the Stage 22 service. Stage 22 commits accepted state and a command receipt together. Replays with the same ID/payload return the original result; ID reuse with another payload and stale revisions are rejected.

The campaign state lives locally in browser IndexedDB. It does not yet synchronize to a server or another device.

## Important boundaries

- The local Director remains the rules-aware fallback. Stage 34 adds an optional OpenAI-compatible server adapter; it is not enabled until server environment variables are configured. AI text is a proposal only. It cannot alter canonical state, resolve a roll, trigger world turns, or skip the player confirmation flow.
- Stage 21's executable ability logic is integrated; the full twenty-five-ability catalogue remains partly descriptive. Purchase prerequisites and the four gated Stage 21 purchases are wired, but not every ability has an executable effect.
- The app currently resolves general mixed-dice checks, the Stage 21 ability slice, spell and Strain procedures, combat/injury procedures, crafting/projects, and Stage 32 social/faction records. Faction turns and world-clock advances are explicit, event-grounded commands rather than autonomous AI scheduling. Content authoring/catalogue tooling, a continuously simulated living world, AI-driven world turns, and co-op are not yet end-to-end implemented.
- Campaign saves are local to the current browser origin/profile. Cloud sync, multiplayer transport, server authority, save import/export, backup/restore UX, and schema migration beyond the current version are not implemented.
- Repository: https://github.com/daltonjk2001-hub/Wandering-Oath. The full source tree is committed to `main`; GitHub Actions verifies each push.

## Project layout

```text
apps/web/                 PWA interface, assets, manifest, service worker
packages/core/             canonical campaign state, reducer, command service, dice, progression and social-world engine
packages/abilities/        Stage 21 executable ability engine and Stage 20 regression fixtures
packages/persistence/      Stage 22 persistence core, IndexedDB adapter, test file store
packages/ai-director/       Stage 34 prompt/context contract, provider adapter, validation and tests
scripts/                   dependency-free development server, same-origin AI API and browser smoke harness
docs/architecture/         app architecture and authority boundaries
docs/rules/                preserved authoritative subsystem and progression documents
docs/reports/              build, syntax and validation reports
```

## Verification

- `npm run verify` runs the integrated Node test suite (including Stage 34 provider/HTTP and campaign-command tests), the independent 64-case Stage 20/21 deterministic ability regression, and the production build. Stage 34 PR verification: **236/236 Node tests**, **64/64 ability regression cases**, and build passed.
- `npm run test:browser` runs the real-browser solo campaign workflow, including Stage 34 local-only Director status and fallback behavior. Stage 34 PR verification: **76/76 Chromium assertions**, Chrome 158.0.8127.107, zero uncaught browser runtime errors.
- [Stage 34 verification run A](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47030063454) · [Stage 34 verification run B](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47030038539).

See the [Stage 34 AI Director integration report](docs/reports/STAGE34_AI_DIRECTOR_INTEGRATION_AND_TESTING.md), the [Stage 23 browser/save validation report](docs/reports/STAGE23_BROWSER_AND_SAVE_VALIDATION.md), the [Stage 24 canonical archetype report](docs/reports/STAGE24_CANONICAL_ARCHETYPE_RECONCILIATION.md), the [Stage 32 social/faction implementation report](docs/reports/STAGE32_NPC_RELATIONSHIPS_FACTIONS_LEVERAGE_WORLD_CLOCKS.md), the [Stage 33 full cross-subsystem campaign testing report](docs/reports/STAGE33_FULL_CROSS_SUBSYSTEM_CAMPAIGN_TESTING.md), and the [Stage 33 implementation verification run](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47026848683).
