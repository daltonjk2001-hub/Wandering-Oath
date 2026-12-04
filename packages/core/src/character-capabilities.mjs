import { SKILL_DICE_BY_RANK } from "./dice.mjs";

export const SPECIALIZATION_COST_AP = 4;
export const SKILL_TECHNIQUE_CATALOGUE = Object.freeze([
  {
    "id": "melee_weapons_expert_flowing_form",
    "skill": "Melee Weapons",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Flowing Form",
    "rulesText": "After a successful melee attack, make one short, weapon-led advance or lateral adjustment that keeps the target within your weapon's effective engagement. This is movement toward or around the engaged opponent, not an evasive retreat. It does not trigger Agility's Evasive Transition, grant additional movement beyond the short adjustment, or allow another attack. You cannot use both features to gain two reposition effects in the same exchange.",
    "usageLimit": null,
    "effectTag": "weapon-control"
  },
  {
    "id": "melee_weapons_expert_exploit_opening",
    "skill": "Melee Weapons",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Exploit Opening",
    "rulesText": "When a melee attack achieves a strong success, choose one plausible follow-through: disarm, drive the target back, break its guard, or create an opening for an ally. The effect must fit the weapon and situation.",
    "usageLimit": null,
    "effectTag": "weapon-control"
  },
  {
    "id": "melee_weapons_master_counterstroke",
    "skill": "Melee Weapons",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Counterstroke",
    "rulesText": "Once per scene, after successfully defending against a melee attack, make one immediate counterattack if the attacker remains within reach. Resolve it normally; it is not an automatic hit and cannot be combined with another free attack.",
    "usageLimit": "scene",
    "effectTag": "weapon-control"
  },
  {
    "id": "melee_weapons_master_weapon_adaptation",
    "skill": "Melee Weapons",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Weapon Adaptation",
    "rulesText": "After observing the same opponent make a melee attack, identify one visible weapon-use pattern, such as an overextended thrust, a committed two-handed swing, or a predictable recovery. On a later successful Melee Weapons check against that opponent, you may establish a weapon bind or force the weapon off its effective line until the end of the exchange. The opponent can resist with the normal opposed or defensive procedure and can clear the bind by spending an appropriate action or changing position. This does not grant an extra attack, disarm automatically, or reveal hidden traits.",
    "usageLimit": null,
    "effectTag": "weapon-control"
  },
  {
    "id": "defense_expert_guard_another",
    "skill": "Defense",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Guard Another",
    "rulesText": "When one area attack or sweeping physical threat simultaneously endangers you and one adjacent ally, and your shield, weapon, or body position can plausibly cover both, make one Defense check. On success, both of you use that result against that same attack. On failure, both remain exposed to the normal consequences. This does not redirect a single-target attack away from an ally; that is Interpose. It cannot cover separate attacks, distant allies, or effects you cannot physically screen.",
    "usageLimit": null,
    "effectTag": "protection"
  },
  {
    "id": "defense_expert_read_the_strike",
    "skill": "Defense",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Read the Strike",
    "rulesText": "After a successful Defense check, identify one observable aspect of the attacker's commitment, such as whether the attack was intended to strike, disarm, restrain, or force movement. This reveals action and body-language clues, not hidden thoughts.",
    "usageLimit": null,
    "effectTag": "protection"
  },
  {
    "id": "defense_master_interpose",
    "skill": "Defense",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Interpose",
    "rulesText": "Once per scene, when an attack targets an ally within your effective reach, you may place yourself in its path and become the target instead. You must resolve your own defense; this cannot protect against an effect you could not physically intercept.",
    "usageLimit": "scene",
    "effectTag": "protection"
  },
  {
    "id": "defense_master_hold_the_line",
    "skill": "Defense",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Hold the Line",
    "rulesText": "After a strong defensive success, choose one: prevent an enemy from passing your position, keep a protected person from being displaced, or preserve a defensive formation through the immediate exchange. The choice must be physically plausible.",
    "usageLimit": null,
    "effectTag": "protection"
  },
  {
    "id": "survival_expert_fieldcraft",
    "skill": "Survival",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Fieldcraft",
    "rulesText": "After a successful Survival check and with suitable materials and time, establish a weatherproof camp for up to four people. For the next ordinary rest period, reduce one level of exposure from rain, wind, cold, or heat for the group, using the campaign's environmental-hazard scale. The camp does not erase extreme exposure, provide security from predators or deliberate search, or stack with another shelter effect that already provides the same protection.",
    "usageLimit": null,
    "effectTag": "fieldcraft"
  },
  {
    "id": "survival_expert_forager",
    "skill": "Survival",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Forager",
    "rulesText": "When the environment plausibly contains food, water, or useful natural materials, a successful Survival effort can locate enough for a modest immediate need. It cannot create resources or overcome a genuinely barren environment.",
    "usageLimit": null,
    "effectTag": "fieldcraft"
  },
  {
    "id": "survival_master_wilderness_guide",
    "skill": "Survival",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Wilderness Guide",
    "rulesText": "When leading a group through wilderness, choose one known, avoidable environmental complication to reduce or route around during a leg of travel. It does not eliminate unrelated dangers, hostile pursuit, or uncertain navigation.",
    "usageLimit": null,
    "effectTag": "fieldcraft"
  },
  {
    "id": "survival_master_resourceful_improviser",
    "skill": "Survival",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Resourceful Improviser",
    "rulesText": "Once per scene, use available natural materials to assemble a temporary, simple survival aid—such as a rain cover, stretcher, snare, flotation aid, or basic shelter component—if the materials and time are sufficient. It is temporary and cannot substitute for a specialized tool or finished item.",
    "usageLimit": "scene",
    "effectTag": "fieldcraft"
  },
  {
    "id": "tracking_expert_trail_reading",
    "skill": "Tracking",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Trail Reading",
    "rulesText": "After successfully examining tracks or traces, determine up to two supported details, such as approximate number, direction, pace, time range, or whether the quarry was injured or burdened. Exact identity is not revealed unless evidence supports it.",
    "usageLimit": null,
    "effectTag": "pursuit"
  },
  {
    "id": "tracking_expert_false_trail",
    "skill": "Tracking",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "False Trail",
    "rulesText": "After a successful Tracking check while moving through terrain that can hold tracks, create one plausible false trail leading toward a route you choose. A pursuer who follows it loses one meaningful travel interval before the deception is resolved, unless their own successful Tracking check identifies the false signs earlier. The real trail remains present and can be recovered. The technique cannot mislead aerial, magical, scent-based, or other tracking methods unless the fiction and rules explicitly allow it.",
    "usageLimit": null,
    "effectTag": "pursuit"
  },
  {
    "id": "tracking_master_predict_the_trail",
    "skill": "Tracking",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Predict the Trail",
    "rulesText": "After gathering multiple relevant traces, identify the most likely route or destination choice available to the quarry and one plausible alternative. The prediction is evidence-based, not certainty.",
    "usageLimit": null,
    "effectTag": "pursuit"
  },
  {
    "id": "tracking_master_recover_the_trail",
    "skill": "Tracking",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Recover the Trail",
    "rulesText": "Once per scene, when a trail is interrupted by weather, crowds, or difficult ground, use surrounding traces to attempt to reconnect it without treating the first missing sign as an automatic end to the pursuit. A new check may still be required, and a completely erased trail remains lost.",
    "usageLimit": "scene",
    "effectTag": "pursuit"
  },
  {
    "id": "investigation_expert_methodical_search",
    "skill": "Investigation",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Methodical Search",
    "rulesText": "When you have time to search a defined area, organize the search so that ordinary, accessible evidence is not missed merely because of repeated small searches. Hidden, protected, dangerous, or unusually subtle evidence can still require separate checks or tools.",
    "usageLimit": null,
    "effectTag": "evidence"
  },
  {
    "id": "investigation_expert_evidence_handling",
    "skill": "Investigation",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Evidence Handling",
    "rulesText": "When you successfully collect physical evidence, document its location, condition, time of collection, handler, and packaging method. The item gains a Preserved Evidence record: ordinary later handling does not contaminate it, and another investigator can examine the recorded features without physically disturbing the original. This protects against accidental contamination after collection, not prior contamination, deliberate tampering, or an incorrect interpretation of the evidence.",
    "usageLimit": null,
    "effectTag": "evidence"
  },
  {
    "id": "investigation_master_scene_reconstruction",
    "skill": "Investigation",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Scene Reconstruction",
    "rulesText": "After examining at least two independent physical traces from the same location, reconstruct a plausible sequence of physical events: order of movement, positions, points of contact, direction of force, or likely entry and exit. State the strongest physical clue and one unresolved gap. This technique does not infer motives, identify an unseen person's psychology, or connect separate cases by itself. The reconstruction can be wrong when traces are incomplete, staged, or misleading.",
    "usageLimit": null,
    "effectTag": "evidence"
  },
  {
    "id": "investigation_master_connect_the_cases",
    "skill": "Investigation",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Connect the Cases",
    "rulesText": "Once per session, compare evidence from two or more investigations and ask the AI DM whether a supported connection, repeated method, or meaningful discrepancy exists. The feature reveals a connection only if the available evidence supports one.",
    "usageLimit": "session",
    "effectTag": "evidence"
  },
  {
    "id": "spellcasting_expert_controlled_shaping",
    "skill": "Spellcasting",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Controlled Shaping",
    "rulesText": "When casting a spell that already permits variation, make one modest adjustment to its form, direction, or presentation without changing its fundamental power, duration, range category, or total area. The spell's rules still govern what is possible.",
    "usageLimit": null,
    "effectTag": "spell-control"
  },
  {
    "id": "spellcasting_expert_safe_release",
    "skill": "Spellcasting",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Safe Release",
    "rulesText": "When a spell is successfully cast in a crowded or delicate environment, choose a plausible placement or release method that reduces unintended collateral effects. This cannot protect against an inherently indiscriminate spell.",
    "usageLimit": null,
    "effectTag": "spell-control"
  },
  {
    "id": "spellcasting_master_sustained_working",
    "skill": "Spellcasting",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Sustained Working",
    "rulesText": "When maintaining a spell that already supports sustained control, continue that control through one minor distraction that would otherwise require renewed attention. Major interruption, injury, or a direct countermeasure can still break the effect.",
    "usageLimit": null,
    "effectTag": "spell-control"
  },
  {
    "id": "spellcasting_master_signature_method",
    "skill": "Spellcasting",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Signature Method",
    "rulesText": "Choose one known spell or repeatable magical procedure as your signature method. Each time you successfully use it, choose whether to leave a recognizable personal magical signature for allies or willing investigators, or to mute that signature so casual magical observation cannot identify you as its source. The spell's visible effect remains detectable; expert Arcane Lore, direct evidence, or a dedicated tracing method can still identify the caster. This changes attribution, not spell power, cost, range, duration, or components.",
    "usageLimit": null,
    "effectTag": "spell-control"
  },
  {
    "id": "arcane_lore_expert_identify_arcana",
    "skill": "Arcane Lore",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Identify Arcana",
    "rulesText": "After examining a magical effect, object, or residue, identify one supported property, such as likely tradition, broad purpose, activation clue, or visible limitation. You do not automatically learn its full workings.",
    "usageLimit": null,
    "effectTag": "magical-knowledge"
  },
  {
    "id": "arcane_lore_expert_researcher",
    "skill": "Arcane Lore",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Researcher",
    "rulesText": "When researching magic, identify a useful source, specialist, archive, or experiment that could answer a specific question, provided a plausible source exists in the setting.",
    "usageLimit": null,
    "effectTag": "magical-knowledge"
  },
  {
    "id": "arcane_lore_master_read_the_structure",
    "skill": "Arcane Lore",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Read the Structure",
    "rulesText": "After careful examination, identify one structural weakness, dependency, or interruption condition in a magical effect if one is discoverable. This does not automatically dispel or bypass it.",
    "usageLimit": null,
    "effectTag": "magical-knowledge"
  },
  {
    "id": "arcane_lore_master_ritual_architect",
    "skill": "Arcane Lore",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Ritual Architect",
    "rulesText": "With sufficient time, materials, and references, design or modify a ritual within the campaign's established magical limits. The DM and rules engine must validate its scope, risks, and cost before it can be performed.",
    "usageLimit": null,
    "effectTag": "magical-knowledge"
  },
  {
    "id": "persuasion_expert_find_common_ground",
    "skill": "Persuasion",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Find Common Ground",
    "rulesText": "After a meaningful exchange, identify one interest or concern shared by you and the other party, if one is evident. You may use it to frame a revised proposal; it does not guarantee agreement.",
    "usageLimit": null,
    "effectTag": "negotiation"
  },
  {
    "id": "persuasion_expert_measured_appeal",
    "skill": "Persuasion",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Measured Appeal",
    "rulesText": "When a social check successfully keeps a negotiation constructive and the other party raises a genuine, potentially negotiable objection, ask what specific condition would make the proposal acceptable or worth reconsidering. The AI DM must answer with a supported condition if one exists, or state that the objection is not negotiable. This reveals a possible path; it does not create willingness, force a counteroffer, or guarantee agreement.",
    "usageLimit": null,
    "effectTag": "negotiation"
  },
  {
    "id": "persuasion_master_broker_agreement",
    "skill": "Persuasion",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Broker Agreement",
    "rulesText": "When multiple parties have at least one compatible interest, structure a conditional agreement that specifies each party's commitment and concern. Each party retains the right to refuse or break the agreement.",
    "usageLimit": null,
    "effectTag": "negotiation"
  },
  {
    "id": "persuasion_master_rally_support",
    "skill": "Persuasion",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Rally Support",
    "rulesText": "Once per session, after persuading a receptive audience, turn its existing agreement into one concrete, proportionate form of assistance—such as an introduction, testimony, a meeting, or limited logistical help. It cannot create resources or loyalty the audience does not possess.",
    "usageLimit": "session",
    "effectTag": "negotiation"
  },
  {
    "id": "insight_expert_emotional_read",
    "skill": "Insight",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Emotional Read",
    "rulesText": "After observing or speaking with someone, identify one emotion or immediate concern that their behavior plausibly indicates. This is an interpretation, not access to thoughts or proof of honesty.",
    "usageLimit": null,
    "effectTag": "social-reading"
  },
  {
    "id": "insight_expert_spot_the_discrepancy",
    "skill": "Insight",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Spot the Discrepancy",
    "rulesText": "When a person's statements conflict with observable behavior or established facts, identify the specific inconsistency and ask one focused follow-up question. The feature does not establish that the person is lying.",
    "usageLimit": null,
    "effectTag": "social-reading"
  },
  {
    "id": "insight_master_motive_map",
    "skill": "Insight",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Motive Map",
    "rulesText": "After sustained interaction and sufficient evidence, outline up to two plausible motives behind a person's behavior and indicate which evidence supports each. Hidden motives remain uncertain unless confirmed.",
    "usageLimit": null,
    "effectTag": "social-reading"
  },
  {
    "id": "insight_master_read_the_dynamic",
    "skill": "Insight",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Read the Dynamic",
    "rulesText": "After observing a group interaction, identify a supported relationship pattern—such as who defers to whom, who appears isolated, or where tension is concentrated. This does not reveal private agreements or unspoken facts without evidence.",
    "usageLimit": null,
    "effectTag": "social-reading"
  },
  {
    "id": "deception_expert_prepared_cover",
    "skill": "Deception",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Prepared Cover",
    "rulesText": "When you have time to prepare a plausible story and supporting details, routine questions about that cover do not automatically expose it. Detailed scrutiny, contradictory evidence, or specialized investigation still calls for resolution.",
    "usageLimit": null,
    "effectTag": "misdirection"
  },
  {
    "id": "deception_expert_misdirection",
    "skill": "Deception",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Misdirection",
    "rulesText": "Once per scene, when attention is already divided, direct a listener's attention toward another plausible detail or activity. You cannot make someone overlook an obvious event or control their actions.",
    "usageLimit": "scene",
    "effectTag": "misdirection"
  },
  {
    "id": "deception_master_layered_persona",
    "skill": "Deception",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Layered Persona",
    "rulesText": "With preparation and appropriate disguise or documents, maintain a consistent assumed identity across several related interactions. Contradictions, direct recognition, and expert scrutiny can still expose it.",
    "usageLimit": null,
    "effectTag": "misdirection"
  },
  {
    "id": "deception_master_staged_reveal",
    "skill": "Deception",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Staged Reveal",
    "rulesText": "When you have prepared a coherent false lead with at least one plausible supporting detail, you may arrange the order in which the prepared details are encountered. If an observer accepts the initial lead, their first focused investigation may spend one meaningful action or scene beat checking it before reaching the concealed issue. A successful verification check, contradictory independent evidence, or direct observation can expose the deception sooner. You cannot create real evidence, compel belief, or prevent later correction.",
    "usageLimit": null,
    "effectTag": "misdirection"
  },
  {
    "id": "athletics_expert_climber_s_method",
    "skill": "Athletics",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Climber's Method",
    "rulesText": "When climbing a route with usable holds or equipment, establish a safe sequence and secure a brief stopping point without a separate check for every ordinary movement. Truly dangerous sections still require checks.",
    "usageLimit": null,
    "effectTag": "movement"
  },
  {
    "id": "athletics_expert_burst_movement",
    "skill": "Athletics",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Burst Movement",
    "rulesText": "Once per scene, use your movement/action to complete one strenuous traverse—such as a sprint across exposed ground, a vault over a substantial obstacle, or a scramble up a short difficult section—without splitting it into repeated checks for each ordinary movement beat. This is a committed athletic traverse, not a free reposition after a defense. It cannot be combined with Agility's Evasive Transition to gain extra distance in the same exchange.",
    "usageLimit": "scene",
    "effectTag": "movement"
  },
  {
    "id": "athletics_master_extreme_traverse",
    "skill": "Athletics",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Extreme Traverse",
    "rulesText": "Attempt an extraordinary but physically possible athletic route or sequence that ordinary training would not support, such as crossing a difficult gap with a running start or traversing a severe climbing section. The check and consequences remain real.",
    "usageLimit": null,
    "effectTag": "movement"
  },
  {
    "id": "athletics_master_physical_improvisation",
    "skill": "Athletics",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Physical Improvisation",
    "rulesText": "Once per scene, use terrain and momentum to turn an athletic movement into a practical secondary effect, such as reaching a ledge while pulling an ally, swinging across a gap with a suitable anchor, or escaping a confined position. It cannot exceed what the environment permits.",
    "usageLimit": "scene",
    "effectTag": "movement"
  },
  {
    "id": "history_expert_contextual_recall",
    "skill": "History",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Contextual Recall",
    "rulesText": "When a historical subject is relevant, distinguish its known period, institution, custom, or major event from superficially similar examples. If the character lacks relevant exposure, the feature does not manufacture knowledge.",
    "usageLimit": null,
    "effectTag": "historical-knowledge"
  },
  {
    "id": "history_expert_provenance",
    "skill": "History",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Provenance",
    "rulesText": "When examining an artifact, document, or tradition, identify what clues could establish its age, origin, or chain of ownership and recognize obvious inconsistencies.",
    "usageLimit": null,
    "effectTag": "historical-knowledge"
  },
  {
    "id": "history_master_historical_pattern",
    "skill": "History",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Historical Pattern",
    "rulesText": "Compare a current political, cultural, or military situation with a relevant historical precedent and identify one useful similarity and one important difference. The comparison informs judgment but does not predict the future.",
    "usageLimit": null,
    "effectTag": "historical-knowledge"
  },
  {
    "id": "history_master_recover_lost_context",
    "skill": "History",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Recover Lost Context",
    "rulesText": "Once per session, recall or locate a credible lead concerning obscure historical knowledge, such as a forgotten title, obsolete custom, lost institution, or likely source. The lead may require research or travel to verify.",
    "usageLimit": "session",
    "effectTag": "historical-knowledge"
  },
  {
    "id": "medicine_expert_stabilize",
    "skill": "Medicine",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Stabilize",
    "rulesText": "Basic stabilization remains available to any character with appropriate Medicine training, suitable supplies, and a successful check. This technique improves it: after successfully stabilizing one critically injured patient, keep that patient stable through one ordinary transport leg or one scene transition, provided they receive reasonable handling and no new injury or worsening hazard occurs. It does not heal the injury, replace ongoing treatment, or hold against severe deterioration beyond the treatment's scope.",
    "usageLimit": null,
    "effectTag": "medical-care"
  },
  {
    "id": "medicine_expert_differential_diagnosis",
    "skill": "Medicine",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Differential Diagnosis",
    "rulesText": "After examining a patient and relevant symptoms, identify the most likely explanation and one reasonable alternative, along with what evidence would distinguish them. This is not supernatural certainty.",
    "usageLimit": null,
    "effectTag": "medical-care"
  },
  {
    "id": "medicine_master_advanced_procedure",
    "skill": "Medicine",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Advanced Procedure",
    "rulesText": "Attempt a complex medical intervention that requires expert training, suitable tools, preparation, and a controlled environment. The feature permits the attempt; the procedure still carries risk and requires resolution.",
    "usageLimit": null,
    "effectTag": "medical-care"
  },
  {
    "id": "medicine_master_recovery_plan",
    "skill": "Medicine",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Recovery Plan",
    "rulesText": "Create a structured treatment and recovery plan that identifies necessary care, warning signs, expected limitations, and follow-up needs. It improves continuity of care but cannot shorten recovery beyond what the setting's medicine allows.",
    "usageLimit": null,
    "effectTag": "medical-care"
  },
  {
    "id": "ranged_weapons_expert_hold_the_sightline",
    "skill": "Ranged Weapons",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Hold the Sightline",
    "rulesText": "If the combat rules support reactions, spend your action establishing a firing lane and name one visible lane or approach. Until the start of your next turn, when the first hostile target crosses that lane in a way you can perceive, you may make one normal ranged attack as your reaction. It uses your normal attack roll and ammunition, consumes your reaction, and does not grant an additional reaction or attack chain. If the game has no reaction system, resolve it as your first attack on your next turn instead.",
    "usageLimit": null,
    "effectTag": "ranged-control"
  },
  {
    "id": "ranged_weapons_expert_target_assessment",
    "skill": "Ranged Weapons",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Target Assessment",
    "rulesText": "After observing a visible target for at least one exchange, identify one concrete factor affecting a possible shot: cover edge, movement rhythm, exposed equipment, obstruction, or a safe line of fire. The AI DM must disclose one true, relevant tactical fact and one plausible shot opportunity or risk supported by what can be seen. This is information for choosing an approach; it does not reduce difficulty, reveal hidden defenses, or perform the precision effect granted by Precision Disable.",
    "usageLimit": null,
    "effectTag": "ranged-control"
  },
  {
    "id": "ranged_weapons_master_precision_disable",
    "skill": "Ranged Weapons",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Precision Disable",
    "rulesText": "When a target or object is clearly visible and a shot is physically possible, attempt to disable, sever, or knock away a specific small object rather than simply inflict harm. Use the normal attack resolution with difficulty and consequences appropriate to the target.",
    "usageLimit": null,
    "effectTag": "ranged-control"
  },
  {
    "id": "ranged_weapons_master_suppressing_shot",
    "skill": "Ranged Weapons",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Suppressing Shot",
    "rulesText": "When you have ammunition, a suitable weapon, and a target that can perceive the threat, use a ranged attack to constrain movement or force cover-seeking behavior. It does not compel a target to behave irrationally or guarantee that it will be pinned.",
    "usageLimit": null,
    "effectTag": "ranged-control"
  },
  {
    "id": "stealth_expert_silent_crossing",
    "skill": "Stealth",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Silent Crossing",
    "rulesText": "When the environment provides masking noise, soft ground, or a route that can be crossed quietly, a successful Stealth check covers one bounded crossing through that area, including ordinary footfalls and incidental gear noise. The AI DM does not call separate checks for each routine step. Opening a noisy door, moving an object, attacking, crossing into direct observation, or changing the environment remains a separate risk and may require a new check.",
    "usageLimit": null,
    "effectTag": "concealment"
  },
  {
    "id": "stealth_expert_blend_in",
    "skill": "Stealth",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Blend In",
    "rulesText": "When dressed and behaving appropriately for a setting, avoid attracting casual attention while moving through a crowd or ordinary public space. Focused scrutiny still requires resolution.",
    "usageLimit": null,
    "effectTag": "concealment"
  },
  {
    "id": "stealth_master_infiltrator_s_route",
    "skill": "Stealth",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Infiltrator's Route",
    "rulesText": "After surveying a location, identify a plausible route that minimizes exposure to routine observation. The route may require tools, timing, access, or further checks; it is not guaranteed to exist.",
    "usageLimit": null,
    "effectTag": "concealment"
  },
  {
    "id": "stealth_master_maintain_concealment",
    "skill": "Stealth",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Maintain Concealment",
    "rulesText": "Once per scene, after successfully becoming hidden, complete one additional careful movement or simple interaction without automatically ending concealment, provided the environment continues to support hiding. Direct observation or a changed environment can reveal you.",
    "usageLimit": "scene",
    "effectTag": "concealment"
  },
  {
    "id": "navigation_expert_route_plan",
    "skill": "Navigation",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Route Plan",
    "rulesText": "When you can survey a region or consult a credible map or local source, compare up to two known routes before departure. The AI DM provides a supported estimate of travel-time band, dominant terrain or exposure cost, and one known trade-off for each route. This makes known choices more reliable but does not discover a hidden passage, reveal unknown hazards, or guarantee the selected route remains safe.",
    "usageLimit": null,
    "effectTag": "route-finding"
  },
  {
    "id": "navigation_expert_dead_reckoning",
    "skill": "Navigation",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Dead Reckoning",
    "rulesText": "Maintain a reliable estimate of direction and approximate distance while traveling through conditions where ordinary navigation cues are limited. This reduces disorientation but does not reveal unknown obstacles.",
    "usageLimit": null,
    "effectTag": "route-finding"
  },
  {
    "id": "navigation_master_expedition_leader",
    "skill": "Navigation",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Expedition Leader",
    "rulesText": "When leading a group through a route you have assessed, coordinate pace, rest points, and navigation checks so the group does not need separate checks for routine route decisions. Significant hazards and unexpected changes still require resolution.",
    "usageLimit": null,
    "effectTag": "route-finding"
  },
  {
    "id": "navigation_master_find_the_way_through",
    "skill": "Navigation",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Find the Way Through",
    "rulesText": "Once per session, identify a plausible alternate route through a region that initially appears blocked or confusing, provided a route exists and the party has time to assess the area. This creates an option, not a guarantee of safety or speed.",
    "usageLimit": "session",
    "effectTag": "route-finding"
  },
  {
    "id": "animal_handling_expert_calm_animal",
    "skill": "Animal Handling",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Calm Animal",
    "rulesText": "When an animal is frightened or agitated but not beyond reason, use appropriate handling to reduce its immediate distress. This does not tame a hostile predator or override training, hunger, injury, or instinct.",
    "usageLimit": null,
    "effectTag": "animal-handling"
  },
  {
    "id": "animal_handling_expert_mounted_control",
    "skill": "Animal Handling",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Mounted Control",
    "rulesText": "When riding a trained mount, maintain control through one ordinary obstacle or sudden movement that would otherwise require a separate handling check. Extreme danger or an untrained animal can still require a check.",
    "usageLimit": null,
    "effectTag": "animal-handling"
  },
  {
    "id": "animal_handling_master_train_a_routine",
    "skill": "Animal Handling",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Train a Routine",
    "rulesText": "With time and consistent training, teach a suitable animal one simple routine within its natural abilities. The routine is not equivalent to human reasoning or complex language.",
    "usageLimit": null,
    "effectTag": "animal-handling"
  },
  {
    "id": "animal_handling_master_read_animal_needs",
    "skill": "Animal Handling",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Read Animal Needs",
    "rulesText": "After observing an animal, identify a likely immediate need or source of distress—such as pain, fear, fatigue, hunger, or territorial agitation—when its behavior provides evidence. This is not mind-reading.",
    "usageLimit": null,
    "effectTag": "animal-handling"
  },
  {
    "id": "crafting_expert_field_repair",
    "skill": "Crafting",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Field Repair",
    "rulesText": "With suitable tools and materials, perform a temporary repair that restores an item to basic function until proper repair is possible. The repair does not restore full durability or remove structural damage.",
    "usageLimit": null,
    "effectTag": "crafting"
  },
  {
    "id": "crafting_expert_precision_work",
    "skill": "Crafting",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Precision Work",
    "rulesText": "When you successfully craft a familiar item with appropriate tools and materials, choose one quality tag supported by the design and resources: precise fit, balanced handling, quiet operation, weather sealing, or easy field repair. The tag must have a defined use in the item or crafting rules; it grants no unlisted numerical bonus and cannot substitute for rare materials, a required component, or an unfamiliar design.",
    "usageLimit": null,
    "effectTag": "crafting"
  },
  {
    "id": "crafting_master_custom_design",
    "skill": "Crafting",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Custom Design",
    "rulesText": "Design a specialized item or modification that meets a clearly stated practical requirement, provided the materials, tools, time, and crafting rules support it. The design must be reviewed by the rules engine before construction.",
    "usageLimit": null,
    "effectTag": "crafting"
  },
  {
    "id": "crafting_master_batch_workflow",
    "skill": "Crafting",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Batch Workflow",
    "rulesText": "In a properly equipped workshop, when producing multiple identical, familiar, standard items, organize the work as one batch project rather than resolving routine setup and tool changes separately. The batch size, time, and materials are still determined by the crafting rules; every item uses the same approved design and quality. Unique, experimental, high-risk, or quality-critical stages still require their own checks. This does not make crafting free or guarantee success.",
    "usageLimit": null,
    "effectTag": "crafting"
  },
  {
    "id": "sleight_of_hand_expert_concealed_transfer",
    "skill": "Sleight of Hand",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Concealed Transfer",
    "rulesText": "Move a small object between your hand, clothing, or an accessible container during a suitable distraction. Direct observation, searches, or incompatible clothing and object sizes can defeat the attempt.",
    "usageLimit": null,
    "effectTag": "manual-dexterity"
  },
  {
    "id": "sleight_of_hand_expert_quick_release",
    "skill": "Sleight of Hand",
    "tier": "Expert",
    "rankRequired": 4,
    "name": "Quick Release",
    "rulesText": "When one hand is held by a simple, non-locking restraint or caught in an accessible entanglement, use Sleight of Hand to free that hand if the binding has slack or a manipulable closure. This requires access to the restraint and an appropriate check when another character is holding it or the situation is contested. It does not defeat locked shackles, complex knots under tension, sealed restraints, or replace tools or a dedicated escape ability.",
    "usageLimit": null,
    "effectTag": "manual-dexterity"
  },
  {
    "id": "sleight_of_hand_master_clean_lift",
    "skill": "Sleight of Hand",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Clean Lift",
    "rulesText": "When close access and a plausible distraction exist, attempt to remove a small accessible object without leaving obvious signs of handling. The target can still notice, and later searches or evidence can reveal the theft.",
    "usageLimit": null,
    "effectTag": "manual-dexterity"
  },
  {
    "id": "sleight_of_hand_master_fine_manipulation",
    "skill": "Sleight of Hand",
    "tier": "Master",
    "rankRequired": 6,
    "name": "Fine Manipulation",
    "rulesText": "Manipulate a small mechanism or object through a narrow opening or under awkward conditions when the task is physically possible. This does not replace specialized tools or the skill required to understand complex mechanisms.",
    "usageLimit": null,
    "effectTag": "manual-dexterity"
  }
].map(row => Object.freeze(row)));
export const SPECIALIZATION_CATALOGUE = Object.freeze([
  {
    "id": "swordplay",
    "name": "Swordplay",
    "skill": "Melee Weapons",
    "scope": "Sword and bladed-weapon forms, including cuts, thrusts, parries, and binds.",
    "scopeKeywords": [
      "sword",
      "blade",
      "sabre",
      "saber",
      "rapier",
      "cut",
      "thrust",
      "parry",
      "bind"
    ],
    "techniqueName": "Guarded Cut",
    "techniqueText": "After a successful attack with a sword or bladed weapon, you may keep the blade in a controlled defensive line while making one small adjustment in engagement. The adjustment preserves your guard; it does not add movement distance, grant another attack, disarm automatically, or duplicate Flowing Form.",
    "effectTag": "weapon-posture"
  },
  {
    "id": "shield-defense",
    "name": "Shield Defense",
    "skill": "Defense",
    "scope": "Active defense with a carried shield against physical attacks that the shield can plausibly intercept.",
    "scopeKeywords": [
      "shield",
      "block",
      "brace",
      "cover",
      "interpose"
    ],
    "techniqueName": "Set the Shield",
    "techniqueText": "After a successful active Defense check using a shield, hold your current position against one immediate ordinary push or forced step from that same attack. This does not prevent damage, protect against unrelated attacks, or duplicate Guard Another or Interpose.",
    "effectTag": "shield-position"
  },
  {
    "id": "infiltration",
    "name": "Infiltration",
    "skill": "Stealth",
    "scope": "Moving through guarded spaces, patrol gaps, shadows, and other routes where concealment and timing are central.",
    "scopeKeywords": [
      "infiltrat",
      "sneak",
      "stealth",
      "patrol",
      "shadow",
      "quiet",
      "silently",
      "hide",
      "conceal",
      "slip past",
      "guard"
    ],
    "techniqueName": "Route Entry",
    "techniqueText": "Before attempting to pass a guarded point, identify one physically accessible route or timing window in the immediate area that could reduce exposure. It may still be watched, blocked, or unsafe; this does not grant automatic concealment or erase a required check.",
    "effectTag": "concealed-route"
  },
  {
    "id": "beast-tracking",
    "name": "Beast Tracking",
    "skill": "Tracking",
    "scope": "Identifying, following, or interpreting tracks and traces left by animals or beasts.",
    "scopeKeywords": [
      "beast",
      "animal",
      "track",
      "tracks",
      "trail",
      "footprint",
      "hoof",
      "paw",
      "quarry",
      "sign"
    ],
    "techniqueName": "Quarry Signs",
    "techniqueText": "After a successful examination of animal traces, identify one additional supported detail about the quarry's gait, condition, or behavior from the signs. This remains evidence-based and cannot identify an animal or motive without supporting evidence.",
    "effectTag": "animal-trace-information"
  },
  {
    "id": "runic-scholarship",
    "name": "Runic Scholarship",
    "skill": "Arcane Lore",
    "scope": "Researching, reading, comparing, or interpreting runes, glyphs, sigils, and magical inscriptions.",
    "scopeKeywords": [
      "rune",
      "runic",
      "glyph",
      "sigil",
      "inscription",
      "etched",
      "arcane script",
      "symbol"
    ],
    "techniqueName": "Glyph Concordance",
    "techniqueText": "After successfully examining a magical inscription, compare one visible mark with a known runic or glyph family and identify a supported correspondence or discrepancy. It does not activate, dispel, or reveal the full operation of the inscription.",
    "effectTag": "rune-identification"
  },
  {
    "id": "elemental-shaping",
    "name": "Elemental Shaping",
    "skill": "Spellcasting",
    "scope": "Casting a known spell whose catalogue entry explicitly permits elemental form or direction changes.",
    "scopeKeywords": [
      "element",
      "fire",
      "flame",
      "ember",
      "water",
      "ice",
      "frost",
      "earth",
      "stone",
      "wind",
      "air",
      "lightning",
      "thunder"
    ],
    "techniqueName": "Elemental Vector",
    "techniqueText": "When a known elemental spell explicitly permits variation, make one modest adjustment to its visible form or direction without changing its element, power, range category, area, duration, Strain, or components. The spell catalogue remains authoritative.",
    "effectTag": "elemental-vector"
  },
  {
    "id": "bargaining",
    "name": "Bargaining",
    "skill": "Persuasion",
    "scope": "Negotiating prices, exchanges, terms, contracts, and conditional offers.",
    "scopeKeywords": [
      "bargain",
      "trade",
      "price",
      "contract",
      "terms",
      "merchant",
      "negotiate",
      "exchange",
      "payment"
    ],
    "techniqueName": "Terms Ledger",
    "techniqueText": "After a constructive negotiation, restate one proposed term as a clear conditional commitment, including what each side offers and expects. Each party remains free to refuse, counter, or withdraw; this creates no consent or resources.",
    "effectTag": "negotiation-clarity"
  },
  {
    "id": "empathic-reading",
    "name": "Empathic Reading",
    "skill": "Insight",
    "scope": "Reading observable emotional cues and interpersonal tension during a conversation or group interaction.",
    "scopeKeywords": [
      "emotion",
      "mood",
      "motive",
      "reaction",
      "body language",
      "subtext",
      "concern",
      "hesitat",
      "nervous",
      "angry",
      "fear",
      "empath"
    ],
    "techniqueName": "Emotional Baseline",
    "techniqueText": "After observing a meaningful exchange, identify one change from the subject's observable emotional baseline and the behavior supporting that reading. This is an interpretation, not access to thoughts or proof of honesty.",
    "effectTag": "emotional-observation"
  },
  {
    "id": "trauma-care",
    "name": "Trauma Care",
    "skill": "Medicine",
    "scope": "Assessing and treating acute physical trauma, wounds, bleeding, and critical injuries.",
    "scopeKeywords": [
      "trauma",
      "wound",
      "injury",
      "bleed",
      "stabiliz",
      "treat",
      "medical",
      "patient",
      "fracture",
      "burn"
    ],
    "techniqueName": "Triage Protocol",
    "techniqueText": "When multiple injured people need attention and you have time to assess them, identify which visible condition requires the earliest intervention and explain the observable basis. This prioritizes care but does not treat an additional patient, stabilize automatically, or replace supplies and checks.",
    "effectTag": "medical-priority"
  },
  {
    "id": "herbal-medicine",
    "name": "Herbal Medicine",
    "skill": "Medicine",
    "scope": "Identifying and safely preparing accessible medicinal plants and known herbal remedies.",
    "scopeKeywords": [
      "herb",
      "plant",
      "poultice",
      "remedy",
      "toxin",
      "poison",
      "medicinal",
      "root",
      "leaf",
      "herbal"
    ],
    "techniqueName": "Herbal Compendium",
    "techniqueText": "When examining an accessible plant or prepared remedy, identify one supported medicinal property, preparation requirement, or contraindication. A remedy can be made only when the required ingredients, recipe knowledge, time, and crafting or treatment rules permit; this creates no free supplies or healing.",
    "effectTag": "herbal-identification"
  }
].map(row => Object.freeze({ ...row, dieUpgradeSteps:1, costAP:SPECIALIZATION_COST_AP })));

