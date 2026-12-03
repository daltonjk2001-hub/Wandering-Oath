# World Content Data Model v0.1

**Stage:** 37 — World Content and Campaign Database  
**Schema:** 1  
**Initial reusable setting pack:** The Meridian Coast 1.0.0

## Design boundary

A world content pack is a reusable library of setting definitions. A campaign database is the campaign's own record of which definitions have entered play, where the player currently is, which quests are active, which rumors have actually been discovered, and which world events have been explicitly triggered or resolved.

A library definition is not automatically a fact in the current scene. It does not spawn an NPC, add an item to inventory, start an encounter, reveal a rumor, complete a quest, or advance a world clock. Those are explicit campaign operations.

The library and campaign state are separate from the authoritative NPC, faction, inventory, encounter, journal, and event systems. The world-content engine connects them; it does not replace them.

## Nine content categories

| Category | Principal fields |
|---|---|
| Locations | Region, description, features, hazards, neighboring locations, linked people, creatures, factions, encounters, quests |
| NPCs | Role, motives, limits, sourced knowledge, likely locations, faction associations |
| Creatures | Type, behavior, threat band, habitat, seven Attributes, Skills, weapon, Guard, armor |
| Items | Category, description, Bulk, quality, properties, quantity, tool/material metadata, tags |
| Factions | Identity, goals, methods, reach, leaders, home locations, rivals, assets, constraints, vulnerabilities, reputation |
| Encounters | Location, participants, stakes, pressure, objectives, environment features, difficulty, combat possibility |
| Quests | Linked locations/people/factions/encounters, prerequisites, ordered objectives, required evidence tags, consequences |
| Rumors | Statement, source, source location, visibility, truth status, related IDs, verification evidence |
| World events | Trigger, description, possible consequences, linked locations/quests/factions, explicit campaign status |

Records have globally unique stable IDs within a pack. References use IDs rather than names so a record can be renamed without breaking its links.

The executable schema checks required fields, bounded text, supported enums, global ID uniqueness, creature Attribute/Skill ranges, quest objective IDs/order, nested objective location/NPC references, and cross-record references.

## Initial content pack

The Meridian Coast 1.0.0 pack contains 37 interconnected records:

- 4 locations
- 5 NPCs
- 3 creatures
- 6 items
- 3 factions
- 4 encounters
- 4 quests
- 4 rumors
- 4 world events

The setting connects Lantern Quay, Tidewatch Station, Reedglass Crossing, and the Silt Archive. Its first active quest is *The Bell Out of Sequence*.

A campaign receives the Meridian Coast pack only when its selected setting matches the pack's aliases. A campaign set elsewhere starts with no Meridian Coast content, locations, quests, or world entities. It can author campaign-owned records with the same schema and its own setting namespace. Additional reusable packs can be registered without changing the campaign instance shape.

## Campaign database

Each campaign stores a `worldContent` object:

| Field | Purpose |
|---|---|
| `schemaVersion` | Campaign content-state version |
| `packId`, `packVersion` | Selected reusable pack, or null for a custom/empty setting |
| `settingId` | Namespace for campaign-authored records |
| `enabledContentIds` | Definitions enabled for the campaign |
| `currentLocationId`, `currentLocationName` | Current library location or actual unmatched destination label |
| `instances` | Per-category campaign instances with source content ID and status |
| `customRecords` | Campaign-authored records validated by the same schemas |
| `questProgress` | Ordered objective states, used evidence-event IDs, and terminal status |
| `rumorDiscoveries` | Rumors actually learned, tied to a campaign event and unverified |
| `worldEventStates` | Dormant/queued/triggered/resolved status and source event IDs |
| `revision` | Incremented when the campaign content state changes |

Instances have campaign-scoped IDs and retain source content IDs. The campaign may evolve the status and relationships of an instance without modifying the reusable library record.

## Instantiation and authority

### Locations

Adding a location marks it discovered; it does not teleport the character. The current location synchronizes from a recorded scene location or a successful travel-arrival Watch. An unmatched destination is preserved as a label with no fabricated library ID. Content NPC and creature presence follows the current location or habitat.

### NPCs and creatures

Instantiation adds an entity to the existing NPC roster and records its source content ID. It does not add a PC, create a relationship, make an NPC willing, or grant an ally. Motives, limits, knowledge, and location/habitat requirements are preserved. Faction membership is linked when the NPC and faction are both instantiated, regardless of order.

### Factions

Instantiation creates a campaign faction in the Stage 32 faction ledger with Neutral starting Standing and its authored profile. Stage 32 Standing, relationships, turns, and clocks remain authoritative. No contribution, alliance, consent, or strategic action is inferred from the content record alone.

### Items

Instantiating an item makes it available at its recorded location. Claiming it transfers it through the existing inventory command. Bulk, quantity, category, quality, tool, and material rules remain authoritative. Items cannot be claimed from an unmatched location or claimed twice.

### Encounters

An encounter instance is prepared; initiative and combat do not start automatically. The encounter system still requires an explicit start command.

### Quests

Quest definitions contain ordered objectives. Completing an objective requires the correct active objective, an existing campaign event, all required evidence tags, arrival at a listed location when specified, and an evidence event not already used to advance that quest. The next ordered objective becomes active. Final objective completion marks the quest complete. Failure and abandonment also cite an existing event.

### Rumors

Discovery requires an existing campaign event. A discovered rumor is always added as **unverified**. Discovery does not prove the statement. Undiscovered rumors remain in the library and are excluded from the Director's campaign context.

### World events

A world event is queued when instantiated. Trigger and resolution are explicit transitions backed by an existing event; event-based triggers must match their declared event type, and clock triggers require a completed linked clock. A world-event transition records consequences that may follow, but does not automatically advance time, clocks, faction Standing, or scenes.

## AI Director boundary

The native offline Director receives a compact campaign-visible projection:
- Current location and its recorded features/hazards.
- Active/offered quests and the current objective.
- Instantiated NPCs/creatures present at the current location.
- Prepared encounters at the current location.
- Available items at the current location.
- Rumors actually discovered, marked unverified.
- Factions already present in campaign state.
- World events explicitly triggered.

The Director may return up to four content hints. The Director output contract and campaign reducer independently validate every hint against IDs visible in this campaign. It cannot reveal arbitrary records from the full pack, treat rumor as fact, instantiate entities, claim items, start encounters, complete quests, or trigger world events.

Director references are contextual only. The player chooses actions, and every state change passes through the campaign reducer and persistence service.

## Offline and future scope

The library and engine are included in the PWA offline precache, and instances/progress are saved with the existing local IndexedDB campaign record.

Stage 37 provides a category browser, explicit instantiation/claim/progress/discovery/trigger controls, and a schema-validated JSON authoring form. A polished visual pack editor, pack import/export/sharing, more reusable setting packs, autonomous NPC schedules, automatic world-event scheduling, and a continuously simulated living world remain future work.
