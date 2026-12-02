# Combat & Action Economy v0.1

**Status:** Integrated working rules proposal. No AP costs are changed or finalized.

## 1. Design goals

- One combat system supports Theater-of-the-Mind, text/UI play and optional tactical maps.
- A tactical map clarifies position; it never creates exclusive rules or actions.
- Turns provide enough structure for contested timing without forcing every scene into initiative order.
- Defense, armor, injury and Surge effects have separate jobs.

## 2. When structured combat begins

Use structured combat when at least one of these is true: multiple hostile participants are acting under time pressure; reaction timing matters; movement through danger is contested; or the order of actions can change the outcome.

Otherwise, resolve danger through ordinary narrative checks and exchanges. The AI DM must not introduce initiative merely to make a scene feel tactical.

A **combat scene** is the continuous encounter. An **exchange** is one complete pass through the active participants. A **turn** is one participant's opportunity to act within an exchange. An exchange usually represents several seconds, not a fixed number of fictional seconds.

## 3. Turn economy

On a turn, a character receives:

- **One Main Action:** attack, cast an ordinary spell, perform a substantial skill action, administer emergency treatment, prepare a complex action, or use an ability whose entry requires a Main Action.
- **One Move:** shift one range band, take cover, stand, or perform an equivalent short reposition.
- **One Quick Interaction:** draw or stow a readily accessible item, open an unblocked door, speak a short phrase, drop an item, or interact with a nearby simple object.
- **One Reaction window:** from the start of this turn until the start of the character's next turn, the character may take at most one Reaction. A Reaction is not an extra Main Action.

At encounter start, each aware participant begins with one available Reaction; a surprised participant does not. After spending it, the Reaction refreshes at the start of that character’s next turn. A character may trade their Main Action for an additional Move. They cannot bank unused actions. An ability may change an action's cost only when its wording explicitly says so.

### Common action categories

| Category | Examples | Default cost |
|---|---|---|
| Attack | Strike, shoot, grapple, disarm attempt | Main |
| Defend | Active dodge, parry, shield block | Reaction |
| Reposition | Move one range band, take nearby cover | Move |
| Dash | Move two bands where path permits | Main + Move |
| Assist | Create a concrete opening or support one ally | Main |
| Interact | Draw, open, pick up, manipulate a simple nearby object | Quick Interaction or Main if complex |
| Cast | Cast one ordinary combat spell | Main |
| Prepare | Aim, set a trap, ready a conditional action | Main |
| Emergency treatment | Apply urgent first aid | Main; may require additional turns for severe injuries |

A Ready action names both a trigger and the intended response. It consumes the Main Action; the response uses the character's Reaction window if the trigger occurs before their next turn. If no trigger occurs, it expires.

## 4. Initiative and awareness

At the start of a structured encounter, each participant makes one initiative check using **Awareness** when reacting to a noticed situation or **Agility** when already physically prepared to move. The selected Attribute is determined by the declared approach and circumstances before rolling. No Skill Dice are added unless a specific ability explicitly grants them.

Order is highest successes first. Ties are simultaneous when that is plausible; otherwise the participant with the more relevant positioning or preparation acts first. Do not reroll ties repeatedly.

An ambush is resolved with an opposed Awareness-versus-Stealth check, or an appropriate passive fiction-based threshold if one side cannot reasonably contest it. A surprised participant is not given a separate “surprise round”; they begin unable to use a Reaction against the initiating threat and take their first turn after the immediate surprise is resolved. The GM must establish what sensory warning, if any, was available.

## 5. Range bands

The same bands are used in maps and Theater-of-the-Mind:

| Band | Meaning |
|---|---|
| Engaged | Within immediate melee reach or grappling distance |
| Close | Same small area, room or nearby piece of terrain |
| Near | Across a large room, short street or equivalent open space |
| Far | Long sightline or across a substantial area |
| Distant | Beyond ordinary encounter interaction; a new scene, special weapon or explicit rule is usually needed |

A Move normally shifts one band. Obstacles, elevation, crowds and difficult terrain may require a check or consume the Main Action. A map may translate bands into measured distances for that encounter, but the distance conversion is encounter-specific rather than universal.

## 6. Attacks and defense

