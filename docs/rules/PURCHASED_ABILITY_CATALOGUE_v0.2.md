# Purchased Ability Catalogue v0.2 — Integrated Solo/Group Specification

**Status:** Authoritative core ability specification v0.2. The three revised solo modes, their triggers/timing, and prerequisite disclosures are specification-locked for implementation. Original group effects remain intact.
**Coverage:** 25 abilities across five families and five tiers.
**Price policy:** Existing AP costs are carried forward unchanged (Tier I–V: 2 / 4 / 7 / 10 / 14 AP). Stage 20 does not rebalance or finalize the overall AP economy.

**Version 0.2 changes:** integrated and specification-locked Coordinated Assault — Tempo Follow-Through, Expedition Logistics — Contingency Reallocation, and Ritual Authority — Ritual Continuity; formalized mode timing/refresh records; added mandatory Formation Commander and Ritual Authority/Arcane Architect purchase disclosures. All other ability effects, tiers, and prerequisites carry forward unchanged.

## 1. Purpose and distinction
Purchased Abilities are broader character-defining capabilities. They differ from:
- **Attribute Features:** broad natural aptitude unlocked automatically at Attribute Ranks 3, 4 and 5.
- **Skill Techniques:** professional methods unlocked at Skill Ranks 4 and 6.
- **Specialization Techniques:** narrow Surge Point options attached to a defined Skill scope.
- **Purchased Abilities:** cross-skill capabilities, new action permissions, preparation systems, team coordination, or exceptional options purchased with AP.

Abilities should not simply award another version of an Attribute Feature, Skill Technique, or Specialization Technique. They may interact with those layers, but duplicate mechanical effects never stack.

## 2. Provisional tier costs and prerequisites
| Tier | AP cost (provisional) | General requirement |
|---|---:|---|
| I — Foundational | 2 | Relevant Skill Rank 1+ and/or relevant Attribute Rank 2+ (ability-specific) |
| II — Advanced | 4 | Related Tier I ability plus relevant Skill Rank 2+ |
| III — Expert | 7 | Related Tier II ability, relevant Skill Rank 4+, relevant Attribute Rank 3+ where stated |
| IV — Master | 10 | Related Tier III ability, relevant Skill Rank 5+, relevant Attribute Rank 4+ where stated |
| V — Pinnacle | 14 | Related Tier IV ability, relevant Skill Rank 6, relevant Attribute Rank 5+, and major campaign milestone |

The named prereqs in each entry supersede these general descriptions where more specific. AP prices and the milestone rule are not locked. A character does not need to buy every family; each family is a separate progression path.

## 3. General ability rules
- An ability is active only when its stated trigger, scope, resources and fictional requirements are met.
- Abilities do not automatically add dice or successes. Any future exception must be explicit, counted toward the 12-die soft maximum, and separately tested.
- An ability-generated bonus die, if ever explicitly allowed, is limited to one per ordinary check unless a specific ability states otherwise. No ability may add an unlimited pool.
- One ability effect may modify a given check/action by default. Abilities cannot stack identical protections, movement, attacks, information, or rerolls.
- An ability cannot silently turn failure into success, erase an established consequence, or dictate an NPC/faction decision.
- Abilities that interact with Surge Points must obey the one-special-effect-per-action default unless an ability explicitly changes it.
- “Once per scene,” “once per encounter,” “once per session,” and “once per campaign arc” remain provisional refresh units until the action/session model is finalized.
- The engine validates prerequisites, use limits, costs, timing, target, and duplicate effects. The AI DM narrates and adjudicates only within those rules.
- **Operating modes:** Where an ability has both group and solo modes, exactly one mode is selected for a given use according to campaign actors and explicit eligibility. Modes never stack; one activation consumes the same use regardless of mode.
- **Solo integrity:** A solo campaign has exactly one PC. A willing, capable NPC may satisfy an ally/ritual-participant requirement only where the ability or ritual permits it; the NPC remains an independently controlled NPC, never an extra PC or untracked action.
- **Refresh boundaries:** Once-per-encounter uses refresh only after an encounter actually ends and a new encounter begins. Once-per-travel-leg uses refresh only when a distinct travel leg begins. Ritual Continuity is once per ritual instance. Artificial scene splits, reloads, or pauses do not refresh uses.
- **State records:** An activation records its trigger, selected mode, use counter, actor/resource/ritual identifiers, and resulting state change. A blocked or declined opportunity does not spend a use. An activated effect spends its use when its effect begins, even if a later required check fails.

