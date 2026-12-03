# Character Capability Execution v0.1

**Status:** Stage 36 implementation baseline  
**Scope:** Attribute Features, Skill Techniques, Specializations, and purchased Abilities as one character capability profile.

## Purpose

The character sheet records more than ranks. Stage 36 gives the rules engine and the native offline AI Director a typed, validated view of the character's current capability layers. It does not replace the mixed-dice rules, the existing Skill list, the five canonical Early builds, the purchased-ability engine, or the AP ledger.

The executable registry is built from the current 19-Skill working catalogue. The final Skill list and individual technique wording remain subject to the existing rules review; the code does not invent effects for unregistered custom labels.

## Capability layers

### Attribute Features

Recorded Attribute Features are exposed with their Attribute and unlock Rank. The current seven named milestone features are recognized by name. Unknown or custom labels remain visible as recorded data, but the Director is explicitly told not to infer a mechanical effect from a label alone. This preserves custom-character records without fabricating rules.

### Skill Techniques

The registry contains 76 structured techniques: two Expert choices for each of the 19 current Skills at Rank 4, and two Master choices at Rank 6. Every entry has a stable identifier, parent Skill, tier, required Rank, and the complete published trigger/effect/limit text.

- A Rank 4 advancement must choose a registered Expert technique for that exact Skill.
- A Rank 6 advancement must choose a registered Master technique for that exact Skill.
- A character retains the Expert choice when a Master choice is added.
- A technique can be declared on a check only when the character owns it and has the required Skill Rank.
- Use limits stated as once per scene or once per session use the campaign's persistent scene or chapter identifier.
- The engine records whether the text's check trigger was met and passes the authored rule text to Director adjudication. A technique does not add dice, successes, Surge Points, extra actions, or automatic success.

The generic check request may carry the skillTechniqueId field. The result record includes the selected technique, its original rule text, its trigger status, and an adjudication-required flag. This is the explicit boundary between deterministic eligibility/usage tracking and contextual resolution of the technique's bounded fictional effect.

### Specializations

The current executable catalogue contains ten packages, matching the five canonical starting sheets:

| Specialization | Parent Skill | Distinct technique |
|---|---|---|
| Swordplay | Melee Weapons | Guarded Cut |
| Shield Defense | Defense | Set the Shield |
| Infiltration | Stealth | Route Entry |
| Beast Tracking | Tracking | Quarry Signs |
| Runic Scholarship | Arcane Lore | Glyph Concordance |
| Elemental Shaping | Spellcasting | Elemental Vector |
| Bargaining | Persuasion | Terms Ledger |
| Empathic Reading | Insight | Emotional Baseline |
| Trauma Care | Medicine | Triage Protocol |
| Herbal Medicine | Medicine | Herbal Compendium |

A new Specialization costs 4 AP, requires at least Rank 1 in its parent Skill, and cannot be purchased twice. Existing free/paid starting Specializations are carried forward exactly as the Stage 13 setup ledger recorded them.

When its scope genuinely applies, one Specialization upgrades one eligible Skill Die by one step (d4 → d6 → d8 → d10 → d12). It upgrades the highest eligible Skill Die, never exceeds d12, and never adds a die. Only one Specialization may affect a check. If the approach matches more than one owned package, the player must choose which one applies. A selected Specialization is rejected if the parent Skill or scope does not match.

The separate Specialization technique/permission is included in the Director's capability record; it is not an additional die upgrade or an automatic outcome.

## Engine and Director integration

The canonical character capability profile is shared by the rules engine and Director context. It includes the registered Attribute Features, owned Skill Techniques, owned Specializations with scope and technique text, and purchased Ability identifiers.

The Director:
- receives only the active character's recorded capability profile;
- can offer hints only by referencing capability IDs present in that profile;
- may recommend a Specialization only when it belongs to the suggested Skill and matches the described approach;
- does not automatically activate a Skill Technique or decide that its fictional effect has succeeded;
- returns capability references that the campaign reducer validates again before the narration is saved.

The in-game panel displays relevant capability names, their bounded rule text, and the Director's reason for highlighting them. Player-facing action and advancement forms expose owned techniques and Specializations.

Specialization die upgrades are integrated into the relevant structured check paths: general action checks, combat attack/active-defense checks, injury treatment/recovery, social influence, travel checks, spellcasting, and ritual research/invocation. Each path validates the actual parent Skill and scope before resolving its roll. NPCs do not inherit a player character's Specializations.

## Fairness and compatibility

- No Attribute/Skill advancement price, die ladder, AP reward, Tier cost, or canonical starting allocation is changed.
- Skill Techniques are part of the existing Rank 4/6 Skill advancement cost; they do not have an extra purchase cost.
- Specializations retain the established 4-AP cost and their one-die-step limit.
- No extra attacks, reactions, movement, party members, free materials, automatic NPC agreement, hidden-information access, or guaranteed outcomes are created.
- Existing saved campaign objects remain readable; new campaign state stores a separate capabilityState usage ledger.
- A custom Specialization or technique name that is not in the executable catalogue can remain visible on a custom sheet, but it cannot generate an inferred rules effect or be used as a registered activation.

## Scope boundary

Stage 36 makes the layers discoverable, ownership-gated, progression-validated, scope-checked, and available to the Director. It does not claim that all 76 technique descriptions have become bespoke deterministic state mutations: their unique fiction-facing permissions remain governed by the exact catalogue text and bounded Director adjudication. A later rules-design pass can replace an individual adjudication with a deterministic specialist handler when its outcome can be fully specified without bypassing the normal rules engine.