export const ATTRIBUTE_FEATURE_CATALOGUE = Object.freeze([
  Object.freeze({ id:"might_3_powerful_leverage", name:"Powerful Leverage", attribute:"Might", rank:3, rulesText:"Use a braced stance or leverage point to shift, hold, or force a heavy object; no automatic damage or success." }),
  Object.freeze({ id:"might_4_unyielding_grip", name:"Unyielding Grip", attribute:"Might", rank:4, rulesText:"Maintain a secure hold against ordinary strain while your footing and equipment remain sound." }),
  Object.freeze({ id:"might_5_titan_s_drive", name:"Titan's Drive", attribute:"Might", rank:5, rulesText:"Attempt one extraordinary feat of raw force; the normal check, costs, and consequences still apply." }),
  Object.freeze({ id:"agility_3_sure_footing", name:"Sure Footing", attribute:"Agility", rank:3, rulesText:"Keep balance on unstable ground when a safe route or handhold exists." }),
  Object.freeze({ id:"agility_4_flowing_evasion", name:"Flowing Evasion", attribute:"Agility", rank:4, rulesText:"Reposition through a narrow opening without treating ordinary clutter as a separate obstacle." }),
  Object.freeze({ id:"agility_5_impossible_precision", name:"Impossible Precision", attribute:"Agility", rank:5, rulesText:"Attempt one exceptionally delicate manipulation under pressure; the normal check and failure stakes still apply." }),
  Object.freeze({ id:"endurance_3_sustained_effort", name:"Sustained Effort", attribute:"Endurance", rank:3, rulesText:"Continue strenuous activity through one ordinary pause without treating it as a full rest." }),
  Object.freeze({ id:"endurance_4_hard_march", name:"Hard March", attribute:"Endurance", rank:4, rulesText:"Ignore one ordinary fatigue inconvenience during a single travel leg; supply and injury rules remain." }),
  Object.freeze({ id:"endurance_5_lasting_reserve", name:"Lasting Reserve", attribute:"Endurance", rank:5, rulesText:"Endure one severe exertion interval; this does not remove injury or Strain or replace a required rest." }),
  Object.freeze({ id:"intellect_3_practical_recall", name:"Practical Recall", attribute:"Intellect", rank:3, rulesText:"Recall a relevant learned procedure or known fact without inventing information absent from the campaign record." }),
  Object.freeze({ id:"intellect_4_systems_insight", name:"Systems Insight", attribute:"Intellect", rank:4, rulesText:"Identify one plausible dependency or failure point in a mechanism or plan you can examine." }),
  Object.freeze({ id:"intellect_5_master_analysis", name:"Master Analysis", attribute:"Intellect", rank:5, rulesText:"Formulate a testable deduction from recorded evidence; it is not automatically true." }),
  Object.freeze({ id:"awareness_3_keen_observation", name:"Keen Observation", attribute:"Awareness", rank:3, rulesText:"Notice a subtle but physically observable detail within your immediate surroundings." }),
  Object.freeze({ id:"awareness_4_alert_senses", name:"Alert Senses", attribute:"Awareness", rank:4, rulesText:"Recognize an approaching ordinary hazard when sensory cues are available." }),
  Object.freeze({ id:"awareness_5_unerring_vigilance", name:"Unerring Vigilance", attribute:"Awareness", rank:5, rulesText:"Ask for one additional observable cue before committing to an uncertain approach; the cue must be supported by observable campaign facts." }),
  Object.freeze({ id:"presence_3_commanding_bearing", name:"Commanding Bearing", attribute:"Presence", rank:3, rulesText:"Make your confidence and intent unmistakable in a social approach without compelling another character." }),
  Object.freeze({ id:"presence_4_steadfast_voice", name:"Steadfast Voice", attribute:"Presence", rank:4, rulesText:"Maintain composure and clarity while speaking under ordinary intimidation or distraction." }),
  Object.freeze({ id:"presence_5_rallying_presence", name:"Rallying Presence", attribute:"Presence", rank:5, rulesText:"Help willing allies coordinate their declared intent; no extra action, compelled consent, or automatic bonus is granted." }),
  Object.freeze({ id:"resolve_3_steady_mind", name:"Steady Mind", attribute:"Resolve", rank:3, rulesText:"Maintain focus through ordinary distraction while pursuing a declared task." }),
  Object.freeze({ id:"resolve_4_steady_mind", name:"Steady Mind", attribute:"Resolve", rank:4, rulesText:"Resist ordinary pressure to abandon a considered position; fear, coercion, and consequences still apply." }),
  Object.freeze({ id:"resolve_5_iron_conviction", name:"Iron Conviction", attribute:"Resolve", rank:5, rulesText:"Continue a declared effort despite one severe psychological pressure; it does not negate conditions or erase consequences." })
].map(row => Object.freeze({
  ...row,
  trigger:`When a declared action directly uses ${row.attribute}.`,
  scope:row.rulesText,
  useLimit:"One application per declared action; no repeat rerolls, extra actions, or automatic success.",
  stacking:"No automatic dice or success modifier; overlapping feature permissions do not stack."
})));
const DIE_STEPS = [4,6,8,10,12];
const lower = value => String(value ?? "").trim().toLowerCase();
const normalizeId = value => lower(value).replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");