## 4. Core ability catalogue

### Combat

**Tier I — Combat Readiness** *(proposed 2 AP)*  
**Prerequisites:** Melee Weapons or Defense Rank 1+; Might or Agility Rank 2+.  
**Effect:** Before a combat scene begins, ready one carried weapon and adopt one ordinary prepared stance as a single setup sequence.  
**Limits:** Does not grant an extra attack, draw an inaccessible weapon, or bypass surprise already resolved.  
**Design tag:** Setup / action economy.

**Tier II — Battlefield Reader** *(proposed 4 AP)*  
**Prerequisites:** Combat Readiness; Melee Weapons or Defense Rank 2+; Awareness Rank 2+.  
**Effect:** After observing an opponent through one exchange, ask the DM for one visible tactical tendency or commitment that can be supported by their actions.  
**Limits:** Does not reveal hidden motives, future choices, or exact statistics; the pattern may change.  
**Design tag:** Information.

**Tier III — Coordinated Assault** *(7 AP; price carried forward)*  
**Prerequisites:** Battlefield Reader; Melee Weapons or Ranged Weapons Rank 4+; Might or Agility Rank 3+.  

**Group mode — Ally Exploitation (original effect preserved):** Once per encounter, immediately after you create a clear opening through a resolved normal action or successful maneuver, designate one willing, capable ally who can act before that opening expires. The ally may use their next normal relevant action opportunity in the same encounter beat to exploit the opening and resolves the action normally. The ally spends their own normal action; no extra action is created. If no eligible ally can act before the opening closes, the effect is unavailable.

**Solo mode — Tempo Follow-Through:** Once per encounter, immediately after you create a clear opening through a resolved normal action or successful maneuver, you may use your still-available Quick Interaction for one linked, non-damaging environmental interaction that would ordinarily require a Main Action. Resolve it before the opening expires and within the same round. Eligible interactions include operating an already-present reachable lever, opening/closing an accessible barrier, securing an existing obstruction, or interrupting line of sight through an existing feature.

**Solo limits and timing:**
- The Quick Interaction slot must be unused for the current round. The ability consumes that existing slot; it never grants an additional Quick Interaction.
- Any Main Action already spent to create the opening remains spent. The ability does not refund, restore, or duplicate a Main Action.
- The feature must already exist, be accessible, and be usable with the PC's equipment and position. No terrain, object, hazard, mechanism, or convenient feature is created.
- The follow-through cannot be an attack, deal Harm, force movement, impose a harmful condition, or automatically defeat/control an opponent.
- Any required check, reach, equipment, time, and risk remain. A failed check still spends the activated use and Quick Interaction.
- If the opening expires, the Quick Interaction is already spent, or no eligible feature exists, the mode is unavailable and no use is spent.

**Shared limits:** Neither mode grants bonus dice, automatic successes, free attacks, or extra turns. Only one mode can be used for a given activation.  
**Design tag:** Teamwork / action permission; solo mode is tempo conversion.

**Tier IV — Formation Commander** *(10 AP; price carried forward)*  
**Prerequisites:** Coordinated Assault; Defense Rank 5+ or Melee Weapons Rank 5+; Presence Rank 4+.  
**Effect:** Once per encounter, issue one prepared simple order to up to three willing, capable allies who can participate in the shared objective. Record the order, participating actors, and shared objective. Each ally chooses and resolves their own normal action; the ability coordinates objective and timing but does not control an ally's decision.  
**Limits:** At least one willing, capable ally must be available for the order to have an effect. NPCs may qualify if present, independently motivated, capable, and willing; they remain NPCs. Does not create allies, compel consent, grant extra actions/bonus dice, or make an impossible formation viable. If no eligible ally can participate, the ability is unavailable and no use is spent.  
**Mandatory purchase disclosure:** Before AP is committed, show the 10 AP cost, all rank/prerequisite requirements, and the group-dependent requirement. Warn that Tier V Battlefield Maestro requires this purchase and may remain dormant in campaigns without willing combat-capable NPC allies. The upper-tier pair costs 24 AP (10 + 14), before outstanding Attribute/Skill purchases and the milestone gate. The canonical Vanguard comparison route totals 93 AP across its listed ability and prerequisite rank purchases; this is a reference path, not an added surcharge or a universal minimum.  
**Design tag:** Team coordination; group-dependent.

