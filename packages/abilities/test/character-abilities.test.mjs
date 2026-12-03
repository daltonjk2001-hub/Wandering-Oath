import test from "node:test";
import assert from "node:assert/strict";
import { createCampaignState } from "../../core/src/campaign-state.mjs";
import { ABILITY_CATALOGUE } from "../../core/src/progression.mjs";
import { reduceCampaignCommand } from "../../core/src/campaign-reducer.mjs";
import {
  EXECUTABLE_ABILITY_IDS,
  activateCharacterAbility,
  evaluateCharacterAbilityMonitors,
} from "../src/character-abilities.mjs";

let sequence = 0;
function campaign() {
  sequence += 1;
  const state = createCampaignState({
    campaignId:"stage35-" + sequence,
    campaignName:"Stage 35 Test",
    characterName:"Test Character",
    archetype:"scout",
    seed:1234 + sequence,
  });
  state.chapter.active = true;
  state.scene.status = "active";
  state.activeCharacter.ownedAbilities = [...EXECUTABLE_ABILITY_IDS];
  state.abilityState.ownedAbilities = [...EXECUTABLE_ABILITY_IDS];
  state.resourceState.expeditionSupplies = { food:4, water:4, fuel:2, medicine:1 };
  return state;
}
function activate(state, abilityId, request = {}) {
  return activateCharacterAbility(state, { abilityId, request });
}
function npc(id, name) {
  return { id, name, role:"Local contact", present:true, willing:true, capable:false, attributes:{Presence:2,Awareness:2}, skills:{Persuasion:1} };
}
function relationship(id, npcId, npcName) {
  return {
    id, npcId, npcName, subjectId:"pc-" + id.split("-")[0], subjectName:"Test Character",
    attitude:0, trust:1, motives:[], limits:[], obligations:[], knowledge:[],
    contact:{role:"Quartermaster",access:"Can introduce the character to ordinary local suppliers.",willingness:"cautious",cost:"A fair exchange"},
    history:[],
  };
}

test("Stage 35 exposes a unique executable handler for every catalogue ability", () => {
  assert.equal(ABILITY_CATALOGUE.length, 25);
  assert.equal(EXECUTABLE_ABILITY_IDS.length, 25);
  assert.equal(new Set(EXECUTABLE_ABILITY_IDS).size, 25);
  assert.deepEqual([...EXECUTABLE_ABILITY_IDS].sort(), ABILITY_CATALOGUE.map(row => row.id).sort());
});

test("all ability activation is ownership-gated", () => {
  const state = campaign();
  state.activeCharacter.ownedAbilities = [];
  const result = activate(state, "combatReadiness", {});
  assert.equal(result.allowed, false);
  assert.equal(result.code, "ability-not-owned");
});

test("Combat Readiness readies a carried weapon and combatants inherit its real profile", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({ id:"sword",name:"Quay Sword",category:"weapon",quantity:1,bulk:2,equipped:false,condition:"intact" });
  const result = activate(state, "combatReadiness", { weaponItemId:"sword",weaponProfile:"standard",stance:"Guarded stance" });
  assert.equal(result.allowed, true);
  assert.equal(inventory.items[0].equipped, true);
  assert.equal(state.activeCharacter.combatProfile.weapon.name, "Quay Sword");
  const started = reduceCampaignCommand(state, { type:"startEncounter", payload:{} });
  assert.equal(started.allowed, true);
  assert.equal(state.encounter.participants[0].weapon.name, "Quay Sword");
  assert.equal(state.encounter.participants[0].weapon.impact, 2);
});