export function findAttributeFeature(attribute, rank, value) {
  const wanted = lower(value);
  return ATTRIBUTE_FEATURE_CATALOGUE.find(row => row.attribute === attribute && row.rank === rank &&
    (lower(row.id) === wanted || lower(row.name) === wanted));
}

export function validateAttributeFeatureSelection(attribute, nextRank, value) {
  if (nextRank < 3) return value
    ? { allowed:false, code:"attribute-feature-rank-invalid", message:"Attribute Features are selected only at Ranks 3, 4, and 5." }
    : { allowed:true, feature:null };
  const feature = findAttributeFeature(attribute, nextRank, value);
  if (!feature) return { allowed:false, code:"attribute-feature-choice-invalid", message:`Choose a published ${attribute} Feature for Attribute Rank ${nextRank}.` };
  return { allowed:true, feature };
}

export function findSkillTechnique(skill, value) {
  const wanted = lower(value);
  return SKILL_TECHNIQUE_CATALOGUE.find(row => row.skill === skill && (lower(row.id) === wanted || lower(row.name) === wanted));
}

export function validateSkillTechniqueSelection(skill, nextRank, value) {
  const requiredTier = nextRank === 4 ? "Expert" : nextRank === 6 ? "Master" : null;
  if (!requiredTier) return value
    ? { allowed:false, code:"skill-technique-rank-invalid", message:"A Skill Technique can be selected only when advancing into Rank 4 or Rank 6." }
    : { allowed:true, technique:null };
  const technique = findSkillTechnique(skill,value);
  if (!technique || technique.tier !== requiredTier || technique.rankRequired !== nextRank) {
    return { allowed:false, code:"skill-technique-choice-invalid", message:`Choose a published ${requiredTier} Technique for ${skill} at Skill Rank ${nextRank}.` };
  }
  return { allowed:true, technique };
}

