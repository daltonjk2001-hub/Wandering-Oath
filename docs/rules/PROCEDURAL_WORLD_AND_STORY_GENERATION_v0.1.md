# Procedural World and Story Generation — v0.1

## Purpose

A new campaign must not depend on a predefined adventure, world pack, or setting catalogue. The native offline Director creates a campaign-specific world from the player's world concept and the campaign seed.

## Generation contract

- A campaign seed deterministically generates the world identity, region, opening location, initial world facts, factions, NPC dossiers, central crisis, main story, and hidden side-quest leads.
- The player-provided world concept selects a vocabulary profile: fantasy, science fiction, post-apocalyptic, modern, or mystery.
- The main story contains three connected acts, an antagonist faction, a central question, and multiple ending paths. Only Act I is active at campaign creation.
- The initial map contains six linked locations. Only the starting location is initially discovered; the remaining sites are hidden or rumored.
- Three generated factions are created in the campaign's existing social/faction system. They begin at neutral standing and have generated goals, public identities, methods, constraints, and vulnerabilities.
- Five initial NPC dossiers are generated with names, motives, limits, private knowledge, and secrets. They are not automatically revealed to the player. When a player requests an NPC discovery, a dossier becomes an actual NPC and receives a relationship record. Discovering one of the pre-generated side-quest leads also reveals its matching giver when that NPC is not already known. NPC willingness and combat capability default to false.
- Three side-quest leads and the remaining starting map sites are generated but remain undiscovered. Discovery reveals these campaign-specific records first; once those initial leads are exhausted, the system can generate additional locations and side quests. Side quests can be explicitly accepted and completed objective by objective using unique recorded campaign events as evidence.
- Generated treasure remains in a campaign cache until explicitly collected at its current recorded location. Collection uses the existing inventory reducer and duplicate claims are rejected.
- Encounter discoveries create a prepared encounter and a dormant generated opponent in the NPC roster. They do not start initiative or apply damage. The player must explicitly start the prepared encounter at its recorded location; ending combat marks the generated encounter resolved.
- Main-story acts can advance only after player confirmation and evidence from an eligible, recorded campaign event. The final act requires a selected generated ending path. Each completed act awards 1 AP through the existing character ledger.
- Side-quest completion awards the AP value recorded in that quest's generated reward intent. Evidence cannot be reused within the same quest or main story.
- Discoveries and story progress are saved in campaign state and emitted through the normal event and journal pipeline.

## Native generation method

The generator is a deterministic, seed-driven procedural grammar and bounded content-composition engine. It combines authored structural vocabularies according to the player's world concept and saved campaign seed. Repeating the same inputs produces the same campaign foundation. Additional discoveries use the world seed and a monotonically increasing saved sequence.

This is an offline native system. It does not call a hosted AI provider, require an API key, load a fixed adventure pack, or make network requests. It is not a locally trained large language model and must not be described as one.

## Director context and player visibility

The Director receives the campaign premise, current discovered location, its atmosphere, current main-story objective, active side quests, and recent discoveries. Undiscovered locations and unaccepted side quests are excluded from visible-world context. NPC facts remain bounded by relationship knowledge and visibility records.

The player-facing world panel displays the generated world identity, current act, discovered places, accepted/discovered side quests, and recent discoveries. It does not display the main story's hidden antagonist premise or unrevealed NPC secrets.

## Current boundaries

This stage creates a procedural campaign foundation and working player-confirmed progression for side quests and the three main-story acts. It does not yet provide an unbounded natural-language model, autonomous long-form chapter writing, fully simulated NPC schedules, automatic faction turns, continuous world-time simulation, or co-op. The current generation grammar is intentionally bounded and deterministic so offline saves remain reproducible and the rules engine stays authoritative.

Future work should deepen the native Director's use of story dependencies, player decisions, NPC knowledge, faction clocks, and campaign history so that new scenes and developments feel more organic without contradicting established facts.