test("Battlefield Reader requires an observed exchange and reports only logged conduct", () => {
  const state = campaign();
  const pcId = state.activeCharacter.id;
  state.encounter = {
    id:"enc-1",active:true,participants:[{id:"guard-1",kind:"npc",name:"Harbor Guard"}],
    combatLog:[
      {attackerId:"guard-1",attackerName:"Harbor Guard",targetId:pcId,targetName:"Test Character",weapon:{name:"Spear",range:"melee"}},
      {attackerId:pcId,attackerName:"Test Character",targetId:"guard-1",targetName:"Harbor Guard",weapon:{name:"Sword",range:"melee"}},
      {attackerId:"guard-1",attackerName:"Harbor Guard",targetId:pcId,targetName:"Test Character",weapon:{name:"Spear",range:"melee"}},
    ],
  };
  const result = activate(state, "battlefieldReader", { targetId:"guard-1" });
  assert.equal(result.allowed, true);
  assert.match(result.reading.observation, /repeated melee actions/);
  assert.equal(result.hiddenMotivesRevealed, false);
});

test("Pack Protocol retrieves only a prepared item and spends once per scene", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({ id:"lantern",name:"Covered Lantern",category:"gear",quantity:1,bulk:1,condition:"intact" });
  assert.equal(activate(state,"packProtocol",{action:"prepare",itemIds:["lantern"]}).allowed,true);
  assert.equal(activate(state,"packProtocol",{action:"retrieve",itemId:"lantern"}).allowed,true);
  const second = activate(state,"packProtocol",{action:"retrieve",itemId:"lantern"});
  assert.equal(second.allowed,false);
  assert.equal(second.code,"ability-use-already-spent");
  assert.equal(inventory.items[0].quantity,1);
});

test("Expedition Routine warns once when a tracked supply threshold is reached", () => {
  const state = campaign();
  const rest = reduceCampaignCommand(state,{type:"takeRest",payload:{restId:"safe-rest-1",hours:1,safe:true,uninterrupted:true}});
  assert.equal(rest.allowed,true);
  const established = activate(state,"expeditionRoutine",{metric:"water",threshold:2,context:"safeRest",restId:"safe-rest-1"});
  assert.equal(established.allowed,true);
  assert.equal(evaluateCharacterAbilityMonitors(state,"test-before"),null);
  state.resourceState.expeditionSupplies.water = 2;
  const warning = evaluateCharacterAbilityMonitors(state,"supply-consumption");
  assert.equal(warning.metric,"water");
  assert.equal(warning.currentValue,2);
  const count = state.domainEvents.filter(row=>row.type==="ExpeditionRoutineWarning").length;
  evaluateCharacterAbilityMonitors(state,"repeat-check");
  assert.equal(state.domainEvents.filter(row=>row.type==="ExpeditionRoutineWarning").length,count);
});

test("Remote Outfitter records access without creating free stock", () => {
  const state = campaign();
  const before = structuredClone(state.resourceState.expeditionSupplies);
  state.journal.push({kind:"world",text:"Lantern Quay Market has stalls selling ordinary food, water, and fuel."});
  const result = activate(state,"remoteOutfitter",{
    settledRegion:true,supplyNetworkKnown:true,settledPlace:state.scene.location,sourceType:"market",
    sourceName:"Lantern Quay Market",accessBasis:"A public market operates in this settled harbor.",
    localAvailabilityBasis:"Market stalls and listed vendors were encountered.",
    supplyTypes:["food","water"],
  });
  assert.equal(result.allowed,true);
  assert.deepEqual(state.resourceState.expeditionSupplies,before);
  assert.equal(result.lead.suppliesCreated,0);
});

test("Uncharted Passage uses recorded clues and is once per active session", () => {
  const state = campaign();
  state.journal.push({kind:"world",text:"The old cairns point inland."});
  const request = { clues:["The old cairns point inland.","A damaged survey marker names the northern ridge."],approach:"Follow the cairns to the ridge before committing.",uncertainty:"The marker may predate the latest landslide." };
  assert.equal(activate(state,"unchartedPassage",request).allowed,true);
  const second = activate(state,"unchartedPassage",request);
  assert.equal(second.allowed,false);
  assert.equal(second.code,"ability-use-already-spent");
});

