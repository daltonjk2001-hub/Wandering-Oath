# AI Dungeon Master RPG — v0.1 Application Foundation

A repository-ready, offline-first, solo-first PWA for the original mixed-dice RPG project. This is separate from `signal-wandering-oath`.

## Project direction and documentation

The [Wandering Oath planning index](docs/planning/README.md) explains the documentation hierarchy and the canonical location for the project-wide Master Plan.

The Master Plan is the project-level product vision, requirements, roadmap, and execution standard. It describes intended direction; it does not imply that every planned capability is already implemented. For current status, use the source code and the stage verification reports. Detailed game mechanics remain specified in `docs/rules/`, while technical implementation boundaries are documented in `docs/architecture/`.


## Run locally

Requirements: Node.js 20 or newer. The application has no runtime npm dependencies.

```bash
npm run dev
```

Open `http://127.0.0.1:4173`. For phone testing on the same Wi-Fi, run `npm start` and open the host machine's LAN IP on port 4173. Browser IndexedDB is keyed to the origin, so changing host/port may appear as a separate local save location.

The native Wandering Oath AI Director is included in the app. It runs locally in the browser, works offline after the app shell is cached, and requires no API key, external provider, subscription, or network request. Start the game normally with `npm run dev`; the Director is ready as soon as a campaign is open. Campaign saves and all Director processing remain on the player's device.
For automated verification:

```bash
npm run verify
npm run test:browser
```

The browser test requires Chrome or Chromium. Set `CHROME_PATH` if its executable is not on `PATH`. GitHub Actions installs Chrome and runs both verification commands automatically.

## Included now

- Browser PWA shell with responsive solo play view, home/save list, campaign creation, chapter/scene lifecycle, player freeform actions with pre-declared stakes, journal, and four-hour world-time advancement. Stage 34 adds the native local AI Director: campaign-aware narration, intent classification, distinct approaches, character-specific check recommendations, and authoritative interpretation of success, partial success, failure, and impossible checks. Core ES modules are included in the service-worker precache for offline launch after installation.
- Five canonical Stage 13 Early checkpoint archetypes (Vanguard, Scout, Scholar-Mage, Envoy, Field Medic), reconciled against all seven Attributes, all nineteen Skills, chosen/dormant Attribute Features, Rank 4 Skill Technique, Specializations, Tier I Ability, and itemized 12-AP setup ledger. The canonical seed fixture is checked on every test run. Every solo campaign still has exactly one PC; NPCs stay in a separate autonomous roster.
- Authoritative mixed-dice check resolution: Attribute Core Die + one Skill pool, die-face success/Surge rules, explicit impossible-target detection, one-below partial results only when declared, and persisted deterministic RNG stream.
- Advancement AP awards, Attribute/Skill rank purchases with validated Rank 4 Expert and Rank 6 Master technique choices, 4-AP Specialization purchases, and ability purchase/prerequisite checks.
- Stage 36 character capability profile: 76 registered Skill Techniques, 10 scope-limited Specialization packages, one-step Skill Die upgrades, persistent technique use limits, and validated native Director capability hints across relevant check systems.
- Stage 37 procedural campaign generation: each new campaign begins with a player-reviewed Campaign Specification that preserves the freeform concept and supports hybrid genre vocabularies, tone, difficulty, scale, technology, magic, themes, content boundaries, and a starting-region preference. The seeded foundation includes a connected six-location region, three hidden faction dossiers, five hidden NPC dossiers, three hidden side quests, three structured rumor leads, a three-act main story, and a campaign-specific opening. Generated records carry stable IDs and provenance; schema, reference, visibility, and manifest validation run before campaign persistence. During play, discovered rumors, locations, NPCs, factions, quests, treasure, and prepared encounters are saved through the authoritative campaign/event pipeline.
- Stage 21 ability engine as the single shared ability authority.
- Stage 22 persistence service, IndexedDB campaign store, command receipts/fingerprints, revision checks, durable pending command outbox, and replay on startup.
- Stage 32 social-world engine: NPC Attitude and Trust, motives, limits, obligations, sourced knowledge, contact access, faction profiles and Standing, narrowly scoped leverage, 4/6/8-segment faction/world goal clocks, strategic faction turns, and mixed-dice social/contested checks. These records use the same deterministic reducer, campaign event history, command receipt, and IndexedDB persistence path.
- Stage 20's original 64 fixtures and Stage 21/22 regression tests, application-level campaign tests, a five-profile Stage 13 canonical seed fixture, and two Stage 33 cross-subsystem campaign arcs: a five-archetype social/faction expedition through travel, supplies, crafting and repairs, plus a magic/combat/injury/rest/recovery campaign.
- Stage 34 AI Director boundary: explicit player requests only, compact context without campaign identifiers or RNG state, a native offline intent and situation evaluator, three approach plans, legal check recommendations, authoritative outcome narration, stale-response rejection, and separate player confirmation for suggested checks. Stage 36 extends the context with validated character capability references and bounded capability hints.
- Design/rules documentation preserved under `docs/rules/`.

