# Stage 37 — Procedural World and Story Generation

## Purpose and status

This replaces the pack-oriented Stage 37 proposal. The implementation branch is based on the current `main` branch; the earlier pack-based PR #13 is not part of this work and should not be merged.

## Delivered

- Added `packages/core/src/procedural-world.mjs`, an offline, deterministic generator seeded from the campaign seed and player-provided world concept.
- New campaigns receive a generated world identity and region, six locations, three factions, five NPC dossiers, a central crisis, a three-act main storyline, three hidden side-quest leads, and a generated opening scene.
- World concept profiles currently cover fantasy, science fiction, post-apocalyptic, modern, and mystery prompts.
- Three generated faction dossiers are saved with the world but remain undiscovered at campaign start. A player faction-discovery action instantiates them in the existing social system at neutral standing, with generated identities, goals, methods, constraints, and vulnerabilities. Further factions can be generated once the initial three are encountered.
- The initial campaign scene and chapter title are derived from the generated world and first story act; the fixed Lantern Quay opening is removed from new campaign creation.
- During active play, a saved command reveals the campaign's hidden initial map sites and side-quest leads first, then generates further locations and side quests after those leads are exhausted. It can also generate NPC, treasure-cache, and encounter discoveries using a persistent sequence.
- Generated NPCs become campaign NPCs only when discovered. They receive a social relationship record, begin neutral, and are not automatically willing, combat-capable, or added to the player party.
- Players can explicitly accept generated side quests and complete their objectives in order using distinct recorded campaign events as evidence. Completing the quest awards the generated AP reward through the existing AP ledger.
- Players can explicitly complete each main-story act using distinct recorded campaign evidence. The third act requires one of the generated ending paths. Each act awards 1 AP, and the final ending is persisted.
- Generated treasure caches transfer into inventory only when the player claims them at the recorded location. The existing resource/inventory system remains authoritative and duplicate collection is rejected.
- Generated encounters create a dormant opposing combatant and remain prepared until the player starts them at the recorded location. The normal combat engine runs the encounter; ending it marks the generated record resolved.
- Scene transitions and completed travel synchronize the active location when it matches a generated location.
- The native Director receives current generated-world atmosphere, discovered locations and factions, active side quests, recent discoveries, and the current main-story objective. Undiscovered faction and location information is kept out of the Director's player-visible context. The player-facing panel does not reveal hidden map locations or unaccepted side-quest details.
- Added browser controls for world discovery, exploring generated locations, quest acceptance/objective completion, treasure collection, and main-story act/ending confirmation.
- The service worker precaches the new generator for offline use.

## Verification coverage

The new procedural-world test suite covers seeded reproducibility, variation between seeds, setting-style selection, generation of the five discovery types, generated faction integration, NPC roster and relationship creation, one-PC party invariant, prepared-encounter boundaries, location-gated treasure collection, duplicate-claim rejection, side-quest completion, main-story act progression, and campaign-specific endings.

The Director tests check generated-world context filtering and use of current location atmosphere/story objective. Browser smoke coverage checks the generated world save, three-act story, scene/location link, discovery UI, and persisted location generation.

## Implementation boundary

The generator is a deterministic local grammar/composition engine, not a trained language model. It does not depend on content packs or external AI services. Main-story and side-quest completion are explicit player-confirmed reducer commands backed by recorded campaign evidence; they are not yet autonomously inferred from freeform text. Fully adaptive long-form narration, deep branching consequences, NPC schedules, autonomous world turns, and co-op remain future work.