export function findSpecialization(value) {
  const wanted = lower(value);
  return SPECIALIZATION_CATALOGUE.find(row => lower(row.id) === wanted || lower(row.name) === wanted);
}

export function previewSpecializationPurchase(character, value) {
  const specialization = findSpecialization(value);
  const owned = resolveOwnedSpecializations(character);
  const missing = [];
  if (!specialization) missing.push("Choose a published Specialization.");
  else {
    if (Number(character?.skills?.[specialization.skill] ?? 0) < 1) missing.push(`${specialization.skill} Rank 1+`);
    if (owned.some(row => row.id === specialization.id)) missing.push("Specialization is already owned");
  }
  if (!Number.isFinite(character?.ap) || character.ap < SPECIALIZATION_COST_AP) missing.push(`At least ${SPECIALIZATION_COST_AP} AP`);
  return { allowed:missing.length===0, specialization, costAP:SPECIALIZATION_COST_AP, missing };
}

export function commitSpecializationPurchase(character, value) {
  const preview = previewSpecializationPurchase(character,value);
  if (!preview.allowed) return { allowed:false, code:"specialization-prerequisite-failed", message:"The Specialization purchase is not eligible.", missing:preview.missing };
  character.ap -= preview.costAP;
  character.specializations ??= [];
  character.specializations.push(preview.specialization.id);
  return { allowed:true, code:"specialization-purchased", message:`${preview.specialization.name} purchased for ${preview.costAP} AP.`, costAP:preview.costAP, remainingAP:character.ap, specialization:preview.specialization };
}