test("Etiquette requires a matching encounter record", () => {
  const state = campaign();
  state.journal.push({ kind:"note",text:"The Harbor Registry requires visitors to wait for the bell before speaking." });
  const result = activate(state,"etiquette",{
    cultureOrInstitution:"Harbor Registry",
    protocol:"Wait for the bell before addressing the clerk.",
    evidence:"Harbor Registry requires visitors to wait for the bell",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.protocolRecord.protocol,"Wait for the bell before addressing the clerk.");
});

test("Negotiation Pivot records a bounded alternative without granting a concession", () => {
  const state = campaign();
  state.socialChecks.push({
    id:"social-1",npcId:"npc-1",otherSideWants:"Payment before travel.",
    otherSideFears:"Being left responsible for the cargo.",outcome:"partial",
  });
  const result = activate(state,"negotiationPivot",{
    socialCheckId:"social-1",coreRequest:"Secure passage before nightfall.",
    alternativeTerm:"Pay half now and the balance when the cargo reaches the quay.",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.pivot.evaluation,"awaiting-normal-NPC-response");
  const repeated = activate(state,"negotiationPivot",{
    socialCheckId:"social-1",coreRequest:"Secure passage before nightfall.",
    alternativeTerm:"Post a bond instead of an upfront payment.",
  });
  assert.equal(repeated.allowed,false);
  assert.equal(repeated.code,"ability-use-already-spent");
});

test("Networked Contact requires an established recorded intermediary", () => {
  const state = campaign();
  state.npcRoster.push(npc("npc-1","Mara"));
  state.relationships.push({
    id:"rel-1",npcId:"npc-1",npcName:"Mara",subjectId:state.activeCharacter.id,
    contact:{role:"Quartermaster",access:"Can introduce ordinary suppliers.",willingness:"cautious",cost:"A fair exchange"},
  });
  const result = activate(state,"networkedContact",{relationshipId:"rel-1",purpose:"Find ordinary food and lamp oil suppliers."});
  assert.equal(result.allowed,true);
  assert.equal(result.contactLead.npcName,"Mara");
  assert.equal(result.contactLead.cooperationGuaranteed,false);
});

test("Broker Network requires two distinct potentially receptive recorded parties", () => {
  const state = campaign();
  state.npcRoster.push(npc("npc-1","Mara"),npc("npc-2","Iven"));
  state.relationships.push(
    {id:"rel-1",npcId:"npc-1",npcName:"Mara",subjectId:state.activeCharacter.id,contact:{role:"Quartermaster",access:"Harbor stores",willingness:"cautious"}},
    {id:"rel-2",npcId:"npc-2",npcName:"Iven",subjectId:state.activeCharacter.id,contact:{role:"Sailmaker",access:"Vessel owners",willingness:"willing"}},
  );
  const result = activate(state,"brokerNetwork",{
    relationshipIds:["rel-1","rel-2"],purpose:"Arrange a repair-supplies exchange.",
    sharedTerms:"Ordinary repair stock at a fair price.",
    firstPartyTerms:"Payment on delivery.",secondPartyTerms:"Verified stock before payment.",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.meeting.attendanceConfirmed,false);
  assert.equal(result.meeting.agreementConfirmed,false);
});

test("Coalition Architect requires evidence in each faction's recorded goals and respects consent", () => {
  const state = campaign();
  state.currentArcId = "harbor-arc";
  state.factions.push(
    {id:"f1",name:"Dock Guild",goals:"Keep the eastern harbor open for trade.",constraints:["No violence at the docks."],rivalries:[]},
    {id:"f2",name:"River Wardens",goals:"Keep the eastern harbor open for trade and protect river traffic.",constraints:["No forged permits."],rivalries:[]},
  );
  const result = activate(state,"coalitionArchitect",{
    arcId:"harbor-arc",factionIds:["f1","f2"],sharedObjective:"Keep the eastern harbor open for trade.",
    evidenceByFaction:[
      {factionId:"f1",evidence:"Keep the eastern harbor open for trade"},
      {factionId:"f2",evidence:"Keep the eastern harbor open for trade"},
    ],
  });
  assert.equal(result.allowed,true);
  assert.equal(result.coalition.status,"proposed-awaiting-faction-consent");
  assert.equal(result.coalition.factionResourcesGranted,false);
});

test("Improviser consumes ordinary materials and creates one scene-limited temporary aid", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({ id:"cloth",name:"Canvas Scrap",category:"material",materialGrade:"Common",quantity:2,bulk:1,condition:"intact",reservedQuantity:0 });
  const result = activate(state,"improviser",{
    name:"Temporary Rain Hood",function:"Keep light rain off a small bundle.",
    description:"A folded canvas wrap tied with a short cord.",
    materials:[{itemId:"cloth",quantity:1}],
  });
  assert.equal(result.allowed,true);
  assert.equal(inventory.items.find(row=>row.id==="cloth").quantity,1);
  assert.equal(result.aid.tags.includes("temporary"),true);
  assert.equal(result.aid.temporaryUntilSceneId,state.scene.id);
  assert.equal(result.aid.category,"gear");
});

test("Diagnostic Mind records a focused question tied to an actual examined target", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({id:"pump",name:"Hand Pump",category:"gear",quantity:1,bulk:2,condition:"damaged"});
  const result = activate(state,"diagnosticMind",{
    targetType:"item",targetId:"pump",evidence:["The handle catches halfway through its travel.","Water pressure drops after repeated strokes."],
    question:"Which observed component should be inspected first?",
  });
  assert.equal(result.allowed,true);
  assert.equal(result.diagnostic.answerStatus,"answered-from-recorded-evidence");
  assert.match(result.diagnostic.nextStep,/handle catches halfway through its travel/);
  assert.equal(result.diagnostic.hiddenFactsRevealed,false);
  const repeated = activate(state,"diagnosticMind",{
    targetType:"item",targetId:"pump",evidence:["The handle catches halfway through its travel."],
    question:"Which observed component should be inspected first?",
  });
  assert.equal(repeated.allowed,false);
  assert.equal(repeated.code,"ability-use-already-spent");
});

test("Field Engineer records a bounded adaptation and the campaign command advances actual four-hour watches", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({id:"kit",name:"Repair Kit",category:"tool",quantity:1,bulk:1,condition:"intact"});
  inventory.items.push({id:"sluice",name:"Manual Sluice Gate",category:"gear",quantity:1,bulk:4,condition:"damaged"});
  const before = state.worldTime.elapsedHours;
  const result = reduceCampaignCommand(state,{
    type:"activateCharacterAbility",
    payload:{abilityId:"fieldEngineer",request:{
      simpleNonmagical:true,magical:false,targetType:"item",targetId:"sluice",
      adaptation:"A removable lever extension using the existing mounting point.",
      limit:"Only works while the gate's original ratchet remains intact.",
      timeWatches:1,toolItemIds:["kit"],
    }},
  });
  assert.equal(result.allowed,true);
  assert.equal(state.worldTime.elapsedHours,before+4);
  assert.equal(state.fieldAdaptations[0].status,"temporary-adaptation");
});

