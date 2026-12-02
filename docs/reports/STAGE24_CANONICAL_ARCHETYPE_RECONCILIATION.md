# Stage 24 — Canonical Archetype and Starter-Sheet Reconciliation

**Date:** December 2, 2026  
**Status:** Completed — five of five Early checkpoint templates match the Stage 13 canonical dataset  
**Baseline:** Stage 4 starting profiles + Stage 6 itemized AP ledger + Stage 13 `CANONICAL_CHARACTER_SHEETS.csv`

## Purpose

Replace the application's provisional starter presets with canonical character data. The previous app seeds mixed ranks from older snapshots, omitted several skills, and failed to initialize some Early checkpoint purchases and feature selections. The five presets now represent the **Stage 13 Early checkpoint**, not an unpriced reconstruction of a raw starting or advanced sheet.

## Source hierarchy

1. Stage 4 starting Attribute and Skill profiles define each build's identity.
2. Stage 6 `CHARACTER_CHECKPOINT_AP_LEDGER.csv` defines the itemized 12-AP Early route.
3. Stage 13 `CANONICAL_CHARACTER_SHEETS.csv` is the authoritative seven-Attribute/nineteen-Skill checkpoint record and supersedes conflicting older snapshots.

The Stage 13 reconciliation records 19 legacy rank-field differences, retaining ledger-priced increases and removing 12 unpriced legacy increases. The app now seeds from the Stage 13 Early checkpoint rather than carrying forward older advanced snapshots.

## Canonical Early package

Each archetype begins at **12 AP earned, 12 AP spent, and 0 unspent AP**. Its setup ledger is stored in the character record and validated at campaign creation.

- Primary Skill Rank 3 → 4: 6 AP, unlocking the Rank 4 Expert Technique.
- Tier I purchased Ability: 2 AP.
- One additional Specialization: 4 AP.
- One free starting Specialization: 0 AP.
- The chosen Foundation Attribute Feature and dormant Rank 4 Attribute Feature gates are recorded separately; Feature/Technique unlocks do not add another AP charge.

| Archetype | Background | Rank 4 Skill Technique | Tier I Ability | Chosen Foundation Feature | Specializations |
|---|---|---|---|---|---|
| Vanguard | Soldier | Melee Weapons — Exploit Opening | Combat Readiness | Might — Powerful Leverage | Swordplay (free), Shield Defense |
| Scout | Outlander | Stealth — Silent Crossing | Pack Protocol | Agility — Sure Footing | Infiltration (free), Beast Tracking |
| Scholar-Mage | Scholar | Spellcasting — Controlled Shaping | Spell Shaping | Intellect — Practical Recall | Runic Scholarship (free), Elemental Shaping |
| Envoy | Merchant | Persuasion — Measured Appeal | Etiquette | Presence — Commanding Bearing | Bargaining (free), Empathic Reading |
| Field Medic | Acolyte / Healer | Medicine — Stabilize | Improviser | Intellect — Practical Recall | Trauma Care (free), Herbal Medicine |

Every template carries exactly seven Attributes and nineteen Skills, including explicit zero-ranked Skills. The character record also carries its Stage 13 background, chosen Feature, dormant Feature prerequisites, Rank 4 Skill Technique, two Specializations, Tier I Ability ownership, and itemized AP ledger.

## Implementation

- Replaced the five partial/legacy entries in `packages/core/src/campaign-state.mjs` with Stage 13 Early checkpoint records.
- Added `background`, `characterSheetVersion`, `checkpoint`, `earnedAP`, `setupAPSpent`, and `setupAPLedger` to each seeded character.
- Initialized `specializations`, `skillTechniques`, `attributeFeatures`, and `dormantAttributeFeatures` from canonical data.
- Initialized the shared ability authority's owned-ability list from the same Tier I purchase ledger.
- Added the independent golden fixture `packages/core/fixtures/STAGE13_CANONICAL_EARLY_PROFILES.json` and a regression test comparing all five generated campaign seeds.
- No Attribute, Skill, Specialization, or Ability AP price changed. The AP schedule and Stage 21/22 command/persistence boundaries are unchanged.

## Verification

| Check | Result |
|---|---:|
| Canonical archetype seed comparisons | **5/5 passed** |
| Attribute fields | **35/35 exact** (7 × 5) |
| Skill fields | **95/95 exact** (19 × 5) |
| Setup AP ledgers | **5/5 sum to 12 AP** |
| Integrated Node suite | **110/110 passed** |
| Stage 20/21 ability regression | **64/64 passed** |
| Production static build | **Pass** |
| Existing Stage 23 Chrome browser suite | **24/24 passed** |

The five-profile checks are implementation-level seed comparisons against Stage 13 canonical data, not a human character-creation usability study. Canonical ownership/selection is now recorded accurately, but not every Attribute Feature, Skill Technique, Specialization Technique, or purchased Ability effect is fully executable in the app yet.

## Boundaries retained

- The five templates are canonical **Early checkpoint** sheets. They are not preloaded Middle or Advanced progression snapshots.
- The local Director remains a bounded deterministic fallback, not a connected LLM.
- Full spell resolution, tactical damage/injury, crafting projects, faction simulation, cloud sync, and co-op remain later stages.