export function resolveOwnedSpecializations(character) {
  const owned = Array.isArray(character?.specializations) ? character.specializations : [];
  const seen = new Set();
  return owned.map(value => {
    const spec = findSpecialization(typeof value === "object" ? value.id ?? value.name : value);
    if (!spec || seen.has(spec.id)) return null;
    seen.add(spec.id);
    const rank = Number(character?.skills?.[spec.skill] ?? 0);
    return rank > 0 ? { ...spec, skillRank:rank, owned:true } : null;
  }).filter(Boolean);
}

export function findApplicableSpecialization(character, skill, scopeEvidence, preferredId = null) {
  const evidence = lower(scopeEvidence);
  const owned = resolveOwnedSpecializations(character).filter(row=>row.skill===skill);
  if (preferredId) {
    const selected = owned.find(row=>row.id===preferredId || lower(row.name)===lower(preferredId));
    if (!selected) return {allowed:false,code:"specialization-not-owned",message:"The selected Specialization is not owned for this Skill."};
    if (!evidence || !selected.scopeKeywords.some(term=>evidence.includes(lower(term)))) {
      return {allowed:false,code:"specialization-scope-not-met",message:`${selected.name} requires an approach within its defined scope: ${selected.scope}`};
    }
    return {allowed:true,specialization:selected};
  }
  const matches = owned.filter(row=>evidence && row.scopeKeywords.some(term=>evidence.includes(lower(term))));
  if (matches.length>1) return {allowed:false,code:"specialization-choice-required",message:"More than one owned Specialization fits this approach. Choose one package for this check.",choices:matches.map(row=>({id:row.id,name:row.name}))};
  return {allowed:true,specialization:matches[0]??null};
}