test("Masterwork Planner attaches a bounded plan to an actual complex project", () => {
  const state = campaign();
  state.projects.push({
    id:"project-1",ownerId:state.activeCharacter.id,status:"prepared",projectClass:"Complex",
    totalWorkPoints:8,workPoints:0,
  });
  const result = activate(state,"masterworkPlanner",{
    projectId:"project-1",stages:["Inspect the frame","Replace the load-bearing bracket","Test the repaired assembly"],
    dependencies:[{fromStage:1,toStage:2,reason:"The bracket dimensions must be measured first."}],
    criticalMaterials:["Two steel brackets","Common repair stock"],
    failurePoints:["The frame may be warped.","The replacement bracket may not seat cleanly."],
  });
  assert.equal(result.allowed,true);
  assert.equal(state.projects[0].masterworkPlan.followed,false);
  assert.equal(state.projects[0].masterworkPlan.qualityNotGuaranteed,true);
});

test("Grand Innovator remains a proposal until its validation checklist is complete", () => {
  const state = campaign();
  const proposed = activate(state,"grandInnovator",{
    action:"propose",name:"Folded Rain Collector",function:"Collect runoff into a carried vessel.",
    materials:["Canvas","Cord","Small metal eyelets"],limits:["Works only in steady rain."],
    risks:["Wind may tear the canvas."],productionPath:["Cut the canvas","Fit eyelets","Tie the supports"],
  });
  assert.equal(proposed.allowed,true);
  assert.equal(proposed.proposal.usable,false);
  const reviewed = activate(state,"grandInnovator",{
    action:"validate",proposalId:proposed.proposal.id,
    review:{materialsReviewed:true,limitsReviewed:true,risksReviewed:true,productionPathReviewed:true,reviewerNote:"The proposal is bounded and uses ordinary materials."},
  });
  assert.equal(reviewed.allowed,true);
  assert.equal(reviewed.proposal.usable,false);
});

