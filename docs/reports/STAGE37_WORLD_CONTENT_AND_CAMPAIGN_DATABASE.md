# Stage 37 — World Content and Campaign Database

**Status:** Implemented on dependent branch stage-37-world-content-database; final CI validation pending.  
**Base:** Stage 36 PR #12 head c97f5c6e6114c353e17b137bc0b0a17cdc567b37. Stage 36 remains open and is not merged.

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

Pending the Stage 37 branch workflow: integrated Node suite, independent 64-case Stage 20/21 regression, production build, Chromium end-to-end browser workflow including the content authoring/instantiation/claim/discovery paths and offline reopen, and zero uncaught browser runtime errors. Results will be written here against the exact validated commit.