**Tier V — Battlefield Maestro** *(14 AP; price carried forward)*  
**Prerequisites:** Formation Commander; one combat Skill Rank 6; Might, Agility or Presence Rank 5+; major campaign milestone.  
**Group mode — Shared Plan Contingency (original effect preserved):** Once per session, when willing group actors are following a plan you helped prepare for a defined objective, declare one preplanned contingency for an anticipated obstacle. When that obstacle occurs, the group may adapt the plan once without losing the objective's established sequence. The obstacle and all normal checks, actions, costs, and consequences remain.  
**Solo mode — Personal Contingency:** Once per session, while you are following a plan you personally prepared for a defined objective, when a pre-identified anticipated obstacle occurs, declare one contingency recorded in that plan and adapt your route or action sequence once without losing the objective's established order. The contingency must have been recorded before the obstacle was revealed.  
**Limits:** The solo mode does not bypass the Formation Commander prerequisite. The obstacle remains; all checks, actions, time, costs, risks, and consequences still apply. Neither mode guarantees success, erases a consequence already suffered, or creates an ally action. Only one contingency may be used per session.  
**Design tag:** High-level planning; solo mode applies only after the group-dependent Tier IV gate is satisfied.

### Exploration

**Tier I — Pack Protocol** *(proposed 2 AP)*  
**Prerequisites:** Survival or Navigation Rank 1+; Awareness or Intellect Rank 2+.  
**Effect:** During preparation, organize carried gear into a documented quick-access loadout. Once per scene, retrieve one accessible item from that loadout without a separate search step.  
**Limits:** Does not create items, change encumbrance rules, or retrieve gear that is inaccessible or lost.  
**Design tag:** Preparation / inventory.

**Tier II — Expedition Routine** *(proposed 4 AP)*  
**Prerequisites:** Pack Protocol; Survival or Navigation Rank 2+; Endurance Rank 2+.  
**Effect:** During a safe rest or travel pause, establish a routine that tracks one chosen mundane expedition risk—water use, exposure, equipment wear or ration consumption—and gives an early warning when the recorded threshold is reached.  
**Limits:** Does not prevent the risk, generate supplies, or replace required Survival/Navigation checks.  
**Design tag:** Resource tracking.

**Tier III — Expedition Logistics** *(7 AP; price carried forward)*  
**Prerequisites:** Expedition Routine; Survival or Navigation Rank 4+; Intellect or Awareness Rank 3+.  

**Group mode — Group Reallocation (original effect preserved):** Once per travel leg, when a foreseeable non-catastrophic shortage is identified and before it causes a consequence, reallocate exactly one existing ordinary Supply Unit from a willing donor to a willing recipient among the traveling group. Record the resource category/unit, donor, recipient, donor's displaced use, and recipient's new use. The unit must be physically carried, accessible, and compatible with the new use. The donor loses that unit and its original intended use; the recipient receives the same unit, not a converted or duplicated resource.

**Solo mode — Contingency Reallocation:** Before a travel leg begins, designate exactly one physically carried ordinary Supply Unit in the inventory/resource ledger and record (1) its original planned use and (2) one compatible fallback use. When the recorded need becomes foreseeable during that leg, and before a shortage consequence occurs, redirect that same unit at the next four-hour Travel Watch accounting transition. The reallocation occurs without an additional stop solely to reorganize that unit. Record the fallback use as covered and the original use as uncovered/deferred.

