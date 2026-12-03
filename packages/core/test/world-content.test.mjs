import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CONTENT_TYPES, DEFAULT_WORLD_CONTENT_PACK_ID, WORLD_CONTENT_PACKS,
  getWorldContentPack, getWorldContentRecord, listWorldContentRecords,
  validateWorldContentPack, validateWorldContentRecord,
} from "../../content/src/world-content-library.mjs";
import { createCampaignState } from "../src/campaign-state.mjs";
import { buildWorldContentDirectorContext, syncWorldLocationToScene } from "../src/world-content-engine.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";

let tempDir;
let serial=0;
test.beforeEach(async()=>{tempDir=await mkdtemp(join(tmpdir(),"wandering-oath-world-content-"));});
test.afterEach(async()=>{await rm(tempDir,{recursive:true,force:true});});
function buildService(){return new RpgCommandService(new JsonFileCampaignStore(tempDir),{initialStateFactory:()=>{throw new Error("An existing campaign should be loaded from the store.");}});}
async function newCampaign(archetype="scout") {
  serial+=1;
  const campaignId="world-content-"+serial;
  const state=createCampaignState({campaignId,campaignName:"World Content Test",characterName:"Ilyra",archetype,seed:12345});
  const service=buildService();
  const created=await service.createCampaign(state);
  assert.equal(created.allowed,true);
  return {campaignId,service};
}
async function dispatch(service,campaignId,type,payload={}) {
  const loaded=await service.load(campaignId);
  return service.dispatch(campaignId,type,payload,loaded.revision);
}

test("the Meridian Coast content pack validates all nine categories and stable cross-references",()=>{
  assert.equal(DEFAULT_WORLD_CONTENT_PACK_ID,"meridian-coast");
  const pack=getWorldContentPack();
  const result=validateWorldContentPack(pack);
  assert.equal(result.valid,true,result.errors.join("\n"));
  assert.deepEqual(CONTENT_TYPES,["locations","npcs","creatures","items","encounters","quests","rumors","worldEvents","factions"]);
  for(const type of CONTENT_TYPES) {
    assert.ok(Array.isArray(pack.records[type]),type+" category exists");
    assert.ok(pack.records[type].length>0,type+" has reusable records");
    assert.equal(new Set(pack.records[type].map(row=>row.id)).size,pack.records[type].length,type+" IDs are unique");
  }
  const allIds=CONTENT_TYPES.flatMap(type=>pack.records[type].map(row=>row.id));
  assert.equal(new Set(allIds).size,allIds.length,"content IDs are globally unique");
  assert.ok(getWorldContentRecord("locations","loc-lantern-quay"));
  assert.equal(getWorldContentRecord("npcs","npc-mara-vell").role,"Ferrymaster");
  assert.equal(listWorldContentRecords({type:"creatures",tags:["marsh"]}).length,2);
  assert.equal(listWorldContentRecords({query:"archive"}).some(row=>row.name==="The Silt Archive"),true);
});

test("schema validation rejects malformed records, duplicate IDs, and missing references",()=>{
  const invalidLocation={
    id:"bad-location",name:"Broken Location",summary:"Bad",tags:[],region:"Coast",
    description:"A broken entry.",features:[],hazards:[],connectedLocationIds:["missing-place"],
  };
  const bad=validateWorldContentRecord("locations",invalidLocation,{knownIdsByType:{locations:["loc-lantern-quay"]}});
  assert.equal(bad.valid,false);
  assert.equal(bad.code,"content-reference-missing");
  const pack=getWorldContentPack();
  pack.records.locations.push(structuredClone(pack.records.locations[0]));
  const duplicate=validateWorldContentPack(pack);
  assert.equal(duplicate.valid,false);
  assert.ok(duplicate.errors.some(error=>error.includes("Duplicate content ID")));
  assert.equal(validateWorldContentRecord("npcs",{id:"short",name:"NPC",summary:"No role",tags:[]}).valid,false);
});