export function buildCharacterCapabilityProfile(character = {}) {
  const attributeFeatures = [];
  for (const [attribute, tiers] of Object.entries(character.attributeFeatures ?? {})) {
    for (const [rankText, name] of Object.entries(tiers ?? {})) {
      const rank = Number(rankText);
      if (typeof name !== "string" || !name.trim()) continue;
      const definition = findAttributeFeature(attribute, rank, name);
      attributeFeatures.push({ id:definition?.id ?? `attribute_${normalizeId(attribute)}_${rank}_${normalizeId(name)}`, type:"attribute-feature", name, attribute, rank, rulesText:definition?.rulesText ?? "Legacy/custom feature: no effect may be inferred beyond its separately authored rule text.", trigger:definition?.trigger ?? "Legacy/custom feature has no inferred trigger.", scope:definition?.scope ?? "Legacy/custom feature has no inferred scope.", useLimit:definition?.useLimit ?? "No use is authorized without a published definition.", stacking:definition?.stacking ?? "No stacking or numerical effect is inferred.", published:!!definition });
    }
  }
  const skillTechniques = [];
  for (const [skill, ranks] of Object.entries(character.skillTechniques ?? {})) {
    for (const [rankText, choice] of Object.entries(ranks ?? {})) {
      const definition = findSkillTechnique(skill, choice);
      if (!definition || Number(rankText) < definition.rankRequired || Number(character.skills?.[skill] ?? 0) < definition.rankRequired) continue;
      skillTechniques.push({ ...definition, type:"skill-technique", owned:true });
    }
  }
  const specializations = resolveOwnedSpecializations(character).map(row => ({ ...row, type:"specialization" }));
  const purchasedAbilities = (Array.isArray(character.ownedAbilities) ? character.ownedAbilities : []).map(id => ({ id:String(id), type:"purchased-ability", name:String(id), owned:true }));
  const capabilities = [...attributeFeatures, ...skillTechniques, ...specializations, ...purchasedAbilities];
  return { attributeFeatures, skillTechniques, specializations, purchasedAbilities, capabilities };
}