test("Spell Shaping alters presentation only; Magical Ward delegates to the standard casting engine", () => {
  const state = campaign();
  state.activeCharacter.knownSpells = ["aegis_ward"];
  const shaped = activate(state,"spellShaping",{spellId:"aegis_ward",presentation:"A translucent ring of harbor-blue light."});
  assert.equal(shaped.allowed,true);
  assert.equal(shaped.spellMechanicsChanged,false);
  const secondShape = activate(state,"spellShaping",{spellId:"aegis_ward",presentation:"A ring of pale silver runes."});
  assert.equal(secondShape.allowed,false);
  assert.equal(secondShape.code,"spell-presentation-already-shaped");
  const ward = activate(state,"magicalWard",{spellId:"aegis_ward",targetId:state.activeCharacter.id,stakes:"The party needs a brief ward before entering the exposed quay."});
  assert.equal(ward.allowed,true);
  assert.equal(ward.magicDispatch.type,"beginSpellCast");
  assert.equal(state.activeCharacter.strain,0);
});

test("Counterweave delegates to the normal counter-magic reaction procedure", () => {
  const state = campaign();
  state.activeCharacter.knownSpells = ["spellbreak"];
  state.magicState.pendingCast = { id:"cast-1",roll:{outcome:"success"},spell:{counterable:true} };
  const result = activate(state,"counterweave",{counterSpellId:"spellbreak",availableComponents:["verbal","somatic"]});
  assert.equal(result.allowed,true);
  assert.equal(result.magicDispatch.type,"counterSpell");
});

test("Arcane Architect records, validates, and catalogs only an explicitly reviewed framework", () => {
  const state = campaign();
  const proposal = activate(state,"arcaneArchitect",{
    action:"propose",name:"Lantern Warding Rite",scope:"Hold a threshold against one defined hostile intrusion.",
    components:["A marked lantern","Salted cord"],durationHours:2,strain:3,materialCosts:1,
    targetSuccesses:2,difficulty:"Difficult",effect:"A bounded ward at the marked threshold.",
    risks:["The ward can fail under sustained pressure."],participantRequirements:["A trained lead and a qualified ward anchor."],
    stages:["Mark the threshold","Bind the cord"],
    roles:[
      {id:"lead",mandatory:true,qualification:"ritual-lead",requiredContribution:"Mark and establish the threshold.",stageOrder:["stage-1"]},
      {id:"anchor",mandatory:true,qualification:"ward-anchor",requiredContribution:"Hold the ward boundary.",stageOrder:["stage-2"],handoffAfterRoles:["lead"]},
    ],
    interruptionTags:["disturbance"],stageLossByTag:{disturbance:["stage-1"]},
    counters:["Disrupt the marked cord."],
  });
  assert.equal(proposal.allowed,true);
  const validation = activate(state,"arcaneArchitect",{
    action:"validate",proposalId:proposal.proposal.id,
    review:{scopeApproved:true,costsApproved:true,componentsApproved:true,risksApproved:true,countersApproved:true,reviewerNote:"Scope and costs remain bounded."},
  });
  assert.equal(validation.allowed,true);
  const catalogued = activate(state,"arcaneArchitect",{
    action:"enterCatalogue",proposalId:proposal.proposal.id,confirmCatalogueEntry:true,
  });
  assert.equal(catalogued.allowed,true);
  assert.equal(state.magicState.ritualCatalogue.length,1);
  assert.equal(state.magicState.ritualCatalogue[0].operational,true);
  assert.equal(state.magicState.ritualCatalogue[0].singleCasterEligible,false);
  assert.equal(state.magicState.ritualCatalogue[0].multiParticipantRoles.length,2);
  state.npcRoster.push(
    {id:"lead-ritualist",name:"Lead Ritualist",present:true,willing:true,capable:true,qualifications:["ritual-lead"]},
    {id:"ward-anchor",name:"Ward Anchor",present:true,willing:true,capable:true,qualifications:["ward-anchor"]},
  );
  const begun = activate(state,"ritualAuthority",{
    action:"beginGroupRitual",ritualId:proposal.proposal.id,
    assignments:{lead:"lead-ritualist",anchor:"ward-anchor"},
  });
  assert.equal(begun.allowed,true);
  assert.equal(begun.code,"group-ritual-started");
  assert.equal(state.abilityState.ritualInstances[proposal.proposal.id].mode,"group");
});