## Commands and persistence

The UI sends every state change through `RpgCommandService`. It does not mutate campaign state directly. The command service writes the request to the pending outbox, then calls the Stage 22 service. Stage 22 commits accepted state and a command receipt together. Replays with the same ID/payload return the original result; ID reuse with another payload and stale revisions are rejected.

The campaign state lives locally in browser IndexedDB. It does not yet synchronize to a server or another device.

## Important boundaries

- Stage 34's native local Director is the in-game decision and narration system, not a hosted-model adapter. It is campaign-aware and offline. It proposes options and checks, but cannot alter canonical state, roll dice, trigger world turns, or skip player confirmation.
- Stage 35 adds an ownership-gated activation handler for all 25 purchased ability IDs, connected to the campaign command, event, journal, and save pipeline. Existing combat, travel, ritual, spell, and crafting mechanics remain authoritative in their specialist engines; several abilities intentionally produce bounded proposals or records instead of free effects, automatic NPC consent, or instant crafting outcomes.
- The app currently resolves general mixed-dice checks, the Stage 35 purchased-ability activation layer, spell and Strain procedures, combat/injury procedures, crafting/projects, Stage 32 social/faction records, and Stage 37 campaign-specific world/story foundations. The ability activation panel currently uses a generic JSON request field; see the activation guide for each ability's request shape. Faction turns and world-clock advances remain explicit, event-grounded commands. Stage 37's generator is an offline deterministic grammar and bounded composition engine, not a trained local language model. Side-quest objectives and the three-act main story can be completed using player-confirmed, recorded campaign evidence; each completed side quest or main-story act awards AP through the existing ledger, and the final act records a chosen ending. Adaptive long-form narration, deeper branching story logic, autonomous faction/world simulation, and co-op remain subsequent integration work.
- Campaign saves are local to the current browser origin/profile. Cloud sync, multiplayer transport, server authority, save import/export, backup/restore UX, and schema migration beyond the current version are not implemented.
- Repository: https://github.com/daltonjk2001-hub/Wandering-Oath. The full source tree is committed to `main`; GitHub Actions verifies each push.

## Project layout

```text
apps/web/                 PWA interface, assets, manifest, service worker
packages/core/             canonical campaign state, reducer, command service, dice, progression and social-world engine
packages/abilities/        Stage 21 ability engine, Stage 35 activation dispatcher, and regression fixtures
packages/persistence/      Stage 22 persistence core, IndexedDB adapter, test file store
packages/ai-director/       Stage 34 native intent evaluator, campaign context, approach planner, outcome interpreter and tests
packages/core/src/campaign-specification.mjs  Player-reviewed hybrid/freeform campaign specification
packages/core/src/world-validation.mjs  World schema, reference and generation-manifest validation
packages/core/src/procedural-world.mjs  Seeded campaign-world and discovery generator
scripts/                   dependency-free development server and browser smoke harness
docs/planning/              project-wide Master Plan and execution standard
docs/architecture/         app architecture and authority boundaries
docs/rules/                preserved authoritative subsystem and progression documents
docs/reports/              build, syntax and validation reports
```

## Verification