**Shared limits and timing:**
- At most one unit is reallocated per travel leg, in either mode. The group and solo modes cannot both be used in the same leg.
- A unit must exist, be carried, accessible, and compatible with the new use under the campaign's declared supply categories. Incompatible goods cannot be converted by adjudication.
- No item, Supply Unit, quantity, or inventory capacity is created or increased. The original use loses the unit and may cause a later consequence.
- Reallocation must occur before the shortage has caused a consequence. It cannot solve a catastrophic shortage or reverse an already-recorded consequence.
- Solo designation must be recorded before departure; it cannot be added retroactively. If the designated unit is lost, inaccessible, or already committed/consumed, the solo mode is unavailable.
- The ability does not shorten a four-hour Travel Watch. It may avoid a separate stop only when the baseline route would otherwise require a stop solely to reorganize/transfer this resource. Record actual time saved as zero when no such stop would have occurred; never award a default four hours.
- An unavailable or declined opportunity does not spend the per-leg use. An activated reallocation spends it when the ledger changes.

**Design tag:** Group resource management; solo mode is a preplanned logistical contingency.

**Tier IV — Remote Outfitter** *(proposed 10 AP)*  
**Prerequisites:** Expedition Logistics; Survival or Navigation Rank 5+; Presence or Intellect Rank 4+.  
**Effect:** In a settled region where supply networks exist, identify and arrange access to ordinary expedition supplies through a plausible local source, contact or exchange.  
**Limits:** Does not create rare goods, waive costs, guarantee availability, or summon supplies instantly.  
**Design tag:** World access / logistics.

**Tier V — Uncharted Passage** *(proposed 14 AP)*  
**Prerequisites:** Remote Outfitter; Survival or Navigation Rank 6; Awareness or Intellect Rank 5+; major campaign milestone.  
**Effect:** Once per session, when meaningful clues about an unknown route or destination exist, identify one plausible approach and the most important uncertainty to investigate before committing.  
**Limits:** Does not reveal unexplored maps, guarantee safety, or negate environmental hazards.  
**Design tag:** High-level exploration.

### Social

**Tier I — Etiquette** *(proposed 2 AP)*  
**Prerequisites:** Persuasion or Insight Rank 1+; Presence or Intellect Rank 2+.  
**Effect:** When entering a social setting tied to a culture or institution you have encountered, identify the basic form of address, audience protocol or obvious breach to avoid.  
**Limits:** Does not grant knowledge of every culture, guarantee welcome, or improve an NPC’s attitude automatically.  
**Design tag:** Social access.

**Tier II — Negotiation Pivot** *(proposed 4 AP)*  
**Prerequisites:** Etiquette; Persuasion Rank 2+; Insight Rank 1+.  
**Effect:** When a negotiation reaches a stated objection, propose one alternative term that addresses the objection while preserving your core request. The other party evaluates it normally.  
**Limits:** Does not create a concession, make incompatible goals compatible, or force agreement.  
**Design tag:** Negotiation option.

**Tier III — Networked Contact** *(proposed 7 AP)*  
**Prerequisites:** Negotiation Pivot; Persuasion or Deception Rank 4+; Presence Rank 3+.  
**Effect:** Once per session in a community where you have built a plausible network, identify an appropriate intermediary or contact lead for a stated purpose.  
**Limits:** Does not guarantee the contact’s cooperation, erase costs, or produce information they do not possess.  
**Design tag:** Social network.

**Tier IV — Broker Network** *(proposed 10 AP)*  
**Prerequisites:** Networked Contact; Persuasion Rank 5+; Presence Rank 4+; established relationships with at least two relevant parties.  
**Effect:** Once per session, arrange a meeting or exchange between two willing or potentially receptive parties and establish the terms each would need to consider it.  
**Limits:** Does not compel attendance, trust, agreement, or disclosure.  
**Design tag:** Intermediation.

**Tier V — Coalition Architect** *(proposed 14 AP)*  
**Prerequisites:** Broker Network; Persuasion Rank 6; Presence or Intellect Rank 5+; major campaign milestone.  
**Effect:** Once per campaign arc, propose a coalition among up to three factions around a demonstrably shared objective. The DM identifies each faction’s conditions and points of conflict; the coalition proceeds only with their consent.  
**Limits:** Does not erase rivalries, grant faction resources, or dictate independent faction decisions.  
**Design tag:** High-level social influence.

### Crafting / Knowledge