test("new campaigns seed a content pack, starting location, and first quest without spawning world entities or granting items",async()=>{
  const {campaignId,service}=await newCampaign();
  const loaded=await service.load(campaignId);
  const state=loaded.state,c=state.worldContent;
  assert.equal(c.packId,"meridian-coast");
  assert.equal(c.packVersion,"1.0.0");
  assert.equal(c.currentLocationId,"loc-lantern-quay");
  assert.equal(c.instances.locations[0].status,"current");
  assert.equal(c.instances.quests[0].contentId,"quest-bell-sequence");
  assert.equal(c.questProgress["quest-bell-sequence"].status,"active");
  assert.equal(state.npcRoster.length,0);
  assert.equal(state.factions.length,0);
  assert.equal(state.encounter,null);
  assert.equal(state.resourceState.inventories[state.activeCharacter.id].items.length,0);
  assert.equal(state.party.length,0);
});

test("NPCs, creatures, factions, and encounters instantiate into their authoritative campaign systems",async()=>{
  const {campaignId,service}=await newCampaign();
  const npc=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"npcs",contentId:"npc-mara-vell"});
  assert.equal(npc.allowed,true,npc.message);
  assert.equal(npc.entity.sourceContentId,"npc-mara-vell");
  assert.equal(npc.entity.role,"Ferrymaster");
  let loaded=await service.load(campaignId);
  assert.equal(loaded.state.npcRoster.length,1);
  assert.equal(loaded.state.relationships.length,0,"content instantiation does not fabricate a relationship");
  assert.equal(loaded.state.party.length,0);
  const creature=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"creatures",contentId:"creature-glassback-crab"});
  assert.equal(creature.allowed,true,creature.message);
  assert.equal(creature.entity.entityType,"creature");
  assert.equal(creature.entity.capable,true);
  const faction=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"factions",contentId:"faction-lantern-compact"});
  assert.equal(faction.allowed,true,faction.message);
  assert.equal(faction.entity.standing,0);
  assert.equal(faction.entity.sourceContentId,"faction-lantern-compact");
  assert.deepEqual(faction.entity.memberNpcIds,[npc.entity.id],"instantiated faction links already-instantiated members");
  const encounter=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"encounters",contentId:"encounter-quay-crowd"});
  assert.equal(encounter.allowed,true,encounter.message);
  loaded=await service.load(campaignId);
  assert.equal(loaded.state.encounter,null,"a prepared encounter does not start initiative automatically");
  assert.equal(loaded.state.npcRoster.length,2);
  assert.equal(loaded.state.factions.length,1);
  assert.equal(loaded.state.party.length,0);
  assert.equal((await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"npcs",contentId:"npc-mara-vell"})).code,"world-content-already-instantiated");
});

test("world items are location-bound and transfer into the existing inventory ledger exactly once",async()=>{
  const {campaignId,service}=await newCampaign();
  assert.equal((await dispatch(service,campaignId,"claimWorldContentItem",{contentId:"item-signal-lantern",operationId:"claim-before"})).allowed,false);
  const added=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"items",contentId:"item-signal-lantern"});
  assert.equal(added.allowed,true,added.message);
  const first=await dispatch(service,campaignId,"claimWorldContentItem",{contentId:"item-signal-lantern",operationId:"claim-lantern"});
  assert.equal(first.allowed,true,first.message);
  assert.equal(first.item.name,"Signal Lantern");
  const loaded=await service.load(campaignId);
  const inventory=loaded.state.resourceState.inventories[loaded.state.activeCharacter.id];
  assert.equal(inventory.items.length,1);
  assert.equal(inventory.items[0].toolKind,"signal-lantern");
  const second=await dispatch(service,campaignId,"claimWorldContentItem",{contentId:"item-signal-lantern",operationId:"claim-lantern-again"});
  assert.equal(second.allowed,false);
  assert.equal(second.code,"world-item-unavailable");
  assert.equal((await service.load(campaignId)).state.resourceState.inventories[loaded.state.activeCharacter.id].items.length,1);
  const remote=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"items",contentId:"item-tideglass-vial"});
  assert.equal(remote.allowed,true);
  const blockedRemote=await dispatch(service,campaignId,"claimWorldContentItem",{contentId:"item-tideglass-vial",operationId:"claim-remote-vial"});
  assert.equal(blockedRemote.allowed,false);
  assert.equal(blockedRemote.code,"world-item-not-at-location");
});

