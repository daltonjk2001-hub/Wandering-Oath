# Purchased Character Ability Activation Guide

This guide describes the Stage 35 in-campaign **Activate a purchased ability** panel. Choose an owned ability, then enter a JSON object in the request field. The game submits it through the normal campaign command and save pipeline. It does not bypass ownership, record, resource, time, or subsystem checks.

## General rules

- The selected ability must already be purchased by the active character.
- IDs must refer to existing campaign records. Do not invent NPCs, faction IDs, item IDs, spell IDs, project IDs, ritual IDs, or travel legs.
- A successful activation is saved to the campaign journal and domain-event history. Rejected activations do not spend an ability use.
- Some actions intentionally create a proposal or access lead, not a completed item, agreement, spell effect, or supply delivery.
- The panel accepts raw JSON rather than a separate structured form for each ability. Replace example IDs and text with actual campaign data.

## Combat

| Ability | Request fields |
|---|---|
| Combat Readiness | weaponItemId, weaponProfile (light, standard, heavy, bow), stance |
| Battlefield Reader | targetId; optional question |
| Coordinated Assault | mode (group or solo), encounterId, round; group: allyId; solo: feature object with exists, reachable, kind, nonDamaging, ordinarilyMainAction, harmful and optional requiresCheck |
| Formation Commander | order, sharedObjectiveId, allyIds (one to three present, willing, capable NPCs); optional encounterId |
| Battlefield Maestro | Prepare: action "preparePlan", mode (solo or group), objectiveId, establishedSequence, anticipatedObstacleIds, contingencies keyed by obstacle ID with a description. Declare: action "declareContingency", planId, obstacleId, obstacleEvidence; group mode also uses allyIds. The plan is saved before the later player action records the obstacle. |

Example Combat Readiness request:

~~~json
{
  "weaponItemId": "inventory-item-id",
  "weaponProfile": "standard",
  "stance": "Guarded stance"
}
~~~

Combat Readiness requires a carried, accessible, intact weapon. It records the selected weapon and ordinary stance; it grants no attack, bonus, or extra action. Battlefield Reader derives its observation from resolved encounter actions and does not expose hidden motives or exact statistics.

## Exploration and expedition

| Ability | Request fields |
|---|---|
| Pack Protocol | Prepare: action "prepare", itemIds (one to ten carried item IDs). Retrieve: action "retrieve", itemId |
| Expedition Routine | metric (food, water, fuel, medicine, equipmentWear, exposure), threshold; and either context "safeRest" plus restId for a completed safe rest, or context "travelPause" plus travelLegId for the currently paused leg |
| Expedition Logistics | action "groupReallocation" (donorId, recipientId, unitId, newUse, needForeseeable:true); "designateSoloContingency" (unitId, originalUse, fallbackUse); or "executeSoloContingency" (needForeseeable:true) |
| Remote Outfitter | settledRegion:true, supplyNetworkKnown:true, settledPlace, sourceType (market, contact, exchange), sourceName, accessBasis, supplyTypes; market also needs localAvailabilityBasis; contact needs relationshipId; exchange needs exchangeTerms |
| Uncharted Passage | clues (one to eight), approach, uncertainty |

Expedition Routine is established only during a completed safe rest at the current campaign time or a recorded paused travel leg. The monitor warns when the real ledger crosses its threshold; it does not prevent shortages or hazards.

Expedition Logistics works against the current travel leg's recorded supply units and traveler roster. A solo contingency must be designated before departure and can only be executed immediately after a recorded four-hour Travel Watch transition. Group and solo modes share the same once-per-leg use.

Remote Outfitter requires a settled place and an ordinary source already supported by campaign records. It records a lead; it does not create stock, currency, or free supplies. Uncharted Passage needs at least one clue already present in the journal; it records a provisional route approach and uncertainty, not a map or safety guarantee.

## Social

| Ability | Request fields |
|---|---|
| Etiquette | cultureOrInstitution, protocol, evidence |
| Negotiation Pivot | socialCheckId, coreRequest, alternativeTerm |
| Networked Contact | relationshipId, purpose |
| Broker Network | relationshipIds (exactly two), purpose, sharedTerms, firstPartyTerms, secondPartyTerms |
| Coalition Architect | factionIds (two or three), sharedObjective, evidenceByFaction (one {factionId,evidence} for each faction); optional arcId must match the campaign's current arc |

