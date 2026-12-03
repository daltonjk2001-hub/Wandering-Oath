# Stage 37 — Procedural World and Story Generation

## Purpose and status

Stage 37 replaces the pack-oriented proposal with player-concept-driven, seeded native generation. This implementation branch was rebuilt directly from the current `main` base (commit `739fa2b686e0ee6bbd96814626d31c9da3605d9f`) so the latest project-planning documentation is retained. The earlier pack-based PR #13 remains superseded and must not be merged.

**Status: COMPLETE — merged to `main` on 2026-12-03.** PR [#15](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/15) was merged after its corrected pull-request workflow passed. Actual squash merge commit: `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`.

## Delivered

- Added `packages/core/src/campaign-specification.mjs`. It preserves the freeform concept, detects multiple supported genre profiles, builds a hybrid/single Campaign Specification, interprets tone/difficulty/scale/technology/magic/themes/content boundaries/starting region, detects blocking contradictions, and requires an explicit review approval for campaign creation.
- Reworked campaign creation into a two-step flow. The player sees a non-spoiler overview and seed-generated opening identity/region before confirmation. No campaign is persisted until the player confirms a valid specification. The exact preview seed is reused when the approved campaign is saved.
- Updated `packages/core/src/procedural-world.mjs` to merge vocabulary profiles for hybrid worlds, use a selected starting region, and generate a connected six-location foundation, three faction dossiers, five NPC dossiers, three initial side quests, three structured hidden rumor leads, a central crisis, three-act story, ending paths and a generated opening.
- Added `packages/core/src/world-validation.mjs`. Initial validation checks schema/generator versions, seed, unique stable IDs, location and region references, reciprocal/reachable geographic links, initial visibility, faction membership/relationship references, NPC knowledge provenance, main-story and quest references, evidence/reward bounds, rumor source/provenance/visibility, and opening-scene references.
- Added a generation manifest with template/version references, seed, context references, a raw-concept hash, settings, initial record IDs, per-record provenance and the initial validation report. The manifest is validated against the generated world before campaign creation and is persisted with campaign state. It does not duplicate the raw concept or hidden dossier payloads.
- Added persistent rumor-lead records and a player discovery type. Initial hidden leads are revealed before additional leads are generated. The Director receives only revealed leads; undisclosed sources remain anonymized.
- Added per-discovery validation before reducer mutation. Discovery events append record provenance and validation results to the campaign generation manifest.
- Extended entity provenance/schema for locations, factions, NPCs, quests, items, caches, encounters and story acts. Newly generated locations extend reciprocal map connections and exits; future side quests create or reference a real NPC giver.
- Updated the Director context to include reviewed campaign settings and discovered rumor clues while excluding hidden map sites, hidden rumor details and the unrevealed main-story antagonist premise.
- Updated the service-worker cache for the new Campaign Specification and world-validation modules.
- Preserved the existing authoritative boundaries: NPC consent/agency, inventory claiming, combat resolution, recorded-evidence quest/story advancement, AP awards, and campaign persistence continue to flow through existing specialist engines and reducers.

## Verification coverage added

- Hybrid concept parsing and merged vocabulary generation.
- Preserved raw concept and concept fingerprint integrity.
- Technology/magic contradictions and rejection of forged specifications.
- Selected starting-region persistence.
- Initial world schema, connected map and manifest validation.
- Negative validation tests for broken graph edges, missing references, incorrect manifest seed/IDs/hash.
- Initial hidden rumor leads, player reveal state, rumor manifest persistence and Director visibility filtering.
- New side-quest giver handling when no known NPC is available.
- Browser flow for concept review, hybrid interpretation, non-spoiler preview, explicit confirmation, initial manifest persistence, rumor discovery and offline reload.

**Final merged-head verification (PR #15 head `2b6d1c3e18a416e28f4b3f88075105889c905adc`):**

- Pull-request workflow [#595](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47199511928): **success** on the exact PR head; all workflow steps completed, including integrated tests/build and Chromium browser verification.
- Integrated Node suite: **293/293 passed**, 0 failed.
- Independent Stage 21 executable regression: **64/64 passed**.
- Production build: passed.
- Chromium browser smoke: **101/101 passed**, including hybrid Campaign Specification review/confirmation, generated manifest validation, structured rumor discovery and hidden-rumor filtering, and offline reload; 0 uncaught browser runtime errors.
- PR #15 merged into `main` on 2026-12-03 using squash merge. **Actual merge commit:** `6cb78f9d0dd980cf691e23d4a4c03a69dd47d9a8`.


## Implementation boundary

The generator is a deterministic local grammar/composition engine, not a trained language model. It does not depend on content packs or external AI services. Main-story and side-quest completion remain explicit player-confirmed reducer commands backed by distinct recorded campaign evidence; they are not autonomously inferred from freeform text. Fully adaptive long-form narration, deeper branching consequences, autonomous NPC schedules/actions, autonomous world turns and co-op remain future work.
