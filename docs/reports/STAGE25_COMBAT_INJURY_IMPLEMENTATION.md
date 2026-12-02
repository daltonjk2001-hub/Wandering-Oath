# Stage 25 — Combat and Injury Resolution

**Date:** December 2, 2026  
**Status:** Complete — executable core and UI implemented; integrated and real-browser validation passed  
**Scope:** Solo PC versus independently acting NPCs; campaign-persistent combat and injury state

## Purpose

Turn the existing combat action-economy and injury/treatment specifications into executable campaign commands and a usable play-screen interface without changing the mixed-dice rules or AP costs.

## Implemented combat loop

- Initiative is rolled once when a structured encounter begins. The PC chooses Aware (Awareness Core Die) or Prepared (Agility Core Die); NPCs store their own approach. Only the PC and present NPCs explicitly marked combat-capable enter the turn order.
- Each combatant receives one Main Action, one Move, one Quick Interaction, and one Reaction window. Slots refresh at that combatant's next turn. An incapacitated combatant receives no actions or Reaction.
- Range bands are Engaged, Close, Near, Far, and Distant. A Move changes one band. Melee attacks require Engaged; ranged attacks use Close, Near, or Far.
- Passive Guard can be used, or a defender may roll an active Defense with the Reaction. Active Defense replaces passive Guard rather than stacking with it.
- Attacks use the existing Attribute + one Skill mixed-dice pool. A hit needs at least one more success than the defense. Margin 3–4 grants +1 Impact; margin 5+ grants +2. Physical Armor Protection (0–2) is subtracted from Impact plus margin bonus. Harm cannot fall below zero.
- Surge faces retain the established dice meaning: 2 successes plus 1 SP. SP expires after the attack and never creates an automatic critical hit or extra action.
- Combat logs, turn slots, NPC status, injuries, and RNG checkpoints are committed through the existing command/persistence pipeline.

## Implemented injury lifecycle

| Harm | Injury | Implemented effect |
|---:|---|---|
| 1 | Minor | No general Skill penalty; 1 Recovery Point to heal |
| 2 | Serious | One relevant Skill die is downgraded; 3 Recovery Points |
| 3 | Critical | Affected actions are blocked unless a valid workaround exists; 6 Recovery Points |
| 4+ | Life-Threatening | Incapacitation; urgent stabilization; 8 Recovery Points |

Injury records capture body area, tags, affected Skills, cause, treatment status, recovery points, and (where a concrete worsening mechanism is declared) a deterioration clock. Medicine stabilization uses the specified target of 2/3/4 successes for Serious/Critical/Life-Threatening injuries and requires appropriate tools plus declared stakes. A failed attempt advances a clock only when an actual danger interval is declared. Definitive control closes the clock. Safe-rest recovery and the additional daily Medicine recovery are each limited by the persisted per-injury daily ledger.

NPCs can act as independent combatants and can treat an incapacitated PC when their own turn and Main Action permit it. NPCs remain NPCs; no party member or second PC is created.

## Command and UI integration

The play screen now includes initiative order, active-turn display, attack/defense controls, Move and Quick Interaction controls, defensive profile setup, active injury records, stabilization, deterioration intervals, and recovery controls. It also offers a PC initiative approach selection and NPC combat profile fields.

The command layer now prevents a number of invalid or exploitable transitions: players cannot submit a combat action on an NPC turn; a resolved failed check still spends the Main Action; a mathematically impossible check does not consume the Main Action or RNG; time and daily recovery cannot advance during combat; and a failed treatment against an NPC can terminally incapacitate that NPC without corrupting the NPC record.

## Verification

- **128/128 integrated Node tests passed.** The full suite includes 18 combat/injury scenarios covering turn order, PC/NPC separation, active/passive defense, action-slot spending, range, impact/armor, injury penalties, incapacitation, treatment, deterioration, recovery, impossible checks, and persisted state.
- **64/64 Stage 20/21 ability regression fixtures passed.**
- **Production static build passed.**
- **28/28 real-Chrome assertions passed** in GitHub Actions using Chrome 158.0.8127.107. This exercised campaign creation, mixed-dice checks, persistent RNG and world time, PC/NPC separation, encounter initiative, a combat action submitted through the UI, combat-log persistence, encounter closure, campaign reopen, hard reload, service-worker install/activation/control, and offline PWA reload. The browser reported **zero uncaught runtime errors**.

## Boundaries that remain open

This is the first executable PC-versus-NPC combat slice, not the entire combat chapter. NPC-versus-NPC resolution, full party/group combat, tactical-map movement, grappling/shoving/disarming/assisting/readying, Main-for-extra-Move trade, and the complete published weapon/maneuver catalogue are not implemented. Injury tags are stored, and the severity/affected-Skill effects above execute, but every possible tag-specific effect and complication is not yet automated. The local deterministic Director remains in place; spellcasting, magic damage, and spell/Strain interactions are a separate Stage 26 integration. The Life-Threatening clock records terminal/fatal risk; it does not silently decide a character's death.

The existing dice probabilities, die-face rules, pool structure, Surge rules, and AP cost ladder were not changed.

## Repository import verification — December 2, 2026

The Stage 25 archive was uploaded, checksum-verified, expanded into the repository, and committed to main. The GitHub importer ran npm run verify against the expanded Stage 25 source and reported **128/128 integrated Node tests passed, 64/64 ability regression cases passed, and the production build passed**. The subsequent repository verification run completed successfully with all **28/28 real-Chrome browser assertions passing** and zero uncaught runtime errors. GitHub Actions run: [46905630390](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46905630390).