test("quest progression requires an existing event, exact active objective, evidence tags, and a matching location",async()=>{
  const {campaignId,service}=await newCampaign();
  const loaded=await service.load(campaignId);
  const sourceEventId=loaded.state.domainEvents[0].id;
  const missing=await dispatch(service,campaignId,"updateWorldQuest",{contentId:"quest-bell-sequence",operation:"complete-objective",objectiveId:"objective-bell-observe",sourceEventId:"missing-event",evidenceTags:["observation"]});
  assert.equal(missing.code,"world-quest-evidence-required");
  const tags=await dispatch(service,campaignId,"updateWorldQuest",{contentId:"quest-bell-sequence",operation:"complete-objective",objectiveId:"objective-bell-observe",sourceEventId,evidenceTags:["comparison"]});
  assert.equal(tags.code,"world-quest-evidence-tags-missing");
  const complete=await dispatch(service,campaignId,"updateWorldQuest",{contentId:"quest-bell-sequence",operation:"complete-objective",objectiveId:"objective-bell-observe",sourceEventId,evidenceTags:["observation"]});
  assert.equal(complete.allowed,true,complete.message);
  assert.equal(complete.progress.objectiveStates["objective-bell-compare"],"active");
  const reused=await dispatch(service,campaignId,"updateWorldQuest",{contentId:"quest-bell-sequence",operation:"complete-objective",objectiveId:"objective-bell-compare",sourceEventId,evidenceTags:["comparison"]});
  assert.equal(reused.code,"world-quest-evidence-reused");
  await dispatch(service,campaignId,"startSession");
  const arrived=await dispatch(service,campaignId,"beginScene",{title:"At Tidewatch",location:"Tidewatch Station",objective:"Compare the bell timing with the watchstation signal.",pressure:"The next tide is approaching.",confirmTransition:true});
  assert.equal(arrived.allowed,true,arrived.message);
  const afterArrival=await service.load(campaignId);
  assert.equal(afterArrival.state.worldContent.currentLocationId,"loc-tidewatch");
  const secondEvent=afterArrival.state.domainEvents.at(-1).id;
  const second=await dispatch(service,campaignId,"updateWorldQuest",{contentId:"quest-bell-sequence",operation:"complete-objective",objectiveId:"objective-bell-compare",sourceEventId:secondEvent,evidenceTags:["comparison"]});
  assert.equal(second.allowed,true,second.message);
  assert.equal(second.progress.objectiveStates["objective-bell-warn"],"active");
});