An attack is an opposed action. The attacker rolls the appropriate Attribute Core Die and one relevant Skill pool. The target either uses passive Guard or spends their Reaction to make an active Defense check.

- **Passive Guard:** 1 by default for an alert, mobile target; 0 if helpless, fully unaware of the attack, or unable to respond. Partial cover or a suitable defensive position may add +1 Guard. Full cover prevents a direct attack unless the attacker establishes a valid angle or destroys/bypasses the cover.
- **Active Defense:** The defender rolls the appropriate Attribute (usually Agility for evasion/parry or Might for bracing/shield blocking) plus Defense Skill Dice. The attack hits only if the attacker has at least 1 more success than the active Defense roll. A tie favors the defender.
- The same attack cannot be opposed by both a passive Guard bonus and a separate active Defense bonus. Active Defense replaces the passive Guard value for that attack.
- A shield may provide +1 passive Guard against attacks from its protected facing when the defender does not use active Defense. It also has a defined equipment protection value against appropriate physical impacts; it does not grant both benefits twice on the same resolution.

A character may make only one active Defense Reaction per Reaction window. Abilities can grant a second only if they explicitly say so; no chains of free defenses are assumed.

## 7. Attack margin, impact and armor

When an attack succeeds, calculate **Margin = attacker successes − defender Guard/Defense successes**.

| Margin | Impact bonus |
|---:|---:|
| 1–2 | +0 |
| 3–4 | +1 |
| 5+ | +2 |

Every weapon or harmful effect has an **Impact** rating. Ordinary physical weapon profiles use this starting scale:

| Profile | Impact | Examples |
|---|---:|---|
| Light | 1 | Knife, light improvised weapon, small thrown object |
| Standard | 2 | Sword, spear, ordinary bow, common one-handed weapon |
| Heavy | 3 | Heavy axe, maul, powerful crossbow or two-handed weapon |

Exceptional weapons and spells may define a different Impact, but it must be explicit. **Armor Protection** is normally 0 (none/light), 1 (medium), or 2 (heavy). Armor reduces physical harm; it does not improve the chance to avoid being hit and does not protect against every poison, fear, heat, drowning or mental effect.

Calculate **Harm = max(0, Impact + Impact bonus − Armor Protection)**. A Harm result of 0 means the attack may still move, disarm, stagger or otherwise affect the scene if its stated effect allows, but it causes no injury severity.

## 8. Injury result bands

| Harm | Injury result |
|---:|---|
| 0 | No injury; other explicitly stated effects may apply |
| 1 | Minor injury |
| 2 | Serious injury |
| 3 | Critical injury |
| 4+ | Life-threatening injury; target is incapacitated unless a specific rule says otherwise |

These bands are a starting baseline. A weapon, spell, hazard or non-lethal action may specify a different consequence profile. An attack does not automatically cause an injury merely because a character failed a non-combat check. Lethal stakes and the possibility of death must be clear from the situation before the decisive roll whenever reasonably possible.

## 9. Maneuvers and opposed checks

Grapple, shove, disarm, restrain, feint and similar maneuvers use opposed checks. The winner gets the stated position or condition; margin determines degree only where the maneuver says so. A maneuver does not also deal weapon Impact unless the action explicitly combines them and has a defined cost.

A character cannot use a generic maneuver to duplicate an Attribute Feature, Skill Technique, Specialization Technique or purchased Ability. Specific purchased capabilities retain their distinct permissions.

## 10. Surges in combat

A Surge remains 2 successes plus 1 Surge Point under the existing mixed-die rules. A Surge is not automatically a critical hit. One special effect may be activated per action by default. A Specialization Technique that costs 1 Surge Point competes with other eligible effects from that same action. Unspent Surge Points expire at the end of the action. No extra attack, Reaction, movement band or injury level is granted unless an explicit technique or ability permits it.

## 11. Encounter end conditions

A combat scene ends when the active threat is removed, defeated, contained, driven off, negotiated with, surrendered, escaped or rendered irrelevant to the current objective. Defeat does not always mean death. The DM should track objectives and morale, not require every opponent to fight to incapacitation.

## 12. Required implementation fields

Every combat action record should contain: actor, target(s), action cost, chosen Attribute, Skill, range band, required position, roll pool, passive Guard or active Defense, Impact/effect profile, armor interaction, Surge options, resulting conditions, and event log entry.