test("Improviser aid is removed from inventory and marked expired when its scene ends", () => {
  const state = campaign();
  const inventory = state.resourceState.inventories[state.activeCharacter.id];
  inventory.items.push({id:"canvas",name:"Canvas Scrap",category:"material",materialGrade:"Common",quantity:1,bulk:1,condition:"intact"});
  const result = activate(state,"improviser",{
    name:"Temporary Rain Hood",function:"Keep light rain off a bundle.",
    description:"A folded canvas cover.",materials:[{itemId:"canvas",quantity:1}],
  });
  assert.equal(result.allowed,true);
  state.scene.status = "completed";
  evaluateCharacterAbilityMonitors(state,"scene-ended");
  assert.equal(inventory.items.some(row=>row.id===result.aid.id),false);
  assert.equal(state.improvisedAids[0].status,"expired");
  assert.equal(state.domainEvents.some(row=>row.type==="ImprovisedAidExpired"),true);
});


test("Coordinated Assault respects the live NPC turn order and already-spent Main Action", () => {
  const state = campaign();
  const pcId = state.activeCharacter.id;
  state.npcRoster.push({
    id:"spent-ally",name:"Spent Ally",present:true,willing:true,capable:true,
    canActBeforeOpeningExpires:true,followingPlan:false,qualifications:[],
  });
  state.encounter = {
    id:"enc-live",active:true,status:"active",round:1,
    turnOrder:[pcId,"spent-ally"],activeActorId:pcId,turnIndex:0,
    participants:[{id:"spent-ally",kind:"npc",actions:{mainActionAvailable:false}}],
    combatLog:[],
  };
  state.abilityState.opening = {
    active:true,createdByResolvedPcAction:true,createdRound:1,expiresAtRound:1,
  };
  const result = activate(state,"coordinatedAssault",{
    mode:"group",encounterId:"enc-live",round:1,allyId:"spent-ally",checkOutcome:"success",
  });
  assert.equal(result.allowed,false);
  assert.equal(result.code,"ally-cannot-act-in-window");
  assert.equal(state.abilityState.useLedger.encounter?.["enc-live"]?.coordinatedAssault,undefined);
});


test("Expedition Logistics delegates to and updates the recorded campaign travel supply ledger", () => {
  const state = campaign();
  const donor = npc("donor","Supply Donor");
  const recipient = npc("recipient","Supply Recipient");
  state.npcRoster.push(donor,recipient);
  const prepared = reduceCampaignCommand(state,{
    type:"prepareTravelLeg",
    payload:{
      travelLegId:"stage35-travel-1",
      supplyUnits:[{
        id:"supply-unit-1",ownerId:"donor",currentUse:"cook",
        compatibleUses:["cook","water"],accessible:true,status:"available",
      }],
    },
  });
  assert.equal(prepared.allowed,true);
  const started = reduceCampaignCommand(state,{type:"startTravelLeg",payload:{}});
  assert.equal(started.allowed,true);
  const result = activate(state,"expeditionLogistics",{
    action:"groupReallocation",donorId:"donor",recipientId:"recipient",
    unitId:"supply-unit-1",newUse:"water",needForeseeable:true,
  });
  assert.equal(result.allowed,true);
  assert.equal(result.code,"group-supply-transferred");
  assert.equal(state.travel.activeLeg.supplyUnits[0].ownerId,"recipient");
  assert.equal(state.abilityState.supplyUnits[0].currentUse,"water");
});