test("rumors stay unverified, and world events require explicit source-backed state transitions",async()=>{
  const {campaignId,service}=await newCampaign();
  const initial=await service.load(campaignId);
  const sourceEventId=initial.state.domainEvents[0].id;
  const rumor=await dispatch(service,campaignId,"discoverWorldRumor",{contentId:"rumor-early-bell",sourceEventId});
  assert.equal(rumor.allowed,true,rumor.message);
  assert.equal(rumor.discovery.truthStatus,"unverified");
  const duplicate=await dispatch(service,campaignId,"discoverWorldRumor",{contentId:"rumor-early-bell",sourceEventId});
  assert.equal(duplicate.code,"world-rumor-already-known");
  const addEvent=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"worldEvents",contentId:"event-bell-signal-drift"});
  assert.equal(addEvent.allowed,true,addEvent.message);
  const before=await service.load(campaignId);
  const clocks=structuredClone(before.state.clocks),factions=structuredClone(before.state.factions),time=structuredClone(before.state.worldTime);
  const invalid=await dispatch(service,campaignId,"resolveWorldEvent",{contentId:"event-bell-signal-drift",operation:"trigger",sourceEventId:"missing-event"});
  assert.equal(invalid.code,"world-event-source-required");
  const triggered=await dispatch(service,campaignId,"resolveWorldEvent",{contentId:"event-bell-signal-drift",operation:"trigger",sourceEventId,notes:"A verified bell discrepancy was recorded."});
  assert.equal(triggered.allowed,true,triggered.message);
  const after=await service.load(campaignId);
  assert.equal(after.state.worldContent.worldEventStates["event-bell-signal-drift"].status,"triggered");
  assert.deepEqual(after.state.clocks,clocks);
  assert.deepEqual(after.state.factions,factions);
  assert.deepEqual(after.state.worldTime,time);
  const context=buildWorldContentDirectorContext(after.state);
  assert.equal(context.rumors[0].truthStatus,"unverified");
  assert.ok(context.activeEvents.some(row=>row.id==="event-bell-signal-drift"));
});

test("custom campaign content uses the shared schema and rejects dangling references",async()=>{
  const {campaignId,service}=await newCampaign();
  const valid=await dispatch(service,campaignId,"createWorldContentRecord",{contentType:"locations",record:{
    id:"custom-stone-bridge",name:"Stone Bridge",summary:"A narrow crossing above the lower channel.",tags:["bridge","crossing"],
    region:"Meridian Coast",description:"A worn stone bridge with two narrow parapets.",features:["Low parapets"],hazards:["Loose stones"],connectedLocationIds:["loc-lantern-quay"],
  }});
  assert.equal(valid.allowed,true,valid.message);
  assert.equal(valid.record.id,"custom-stone-bridge");
  const invalid=await dispatch(service,campaignId,"createWorldContentRecord",{contentType:"locations",record:{
    id:"custom-missing-link",name:"Broken Link",summary:"A location with a dangling exit.",tags:[],
    region:"Meridian Coast",description:"A path nowhere.",features:[],hazards:[],connectedLocationIds:["not-in-library"],
  }});
  assert.equal(invalid.allowed,false);
  assert.equal(invalid.code,"content-reference-missing");
});

test("campaign content records and progress survive service reload and Director context excludes undiscovered rumors",async()=>{
  const {campaignId,service}=await newCampaign();
  const record=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"npcs",contentId:"npc-mara-vell"});
  assert.equal(record.allowed,true);
  const state=await service.load(campaignId);
  const context=buildWorldContentDirectorContext(state.state);
  assert.equal(context.currentLocation.name,"Lantern Quay");
  assert.equal(context.quests[0].id,"quest-bell-sequence");
  assert.ok(context.presentNpcs.some(row=>row.sourceContentId==="npc-mara-vell"));
  assert.equal(context.rumors.length,0,"undiscovered library rumors are not injected into player-facing Director context");
  const reload=await buildService().load(campaignId);
  assert.ok(reload.state.worldContent.instances.npcs.some(row=>row.contentId==="npc-mara-vell"));
  assert.equal(reload.state.worldContent.questProgress["quest-bell-sequence"].status,"active");
  assert.equal(reload.state.npcRoster[0].sourceContentId,"npc-joryn-reed");
});


test("non-Meridian settings do not automatically receive the Meridian Coast content pack",()=>{
  const state=createCampaignState({campaignId:"other-world",campaignName:"Elsewhere",characterName:"Ilyra",archetype:"scout",setting:"The Glass Kingdom",seed:5});
  assert.equal(state.worldContent.packId,null);
  assert.equal(state.worldContent.currentLocationId,null);
  assert.deepEqual(state.worldContent.enabledContentIds,[]);
  assert.deepEqual(listWorldContentRecords({packId:state.worldContent.packId}),[]);
});