export function applySpecializationDieUpgrade({ character, skill, specializationId, skillDice, scopeEvidence = "" }) {
  const dice = Array.isArray(skillDice) ? [...skillDice] : [];
  if (!specializationId) return { allowed:true, skillDice:dice, specialization:null };
  const specialization = resolveOwnedSpecializations(character).find(row => row.id === specializationId || lower(row.name) === lower(specializationId));
  if (!specialization) return { allowed:false, code:"specialization-not-owned", message:"The selected Specialization is not owned by this character or its parent Skill is untrained." };
  if (specialization.skill !== skill) return { allowed:false, code:"specialization-skill-mismatch", message:`${specialization.name} applies only to ${specialization.skill} checks.` };
  const evidence = lower(scopeEvidence);
  if (!evidence || !specialization.scopeKeywords.some(term => evidence.includes(lower(term)))) {
    return { allowed:false, code:"specialization-scope-not-met", message:`${specialization.name} requires an approach within its defined scope: ${specialization.scope}` };
  }
  if (!dice.length) return { allowed:false, code:"specialization-untrained", message:"A Specialization cannot upgrade a check without a Skill Die." };
  let index = -1;
  for (let i=0;i<dice.length;i++) if (dice[i] < 12 && (index < 0 || dice[i] > dice[index])) index=i;
  if (index >= 0) dice[index] = DIE_STEPS[DIE_STEPS.indexOf(dice[index]) + 1];
  return { allowed:true, skillDice:dice, specialization:{ id:specialization.id, name:specialization.name, skill:specialization.skill, dieUpgraded:index>=0, upgradedDieIndex:index, techniqueName:specialization.techniqueName, techniqueText:specialization.techniqueText, effectTag:specialization.effectTag } };
}