**Tier I — Improviser** *(proposed 2 AP)*  
**Prerequisites:** Crafting, Investigation or Medicine Rank 1+; Intellect Rank 2+.  
**Effect:** Once per scene, repurpose ordinary nearby materials into one simple temporary aid or tool whose function is obvious and proportionate.  
**Limits:** Does not create specialized equipment, permanent items, weapons with new statistics, or unavailable materials.  
**Design tag:** Improvisation.

**Tier II — Diagnostic Mind** *(proposed 4 AP)*  
**Prerequisites:** Improviser; Investigation, Crafting or Medicine Rank 2+; Intellect Rank 2+.  
**Effect:** After examining a device, structure, process or patient, ask one focused question about its most likely failure point or the next useful diagnostic step.  
**Limits:** The answer must be supported by what can be examined; it does not reveal hidden facts or guarantee repair.  
**Design tag:** Diagnosis.

**Tier III — Field Engineer** *(proposed 7 AP)*  
**Prerequisites:** Diagnostic Mind; Crafting or Investigation Rank 4+; Intellect Rank 3+.  
**Effect:** With appropriate tools and time, create a temporary bypass or adaptation for one simple nonmagical mechanism, structural issue or practical system.  
**Limits:** Does not defeat complex security, create a permanent upgrade, or bypass magical/unknown systems.  
**Design tag:** Technical permission.

**Tier IV — Masterwork Planner** *(proposed 10 AP)*  
**Prerequisites:** Field Engineer; Crafting Rank 5+; Intellect Rank 4+.  
**Effect:** When beginning a complex project, map its stages, dependencies, critical materials and likely failure points. The project record can prevent avoidable rework when the plan is followed.  
**Limits:** Does not reduce fixed material costs, guarantee quality, or bypass project requirements.  
**Design tag:** Project planning.

**Tier V — Grand Innovator** *(proposed 14 AP)*  
**Prerequisites:** Masterwork Planner; Crafting or Investigation Rank 6; Intellect Rank 5+; major campaign milestone.  
**Effect:** Propose a genuinely novel mundane design or process. The rules engine and DM validate its materials, limits, risks and production path before it becomes usable.  
**Limits:** Does not create a finished item instantly, bypass setting technology, or introduce unbounded statistics.  
**Design tag:** High-level invention.

### Magic

**Tier I — Spell Shaping** *(proposed 2 AP)*  
**Prerequisites:** Spellcasting Rank 1+; Resolve or Intellect Rank 2+.  
**Effect:** For a known spell, customize one cosmetic or presentation detail that has no mechanical impact.  
**Limits:** No changes to range, area, duration, target, damage, cost, components or outcome.  
**Design tag:** Expression; magic dependency.

**Tier II — Magical Ward** *(proposed 4 AP)*  
**Prerequisites:** Spell Shaping; Spellcasting Rank 2+; Resolve Rank 2+.  
**Effect:** If the campaign’s magic rules permit wards, prepare a temporary ward against one defined category of intrusion using the normal spell costs and casting process.  
**Limits:** No free protection, stacking identical wards, or bypassing ward strength and duration rules.  
**Design tag:** Defensive magic; magic dependency.

**Tier III — Counterweave** *(proposed 7 AP)*  
**Prerequisites:** Magical Ward; Spellcasting or Arcane Lore Rank 4+; Resolve or Intellect Rank 3+.  
**Effect:** When you can perceive an active magical effect and have an appropriate countering method, attempt to disrupt one defined component of it using the campaign’s opposed/countermagic procedure.  
**Limits:** Does not automatically dispel spells, counter an unknown effect, or bypass the caster’s rules and costs.  
**Design tag:** Countermagic; magic dependency.

**Tier IV — Ritual Authority** *(10 AP; price carried forward)*  
**Prerequisites:** Counterweave; Spellcasting Rank 5+; Resolve or Presence Rank 4+.  

**Group mode — Ritual Coordination (original effect preserved):** At ritual setup, before the first stage begins, lead a ritual whose written entry permits multiple participants. Assign one willing, qualified participant to each listed role, record each role's required contribution and stage order, and record listed handoff/timing conditions. The ritual starts only if every mandatory role is filled by a participant who independently meets that role's requirements. Participants resolve their own listed contributions at the prescribed stage; Ritual Authority tracks the shared sequence and handoffs.

