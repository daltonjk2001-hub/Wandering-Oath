# Magic System Foundation v0.1

**Status:** Core mechanical framework proposal. Spell catalogue, setting-specific traditions and magic AP costs remain provisional.

## 1. Design goals

Magic must use the same mixed dice pool and success outcome language as the rest of the game. It should support quick spells, careful rituals, sustained effects, counter-magic and different campaign magic levels without creating an unrelated resolution system.

## 2. Current magic skills

This proposal uses the existing working skills and does not add a new mandatory Skill:

- **Spellcasting:** Execute a known spell, control its form and deliver its effect.
- **Arcane Lore:** Research, identify, interpret, prepare and understand magical structures, traditions, components and rituals.
- **Resolve Attribute:** Sustain focus, withstand pressure and control dangerous magical strain.

Do not add a separate Channeling Skill until the catalogue has been reviewed. Resolve currently covers the control/resilience function; if a future setting needs a distinct Channeling Skill, it must have a separate scope and not simply duplicate Spellcasting.

## 3. Spell record

Every spell must define:

1. Name and tradition (if any).
2. Grade (I–V) and required successes.
3. Action time: Main Action, extended casting or ritual.
4. Range band and eligible targets.
5. Area/shape, if applicable.
6. Effect and limits, including what the spell cannot do.
7. Duration: instant, fixed scene duration, sustained, or bound/permanent.
8. Strain cost.
9. Required components, tools or conditions.
10. Concentration requirement.
11. Counter-magic interaction.
12. Explicit Surge options, if any.

If a spell lacks one of these fields, the DM must not improvise an unbounded effect. It should ask for a defined effect, constrain it to the written effect, or treat it as research/development rather than a ready spell.

## 4. Spell grades and difficulty

| Grade | Typical scope | Required successes | Base Strain |
|---|---|---:|---:|
| I — Minor | Small, short, direct effect | 1 | 1 |
| II — Standard | Reliable practical effect or limited target | 2 | 2 |
| III — Potent | Strong, complex or multi-target effect | 3 | 3 |
| IV — Greater | Major area, powerful transformation or long duration | 4 | Ritual/Ability gate by default |
| V — Legendary | Extraordinary, campaign-shaping or world-altering effect | 5–6 | Ritual/unique permission by default |

Unless a spell entry specifies a different cost, Strain equals its Grade (so Grade IV costs 4 and Grade V costs 5). Grades IV–V are not ordinary turn-by-turn combat spells by default. They require an explicit ability, ritual structure, special opportunity or setting rule. The GM cannot make them available merely because a character rolls well.

Spellcasting uses the normal pool: one relevant Attribute Core Die plus Spellcasting Skill Dice and justified modifiers. A spell's difficulty is its required successes. Skill ranks do not automatically grant new spells; a character must learn, discover, be taught or otherwise acquire a defined spell.

## 5. Strain and Resolve

A caster has a **Strain Capacity = 3 + Resolve Rank** (4–8 for Attribute Ranks 1–5). Strain is an accumulated resource, not a dice pool.

- A spell attempt adds its listed Strain cost when casting begins. The cost is paid even if the spell fails after the casting has materially begun.
- If current Strain plus cost would exceed Capacity, the spell cannot be attempted unless an explicit ability or ritual rule permits it.
- **Overextended threshold = Resolve Rank + 1.** While current Strain is above this threshold but below Capacity, downgrade one eligible Spellcasting Skill Die by one size on further spell checks. If no Skill Die can be downgraded, apply the restriction to the Core Die only if a spell rule explicitly says so; otherwise the caster must pause or reduce Strain.
- When Strain reaches Capacity, the caster becomes **Overloaded**: they cannot begin another spell until Strain is reduced below Capacity. Any sustained effect remains only if its concentration check is passed.
- Strain is reduced by 1 after one uninterrupted quiet hour of rest/meditation, or fully cleared by a safe long rest (about 8 hours). A campaign may alter the recovery pace for low-magic or harsh settings, but it must state that choice at campaign setup.

Strain does not automatically cause physical injury. Backlash exists only where the spell, ritual, overcasting ability or declared circumstances define a concrete risk.

## 6. Casting outcomes

Use the universal check outcomes:

- **Meet or exceed target:** Spell succeeds at its written effect.
- **Exceed by 1–2:** Strong success; apply one listed enhancement if the spell defines one.
- **Exceed by 3+:** Exceptional success; apply one additional listed enhancement if defined.
- **One below target:** Partial result only if the spell defines a reduced effect, lesser duration or controlled fallback.
- **Zero successes or more than one below:** The spell fails. It does not automatically explode, injure the caster or harm allies. A complication occurs only if the spell has a stated risk and the fictional trigger is present.

No new spell effect or Surge option may be invented after the dice are rolled.

## 7. Concentration and sustained magic

A character may maintain **one sustained spell** by default. Beginning another sustained spell ends the first unless an Ability explicitly permits multiple concurrent effects.

When a caster suffers a meaningful interruption, injury, forced movement or hostile interference, make a Resolve check if maintaining the spell is uncertain. The target depends on the interruption: minor distraction 1, serious disruption 2, severe disruption 3. Success maintains the effect; partial success may degrade it only if the spell defines a degradation state; failure ends it. A trivial distraction does not require a roll.

## 8. Rituals

Rituals are extended magical projects rather than unusually long combat spells.

A ritual record must specify time, participants, components, location, preparation, target successes, number of stages and failure consequences. A typical ritual has:

1. **Research/Design:** Arcane Lore check to understand or construct the pattern.
2. **Preparation:** obtain components, establish the site and complete any required safeguards.
3. **Invocation:** Spellcasting check to activate the pattern.
4. **Resolution:** apply the defined effect and record lingering strain or world consequences.

These are separate checks, not a combined pool of multiple Skills. A ritual may use an extended-check progress track; the number of required successes is recorded before work begins. Missing components cannot be replaced by simply rolling higher unless the ritual explicitly permits substitution.

## 9. Counter-magic

Counter-magic requires a known counter spell, ward, ability or prepared magical defense. It is not a universal reaction available to every character.

- Countering an active spell costs a Reaction and normally adds 1 Strain.
- The counterer uses Spellcasting with the relevant Attribute; the original caster's successes establish the opposing result.
- If the counterer meets or exceeds the caster's successes, the spell is cancelled or suppressed as the counter ability states.
- If the counterer falls short, the counter may still weaken the effect only if that counter ability defines a partial result.
- Counter-magic cannot reverse a completed event, erase a permanent change or affect an unknown effect without a suitable way to perceive/target it.

## 10. Components and casting conditions

Components are tags, not a universal shopping tax. A spell may require verbal, somatic, material, focus, environmental or prepared-site components. If a required component is unavailable, the spell is unavailable unless the spell has a written substitute or an ability provides one. Noise, restraint, silence, darkness or unstable terrain matter only when they interfere with a listed component or the fictional action.

## 11. Healing and magic

Healing magic must define whether it stabilizes, reduces an injury severity, removes a condition, or adds recovery progress. These are separate outcomes. No spell may automatically erase a Critical or Life-Threatening injury unless it is explicitly a rare, high-grade effect with a corresponding cost and campaign permission.

## 12. Magic setting profile

At campaign creation, choose: magic visibility (hidden/common), availability (rare/limited/common), regulation (free/restricted/forbidden), and danger (stable/volatile/corrupting). These settings change access, social consequences and world reactions, not the core dice math.
