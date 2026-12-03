# Procedural World and Story Generation — v0.1

## Purpose

A new campaign must not depend on a predefined adventure or content pack. The native offline generator creates a campaign-specific foundation from the player's original world concept, a reviewed Campaign Specification, and a saved campaign seed. The rules/reducer remain authoritative for all mechanical outcomes.

## Campaign Specification and player review

- The player may enter a freeform premise of up to 800 characters. The original concept is preserved in campaign state and fingerprinted in the manifest; the manifest stores its hash rather than copying the raw prompt.
- The parser detects one or more supported genre vocabularies: fantasy, science fiction, post-apocalyptic, modern, and mystery/horror. Multiple profiles form a hybrid vocabulary; the generator combines their structured vocabularies rather than selecting a single winning genre.
- The player reviews tone, difficulty, scale, technology level, magic level, themes, content boundaries, and an optional starting-region preference. Auto-inferred defaults are disclosed in the review.
- Known blocking conflicts are reported with alternatives. Examples include mandatory spellcasting paired with no magic, required advanced technology paired with no technology, and a combat-only premise paired with a nonviolent content boundary.
- A non-spoiler overview previews the interpretation and generated opening identity/region before anything is saved. Hidden NPC/faction dossiers, private knowledge, secret rumor content, and unaccepted quest details are not shown.
- The player may revise the inputs or explicitly confirm. Campaign creation requires an approved Campaign Specification; the campaign record and its generation manifest are created together only after validation succeeds.

## Seeded generation contract

- Repeating the same campaign seed and Campaign Specification reproduces the same initial world and opening.
- The initial foundation contains a world identity/region, six connected locations, three hidden faction dossiers, five hidden NPC dossiers, three hidden side-quest leads, three hidden rumor leads, a central crisis, a three-act main story, multiple ending paths, and a campaign-specific opening scene.
- Genre profiles are composed from their supported vocabularies. The optional starting-region selection is preserved and used as the generated region.
- The initial location is the only initially discovered location. Other initial sites may be marked hidden or rumored, but their identities and contents remain hidden from player-facing Director context.
- Factions carry stable IDs, goals, methods, reach, leadership/member slots, assets, constraints, vulnerabilities, relations, standing and provenance. They enter the existing social/faction ledger only when discovered.
- NPC dossiers carry stable IDs, motives, limits, capabilities, routine/schedule description, resources, knowledge, source provenance and visibility. NPCs are not automatically willing, combat-capable, or added to the PC party. Discovered NPCs receive a relationship record.
- Main-story acts reference existing locations and an antagonist faction. Act I alone begins active; later acts are locked until player-confirmed, evidence-backed advancement. The final act requires one selected ending path. Each completed act awards 1 AP through the existing character AP ledger.
- Side quests reference a real NPC giver and location, include prerequisites, distinct-event evidence conditions, ordered objectives, a bounded 1–3 AP reward intent, visibility and provenance. Completion requires player confirmation and distinct recorded campaign events.
- Rumor leads are first-class campaign records with stable ID, clue/title, source type/ID, source provenance, location reference, reliability, visibility, status and generator provenance. Three are hidden at creation. A discovery command reveals an existing lead before making additional leads; hidden sources remain unidentified in player-facing output until the source is known.
- Generated locations extend the graph with reciprocal connection/exit references and environment/hazard records. Player scene transitions and completed travel update the current generated location when applicable.
- Generated treasure is kept in a location-bound cache until explicitly collected through the existing inventory reducer; duplicate claims are rejected.
- Generated encounters include bounded intent/capability/threat metadata and a prepared-state boundary. They create a dormant opponent; the player must start the encounter at its recorded location, after which the normal combat engine remains authoritative.

## Data contract, provenance and validation

- Every generated entity has a stable, campaign-seeded ID and provenance metadata containing source type, generator version, seed, template ID and record index.
- Initial validation checks the world schema and generator version; seed and Campaign Specification; uniqueness of stable IDs; location/region references; reciprocal and fully reachable geographic graph; initial discovery visibility; faction member/related-faction references; NPC location, motive/limit/schedule and knowledge provenance; main-story act/antagonist/location references; quest giver/location/prerequisite/evidence/reward bounds; rumor source/location/provenance/visibility; and opening-scene references.
- Each discovery is validated before reducer mutation. Validation covers discovery identity/type and the record-specific references and bounds for locations, NPCs, factions, rumors, quests, treasure and encounters.
- The generation manifest records template ID, Campaign Specification version, world schema version, generator version, seed, context references, raw-concept hash, settings, initial record IDs, per-record content provenance and the initial validation report. It does not copy raw concept text or hidden dossiers.
- The manifest is independently checked against the generated world, settings, versions, seed and record IDs before campaign creation. Discovery records append provenance and validation results to the saved manifest.
- Campaign state, specification, manifest, world records, domain events and journal use the existing campaign creation and persistence path. No partial campaign is saved when initial generation or validation fails.

## Native generation method

The generator is a deterministic, seed-driven procedural grammar and bounded content-composition engine. It is an offline native system: it does not call a hosted AI provider, require an API key, load a fixed adventure pack, or make network requests. It is not a locally trained large language model and must not be described as one.

## Director context and player visibility

The Director receives the reviewed campaign settings, current discovered location and atmosphere, current main-story objective, active side quests, discovered rumor leads, recent discoveries, relationship context and discovered faction context. Undiscovered locations, factions, rumors, unaccepted side quests, private NPC dossier details and the hidden main-story antagonist premise are excluded from its player-visible context.

The player-facing world panel shows discovered locations, discovered/active quests, discovered factions, revealed rumor clues and recent discoveries. Hidden rumor sources remain anonymized until supported by discovery state.

## Current boundaries

Stage 37 provides a reproducible campaign-specific world foundation and explicit player-confirmed progression. It does not provide a trained local language model, unrestricted natural-language world authoring, autonomous long-form chapter writing, full branching story graphs, autonomous NPC schedules/actions, automatic faction turns, continuous world-time simulation or co-op. Those are later-stage integration goals. The generator remains bounded and deterministic so offline saves are reproducible and the rules engine remains authoritative.


## Applied Campaign Specification settings

The reviewed Campaign Specification feeds a versioned `generationProfile`; it is not stored only as metadata:

| Setting | Generation effect |
|---|---|
| Tone | Shapes location atmosphere and opening-scene prose. |
| Difficulty | Sets generated encounter threat budget and opening pressure. |
| Scale | Sets the reach assigned to generated factions. |
| Technology level | Shapes generated region/location/environment descriptions. |
| Magic level | Shapes generated region/location/environment descriptions. |
| Themes | Appears in central-story framing and quest material. |
| Content boundaries | Sanitize initial and later generated player-facing prose; recognized nonviolent boundaries block combat-encounter generation. |

The generated profile is checked against the approved specification. Boundary processing is deterministic and phrase/term-based; it enforces supported boundary patterns but is not a universal semantic interpretation system.

Generator version: `native-procedural-v1.2.0`. Discovery remains backward-compatible with saved `native-procedural-v1.1.0` worlds, which can continue to generate discoveries without being silently regenerated.