**Solo mode — Ritual Continuity:** For a ritual explicitly documented as single-caster eligible, with sequential stages and a qualifying interruption rule that can erase a completed stage, you may protect exactly one completed stage checkpoint. Immediately after completing a stage and before beginning the next, designate that completed stage as protected. If a later qualifying interruption listed in that ritual's entry would erase one or more completed stages, the protected stage remains completed; apply every other interruption effect normally. The protection is consumed by the first qualifying interruption that would otherwise erase the protected stage. If no such interruption occurs before the ritual ends, no benefit is realized.

**Solo eligibility requirements:** The ritual entry must explicitly state `single_caster_eligible = true`, provide an ordered stage list, identify the qualifying interruption event/tag, and specify which completed stages are lost on that event. If any field is missing, the ritual is not eligible for Ritual Continuity. A ritual that merely allows one caster but has no staged progress or no qualifying completed-stage loss is not eligible.

**Shared limits:**
- At ritual setup, choose either Group Coordination or Solo Continuity. The modes cannot be combined on the same ritual instance.
- The PC remains one caster and one participant. They cannot fill multiple participant slots, count as several people, or replace a mandatory second caster. NPC participants must be willing and independently qualified.
- Solo mode protects one completed stage only. It does not protect the incomplete stage, all progress, or another later stage after the protection is consumed.
- Neither mode reduces ritual time, Strain, components, material costs, target successes, difficulty, skill requirements, effect scope, or countermeasure exposure. Neither grants extra dice or automatic successes.
- If the interruption is not listed as qualifying, the protected checkpoint is not triggered. If no eligible group roles or solo ritual metadata exist, display the ability as unavailable for that ritual.

**Mandatory purchase disclosure:** Before AP is committed, show the 10 AP cost, Counterweave prerequisite, Spellcasting Rank 5+, Resolve or Presence Rank 4+, and campaign content availability: (a) count of eligible staged single-caster rituals, (b) count of multi-participant rituals, and (c) count/status of known willing, qualified NPC ritualists. If solo-eligible content is zero or unknown, show Solo Continuity as LOW/UNCONFIRMED availability. If both solo-eligible content and plausible group ritual support are absent, flag the purchase as VERY LOW OPERATIONAL AVAILABILITY. Tier V Arcane Architect costs another 14 AP and has its own rank/milestone gates; Tier IV/V ability purchases total 24 AP before remaining rank investments.
**Design tag:** Group ritual coordination / solo ritual progress protection; magic-content dependency.

**Tier V — Arcane Architect** *(14 AP; price carried forward)*  
**Prerequisites:** Ritual Authority; Spellcasting Rank 6; Intellect or Resolve Rank 5+; major campaign milestone.  
**Effect:** Design a novel ritual framework for rules-engine review. The engine establishes scope, cost, components, time, risks, caster/participant requirements, stages, interruption tags, and countermeasures before the ritual can be used. A proposed framework is not an operational ritual until it passes review and is entered into the campaign ritual catalogue.  
**Limits:** Does not grant unrestricted reality alteration, create qualified co-casters, or bypass the campaign's magic limits. It does not retroactively make an existing ritual eligible for Ritual Continuity.  
**Mandatory capstone disclosure:** Show the additional 14 AP cost, Ritual Authority prerequisite, Spellcasting Rank 6, Intellect or Resolve Rank 5+, and major campaign milestone. Show the Tier IV/V combined purchase cost of 24 AP plus current eligible solo/group ritual support. If there is no eligible ritual content or plausible group ritual support, mark operational use LOW/UNCONFIRMED; do not describe a validated ritual as guaranteed.  
**Design tag:** High-level magic; magic dependency.

## 5. Mandatory purchase and availability disclosures

These disclosures are required before the player commits AP to the two group/content-gated capstone paths. They inform the player; they do not waive prerequisites, change AP costs, or guarantee future NPCs/content.

### 5.1 Vanguard — Formation Commander IV / Battlefield Maestro V

