# AI Dungeon Master RPG — Application Architecture v0.1

## Runtime boundary

The application is an offline-first, solo-first browser PWA. The only player character is `activeCharacter`. NPCs are stored in `npcRoster` and are never automatically copied into the PC party.

```text
apps/web
  index.html / app.js / styles.css / sw.js
       |
       v
packages/core
  campaign-state -> canonical campaign seed
  command-service -> stable command ID + Stage 22 outbox service
  campaign-reducer -> deterministic state transitions
  dice -> mixed dice and persisted RNG stream
  progression -> AP costs, ranks, prerequisites and ability purchase previews
  social-engine -> NPC relationships, factions, leverage, social checks and world clocks
  world-content-engine -> campaign content instances, evidence-backed quests, rumors and world events
       |
       +---------------------------------------+
       |                                       |
       v                                       v
packages/abilities                    packages/ai-director
  Stage 21 ability engine               campaign + capability + world-content context
  shared authoritative module           local planner + outcome interpreter

packages/content
  reusable versioned setting packs
  schemas + cross-reference validation
  library search and lookup
       |                                       |
       +-----------------------------+---------+
                                     |
                                     v
                            packages/persistence
  Stage 21 ability engine         Stage 22 command receipt/outbox core
  shared authoritative module     IndexedDB adapter (browser)
                                  JSON-file adapter (Node tests)
```

## Canonical campaign state

`packages/core/src/campaign-state.mjs` defines the full current record shape:

- campaign metadata and schema version;
- exactly one player character, with seven Attributes and nineteen Skills;
- NPC roster, separate from PCs;
- chapter/session and scene state;
- world day, four-hour Watch, and elapsed-time state;
- encounter context and Stage 21 ability ledgers;
- travel-leg/supply, ritual, crafting projects, NPC relationship history, faction profiles and Standing, leverage ledger, social-check history, goal clocks, and faction strategic turns;
- append-only-in-record campaign event history and a bounded 1,000-entry presentation journal;
- deterministic RNG algorithm, current stream state and draw count;
- current ability purchases, purchase disclosures, AP and major milestone flag;
- Stage 37 selected content pack/setting namespace, current location, per-category content instances, campaign-authored records, ordered quest progress, rumor discoveries, and explicit world-event states.

Every command is scoped by campaign ID and unique command ID. Stage 22 commits a successful command's state and receipt within the IndexedDB readwrite transaction. The browser service persists the original command in the pending outbox before dispatch and acknowledges it only after the campaign transaction has returned.

## Command pipeline

1. The UI captures player intent or an explicit GM/maintenance command.
2. `RpgCommandService` creates a stable command ID and enqueues the command in the Stage 22 outbox.
3. `CampaignAbilityService` opens the campaign write transaction and checks command receipt/fingerprint and expected revision.
4. Ability commands are dispatched to the Stage 21 ability engine. Other campaign commands use the deterministic campaign reducer.
5. Rejected commands do not commit the mutated draft. Accepted commands commit state plus the command receipt.
6. The outbox acknowledges the command. A page crash before acknowledgement causes replay with the same ID; the receipt returns the original result without duplicating effects.
7. The UI reloads the latest persisted campaign record and renders a derived view.

## Stage 32 social-world authority

`packages/core/src/social-engine.mjs` is the sole mutation authority for the Stage 32 social-world subsystem. Its commands are routed through `reduceCampaignCommand`, then use the existing Stage 22 receipt/outbox/revision transaction.

- NPC Attitude (-2 to +2) and Trust (0–3) are independent. Motives, limits, obligations, sourced knowledge, contact access, and relationship history are stored separately for each NPC/PC relationship.
- Faction Standing (-3 to +3) is collective disposition and never overwrites a leader's personal relationship. A change must cite a prior campaign event; changes greater than one step require an explicitly extraordinary event, and a source event cannot be reused for repeated Standing changes.
- Leverage is an individually identified bargaining asset with a source event, recognized target, visibility, and one exact supported request. Application is rejected when the request falls outside that scope.
- Faction and world goal clocks use 4, 6, or 8 segments. Advancement requires an existing campaign event as its trigger; two-segment advances require a major-breakthrough declaration; duplicate event triggers and overflow are rejected.
- Faction strategic turns are recorded once per faction and named downtime interval. No automatic daily ticking or arbitrary advancement occurs.
- Social checks use the canonical mixed-dice resolver and declared stakes/consequences. A failed approach cannot be repeated with the same terms. A social result does not automatically alter Attitude, Trust, or faction Standing; a success that conflicts with a stated core limit remains bounded and cannot compel the forbidden action.

The subsystem records deterministic check results and event references. It provides the mechanics and interface, not an autonomous AI faction simulator. The AI Director may describe, suggest approaches, and recommend checks, but cannot bypass these rules.

## Mixed-dice resolution

