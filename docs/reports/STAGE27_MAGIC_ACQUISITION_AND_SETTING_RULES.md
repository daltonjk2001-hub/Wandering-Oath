# Stage 27 — Magic Acquisition, Traditions, Availability, and Risk

## Status

**Complete and merged into `main`.** Stage 27 finalizes the acquisition economy, traditions, campaign availability, authorization, and magical risk rules. It does not expand the spell catalogue.

This stage establishes the campaign-facing magic economy and access rules while preserving Stage 26's mixed-dice casting, Strain, combat effects, interruptions, concentration, and staged ritual engine.

## Advancement economy

| Purchase | AP cost |
|---|---:|
| First magical tradition | 3 |
| Each additional tradition | 2 |
| Grade I spell | 1 |
| Grade II spell | 2 |
| Grade III spell | 4 |
| Grade IV spell | 7 |
| Grade V spell | 10 |

Spellcasting skill prerequisites by spell Grade are Rank I, II, III, V, and VI respectively. A tradition purchase requires Spellcasting Rank 1. These purchases use the existing AP pool; they do not change attribute, skill, specialization, ability, or milestone costs.

A spell cannot be purchased until its tradition is unlocked. Learning records a source type (mentor, manuscript, institution, artifact, revelation, lineage, self-study, or other), source quality (common, rare, or unique), and a short account of how the character acquired it. The source quality is checked against the active campaign profile. The purchase cost and acquisition record are persisted on the player character.

NPC spellbooks remain Director-assigned: NPCs do not spend player AP. NPCs can carry a setting authorization declaration for licensed or forbidden magic.

## Traditions

The published tradition catalogue is:

| Tradition | Permitted effect families |
|---|---|
| Unaligned | Damage, ward, healing, counter-magic, utility |
| Elemental | Damage, utility |
| Evocation | Damage |
| Warding | Ward, utility |
| Restoration | Healing, ward |
| Counter-magic | Counter-magic |
| Divination | Utility |
| Illusion | Utility |
| Transmutation | Utility, ward |
| Binding | Ward, utility |
| Creation | Damage, ward, utility |

Custom spell definitions default to Unaligned when no tradition is supplied. A definition is rejected if the named tradition is unknown or its permitted effect family does not include the spell's effect. This constrains the taxonomy without adding unimplemented spell effects.

## Campaign magic profiles

Every campaign stores one published profile. The default for new campaigns and migrated saves is Veiled and scarce.

| Profile | Visibility | Source availability | Regulation | Risk | Maximum Grade |
|---|---|---|---|---|---:|
| Veiled and scarce | Rumored | Rare or unique | Open | Volatile | III |
| Public and licensed | Public | Common or better | Licensed | Hazardous | IV |
| Open and abundant | Public | Common or better | Open | Quiet | V |
| Forbidden and perilous | Hidden | Unique | Forbidden | Catastrophic | V |
| Rare and restricted | Recognized | Rare or unique | Restricted | Hazardous | III |

Acquisition availability is enforced by source quality. The grade ceiling is enforced when learning and casting. Licensed settings require recorded authorization. Restricted settings require authorization for Grade II and higher magic. Forbidden settings require an explicit exceptional opportunity and an authority/circumstance record; source quality must also be unique. Existing Grade IV–V spell permission disclosures remain in force.

Profiles can be changed only between encounters and with no pending cast or ritual. A profile change is recorded in the campaign event log and journal.

## Risk model

A failed cast, an interrupted cast, a failed ritual stage, or a qualifying ritual interruption can create a persistent magical risk record. A successful bounded partial effect does not trigger a failure consequence.

- **Quiet:** no additional setting-level fallout.
- **Volatile:** an arcane trace remains detectable through the scene.
- **Hazardous:** a magical backlash complicates the situation and exposes the caster; the declared stakes determine the concrete consequence.
- **Catastrophic:** a campaign-level arcane incident requires an explicit consequential resolution.

Grade IV and V workings raise the effective risk one band, capped at Catastrophic.

Risk records are descriptive campaign consequences, not automatic damage, injuries, conditions, or additional Strain. They remain open until a player/Director records how the consequence was addressed. The risk ledger and resolution are persistent and journaled.

## Compatibility and boundaries

Stage 26 saves are migrated without charging AP retroactively. Existing known spells receive their tradition access and a legacy acquisition record. Existing spellbooks remain available under the migration profile; current campaign regulations still apply.

The Stage 26 Strain economy and all casting resolution math remain unchanged. Stage 27 does not add new spell effects, expand the spell catalogue, modify the AP ladder, implement an external AI Director, or claim human playtest completion. Full inventory deduction for ritual material costs remains outside this stage.

## Validation requirements

The final automated verification for the merged Stage 27 implementation passed:
 - **165/165** integrated Node tests passed.
- **64/64** Stage 21 ability regression fixtures passed.
- Production build passed.
- **35/35** real-Chrome browser assertions passed on Chrome 158.
- **0** uncaught browser runtime errors.

The browser workflow exercised campaign profile selection, AP awards, tradition purchases, spell learning, casting, ritual persistence and abandonment, save/reopen, and offline PWA recovery. GitHub Actions run: [46933157755](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46933157755).

No human playtest is inferred from automated tests.

## Next milestone

**Stage 28 — Expand the spell catalogue** using the finalized traditions, AP costs, Spellcasting prerequisites, source-quality requirements, grade ceilings, authorization gates, and setting risk rules. Stage 28 is the catalogue expansion stage; no new spell entries are added as part of Stage 27.
