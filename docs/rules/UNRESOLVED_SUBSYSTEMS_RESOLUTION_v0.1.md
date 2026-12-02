# Unresolved Subsystems Resolution v0.1

**Project:** Original AI Dungeon Master RPG  
**Stage:** 5 — Foundational subsystem completion  
**Status:** Six coherent working baselines drafted; awaiting review and eventual playtest.  
**Advancement economy:** Still provisional. No AP costs have been changed or finalized.

## 1. Purpose

Stage 4's five character builds and 30 encounters demonstrated that Attribute Features, Skill Techniques, Specialization Techniques and purchased Abilities can complement one another. However, several of those examples depended on subsystems that had not yet been defined. This stage supplies those missing foundations before testing progression checkpoints again.

The six dependencies addressed are:

1. Combat timing and action economy.
2. Spellcasting, strain, concentration, rituals and counter-magic.
3. NPC relationships, faction standing, leverage and faction goals.
4. Inventory, encumbrance, expedition supplies and travel.
5. Crafting, repair, project progress and item quality.
6. Injury severity, emergency treatment, deterioration and recovery.

These are working proposals, not silently locked rules. They preserve all explicitly chosen project foundations and make undecided mechanical details visible. A seventh supporting definition now clarifies scene, session and campaign-time refreshes so abilities cannot reset through app reloads or artificial scene splitting.

## 2. Cross-system foundations preserved

- Seven Attributes: Might, Agility, Endurance, Intellect, Awareness, Presence and Resolve.
- Current 19-Skill working catalogue: Melee Weapons, Defense, Survival, Tracking, Investigation, Spellcasting, Arcane Lore, Persuasion, Insight, Deception, Athletics, History, Medicine, Ranged Weapons, Stealth, Navigation, Animal Handling, Crafting and Sleight of Hand.
- Attribute Ranks 1–5 map to d4, d6, d8, d10 and d12.
- Skill Dice remain: Rank 0 none; 1 = 1d4; 2 = 1d6; 3 = 2d6; 4 = 2d8; 5 = 3d8; 6 = 3d10.
- Normal success and Surge face ranges remain unchanged. A Surge is 2 successes plus 1 Surge Point.
- Standard pool soft maximum remains 12 dice, with explicit exceptions only.
- One Attribute Core Die and one relevant Skill pool per check. Do not combine multiple Skills into one pool.
- Theater-of-the-Mind remains fully supported. Tactical maps are optional.
- Attribute Features, Skill Techniques, Specialization Techniques and purchased Abilities retain distinct roles. They do not grant duplicate versions of the same benefit.

## 3. The six resolved working baselines

### A. Combat and action economy

Structured combat now has a clear trigger, turn sequence, one Main Action, one Move, one Quick Interaction and one Reaction window. Initiative can use Awareness or Agility based on declared readiness. Shared range bands work in mapless and tactical play. Attacks resolve against passive Guard or one active Defense Reaction; impact, armor and injury severity are calculated separately. Surges activate only defined special effects and do not automatically create extra attacks or critical hits.

See `COMBAT_ACTION_ECONOMY_v0.1.md`.

### B. Magic

The framework distinguishes Spellcasting (execution), Arcane Lore (research and magical structure) and Resolve (focus/strain control). Every spell has a defined grade, target, effect, range, duration, components, Strain, concentration and counter-magic entry. Resolve determines Strain Capacity; overextension and overload are explicit. Rituals are staged projects. Counter-magic is a known permission, not a universal reaction. Grade IV–V spells are not ordinary combat actions by default.

See `MAGIC_SYSTEM_v0.1.md`.

### C. Social relationships and factions

Important NPCs track Attitude, Trust, motives, limits, obligations and knowledge. Factions track Standing from −3 to +3, concrete Leverage items, assets and goal clocks. Successful social checks secure plausible opportunities or concessions; they do not override agency. Faction clocks advance only when documented triggers occur. Contacts provide bounded access, not guaranteed loyalty or unlimited resources.