These abilities use recorded relationships, present NPCs, journal entries, and faction goals. They propose protocol, terms, contact leads, meetings, or coalitions; they never compel an NPC or faction to cooperate, attend, agree, reveal information, or contribute resources.

## Crafting and knowledge

| Ability | Request fields |
|---|---|
| Improviser | name, function, description, materials (one to four {itemId,quantity} entries) |
| Diagnostic Mind | targetType (item, project, npc, scene), targetId, evidence (one to six examined facts), question |
| Field Engineer | targetType, targetId, simpleNonmagical:true, magical:false, adaptation, limit, timeWatches (one to three), toolItemIds |
| Masterwork Planner | projectId, stages, dependencies, criticalMaterials, failurePoints |
| Grand Innovator | Proposal: action "propose", name, function, materials, limits, risks, productionPath. Review: action "validate", proposalId, review containing materialsReviewed, limitsReviewed, risksReviewed, productionPathReviewed set to true and a reviewerNote |

Improviser consumes ordinary carried materials or gear and creates a temporary, scene-limited aid; it creates no weapon statistics or permanent equipment. The aid is removed when its scene ends.

Diagnostic Mind records an evidence-bound next step for a recorded target. Field Engineer attaches a temporary adaptation to a real target, consumes the stated four-hour Watches, and requires carried tools. Masterwork Planner records a plan on an owned Complex project; it does not reduce project costs or guarantee quality. Grand Innovator records and reviews a proposal only; a validated proposal still requires separate crafting-catalogue authoring before it becomes a usable recipe or item.

## Magic

| Ability | Request fields |
|---|---|
| Spell Shaping | spellId, presentation |
| Magical Ward | spellId (known ward spell), optional targetId, injuryId, defenseMode, availableComponents, stakes, authorizationConfirmed, exceptionConfirmed, authorityRecord |
| Counterweave | counterSpellId (known counter spell), availableComponents, optional authorizationConfirmed, exceptionConfirmed, authorityRecord |
| Ritual Authority | action plus the relevant canonical ritualId and operation data |
| Arcane Architect | Proposal: action "propose", name, scope, components, durationHours, strain, materialCosts, targetSuccesses, difficulty, effect, risks, participantRequirements, stages, roles, interruptionTags, stageLossByTag, counters. Review: action "validate" with proposalId and review. Entry: action "enterCatalogue" with proposalId and confirmCatalogueEntry:true |

Spell Shaping changes one presentation detail on a known spell, never its mechanics. Magical Ward and Counterweave delegate to the standard magic engine, including its normal authorization, component, range, Strain, time, reaction, and counter rules.

Ritual Authority accepts only a ritual already in the campaign's ritual catalogue. Supported actions are beginGroupRitual, resolveGroupContribution, beginSoloRitual, completeStage, beginNextStage, protectCheckpoint, applyInterruption, and endRitual. For group setup, supply ritualId and an assignments object mapping each required role ID to a distinct present, willing, qualified NPC ID. Solo continuity still requires the ritual entry's explicit single-caster eligibility metadata.

Arcane Architect proposals require at least two mandatory participant roles and an explicit stage/interruption map. Catalogue entry can enable the existing multi-participant ritual lifecycle. It does not make the ritual solo-eligible and does not automatically resolve the ritual's effect; normal scene adjudication remains required.

## Example: submit an activation

A request body is only the JSON object, not an outer abilityId wrapper. The panel sends the chosen ability ID and that request through the campaign command pipeline. For example, a Battlefield Reader request might be:

~~~json
{
  "targetId": "present-opponent-id",
  "question": "What repeated tactical commitment is visible in the exchange?"
}
~~~

An error is normally a useful rules gate: it can mean the ability is not owned, a required record is absent, the use has already been spent, or the relevant subsystem is not in a valid state.


## Ownership is checked at the command boundary

Ownership is enforced in both the canonical campaign command path and the persistence ability dispatcher. Calling the lower-level dispatcher directly does not bypass the purchase requirement. All Ritual Authority operations — group/solo ritual start, contribution resolution, stage completion/advance, checkpoint protection, interruption and ending a ritual instance — require the active character to own `ritualAuthority`.