test("content NPC and creature presence follows authored location and habitat records",async()=>{
  const {campaignId,service}=await newCampaign();
  const npc=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"npcs",contentId:"npc-joryn-reed"});
  assert.equal(npc.allowed,true);
  assert.equal(npc.entity.present,false,"the marsh guide is not physically present at Lantern Quay");
  const creature=await dispatch(service,campaignId,"instantiateWorldContent",{contentType:"creatures",contentId:"creature-glassback-crab"});
  assert.equal(creature.allowed,true);
  assert.equal(creature.entity.present,false,"the marsh creature is not physically present at Lantern Quay");
  let loaded=await service.load(campaignId);
  let context=buildWorldContentDirectorContext(loaded.state);
  assert.equal(context.presentNpcs.some(row=>row.sourceContentId==="npc-joryn-reed"),false);
  await dispatch(service,campaignId,"startSession");
  const arrival=await dispatch(service,campaignId,"beginScene",{title:"At the Reedglass",location:"Reedglass Crossing",objective:"Find the guide stakes.",pressure:"The water is rising.",confirmTransition:true});
  assert.equal(arrival.allowed,true,arrival.message);
  loaded=await service.load(campaignId);
  const joryn=loaded.state.npcRoster.find(row=>row.sourceContentId==="npc-joryn-reed");
  const crab=loaded.state.npcRoster.find(row=>row.sourceContentId==="creature-glassback-crab");
  assert.equal(joryn.present,true);
  assert.equal(crab.present,true);
  context=buildWorldContentDirectorContext(loaded.state);
  assert.equal(context.presentNpcs.some(row=>row.sourceContentId==="npc-joryn-reed"),true);
  assert.equal(context.creatures.some(row=>row.sourceContentId==="creature-glassback-crab"),true);
  assert.ok(context.contentIds.some(row=>row.type==="creatures"&&row.id===crab.id));
});


test("an arrived travel leg updates the content location from the destination rather than the previous scene",()=>{
  const state=createCampaignState({campaignId:"travel-arrival-content",campaignName:"Travel Arrival",characterName:"Ilyra",archetype:"scout",seed:7});
  state.travel.activeLeg={status:"arrived",destination:"Tidewatch Station"};
  const synced=syncWorldLocationToScene(state,{preferTravelArrival:true});
  assert.equal(synced,"loc-tidewatch");
  assert.equal(state.worldContent.currentLocationId,"loc-tidewatch");
  assert.equal(state.worldContent.currentLocationName,"Tidewatch Station");
  assert.equal(state.worldContent.instances.locations.find(row=>row.contentId==="loc-lantern-quay").status,"visited");
  assert.equal(state.worldContent.instances.locations.find(row=>row.contentId==="loc-tidewatch").status,"current");
});

test("an unregistered arrival keeps its actual label and clears a stale library-location ID",()=>{
  const state=createCampaignState({campaignId:"unknown-arrival-content",campaignName:"Unknown Arrival",characterName:"Ilyra",archetype:"scout",seed:7});
  state.travel.activeLeg={status:"arrived",destination:"The Glass Kingdom"};
  const synced=syncWorldLocationToScene(state,{preferTravelArrival:true});
  assert.equal(synced,null);
  assert.equal(state.worldContent.currentLocationId,null);
  assert.equal(state.worldContent.currentLocationName,"The Glass Kingdom");
});


test("a newly recorded scene location takes precedence over a stale arrived travel leg",()=>{
  const state=createCampaignState({campaignId:"new-scene-after-arrival",campaignName:"New Scene",characterName:"Ilyra",archetype:"scout",seed:7});
  state.travel.activeLeg={status:"arrived",destination:"Tidewatch Station"};
  state.scene.location="Lantern Quay";
  const synced=syncWorldLocationToScene(state,{preferTravelArrival:true});
  assert.equal(synced,"loc-lantern-quay");
  assert.equal(state.worldContent.currentLocationName,"Lantern Quay");
});

