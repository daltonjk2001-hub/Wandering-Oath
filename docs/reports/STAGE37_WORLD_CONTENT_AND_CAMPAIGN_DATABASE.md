# Stage 37 — World Content and Campaign Database

**Status:** Complete — implementation, integrated verification, production build, and browser validation passed. Ready for review in [PR #13](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/13).  
**Base:** Stage 36 was merged to `main` in [PR #12](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/12), merge commit `40acec01c273dfbbab76abc73ab123173b80b33f`. Stage 37 implementation commit: `56c9ce71d64b1eeadc8920ad314e375491ad02fc`.

## Objective

Build a reusable content library for locations, NPCs, creatures, factions, items, encounters, quests, rumors, and world events, and make the native offline Director aware only of records that have entered the current campaign.

## Content library

The Meridian Coast 1.0.0 pack contains 37 interconnected records:

| Category | Records |
|---|---:|
| Locations | 4 |
| NPCs | 5 |
| Creatures | 3 |
| Items | 6 |
| Factions | 3 |
| Encounters | 4 |
| Quests | 4 |
| Rumors | 4 |
| World events | 4 |
| **Total** | **37** |

The setting connects Lantern Quay, Tidewatch Station, Reedglass Crossing, and the Silt Archive with authored people, creatures, equipment, factions, encounters, objectives, rumors, and event definitions.

## Implemented systems

- Versioned content packs, stable IDs, nine category-specific schemas, pack validation, and cross-reference checks.
- Campaign content state with pack/version, setting namespace, current location, instances, custom records, ordered quest progress, rumor discoveries, world-event state, and revision tracking.
- Setting isolation: a matching Meridian Coast campaign receives its pack; other settings start empty and can author records in their own namespace.
- NPC/creature instantiation into the existing NPC roster, with authored location/habitat presence.
- Faction instantiation into the Stage 32 ledger with Neutral Standing; member links resolve when either faction or NPC is instantiated first.
- Location-bound world item availability and transfer via the existing inventory ledger, with duplicate-claim prevention.
- Prepared encounter templates without automatic initiative/combat.
- Evidence-backed quest objective progression with ordered gates, required evidence tags, location requirements, and source-event deduplication.
- Event-backed rumor discovery which remains unverified.
- Explicit queued/triggered/resolved world-event transitions with trigger validation and no automatic time/clock/faction/scene changes.
- Current-location synchronization from scenes and successful travel-arrival Watches, retaining unmatched destination names without inventing a matching location.
- Director context for current location, active objectives, present entities, prepared encounters, available items, discovered rumors, recorded factions, and triggered world events. Output hints are limited to four and independently validated by the Director contract and campaign reducer.
- Browser category browser, Add/Claim/Quest/Rumor/World Event/custom record controls, and saved Director content hints.
- Offline service-worker precache for the new library and campaign engine, plus production build packaging.
- Unit, campaign integration, Director boundary, and browser smoke coverage.

## Authority boundaries

The content library is data, not a precomputed campaign. NPCs/creatures are not present until instantiated and at their recorded location/habitat; items do not enter inventory until claimed; prepared encounters do not start; rumors do not become facts; and world events do not trigger themselves. Quest progress and event transitions require prior campaign evidence. The Director can contextualize records but cannot issue content commands or mutate the world.

Existing NPC relationships, faction Standing, inventory, combat, travel, magic, crafting, campaign events, and one-PC solo structure remain authoritative. No party members, free equipment, automatic consent, or external AI provider are introduced.

## Verification

Verified against implementation commit `56c9ce71d64b1eeadc8920ad314e375491ad02fc` in both the push and pull-request workflows:

- **289/289** integrated Node tests passed; 0 failures.
- **64/64** independent Stage 21 executable regression cases passed.
- Production build completed successfully.
- **95/95** Chromium browser smoke assertions passed on Chrome 158.0.8127.107.
- **0** uncaught browser runtime errors.
- Browser checks include campaign pack selection, content-panel rendering, scene-location sync, NPC instantiation, world item availability and claiming, evidence-backed quest progress, unverified rumor discovery, source-backed world-event triggering, custom content authoring, offline precache, and saved-campaign reopen while offline.

Push workflow: [run 47146020695](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47146020695). Pull-request workflow: [run 47146387819](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47146387819). Both completed successfully.