Before purchase of Formation Commander IV, display:
- **Current purchase:** Formation Commander IV — 10 AP.
- **Prerequisites:** Coordinated Assault; Defense Rank 5+ or Melee Weapons Rank 5+; Presence Rank 4+.
- **Operational requirement:** at least one willing, capable ally must be available to participate in a prepared shared objective. A suitable NPC can qualify; the NPC remains an NPC and must be independently capable and willing.
- **Capstone dependency:** Battlefield Maestro V costs 14 AP and requires Formation Commander, one combat Skill Rank 6, Might/Agility/Presence Rank 5+, and a major campaign milestone. Tier IV + Tier V ability purchases total 24 AP before outstanding Attribute/Skill investments and milestone gate.
- **Campaign availability indicator:** show whether the campaign currently has known recurring, capable NPC combat allies. If none are planned/known, display **HIGH DORMANT-RISK** and state that the 10 AP Tier IV purchase may remain unused while still being required for Tier V. Do not auto-bypass the gate.

NPC availability may change later; the indicator is a warning based on currently known campaign content, not a promise or prohibition.

### 5.2 Scholar-Mage — Ritual Authority IV / Arcane Architect V

Before purchase of Ritual Authority IV, display:
- **Current purchase:** Ritual Authority IV — 10 AP.
- **Prerequisites:** Counterweave; Spellcasting Rank 5+; Resolve or Presence Rank 4+.
- **Solo-mode content requirement:** at least one ritual explicitly marked single-caster eligible, staged, and subject to a qualifying interruption that would erase completed progress.
- **Group-mode content requirement:** at least one multi-participant ritual with roles that the PC and available willing, qualified participants can fill. NPCs may participate but are not additional PCs.
- **Campaign availability indicators:** counts/status for eligible solo rituals, multi-participant rituals, and known willing/qualified NPC ritualists. Unknown catalogue data must display **UNCONFIRMED**, not assume availability.
- If solo-eligible content is absent, mark Solo Continuity **LOW/NO CURRENT AVAILABILITY**. If both solo-eligible content and plausible group support are absent, mark the purchase **VERY LOW OPERATIONAL AVAILABILITY**.
- **Capstone dependency:** Arcane Architect V costs 14 AP and requires Ritual Authority, Spellcasting Rank 6, Intellect or Resolve Rank 5+, and a major campaign milestone. Tier IV + Tier V ability purchases total 24 AP before outstanding rank investments and milestone gates. The canonical Scholar-Mage comparison route totals 92 AP across its listed ability and prerequisite rank purchases; this is a reference path, not an added surcharge or a universal minimum. A proposed framework is not operational until validated and entered into the ritual catalogue.

### 5.3 General display behavior

- Show warnings before the purchase is committed, not after AP has been spent.
- Show exact missing rank gates and AP costs, not only a generic prerequisite warning.
- Separate **current content availability** from **future possibility**. Unknown content is unconfirmed, never assumed.
- Do not silently replace a group prerequisite with the solo mode of a later tier.
- An informed player may still choose a high-dormant-risk ability; disclosure is not an automatic purchase prohibition.

## 6. Important subsystem dependencies
- **Combat:** Combat Readiness, Battlefield Reader, Coordinated Assault, Formation Commander and Battlefield Maestro depend on a finalized action/exchange/reaction system. Their effects are written to avoid granting extra turns or free attacks.
- **Exploration:** Pack Protocol depends on inventory/accessibility rules; Expedition Routine and Logistics depend on resource tracking; Remote Outfitter and Uncharted Passage depend on world/economy simulation.
- **Social:** Networked Contact, Broker Network and Coalition Architect depend on persistent contacts, factions, relationship and consent models.
- **Crafting / Knowledge:** Improviser, Diagnostic Mind, Field Engineer, Masterwork Planner and Grand Innovator depend on crafting project/resource validation.
- **Magic:** Magic abilities follow the established spell/Strain/counter-magic rules. Ritual Authority additionally depends on explicit ritual role/stage/interrupt metadata; this catalogue does not alter spell costs, casting time, range, area, duration, concentration, components, or counter-magic.

## 7. Catalogue completeness boundary
This is a complete **core progression track** for the current five ability families, not an exhaustive list of every possible ability in every setting. New setting-specific abilities may be added as content packages, but must follow the same tier, prerequisite, stacking and validation rules.