One Attribute Core Die is rolled with one Skill pool. Attribute rank 1–5 maps to d4/d6/d8/d10/d12. Skill rank 0–6 maps to no Skill dice, 1d4, 1d6, 2d6, 2d8, 3d8, and 3d10. A normal success is one success. A Surge is two successes plus one Surge Point. The normal pool soft maximum is twelve dice. A target above twice the dice count is rejected as mathematically impossible before consuming RNG state.

The campaign RNG is an explicit Xorshift32 stream stored in canonical campaign state. A successful command commits its updated checkpoint with the roll record. Failed/blocked commands do not commit RNG advancement. Domain events are retained in campaign order; the UI journal is a separate display-oriented history capped at 1,000 entries.

## Persistence and recovery

The browser store uses IndexedDB database `ai-dungeon-master-rpg`, campaign records, command receipts, and a pending command outbox. A campaign command commits its candidate state and receipt in one campaign-store transaction. The original command is queued in the outbox first and acknowledged only after the campaign transaction returns. The store is per browser origin/device profile. It does not synchronize multiple devices or provide multiplayer authority. The JSON-file store is used only by Node integration tests. A separate immutable event-ledger store, compaction/snapshots, backup/export, and cross-device sync remain future persistence hardening work.

## Stage 34 native AI Director

`packages/ai-director/src/director-contract.mjs` builds a compact context projection from the active campaign. In addition to the scene, world time, PC Attributes and Skills, conditions, NPCs, relationships, factions and clocks, it includes relevant inventory, supplies, fatigue, and active encounter/travel status. It deliberately excludes campaign ID, the save database, settings and the deterministic RNG checkpoint.

`packages/ai-director/src/local-director.mjs` is the native decision and narrative engine. It classifies a player's declared approach, evaluates current scene pressure and clock urgency, compares relevant Skills and Attributes, considers NPC motives and limits, and produces three distinct approaches. Its check recommendations use only existing character traits. The engine runs in the browser with no provider, key, HTTP route, account, or network request.

The native Director interprets only a check result already resolved by the rules engine. Success, partial success, failure, automatic resolution and impossible targets have distinct treatment. It never rolls dice, invents an outcome, creates equipment/spells/clues, awards AP, changes inventory or supplies, moves clocks, advances time, controls NPC/faction state, or takes a player turn. Active combat, spellcasting, and travel remain under their dedicated subsystem rules rather than being replaced by generic checks.

The UI exposes the Director only after a player action is recorded. Its narration, scene focus, approaches and optional check suggestion are persisted through `recordDirectorNarration`, which validates the scene, latest player action and exact event sequence. Selecting an approach only fills the action input. Accepting a suggested check requires a separate player action and is resolved by the existing mixed-dice command. A stale result is rejected if the campaign changed before it is saved.

This first version is a custom, deterministic game-AI engine with authored narrative structures, not a newly trained large language model. It provides intent recognition, context evaluation, planning and outcome interpretation. Expanding its world simulation, NPC planning, and narrative language library remains future work; none of those capabilities should compromise the rules engine's authority.
 
## Stage 37 world-content authority

`packages/content/src/world-content-library.mjs` owns versioned reusable setting-pack definitions and schema/reference validation. The initial Meridian Coast 1.0.0 pack contains 37 interconnected records across locations, NPCs, creatures, items, factions, encounters, quests, rumors, and world events. Campaigns in other settings do not inherit Meridian Coast records implicitly; campaign-owned records use the same schemas in the campaign's setting namespace.

`packages/core/src/world-content-engine.mjs` connects definitions to campaign state. NPCs and creatures join the existing NPC roster and are present only where their authored location or habitat permits. Factions enter the Stage 32 faction ledger. Items enter inventory only through a location-bound claim. Encounters remain prepared until explicitly started. Quest objectives require a matching location, evidence tags, and an existing unused campaign event. Rumor discovery remains unverified. World events require explicit source-backed transitions.

The Director receives only campaign-visible content: the current location, active/offered quest objectives, present instantiated NPCs and creatures, prepared encounters at the current location, available items at the current location, discovered rumors, recorded factions, and triggered world events. Its content hints are checked against those IDs both in the Director contract and the campaign reducer. It cannot instantiate records, claim items, complete objectives, reveal undiscovered rumors, or trigger world events.

The content modules are included in the PWA offline precache. Campaign instances and progress persist in the same local IndexedDB campaign record as other mechanics. This is a structured content database and event boundary, not an autonomous living-world simulator.

## Explicit v0.1 limitations

This is a runnable application foundation and end-to-end vertical slice, not the final complete RPG. The following remain future integrations: full executable spell catalogue and Strain procedures, full tactical combat/harm/injury resolver, polished visual content-pack editor and pack import/export/sharing, autonomous AI-driven faction/world scheduling and NPC routines, deeper local Director planning and narrative simulation, cloud sync, co-op transport, and production security/release review. Their governing design documents are retained under `docs/rules/`.