- `npm run verify` runs the integrated Node test suite (including Stage 37 campaign specification, world-generation, discovery and campaign-command coverage), the independent 64-case Stage 20/21 deterministic ability regression, and the production build. Post-merge verification on PR #16 merge commit: **300/300 Node tests passed**, **64/64 independent Stage 21 regression cases passed**, and the production build passed.
- `npm run test:browser` runs the real-browser solo campaign workflow, including Stage 37 Campaign Specification review/confirmation, generated-manifest validation, rumor discovery and hidden-rumor filtering, and offline reload. Post-merge verification on PR #16 merge commit: **101/101 Chromium assertions passed**; **0 uncaught browser runtime errors**.
- Stage 34 was merged to main in [PR #10](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/10) (merge commit `509242d`). Its native engine verification run is [GitHub Actions](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47038297386).
- Stage 35 is merged to main in [PR #11](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/11) (merge commit 152d4e5). Stage 36 implements the complete character capability profile; see [Character Capability Execution](docs/rules/CHARACTER_CAPABILITY_EXECUTION_v0.1.md) and [Stage 36 Report](docs/reports/STAGE36_CHARACTER_CAPABILITY_INTEGRATION.md).
- Stage 37 is complete and merged in [PR #15](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/15). Actual squash merge commit: `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`. Final PR-head workflow [#595](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47199511928) passed: 293/293 integrated Node tests, 64/64 Stage 21 regression cases, production build, and 101/101 Chromium browser assertions (including offline reload). See the [Stage 37 report](docs/reports/STAGE37_PROCEDURAL_WORLD_AND_STORY_GENERATION.md).

See the [Stage 35 executable character abilities report](docs/reports/STAGE35_EXECUTABLE_CHARACTER_ABILITIES.md), the [ability activation guide](docs/rules/ABILITY_ACTIVATION_GUIDE_v0.1.md), the [Stage 34 AI Director integration report](docs/reports/STAGE34_AI_DIRECTOR_INTEGRATION_AND_TESTING.md), the [Stage 23 browser/save validation report](docs/reports/STAGE23_BROWSER_AND_SAVE_VALIDATION.md), the [Stage 24 canonical archetype report](docs/reports/STAGE24_CANONICAL_ARCHETYPE_RECONCILIATION.md), the [Stage 32 social/faction implementation report](docs/reports/STAGE32_NPC_RELATIONSHIPS_FACTIONS_LEVERAGE_WORLD_CLOCKS.md), the [Stage 33 full cross-subsystem campaign testing report](docs/reports/STAGE33_FULL_CROSS_SUBSYSTEM_CAMPAIGN_TESTING.md), and the [Stage 33 implementation verification run](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47026848683).


## Stage 37 integrity safeguards

The current remediation adds a versioned generation profile: tone shapes opening/atmosphere prose; difficulty sets generated encounter pressure; scale determines faction reach; technology and magic levels shape setting descriptions; themes are carried into story and quest material. Supported content boundaries are applied to initial and later generated content, with combat encounters blocked in nonviolent campaigns. The generator is `native-procedural-v1.2.0` and can continue discovery generation in existing v1.1.0 saves.

Quest objective evidence must satisfy both the quest-wide and active-objective event allowlists. Progression evidence is reserved once; manual AP awards and milestones require eligible unused source events, while automatic quest/story AP rewards retain their originating event IDs. The purchased-ability requirement map is enforced in both canonical and persistence command paths. Private/secret NPC knowledge is excluded from Director context unless explicitly public, discovered, revealed or player-known.

**Merged integrity-remediation baseline:** [PR #16](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/16) is merged to main as `bf4b7f5d0e2f27b0541f2024a7f8ad8f16082abc`. Post-merge workflow [#620](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47226404910) passed: 300/300 integrated Node tests, 64/64 independent Stage 21 regressions, production build, 101/101 Chromium assertions, and 0 uncaught browser runtime errors.

A fresh Stages 1–37 audit identified further integrity issues. The follow-up [PR #17](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/17) is merged as `a1ff0f011d74bf2c0bfecd4cb21a6d01fbeb532a`; see its [remediation record](docs/planning/STAGES_1_37_INTEGRITY_REMEDIATION.md). It corrects d4 impossible-target detection, NPC motive/limit disclosure, event-grounded social changes, Magic: None enforcement (including NPC spellbooks and Ritual Authority), and Attribute Feature catalogue validation. Exact-head PR workflows passed 308/308 Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium assertions, and zero uncaught browser runtime errors. Post-merge main workflow [#47235258447](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47235258447) also passed on the merge commit: 308/308 integrated Node tests, 64/64 Stage 21 regressions, production build, 102/102 Chromium assertions, and zero uncaught browser runtime errors. Portable campaign export/import, backup/restore and recovery remain unimplemented Stage 47 work: Master Plan invariant I-17 is still open. IndexedDB is local to the browser origin/profile and is not a portable backup or cross-device sync. Stage 38 is in progress on draft PR #18 and is not merged or complete. The current branch adds the model-visible Director boundary, a runtime-agnostic proposal adapter, dataset-provenance validation, and explicit Stage 37/38 completion-gate records. No trained checkpoint, concrete inference runtime, approved training corpus, or physical-device benchmark is claimed; see `docs/planning/STAGE38_COMPLETION_GATE.md`.