export function validateSkillTechniqueUse(character, skill, value, state = {}) {
  if (!value) return { allowed:true, technique:null };
  const technique = findSkillTechnique(skill,value);
  const selected = character?.skillTechniques?.[skill] ?? {};
  const chosen = Object.values(selected).some(choice => lower(choice) === lower(technique?.id) || lower(choice) === lower(technique?.name));
  if (!technique || !chosen || Number(character.skills?.[skill] ?? 0) < technique.rankRequired) {
    return { allowed:false, code:"skill-technique-not-owned", message:"This character has not unlocked and selected that Skill Technique for this Skill." };
  }
  const scope = technique.usageLimit === "scene" ? state.scene?.id : technique.usageLimit === "session" ? state.chapter?.id : null;
  const uses = state.capabilityState?.skillTechniqueUses?.[technique.id] ?? [];
  if (scope && uses.includes(scope)) return { allowed:false, code:"skill-technique-use-limit", message:`${technique.name} has already been used this ${technique.usageLimit}.` };
  return { allowed:true, technique, scope };
}

export function commitSkillTechniqueUse(state, validation, result, actionText = "") {
  if (!validation?.technique) return null;
  const technique = validation.technique;
  const text = technique.rulesText;
  const successTriggered = /after (?:a )?successful|after successfully|when .*successful|on a successful/i.test(text);
  const strongTriggered = /strong success/i.test(text);
  const success = ["success","automatic"].includes(result?.outcome);
  const strong = success && (Number(result?.surgePoints ?? 0) > 0 || Number(result?.successes ?? 0) >= Number(result?.targetSuccesses ?? Infinity) + 1);
  const triggerMet = (successTriggered ? success : true) && (strongTriggered ? strong : true);
  const record = { id:technique.id, name:technique.name, skill:technique.skill, tier:technique.tier, effectTag:technique.effectTag, rulesText:technique.rulesText, declaredAction:actionText.slice(0,1000), triggerMet, adjudicationRequired:true, status:triggerMet?"trigger-met-awaiting-adjudication":"trigger-not-met" };
  if (triggerMet && validation.scope) {
    state.capabilityState ??= { skillTechniqueUses:{} };
    state.capabilityState.skillTechniqueUses ??= {};
    state.capabilityState.skillTechniqueUses[technique.id] ??= [];
    state.capabilityState.skillTechniqueUses[technique.id].push(validation.scope);
  }
  return record;
}

export function characterCapabilitySummary(character = {}) {
  const profile = buildCharacterCapabilityProfile(character);
  return {
    attributeFeatures:profile.attributeFeatures,
    skillTechniques:profile.skillTechniques,
    specializations:profile.specializations,
    purchasedAbilities:profile.purchasedAbilities,
    capabilities:profile.capabilities,
    total:profile.capabilities.length,
  };
}