test("Expedition Logistics solo contingency can only redirect at the recorded Travel Watch transition", () => {
  const state = campaign();
  const prepared = reduceCampaignCommand(state,{
    type:"prepareTravelLeg",
    payload:{
      travelLegId:"stage35-solo-travel",
      origin:"Lantern Quay",destination:"North Ridge",estimatedWatches:2,
      supplyUnits:[{
        id:"pc-unit",ownerId:state.activeCharacter.id,currentUse:"cook",
        compatibleUses:["cook","water"],accessible:true,status:"available",
      }],
    },
  });
  assert.equal(prepared.allowed,true);
  const designation = activate(state,"expeditionLogistics",{
    action:"designateSoloContingency",unitId:"pc-unit",originalUse:"cook",fallbackUse:"water",
  });
  assert.equal(designation.allowed,true);
  const started = reduceCampaignCommand(state,{type:"startTravelLeg",payload:{}});
  assert.equal(started.allowed,true);
  const beforeWatch = activate(state,"expeditionLogistics",{
    action:"executeSoloContingency",needForeseeable:true,atTravelWatchTransition:true,
  });
  assert.equal(beforeWatch.allowed,false);
  assert.equal(beforeWatch.code,"not-travel-watch-transition");
  const watch = reduceCampaignCommand(state,{
    type:"advanceTravelWatch",payload:{watchId:"stage35-watch-1"},
  });
  assert.equal(watch.allowed,true);
  const redirected = activate(state,"expeditionLogistics",{
    action:"executeSoloContingency",needForeseeable:true,atTravelWatchTransition:false,
  });
  assert.equal(redirected.allowed,true);
  assert.equal(redirected.code,"solo-contingency-reallocated");
  assert.equal(state.travel.activeLeg.supplyUnits[0].currentUse,"water");
});


test("Battlefield Maestro requires a plan saved before the obstacle appears in a later player action", () => {
  const state = campaign();
  const planRequest = {
    action:"preparePlan",mode:"solo",objectiveId:"cross-the-north-quay",
    establishedSequence:["Reach the quay steps","Cross the narrow service bridge","Leave by the north gate"],
    anticipatedObstacleIds:["collapsed-gate"],
    contingencies:{
      "collapsed-gate":{description:"Use the western service stair and preserve the northbound objective."},
    },
  };
  const prepared = reduceCampaignCommand(state,{
    type:"activateCharacterAbility",payload:{abilityId:"battlefieldMaestro",request:planRequest},
  });
  assert.equal(prepared.allowed,true);
  const planId = prepared.abilityResult.plan.id;
  const premature = reduceCampaignCommand(state,{
    type:"activateCharacterAbility",
    payload:{abilityId:"battlefieldMaestro",request:{
      action:"declareContingency",planId,obstacleId:"collapsed-gate",
      obstacleEvidence:"The collapsed gate blocks the quay.",
    }},
  });
  assert.equal(premature.allowed,false);
  assert.equal(premature.code,"obstacle-not-recorded-after-plan");
  state.journal.push({
    id:"player-obstacle-1",kind:"player",sceneId:state.scene.id,
    text:"The collapsed gate blocks the quay, and the northbound route is cut off.",
    at:new Date().toISOString(),
  });
  const declared = reduceCampaignCommand(state,{
    type:"activateCharacterAbility",
    payload:{abilityId:"battlefieldMaestro",request:{
      action:"declareContingency",planId,obstacleId:"collapsed-gate",
      obstacleEvidence:"The collapsed gate blocks the quay",
    }},
  });
  assert.equal(declared.allowed,true);
  assert.equal(declared.code,"battlefield-contingency-declared");
  assert.equal(state.abilityState.tacticalPlans[0].status,"contingency-declared");
  assert.equal(declared.abilityResult.obstacleResolvedAutomatically,false);
});
