# Stage 32 — NPC Relationships, Factions, Leverage, and World Clocks

**Status:** IMPLEMENTED — merged into `main` via [PR #8](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/8) on 2026-12-03.  
**Stage branch:** `stage-32-social-factions-world-clocks`  
**Verified implementation commit:** `e6cdd819682138fdce6c1d40c32a9b489a12cf1b`  
**Scope boundary:** Stage 32 implementation and its focused integration/browser regression coverage only. Stage 33 — Full Cross-Subsystem Campaign Testing — has not been started.

## 1. Delivered

Stage 32 turns the existing `SOCIAL_FACTIONS_RELATIONSHIPS_v0.1.md` framework into a persistent campaign subsystem. All commands pass through the existing campaign reducer, command service, receipts/revision checks, and IndexedDB save path.

### NPC relationships

- Independent Attitude (-2 to +2) and Trust (0–3) values for an important NPC's relationship with the solo PC.
- Recorded motives, personal limits, obligations, and obligations owed by either party or held mutually.
- Sourced knowledge, including visibility, so a fact is not silently treated as universally known.
- Contact role, access, willingness, and cost.
- Event-backed relationship history, including changes to Attitude/Trust, additional motives/limits, newly learned facts, and obligation resolution. Relationship changes require a new eligible recorded source event; source-event reuse within a relationship is rejected.
- A relationship record does not automatically turn an NPC into a companion or a member of the PC party.

### Factions and Standing

- Faction identity, goals, methods, reach, leadership, internal groups, rivalries, assets, constraints, vulnerabilities, known relationships, NPC membership, and public reputation.
- Event-grounded faction profile changes. A source campaign event cannot be repeatedly reused to rewrite the profile.
- Separate collective Standing from a leader's personal Attitude/Trust:
  - -3 Enemy
  - -2 Hostile
  - -1 Wary
  - 0 Neutral
  - +1 Favorable
  - +2 Allied
  - +3 Devoted
- Standing changes cite a recorded campaign event. Changes greater than one step require an explicitly extraordinary event, and the same event cannot be reused for repeated Standing changes.

### Leverage

- Individually identified favors, verified evidence, secrets, services, resources, or authority.
- Each record identifies its source event, recognizing NPC/faction, public/secret visibility, and one exact supported request.
- Application is rejected when the requested action falls outside that scope.
- Use records an outcome and can consume the leverage, expose it, convert it to an obligation, or retain it.

### Goal clocks and faction turns

- World and faction clocks with 4, 6, or 8 segments.
- Each advancement cites an existing campaign event. A trigger cannot advance the same clock twice.
- One segment is the ordinary advance; two segments require an explicit major-breakthrough declaration.
- Overflow and post-completion advancement are rejected; completion records its defined outcome.
- Faction turns record the strategic interval, faction, action, rationale, and outcome, and can be recorded only once for a faction in that interval.

### Social resolution

- Social and opposed checks use the existing mixed-dice resolver.
- The command requires the request, the other side's wants and fears, the offer/threat, stakes, success/partial/failure consequences, approach, and an explicit explanation of how NPC limits are respected.
- An unchanged failed approach cannot simply be repeated.
- A social check does not automatically change Attitude, Trust, or faction Standing; successful checks remain bounded by established NPC limits.

## 2. Application and persistence integration

- Added `packages/core/src/social-engine.mjs` as the Stage 32 social-world command/view authority.
- Routed social commands through `packages/core/src/campaign-reducer.mjs`.
- Initialized relationship, faction, leverage, clock, faction-turn, and social-check ledgers in canonical campaign state.
- Added the Stage 32 interface in `apps/web/app.js`, including creation, update, and resolution workflows.
- Added the social engine to the PWA service-worker precache.
- Updated the architecture, rules specification, and repository README.

## 3. Verification

Final verified implementation commit: `e6cdd819682138fdce6c1d40c32a9b489a12cf1b`.

| Verification | Result |
|---|---:|
| Integrated Node test suite | **219/219 passed** |
| Stage 20/21 ability regression | **64/64 passed** |
| Production build | **Passed** |
| Real Chrome PWA browser smoke | **73/73 passed** |
| Uncaught browser runtime errors | **0** |

Browser verification used Chrome 158.0.8127.107. The Stage 32 browser assertions exercised relationship creation and updates, contact/obligation/knowledge fields, obligation resolution, faction creation and event-grounded profile evolution, Standing changes, leverage recording/use, goal clocks, faction turns, and social checks. It also reran the prior solo campaign, combat, spell, resource/travel/rest, crafting, persistence, and offline PWA smoke checks.

- [Successful push workflow for the verified implementation commit](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47024830820)
- [Stage 32 pull request #8](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/8)

These are deterministic automated tests and browser checks. They are not human playtesting.

## 4. Explicit boundaries and deferred work

- Stage 32 records and resolves explicit faction turns; it does **not** autonomously schedule faction actions or run a continuously simulated world.
- The current social engine validates structured limits and records the adjudicated social outcome. Semantic interpretation of freeform motives, dialogue, deception, and consequences belongs to the future AI Director integration.
- Contact records are implemented; an autonomous contact/network discovery and relationship-generation AI is not.
- Campaign records are persistent locally through IndexedDB. Stage 32 does not add cloud synchronization, multiplayer authority, or WebRTC.
- **Stage 33 — Full Cross-Subsystem Campaign Testing — has not been started.** Stage 32's focused subsystem tests are not a substitute for that next stage.

## 5. Completion

Stage 32 is merged through PR #8. The current Stage 1–37 integrity follow-up further closes source-event requirements for relationship changes and faction turns. Stage 31 remains closed; Stage 33 and later work are separate merged stages.