See `SOCIAL_FACTIONS_RELATIONSHIPS_v0.1.md`.

### D. Resources and travel

Resource detail is tiered: personal inventory, expedition supplies and settlement/faction stock. Load Capacity is expressed in abstract Bulk, not exact weight. Supply Units provide a manageable food/water abstraction; travel is divided into four-hour Watches. Ammunition, light, currency and consumables are tracked only at the level that matters. Known resource costs and risks must be disclosed before travel or expenditure.

See `RESOURCES_TRAVEL_ECONOMY_v0.1.md`.

### E. Crafting and projects

Crafting uses project records, recipe/material/tool prerequisites and Work Points. Projects range from Simple (1 Work Point) to Legendary (8). A four-hour Work Session produces 1 or 2 points on a successful check. Failure does not arbitrarily consume materials. Quality provides named item properties rather than generic bonus dice. Repairs, collaboration and magic/medicine interfaces are defined.

See `CRAFTING_PROJECTS_v0.1.md`.

### F. Injury, treatment and recovery

Combat Harm maps to Minor, Serious, Critical and Life-Threatening injuries. Injury tags describe specific functional effects. First aid stabilizes; it does not automatically heal. Medicine has explicit target numbers, while Life-Threatening injuries use a condition-triggered Deterioration Clock. Recovery Points govern downtime recovery. Healing magic must specify whether it stabilizes, removes a tag, reduces severity or grants recovery.

See `INJURY_TREATMENT_v0.1.md`.

### G. Time, scenes and refreshes

A Scene is a continuous situation with a shared immediate objective and pressure; a Session is a narrative chapter, not an app-open interval. Closing/reopening the app does not refresh a session-limited ability. A Campaign Interval is a meaningful in-world time block such as a travel day or substantial downtime; clocks advance only on their stated triggers. See `TIME_AND_REFRESH_RULES_v0.1.md`.

## 4. Integration test summary

Sixteen cross-subsystem tests have been written in `STAGE5_INTEGRATION_TESTS.csv`. They cover combat reactions, cover, armor, Surge stacking, Strain thresholds, concentration, counter-magic, social agency, faction clocks, travel provisioning, encumbrance, multi-session crafting, tool prerequisites, medical stabilization, injury deterioration and magical healing.

The test fixtures pass the stated rules-level expectations. Nine worked examples show the action-by-action traces for combat, cover, magic Strain, faction negotiation, harsh travel, crafting, field medicine, four-layer progression and mapless equivalence. This means the definitions are internally consistent in the designed cases. It does **not** mean that the rules have been implemented in the game engine, playtested with people or balanced across all builds.

## 5. Questions deliberately not finalized

The following remain open by design:

- Exact AP prices and how much AP a typical campaign awards.
- Final frequency of scene/session refreshes and the exact definition of a “scene” in non-combat play.
- Full equipment list, weapon traits, armor catalogue and spell catalogue.
- Setting-specific prices, trade, calendar, travel speeds and resource availability.
- Full crafting recipes and material catalogues.
- Full injury tag catalogue and any gritty/cinematic variants.
- Whether a third magic Skill (such as Channeling) is warranted. This draft deliberately avoids adding it.
- Human playtest observations and engine-level test results.

These should be resolved through early/middle/advanced character checkpoint tests and representative play, not guessed from the present paper model. Content catalogs and setting data are intentionally left expandable; they are not missing core resolution mechanics.

## 6. Recommended next stage

With the six dependencies now defined, return to the five Stage 4 characters and evaluate Early, Middle and Advanced checkpoints. Use the new rules to test whether each reward is available, triggers at a reasonable frequency, creates a distinct decision and earns its provisional AP cost. Include at least one no-map run and one optional tactical-map run for the same combat situation to confirm equivalent outcomes.

Do not finalize AP costs until those tests and at least one human playtest pass are complete.
