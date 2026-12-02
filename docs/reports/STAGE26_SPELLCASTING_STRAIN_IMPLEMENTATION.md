# Stage 26 — Spellcasting and Strain Integration

**Date:** December 2, 2026  
**Status:** Implementation snapshot prepared; final automated verification pending  
**Scope:** Solo player character and independently acting NPCs, using the existing mixed-dice, command, combat, and persistence systems

## Purpose

Integrate bounded spellcasting and Strain into the authoritative campaign state without creating a separate resolution system or changing the mixed-dice rules, Surge rules, AP economy, or the Stage 25 PC-versus-NPC combat boundary.

## Implemented rules and commands

- A validated campaign spell library with Grades I–V, required successes, Strain costs, action time, target rules, ranges, components, duration, concentration, counterability, and defined effect limits.
- A PC/NPC spellbook. Spells must be explicitly learned; Skill rank alone does not grant new spells.
- Spellcasting uses the existing Attribute Core Die plus one Spellcasting Skill pool. The resolver checks whether the target can be reached before consuming RNG, Strain, or action slots.
- Resolve defines Strain Capacity (3 + Resolve Rank) and the Overextended threshold (Resolve Rank + 1). Overextended casters downgrade one eligible Spellcasting Skill Die; if there is no Skill Die to downgrade, casting is blocked. At Capacity the caster is Overloaded and cannot begin another spell.
- Strain is paid when a cast materially begins, including attempts that fail or are interrupted. A quiet uninterrupted hour reduces one Strain; a safe long rest of about eight hours clears it. Recovery is unavailable during combat or while a magical action is pending.
- Magical attacks and wards integrate with the Stage 25 PC-versus-NPC encounter participants, Guard, Reactions, injuries, combat log, and saved campaign state. Magical damage does not use physical armor protection.
- Counter-magic requires a known Reaction spell, its listed components, sufficient Strain Capacity, a present opposing combatant, range, and an available Reaction. It cannot undo completed events.
- Concentration and pending-cast interruption use Resolve targets of 1, 2, or 3 for minor, serious, or severe disruptions. Failure ends the pending/sustained effect without refunding Strain.
- A partial casting result is available only when the spell has an explicitly bounded partial-effect record. Declared spell Surge options require a rolled Surge Point. A spell may also list separate strong-success (+1–2 above target) and exceptional-success (+3 or more) enhancements; each is validated against its effect type and applied only when its recorded margin qualifies.
- Scene- and round-duration wards expire at their defined boundaries. Sustained magic is synchronized to the combat snapshot and ends on failed concentration or replacement.
- Single-caster rituals use the existing Ritual Continuity stage tracker: Research (Arcane Lore), Preparation (site/material declaration), Invocation (Spellcasting), and Resolution. Stage hours, Strain, interruption tags, checkpoint protection, lost-stage retries, and failure/abandonment are persisted.

## Player interface

The campaign screen includes spell learning, custom spell definition, casting, resolving or interrupting a pending cast, counter-magic, concentration checks, and Strain recovery. It also provides staged solo-ritual controls for beginning, completing, protecting, interrupting, retrying, and abandoning a ritual.

The PWA service worker precaches both magic engine modules so the new subsystem is available offline after installation.

## Validation scope

The current regression suite includes rule-schema validation, access and component gates, success/failure/partial spell outcomes, capacity and recovery boundaries, impossible-pool rejection, PC/NPC magical attacks, counter-magic in both directions, injury-modified magical Defense, timed effect expiry, persisted state across service reload, and complete/failing/interrupted solo ritual paths.

The latest verification run against this branch is being initiated now; final counts for integrated Node tests, Stage 21 ability regressions, production build, and real-Chrome browser assertions will be filled from its result. No manual human playtest is claimed by automated test results.

## Explicit boundaries

This is a bounded first spellcasting implementation, not the complete magic chapter:

- Combat remains PC versus NPC. NPC-versus-NPC, full group combat, and advanced combat maneuvers remain future work.
- Area/multi-target spells, permanent or bound enchantments, and a complete setting-specific spell catalogue are not implemented.
- Ritual material costs are declared and recorded at preparation; they are not yet debited from a general inventory or currency ledger.
- Healing in this slice adds defined Recovery Points to eligible injuries; it does not stabilize Life-Threatening harm or erase severe injuries.
- Utility effects are instantaneous and explicitly described; ongoing utility effects require dedicated effect handlers.
- The local deterministic Director remains the current fallback; this stage does not add an external AI provider.
- Magic AP acquisition costs and the campaign magic-visibility/availability/regulation/danger profile remain provisional design decisions, consistent with the existing magic foundation.

The Stage 25 baseline remains the first PC-versus-NPC combat slice. No claim is made that NPC-versus-NPC or full group combat has been implemented.
