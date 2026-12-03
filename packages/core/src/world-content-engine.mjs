import {
  CONTENT_TYPES, DEFAULT_WORLD_CONTENT_PACK_ID, getCampaignContentRecord,
  getWorldContentPack, createCampaignWorldContent, validateWorldContentPack,
  validateWorldContentRecord,
} from "../../content/src/world-content-library.mjs";
import { normalizeNpcCombatProfile } from "./combat-injury.mjs";
import { reduceResourceCommand } from "./resource-engine.mjs";

const ok=(code,message,extra={})=>({allowed:true,code,message,...extra});
const no=(code,message,extra={})=>({allowed:false,code,message,...extra});
const textOk=(value,max=500)=>typeof value==="string"&&value.trim().length>0&&value.length<=max;
const now=()=>new Date().toISOString();

function emit(state,type,summary,data={}) {
  state.eventSequence=(state.eventSequence??0)+1;
  const event={id:state.campaignId+":event:"+state.eventSequence,sequence:state.eventSequence,type,summary,data:structuredClone(data),at:now()};
  state.domainEvents??=[];state.domainEvents.push(event);state.meta.updatedAt=event.at;return event;
}
function note(state,kind,text,details={}) {
  state.journal??=[];
  const row={id:state.campaignId+":journal:"+(state.journal.length+1),kind,text,details:structuredClone(details),at:now(),sceneId:state.scene?.id??null,chapterId:state.chapter?.id??null};
  state.journal.push(row);if(state.journal.length>1000)state.journal.splice(0,state.journal.length-1000);return row;
}
export function ensureCampaignWorldContent(state) {
  if(!state.worldContent)state.worldContent=createCampaignWorldContent(state.meta?.setting??"The Meridian Coast",state.campaignId);
  const c=state.worldContent;
  c.instances??=Object.fromEntries(CONTENT_TYPES.map(type=>[type,[]]));
  c.customRecords??=Object.fromEntries(CONTENT_TYPES.map(type=>[type,[]]));
  c.enabledContentIds??=[];
  c.questProgress??={};c.rumorDiscoveries??=[];c.worldEventStates??={};c.revision??=0;
  for(const type of CONTENT_TYPES){c.instances[type]??=[];c.customRecords[type]??=[];}
  if(c.currentLocationName===undefined)c.currentLocationName=getCampaignContentRecord(c,"locations",c.currentLocationId)?.name??state.scene?.location??null;
  return c;
}
function knownIdsByType(contentState) {
  const pack=contentState.packId===null?null:getWorldContentPack(contentState.packId??DEFAULT_WORLD_CONTENT_PACK_ID);
  return Object.fromEntries(CONTENT_TYPES.map(type=>[type,[...(pack?.records?.[type]??[]),...(contentState.customRecords?.[type]??[])].map(row=>row.id)]));
}
function getRecord(state,type,id) {
  return getCampaignContentRecord(ensureCampaignWorldContent(state),type,id);
}
function hasSourceEvent(state,eventId) {
  return typeof eventId==="string"&&(state.domainEvents??[]).some(event=>event.id===eventId);
}
function instanceFor(contentState,type,contentId) {
  return (contentState.instances?.[type]??[]).find(row=>row.contentId===contentId)??null;
}
function makeInstance(state,type,record,{status="available",entityId=null,locationId=null}={}) {
  const c=ensureCampaignWorldContent(state);
  const defaultLocation=type==="locations"?record.id:type==="items"?(record.locationIds?.[0]??c.currentLocationId):c.currentLocationId;
  const row={id:state.campaignId+":content:"+type+":"+(c.instances[type].length+1),type,contentId:record.id,status,entityId,locationId:locationId??defaultLocation??null,createdAt:now(),updatedAt:now()};
  c.instances[type].push(row);c.revision+=1;c.updatedAt=row.updatedAt;return row;
}
function setInstanceStatus(state,instance,status) {
  instance.status=status;instance.updatedAt=now();
  const c=ensureCampaignWorldContent(state);c.revision+=1;c.updatedAt=instance.updatedAt;
}
function npcEntityId(state,record) {
  return state.campaignId+":npc:content:"+record.id;
}
function instantiateNpc(state,record,entityType="npc") {
  state.npcRoster??=[];
  const existing=state.npcRoster.find(row=>row.sourceContentId===record.id);
  if(existing)return {allowed:false,code:"world-content-already-instantiated",message:record.name+" is already in the campaign.",entity:existing};
  const id=npcEntityId(state,record);
  const isCreature=entityType==="creature";
  const contentState=ensureCampaignWorldContent(state);
  const relevantLocations=isCreature?(record.habitatLocationIds??[]):(record.locationIds??[]);
  const present=relevantLocations.length===0||relevantLocations.includes(contentState.currentLocationId);
  const combat=isCreature?normalizeNpcCombatProfile({
    attributes:record.attributes,skills:record.skills,weapon:record.weapon,
    passiveGuard:record.passiveGuard,armorProtection:record.armorProtection,
    rangeFromPc:"Near",behavior:"aggressive",
  }):null;
  const entity={
    id,name:record.name,role:isCreature?record.creatureType:record.role,
    entityType,sourceContentId:record.id,description:record.description,behavior:record.behavior??"",threat:record.threat??null,
    present,willing:false,capable:isCreature,canActBeforeOpeningExpires:true,
    followingPlan:false,qualifications:record.tags??[],injuries:[],
    motives:record.motives??[],limits:record.limits??[],knowledge:record.knowledge??[],
    locationIds:isCreature?(record.habitatLocationIds??[]):(record.locationIds??[]),
    factionContentIds:record.factionIds??[],
    magicAuthorization:{authorizationConfirmed:false,exceptionConfirmed:false,authorityRecord:null},
    attributes:combat?.attributes??{},skills:combat?.skills??{},combat,
  };
  state.npcRoster.push(entity);
  if(!isCreature)for(const faction of state.factions??[])if((record.factionIds??[]).includes(faction.sourceContentId)&&!faction.memberNpcIds.includes(entity.id))faction.memberNpcIds.push(entity.id);
  return {allowed:true,entity};
}
function instantiateFaction(state,record) {
  state.factions??=[];
  const existing=state.factions.find(row=>row.sourceContentId===record.id);
  if(existing)return {allowed:false,code:"world-content-already-instantiated",message:record.name+" is already a campaign faction.",entity:existing};
  const pack=getWorldContentPack(ensureCampaignWorldContent(state).packId);
  const npcRows=pack?.records?.npcs??[];
  const factionRows=pack?.records?.factions??[];
  const leadership=(record.leadershipNpcIds??[]).map(id=>npcRows.find(row=>row.id===id)?.name??id);
  const rivalries=(record.rivalFactionIds??[]).map(id=>factionRows.find(row=>row.id===id)?.name??id);
  const id=state.campaignId+":faction:content:"+record.id;
  const memberNpcIds=(state.npcRoster??[]).filter(npc=>(npc.factionContentIds??[]).includes(record.id)&&npc.entityType!=="creature").map(npc=>npc.id);
  const faction={
    id,name:record.name,identity:record.identity,goals:record.goals,methods:record.methods,
    reach:record.reach,leadership,internalGroups:[],rivalries,assets:structuredClone(record.assets??[]),
    constraints:structuredClone(record.constraints??[]),vulnerabilities:structuredClone(record.vulnerabilities??[]),
    knownRelationships:[],memberNpcIds,standing:0,publicReputation:record.publicReputation,
    goalClockIds:[],history:[],sourceContentId:record.id,createdAt:now(),updatedAt:now(),
  };
  state.factions.push(faction);return {allowed:true,entity:faction};
}
export function createCustomWorldContentRecord(state,type,sourceRecord) {
  const c=ensureCampaignWorldContent(state);
  if(!CONTENT_TYPES.includes(type)||!sourceRecord||typeof sourceRecord!=="object"||Array.isArray(sourceRecord))return no("custom-content-type-invalid","Choose one of the nine supported world-content categories and a record object.");
  const record={...structuredClone(sourceRecord),settingId:sourceRecord.settingId??c.settingId};
  if(record.settingId!==c.settingId)return no("custom-content-setting-mismatch","Campaign content must belong to the selected campaign setting.");
  const ids=knownIdsByType(c);
  const valid=validateWorldContentRecord(type,record,{knownIdsByType:ids});
  if(!valid.valid)return no(valid.code,valid.message);
  if(ids[type].includes(record.id)||CONTENT_TYPES.some(key=>key!==type&&ids[key].includes(record.id)))return no("custom-content-id-conflict","That content ID already exists in the selected library or campaign.");
  c.customRecords[type].push(record);c.revision+=1;c.updatedAt=now();
  const event=emit(state,"WorldContentAuthored","Campaign content record created: "+record.name+".",{contentType:type,contentId:record.id});
  note(state,"world","Campaign content authored: "+record.name+".",{contentType:type,contentId:record.id});
  return ok("world-content-authored","Campaign-owned content record saved and validated.",{record,sourceEventId:event.id});
}
export function instantiateWorldContent(state,type,contentId) {
  const c=ensureCampaignWorldContent(state);
  if(!CONTENT_TYPES.includes(type))return no("world-content-type-invalid","Choose a supported world-content category.");
  const record=getRecord(state,type,contentId);
  if(!record)return no("world-content-not-found","The selected record is not in this campaign's enabled content pack or custom library.");
  const existing=instanceFor(c,type,contentId);
  if(existing)return no("world-content-already-instantiated","This content record is already represented in the campaign.",{instance:existing});
  if(type==="rumors")return no("rumor-discovery-required","A rumor can only enter the campaign through a discovery record that cites an existing campaign event.");
  if(type==="npcs"||type==="creatures") {
    const created=instantiateNpc(state,record,type==="creatures"?"creature":"npc");
    if(!created.allowed)return no(created.code,created.message);
    const row=makeInstance(state,type,record,{status:created.entity.present?"present":"known",entityId:created.entity.id});
    const event=emit(state,type==="creatures"?"WorldCreatureIntroduced":"WorldNpcIntroduced",record.name+" entered the campaign world.",{contentId,entityId:created.entity.id,instanceId:row.id});
    note(state,"world",record.name+" added to the world roster.",{contentType:type,contentId,entityId:created.entity.id});
    return ok("world-content-instantiated",record.name+" is now tracked in the campaign world.",{instance:row,entity:created.entity,sourceEventId:event.id});
  }
  if(type==="factions") {
    const created=instantiateFaction(state,record);
    if(!created.allowed)return no(created.code,created.message);
    const row=makeInstance(state,type,record,{status:"known",entityId:created.entity.id});
    const event=emit(state,"WorldFactionIntroduced","Faction profile added: "+record.name+".",{contentId,entityId:created.entity.id,instanceId:row.id});
    note(state,"world","Faction added from content library: "+record.name+".",{contentId,factionId:created.entity.id});
    return ok("world-content-instantiated",record.name+" is now a campaign faction with Neutral starting Standing.",{instance:row,entity:created.entity,sourceEventId:event.id});
  }
  let status=type==="locations"?"discovered":type==="encounters"?"prepared":type==="quests"?"offered":type==="items"?"available":type==="worldEvents"?"queued":"available";
  const row=makeInstance(state,type,record,{status,locationId:type==="locations"?record.id:type==="items"?(record.locationIds?.[0]??c.currentLocationId):c.currentLocationId});
  if(type==="quests") {
    c.questProgress[contentId]??={contentId,status:"offered",objectiveStates:Object.fromEntries(record.objectives.map((objective,index)=>[objective.id,index===0?"available":"locked"])),usedEvidenceEventIds:[],updatedAt:now()};
  }
  if(type==="worldEvents")c.worldEventStates[contentId]={contentId,status:"queued",triggeredByEventId:null,resolvedByEventId:null,updatedAt:now()};
  // A discovered location cannot become current until a scene or active travel leg records arrival.
  const event=emit(state,"WorldContentInstantiated",record.name+" added to the campaign database.",{contentType:type,contentId,instanceId:row.id,status:row.status});
  note(state,"world",record.name+" added to the campaign database ("+row.status+").",{contentType:type,contentId,instanceId:row.id});
  return ok("world-content-instantiated",record.name+" is now available in the campaign database.",{instance:row,sourceEventId:event.id});
}
export function claimWorldContentItem(state,contentId,operationId) {
  const c=ensureCampaignWorldContent(state),instance=instanceFor(c,"items",contentId);
  if(!instance||instance.status!=="available")return no("world-item-unavailable","The item must be instantiated and available before it can be claimed.");
  if(!c.currentLocationId||!instance.locationId||c.currentLocationId!==instance.locationId)return no("world-item-not-at-location","The item can only be claimed when the campaign is at its recorded content location.");
  const record=getRecord(state,"items",contentId);
  if(!record)return no("world-item-definition-missing","The item's content definition is unavailable.");
  const category=record.itemCategory==="quest"?"other":record.itemCategory;
  const result=reduceResourceCommand(state,"addInventoryItem",{
    itemId:state.campaignId+":item-content:"+contentId,name:record.name,category,
    bulk:record.bulk,quantity:record.quantity,quality:record.quality,
    description:record.description,toolKind:record.toolKind??undefined,
    materialType:record.materialType??undefined,materialGrade:record.materialGrade??"Common",
    tags:record.tags??[],condition:"intact",
  });
  if(!result.allowed)return result;
  setInstanceStatus(state,instance,"claimed");
  const event=emit(state,"WorldContentItemClaimed",record.name+" was transferred to the active character's inventory.",{contentId,itemId:result.item?.id,inventoryOwnerId:state.activeCharacter.id,operationId:operationId??null});
  note(state,"world",record.name+" transferred from the world cache to inventory.",{contentId,itemId:result.item?.id});
  return ok("world-content-item-claimed","Item transferred using the standard inventory rules.",{item:result.item,instance,sourceEventId:event.id});
}
export function discoverWorldRumor(state,contentId,sourceEventId) {
  const c=ensureCampaignWorldContent(state),record=getRecord(state,"rumors",contentId);
  if(!record)return no("world-rumor-not-found","The rumor does not exist in the selected content pack.");
  if(!hasSourceEvent(state,sourceEventId))return no("rumor-source-event-required","Rumor discovery must cite an existing campaign event.");
  if(c.rumorDiscoveries.some(row=>row.contentId===contentId))return no("world-rumor-already-known","This rumor has already been discovered in the campaign.");
  const row=makeInstance(state,"rumors",record,{status:"known",locationId:c.currentLocationId});
  const discovery={contentId,instanceId:row.id,sourceEventId,truthStatus:"unverified",discoveredAt:now()};
  c.rumorDiscoveries.push(discovery);
  const event=emit(state,"WorldRumorDiscovered","Rumor recorded as unverified: "+record.name+".",{...discovery,sourceEventId});
  note(state,"world","Rumor discovered (unverified): "+record.name+".",{contentId,sourceEventId,truthStatus:"unverified"});
  return ok("world-rumor-discovered","Rumor added to campaign knowledge without being treated as fact.",{rumor:record,discovery,sourceEventId:event.id});
}
export function updateWorldQuest(state,{contentId,operation,objectiveId,sourceEventId,evidenceTags=[]}) {
  const c=ensureCampaignWorldContent(state),record=getRecord(state,"quests",contentId),progress=c.questProgress[contentId];
  if(!record||!progress||!instanceFor(c,"quests",contentId))return no("world-quest-not-found","The quest must be instantiated in this campaign first.");
  if(!["accept","complete-objective","fail","abandon"].includes(operation))return no("world-quest-operation-invalid","Choose accept, complete-objective, fail, or abandon.");
  if(operation==="accept") {
    if(progress.status!=="offered")return no("world-quest-not-offered","Only an offered quest can be accepted.");
    progress.status="active";progress.objectiveStates[record.objectives[0].id]="active";
  } else if(operation==="complete-objective") {
    if(progress.status!=="active")return no("world-quest-not-active","Only an active quest objective can be completed.");
    if(!hasSourceEvent(state,sourceEventId))return no("world-quest-evidence-required","Quest progress must cite an existing campaign event.");
    if(progress.usedEvidenceEventIds.includes(sourceEventId))return no("world-quest-evidence-reused","A campaign event can advance this quest only once.");
    const objective=record.objectives.find(row=>row.id===objectiveId);
    if(!objective||progress.objectiveStates[objectiveId]!=="active")return no("world-quest-objective-not-active","Only the currently active objective can be completed.");
    if(!Array.isArray(evidenceTags)||objective.requiredEvidenceTags.some(tag=>!evidenceTags.includes(tag)))return no("world-quest-evidence-tags-missing","The submitted evidence must cover the objective's recorded requirements.",{requiredEvidenceTags:objective.requiredEvidenceTags});
    if(objective.locationIds?.length&&!objective.locationIds.includes(c.currentLocationId))return no("world-quest-location-mismatch","The objective must be resolved at one of its recorded locations.",{requiredLocationIds:objective.locationIds,currentLocationId:c.currentLocationId});
    progress.objectiveStates[objectiveId]="complete";progress.usedEvidenceEventIds.push(sourceEventId);
    const next=record.objectives.find(row=>row.order===objective.order+1);
    if(next)progress.objectiveStates[next.id]="active";else progress.status="completed";
  } else {
    if(!hasSourceEvent(state,sourceEventId))return no("world-quest-evidence-required","Quest failure or abandonment must cite an existing campaign event.");
    if(!["active","offered"].includes(progress.status))return no("world-quest-terminal","A completed or failed quest cannot be changed.");
    progress.status=operation==="fail"?"failed":"abandoned";
    if(operation==="fail")progress.failureEventId=sourceEventId;else progress.abandonedEventId=sourceEventId;
  }
  progress.updatedAt=now();c.revision+=1;c.updatedAt=progress.updatedAt;
  const instance=instanceFor(c,"quests",contentId);setInstanceStatus(state,instance,progress.status);
  const event=emit(state,"WorldQuestProgressed",record.name+" — "+operation+".",{contentId,operation,objectiveId:objectiveId??null,sourceEventId:sourceEventId??null,progress:structuredClone(progress)});
  note(state,"world","Quest update: "+record.name+" — "+progress.status+".",{contentId,progress:structuredClone(progress)});
  return ok("world-quest-updated","Quest progress recorded with a campaign event reference.",{quest:record,progress,sourceEventId:event.id});
}
export function resolveWorldEvent(state,{contentId,operation,sourceEventId,clockId=null,notes=""}) {
  const c=ensureCampaignWorldContent(state),record=getRecord(state,"worldEvents",contentId),status=c.worldEventStates[contentId];
  if(!record||!status||!instanceFor(c,"worldEvents",contentId))return no("world-event-not-queued","Queue the world event in this campaign before triggering or resolving it.");
  if(!["trigger","resolve"].includes(operation))return no("world-event-operation-invalid","Choose trigger or resolve.");
  if(!hasSourceEvent(state,sourceEventId))return no("world-event-source-required","A world event transition must cite an existing campaign event.");
  if(!textOk(notes,500)&&notes!=="")return no("world-event-notes-invalid","World-event notes must be 500 characters or fewer.");
  if(operation==="trigger") {
    if(status.status!=="queued"&&status.status!=="dormant")return no("world-event-already-triggered","Only a dormant or queued event can be triggered.");
    const source=state.domainEvents.find(row=>row.id===sourceEventId);
    if(record.trigger.kind==="campaign-event"&&source.type!==record.trigger.eventType)return no("world-event-trigger-mismatch","The cited campaign event does not match this world event's declared trigger.",{expected:record.trigger.eventType,actual:source.type});
    if(record.trigger.kind==="clock") {
      const clock=(state.clocks??[]).find(row=>row.id===clockId);
      if(!clock||!["complete","completed"].includes(clock.status))return no("world-event-clock-not-complete","This world event requires its linked campaign clock to be complete.");
    }
    status.status="triggered";status.triggeredByEventId=sourceEventId;status.notes=notes;
  } else {
    if(status.status!=="triggered")return no("world-event-not-triggered","A world event must be triggered before it can be resolved.");
    status.status="resolved";status.resolvedByEventId=sourceEventId;status.resolutionNotes=notes;
  }
  status.updatedAt=now();c.revision+=1;c.updatedAt=status.updatedAt;
  const instance=instanceFor(c,"worldEvents",contentId);setInstanceStatus(state,instance,status.status);
  const event=emit(state,operation==="trigger"?"WorldEventTriggered":"WorldEventResolved",record.name+" "+(operation==="trigger"?"was triggered.":"was resolved."),{contentId,sourceEventId,clockId,notes,status:status.status});
  note(state,"world","World event "+(operation==="trigger"?"triggered: ":"resolved: ")+record.name+".",{contentId,sourceEventId,notes});
  return ok("world-event-"+(operation==="trigger"?"triggered":"resolved"),"The world-event transition is recorded; no automatic time, clock, faction, or scene mutation was performed.",{event:record,status,sourceEventId:event.id});
}
export function setCurrentWorldLocation(state,contentId) {
  const c=ensureCampaignWorldContent(state),record=getRecord(state,"locations",contentId),instance=instanceFor(c,"locations",contentId);
  if(!record||!instance||!["discovered","current","visited"].includes(instance.status))return no("world-location-not-discovered","The location must be instantiated or discovered before it can be selected.");
  const sceneMatch=String(state.scene?.location??"").trim().toLowerCase()===record.name.toLowerCase();
  const travelMatch=String(state.travel?.activeLeg?.destination??"").trim().toLowerCase()===record.name.toLowerCase()&&state.travel?.activeLeg?.status==="arrived";
  if(!sceneMatch&&!travelMatch)return no("world-location-not-current","The current scene or active travel leg must establish arrival before changing the campaign's current location.");
  if(c.currentLocationId===contentId)return ok("world-location-unchanged","This is already the campaign's current location.",{location:record});
  const previous=instanceFor(c,"locations",c.currentLocationId);
  if(previous&&previous.contentId!==contentId)setInstanceStatus(state,previous,"visited");
  c.currentLocationId=contentId;c.currentLocationName=record.name;setInstanceStatus(state,instance,"current");
  for(const npc of state.npcRoster??[])if(npc.sourceContentId){
    const type=npc.entityType==="creature"?"creatures":"npcs";
    const definition=getRecord(state,type,npc.sourceContentId);
    const allowedLocations=type==="creatures"?(definition?.habitatLocationIds??[]):(definition?.locationIds??[]);
    npc.present=allowedLocations.length===0||allowedLocations.includes(contentId);
    const contentInstance=instanceFor(c,type,npc.sourceContentId);
    if(contentInstance)setInstanceStatus(state,contentInstance,npc.present?"present":"known");
  }
  const event=emit(state,"WorldLocationChanged","Current world location: "+record.name+".",{contentId,source:"scene-or-travel-record"});
  note(state,"world","Current location recorded: "+record.name+".",{contentId});
  return ok("world-location-updated","Current location synchronized with the scene or travel record.",{location:record,sourceEventId:event.id});
}
export function syncWorldLocationToScene(state,{preferTravelArrival=false}={}) {
  const c=ensureCampaignWorldContent(state),leg=state.travel?.activeLeg;
  if(leg?.status==="in-progress")return null;
  const arrived=preferTravelArrival&&leg?.status==="arrived";
  const locationName=String(arrived?leg.destination:state.scene?.location??"").trim();
  const pack=c.packId===null?null:getWorldContentPack(c.packId);
  const record=[...(pack?.records?.locations??[]),...(c.customRecords?.locations??[])].find(row=>row.name.toLowerCase()===locationName.toLowerCase());
  const previous=instanceFor(c,"locations",c.currentLocationId);
  if(previous&&previous.contentId!==record?.id)setInstanceStatus(state,previous,"visited");
  if(!record){
    const changed=c.currentLocationId!==null||c.currentLocationName!==locationName;
    c.currentLocationId=null;c.currentLocationName=locationName||null;
    for(const npc of state.npcRoster??[])if(npc.sourceContentId){
      npc.present=false;
      const type=npc.entityType==="creature"?"creatures":"npcs";
      const contentInstance=instanceFor(c,type,npc.sourceContentId);
      if(contentInstance)setInstanceStatus(state,contentInstance,"known");
    }
    if(changed){c.revision+=1;c.updatedAt=now();}
    return null;
  }
  let instance=instanceFor(c,"locations",record.id);
  if(!instance)instance=makeInstance(state,"locations",record,{status:"discovered",locationId:record.id});
  c.currentLocationId=record.id;c.currentLocationName=record.name;setInstanceStatus(state,instance,"current");
  for(const npc of state.npcRoster??[])if(npc.sourceContentId){
    const type=npc.entityType==="creature"?"creatures":"npcs";
    const definition=getRecord(state,type,npc.sourceContentId);
    const allowedLocations=type==="creatures"?(definition?.habitatLocationIds??[]):(definition?.locationIds??[]);
    npc.present=allowedLocations.length===0||allowedLocations.includes(record.id);
    const contentInstance=instanceFor(c,type,npc.sourceContentId);
    if(contentInstance)setInstanceStatus(state,contentInstance,npc.present?"present":"known");
  }
  return record.id;
}
export function reduceWorldContentCommand(state,command,payload={}) {
  switch(command) {
    case "createWorldContentRecord": return createCustomWorldContentRecord(state,payload.contentType,payload.record);
    case "instantiateWorldContent": return instantiateWorldContent(state,payload.contentType,payload.contentId);
    case "claimWorldContentItem": return claimWorldContentItem(state,payload.contentId,payload.operationId);
    case "discoverWorldRumor": return discoverWorldRumor(state,payload.contentId,payload.sourceEventId);
    case "updateWorldQuest": return updateWorldQuest(state,payload);
    case "resolveWorldEvent": return resolveWorldEvent(state,payload);
    case "setCurrentWorldLocation": return setCurrentWorldLocation(state,payload.contentId);
    default: return null;
  }
}
export function buildWorldContentDirectorContext(state) {
  const c=ensureCampaignWorldContent(structuredClone(state));
  const pack=getWorldContentPack(c.packId);
  const get=(type,id)=>getCampaignContentRecord(c,type,id);
  const currentLocation=get("locations",c.currentLocationId);
  const activeQuestIds=Object.entries(c.questProgress).filter(([,progress])=>progress.status==="active"||progress.status==="offered").map(([id])=>id);
  const quests=activeQuestIds.map(id=>{const record=get("quests",id),progress=c.questProgress[id];if(!record)return null;const current=record.objectives.find(row=>progress.objectiveStates[row.id]==="active"||progress.objectiveStates[row.id]==="available");return {id:record.id,name:record.name,summary:record.summary,status:progress.status,currentObjective:current?.description??null,currentLocationIds:current?.locationIds??[]};}).filter(Boolean);
  const rumors=c.rumorDiscoveries.map(discovery=>{const record=get("rumors",discovery.contentId);return record?{id:record.id,name:record.name,text:record.text,truthStatus:"unverified",visibility:record.visibility,sourceNpcId:record.sourceNpcId,sourceLocationId:record.sourceLocationId}:null;}).filter(Boolean);
  const presentNpcs=(state.npcRoster??[]).filter(npc=>npc.present!==false&&npc.entityType!=="creature").map(npc=>{
    const profile=npc.sourceContentId?get("npcs",npc.sourceContentId):null;
    return {id:npc.id,name:npc.name,role:npc.role,sourceContentId:npc.sourceContentId??null,description:profile?.description??npc.description??"",motives:profile?.motives??npc.motives??[],limits:profile?.limits??npc.limits??[],knowledge:profile?.knowledge??npc.knowledge??[],locationIds:profile?.locationIds??npc.locationIds??[],entityType:npc.entityType??"npc"};
  });
  const creatures=(state.npcRoster??[]).filter(npc=>npc.present!==false&&npc.entityType==="creature").map(npc=>({id:npc.id,name:npc.name,description:npc.description??"",behavior:npc.behavior??"",threat:npc.threat??null,sourceContentId:npc.sourceContentId}));
  const preparedEncounters=(c.instances.encounters??[]).filter(instance=>["prepared","active"].includes(instance.status)).map(instance=>get("encounters",instance.contentId)).filter(Boolean).map(row=>({id:row.id,name:row.name,summary:row.summary,stakes:row.stakes,pressure:row.pressure,objectives:row.objectives,locationIds:row.locationIds,difficulty:row.difficulty,status:(c.instances.encounters.find(x=>x.contentId===row.id)?.status??"prepared")})).filter(row=>!row.locationIds?.length||row.locationIds.includes(c.currentLocationId));
  const availableItems=(c.instances.items??[]).filter(instance=>instance.status==="available"&&(!instance.locationId||instance.locationId===c.currentLocationId)).map(instance=>get("items",instance.contentId)).filter(Boolean).map(row=>({id:row.id,name:row.name,summary:row.summary,itemCategory:row.itemCategory,properties:row.properties}));
  const factions=(state.factions??[]).map(faction=>({id:faction.id,name:faction.name,identity:faction.identity,goals:faction.goals,publicReputation:faction.publicReputation,standing:faction.standing,constraints:faction.constraints,vulnerabilities:faction.vulnerabilities}));
  const activeEvents=(c.instances.worldEvents??[]).filter(instance=>["triggered"].includes(instance.status)).map(instance=>get("worldEvents",instance.contentId)).filter(Boolean).map(row=>({id:row.id,name:row.name,description:row.description,possibleConsequences:row.possibleConsequences,status:"triggered"}));
  const contentIds=[
    ...(currentLocation?[{id:currentLocation.id,type:"locations",name:currentLocation.name}]:[]),
    ...quests.map(row=>({id:row.id,type:"quests",name:row.name})),
    ...rumors.map(row=>({id:row.id,type:"rumors",name:row.name})),
    ...presentNpcs.map(row=>({id:row.id,type:"npcs",name:row.name})),
    ...creatures.map(row=>({id:row.id,type:"creatures",name:row.name})),
    ...preparedEncounters.map(row=>({id:row.id,type:"encounters",name:row.name})),
    ...availableItems.map(row=>({id:row.id,type:"items",name:row.name})),
    ...activeEvents.map(row=>({id:row.id,type:"worldEvents",name:row.name})),
    ...factions.map(row=>({id:row.id,type:"factions",name:row.name})),
  ];
  const counts=Object.fromEntries(CONTENT_TYPES.map(type=>[type,(c.instances[type]??[]).length+(c.customRecords[type]??[]).length]));
  return {packId:c.packId,packName:pack?.name??c.packId,packVersion:c.packVersion,currentLocation:currentLocation?{id:currentLocation.id,name:currentLocation.name,summary:currentLocation.summary,features:currentLocation.features,hazards:currentLocation.hazards,connectedLocationIds:currentLocation.connectedLocationIds}:null,currentLocationName:c.currentLocationName??currentLocation?.name??null,presentNpcs,creatures,quests,rumors,preparedEncounters,availableItems,factions,activeEvents,counts,contentIds};
}
