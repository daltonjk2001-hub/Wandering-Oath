import { resolvePoolCheck, SKILL_DICE_BY_RANK } from "./dice.mjs";
import { injuryModifierForSkill, skillDiceAfterSeriousInjury, addRecoveryPoint } from "./combat-injury.mjs";
import { createTravelState } from "../../abilities/src/ability-engine.mjs";
import { applySpecializationDieUpgrade, findApplicableSpecialization } from "./character-capabilities.mjs";

const SUPPLY_TYPES=["food","water","fuel","medicine"];
const ITEM_CATEGORIES=["weapon","armor","tool","ammunition","consumable","gear","material","treasure","other"];
const PHYSICAL_SKILLS=new Set(["Athletics","Defense","Melee Weapons","Ranged Weapons","Survival","Tracking","Stealth","Animal Handling"]);
const safeText=(v,n=240)=>typeof v==="string"&&v.trim().length>0&&v.length<=n;
const ok=(code,message,extra={})=>({allowed:true,code,message,...extra});
const no=(code,message,extra={})=>({allowed:false,code,message,...extra});

export function initializeResourceState(state){
 state.travel??={activeLeg:null,supplyLedger:[]};state.travel.supplyLedger??=[];
 state.resourceState??={};const r=state.resourceState;
 r.inventories??={};r.expeditionSupplies??={food:0,water:0,fuel:0,medicine:0};
 for(const k of SUPPLY_TYPES)r.expeditionSupplies[k]??=0;
 r.operationLedger??={};r.travelProvisionLedger??={};r.restLedger??={};
 r.fatigue??={level:"none",cause:null,updatedAt:null};
 if(!["none","fatigued","exhausted"].includes(r.fatigue.level))r.fatigue={level:"none",cause:null,updatedAt:null};
 r.fatigueByOwner??={};
 r.fatigueByOwner[state.activeCharacter.id]??=structuredClone(r.fatigue);
 for(const npc of state.npcRoster??[])r.fatigueByOwner[npc.id]??=structuredClone(npc.fatigue??{level:"none",cause:null,updatedAt:null});
 r.inventories[state.activeCharacter.id]??={ownerId:state.activeCharacter.id,ownerName:state.activeCharacter.name,items:[],currency:0};
 for(const npc of state.npcRoster??[])r.inventories[npc.id]??={ownerId:npc.id,ownerName:npc.name,items:[],currency:0};
 for(const [id,inv] of Object.entries(r.inventories)){inv.ownerId??=id;inv.ownerName??=id===state.activeCharacter.id?state.activeCharacter.name:(state.npcRoster??[]).find(n=>n.id===id)?.name??id;inv.items??=[];inv.currency??=0;for(const item of inv.items){item.reservedQuantity??=0;item.condition??="intact";item.tags=Array.isArray(item.tags)?item.tags:[];}}
 return r;
}
export function inventorySummary(state,ownerId=state.activeCharacter.id){
 const r=initializeResourceState(state),owner=ownerId===state.activeCharacter.id?state.activeCharacter:(state.npcRoster??[]).find(x=>x.id===ownerId);
 if(!owner)return null;
 const inv=r.inventories[ownerId],items=inv.items.filter(x=>x.quantity>0),bulk=items.reduce((sum,x)=>sum+x.bulk*x.quantity,0);
 const capacity=6+(owner.attributes?.Might??1)+(owner.attributes?.Endurance??1),overage=Math.max(0,bulk-capacity);
 return {ownerId,ownerName:owner.name,items,currency:inv.currency,bulk,capacity,overage,encumbrance:overage===0?"none":overage<=3?"burdened":"overloaded"};
}
export function resourceCheckModifier(state,skill,payload={}){
 const r=initializeResourceState(state),ownerId=payload.ownerId??state.activeCharacter.id;
 const inv=inventorySummary(state,ownerId),fatigue=r.fatigueByOwner[ownerId]??(ownerId===state.activeCharacter.id?r.fatigue:{level:"none"});
 const physical=PHYSICAL_SKILLS.has(skill),movement=payload.movementCheck===true||skill==="Athletics"||skill==="Stealth";
 const burdened=inv?.encumbrance==="burdened"&&(skill==="Athletics"||skill==="Stealth")&&movement;
 const overloaded=inv?.encumbrance==="overloaded"&&physical&&(movement||payload.strenuous===true);
 const tired=fatigue.level==="fatigued"&&physical,exhausted=fatigue.level==="exhausted"&&physical&&(movement||payload.strenuous===true);
 return {downgradeOneDie:Boolean(burdened||overloaded||tired||exhausted),encumbrance:inv?.encumbrance??"none",fatigue:fatigue.level,reason:overloaded?"overloaded":burdened?"burdened":exhausted?"exhausted":tired?"fatigued":null};
}
function event(state,type,summary,data={}){state.eventSequence=(state.eventSequence??0)+1;const row={id:state.campaignId+":event:"+state.eventSequence,sequence:state.eventSequence,type,summary,data:structuredClone(data),at:new Date().toISOString()};state.domainEvents??=[];state.domainEvents.push(row);state.meta.updatedAt=row.at;return row;}
function journal(state,kind,text,details={}){state.journal??=[];const row={id:state.campaignId+":journal:"+(state.journal.length+1),kind,text,details:structuredClone(details),at:new Date().toISOString(),sceneId:state.scene?.id??null,chapterId:state.chapter?.id??null};state.journal.push(row);if(state.journal.length>1000)state.journal.splice(0,state.journal.length-1000);return row;}
function ownerFor(state,id){if(!id||id===state.activeCharacter.id)return state.activeCharacter;return(state.npcRoster??[]).find(x=>x.id===id&&x.present!==false)??null;}
function operationCheck(r,id){if(!safeText(id,160))return no("operation-id-required","A unique operation ID is required for resource expenditures and transfers.");if(r.operationLedger[id])return no("resource-operation-already-recorded","This operation has already been committed and cannot be applied twice.",{priorOperation:r.operationLedger[id]});return null;}
function recordOperation(r,id,type,details){r.operationLedger[id]={type,details:structuredClone(details),recordedAt:new Date().toISOString()};}
export function advanceResourceHours(state,hours){
 const from=structuredClone(state.worldTime),day=state.worldTime.day;
 state.worldTime.elapsedHours+=hours;state.worldTime.hour+=hours;
 while(state.worldTime.hour>=24){state.worldTime.hour-=24;state.worldTime.day+=1;}
 state.worldTime.watch=Math.floor(state.worldTime.hour/4)+1;
 return {from,to:structuredClone(state.worldTime),daysAdvanced:state.worldTime.day-day};
}
function setFatigue(state,level,cause,ownerId=state.activeCharacter.id){
 const r=initializeResourceState(state),f=r.fatigueByOwner[ownerId]??{level:"none",cause:null,updatedAt:null},rank={none:0,fatigued:1,exhausted:2};
 if(rank[level]>rank[f.level]){f.level=level;f.cause=cause;f.updatedAt=new Date().toISOString();r.fatigueByOwner[ownerId]=f;if(ownerId===state.activeCharacter.id)r.fatigue=structuredClone(f);event(state,"FatigueChanged","Travel hardship causes "+level+".",{ownerId,level,cause});journal(state,"system","Condition recorded: "+level+". "+cause,{ownerId,level});}
}
function addInventoryItem(state,p){
 const r=initializeResourceState(state),ownerId=p.ownerId??state.activeCharacter.id,owner=ownerFor(state,ownerId);
 if(!owner)return no("inventory-owner-not-found","Choose the PC or a present NPC as inventory owner.");
 if(!safeText(p.itemId,120)||!safeText(p.name,100))return no("inventory-item-identity-required","Each item requires a stable ID and name.");
 if(!ITEM_CATEGORIES.includes(p.category??"gear"))return no("invalid-item-category","Choose a supported equipment or resource category.");
 if(!Number.isInteger(p.bulk)||p.bulk<0||p.bulk>20||!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>999)return no("invalid-item-quantity-or-bulk","Bulk must be 0–20 and quantity 1–999.");
 const inv=r.inventories[ownerId];if(inv.items.some(x=>x.id===p.itemId))return no("inventory-item-id-exists","That item ID already exists; use a new ID for a distinct item.");
 const materialGrade=["Common","Fine","Rare","Exotic"].includes(p.materialGrade)?p.materialGrade:"Common";
 if((p.category??"gear")==="material"&&!safeText(p.materialType,80))return no("material-type-required","Material stock needs a material type such as wood, metal, leather or repair-stock.");
 if(p.toolKind!==undefined&&!safeText(p.toolKind,80))return no("invalid-tool-kind","Tool kind must be a short descriptive identifier.");
 if(p.tags!==undefined&&(!Array.isArray(p.tags)||p.tags.length>12||p.tags.some(tag=>!safeText(tag,40))))return no("invalid-inventory-tags","Inventory tags must be up to twelve short text values.");
 const condition=["intact","damaged","broken"].includes(p.condition)?p.condition:"intact";
 const item={id:p.itemId.trim(),name:p.name.trim(),category:p.category??"gear",bulk:p.bulk,quantity:p.quantity,reservedQuantity:0,equipped:p.equipped===true,quality:safeText(p.quality,60)?p.quality.trim():"Basic",description:safeText(p.description,300)?p.description.trim():"",materialType:(p.category??"gear")==="material"?p.materialType.trim():null,materialGrade:(p.category??"gear")==="material"?materialGrade:null,toolKind:(p.category??"gear")==="tool"&&safeText(p.toolKind,80)?p.toolKind.trim():null,tags:Array.isArray(p.tags)?p.tags.map(x=>x.trim()):[],condition,createdAt:new Date().toISOString()};
 inv.items.push(item);const summary=inventorySummary(state,ownerId);
 event(state,"InventoryItemAdded",item.name+" added to "+owner.name+"'s inventory.",{ownerId,item,bulk:summary.bulk,capacity:summary.capacity,encumbrance:summary.encumbrance});
 journal(state,"system",item.quantity+" × "+item.name+" added ("+item.bulk+" Bulk each).",{ownerId,itemId:item.id});
 return ok("inventory-item-added","Inventory item recorded.",{item,inventory:summary});
}
function setInventoryItemEquipped(state,p){
 const r=initializeResourceState(state),ownerId=p.ownerId??state.activeCharacter.id,owner=ownerFor(state,ownerId);
 if(!owner)return no("inventory-owner-not-found","The inventory owner is not present.");
 if(typeof p.equipped!=="boolean"||!safeText(p.itemId,120))return no("invalid-equipment-state","Choose an item and whether it should be equipped.");
 const inv=r.inventories[ownerId],item=inv.items.find(x=>x.id===p.itemId);
 if(!item||!["weapon","armor","tool","gear"].includes(item.category))return no("equipment-item-not-found","Only recorded weapons, armor, tools, and gear can be equipped.");
 if(item.equipped===p.equipped)return ok("equipment-state-unchanged","The item already has the requested equipment state.",{item});
 item.equipped=p.equipped;item.equippedAt=new Date().toISOString();
 event(state,"InventoryEquipmentChanged",item.name+(p.equipped?" equipped.":" unequipped."),{ownerId,itemId:item.id,equipped:p.equipped});
 journal(state,"system",item.name+(p.equipped?" equipped.":" unequipped."),{ownerId,itemId:item.id});
 return ok("equipment-state-updated","Equipment state saved.",{item});
}
function consumeInventoryItem(state,p){
 const r=initializeResourceState(state),bad=operationCheck(r,p.operationId);if(bad)return bad;
 const ownerId=p.ownerId??state.activeCharacter.id,owner=ownerFor(state,ownerId);
 if(!owner)return no("inventory-owner-not-found","The inventory owner is not present.");
 if(!safeText(p.itemId,120)||!Number.isInteger(p.quantity)||p.quantity<1)return no("invalid-consumption","Choose an item and a positive whole quantity.");
 const inv=r.inventories[ownerId],item=inv.items.find(x=>x.id===p.itemId);
 if(!item||item.quantity-(item.reservedQuantity??0)<p.quantity)return no("insufficient-inventory-quantity","The inventory does not contain that many unreserved units.");
 item.quantity-=p.quantity;item.lastConsumedAt=new Date().toISOString();
 recordOperation(r,p.operationId,"consumeInventoryItem",{ownerId,itemId:item.id,quantity:p.quantity});
 event(state,"InventoryItemConsumed",p.quantity+" × "+item.name+" consumed.",{ownerId,itemId:item.id,quantity:p.quantity,remaining:item.quantity,operationId:p.operationId});
 journal(state,"system",p.quantity+" × "+item.name+" consumed.",{ownerId,itemId:item.id});
 return ok("inventory-item-consumed","Inventory quantity deducted exactly once.",{item:structuredClone(item),inventory:inventorySummary(state,ownerId)});
}
function adjustCurrency(state,p){
 const r=initializeResourceState(state),bad=operationCheck(r,p.operationId);if(bad)return bad;
 const ownerId=p.ownerId??state.activeCharacter.id,owner=ownerFor(state,ownerId);
 if(!owner)return no("inventory-owner-not-found","The inventory owner is not present.");
 if(!Number.isInteger(p.delta)||p.delta===0||Math.abs(p.delta)>1000000)return no("invalid-currency-change","Currency changes must be a non-zero whole amount.");
 const inv=r.inventories[ownerId],next=inv.currency+p.delta;if(next<0)return no("insufficient-currency","The transaction would make the currency balance negative.");
 inv.currency=next;recordOperation(r,p.operationId,"adjustCurrency",{ownerId,delta:p.delta,balance:next});
 event(state,"CurrencyChanged","Currency balance changed for "+owner.name+".",{ownerId,delta:p.delta,balance:next,operationId:p.operationId});
 journal(state,"system","Currency "+(p.delta>0?"received: +":"spent: ")+p.delta+". Balance "+next+".",{ownerId,balance:next});
 return ok("currency-adjusted","Currency transaction committed once.",{balance:next});
}
function adjustExpeditionSupply(state,p){
 const r=initializeResourceState(state),bad=operationCheck(r,p.operationId);if(bad)return bad;
 if(!SUPPLY_TYPES.includes(p.supplyType)||!Number.isInteger(p.delta)||p.delta===0||Math.abs(p.delta)>10000)return no("invalid-supply-change","Choose food, water, fuel, medicine and a non-zero whole-unit change.");
 const next=r.expeditionSupplies[p.supplyType]+p.delta;if(next<0)return no("insufficient-expedition-supply","The transaction would make the "+p.supplyType+" stock negative.");
 r.expeditionSupplies[p.supplyType]=next;recordOperation(r,p.operationId,"adjustExpeditionSupply",{supplyType:p.supplyType,delta:p.delta,balance:next});
 event(state,"ExpeditionSupplyChanged",p.supplyType+" stock changed.",{supplyType:p.supplyType,delta:p.delta,balance:next,operationId:p.operationId});
 journal(state,"system",p.supplyType+" supply "+(p.delta>0?"increased by ":"consumed: ")+Math.abs(p.delta)+". Remaining "+next+".");
 return ok("expedition-supply-adjusted","Expedition supply ledger updated exactly once.",{supplyType:p.supplyType,balance:next,supplies:structuredClone(r.expeditionSupplies)});
}
function prepareTravelLeg(state,p){
 initializeResourceState(state);const current=state.travel.activeLeg;
 if(current&&["prepared","in-progress","paused"].includes(current.status))return no("travel-leg-already-active","Finish or abandon the current travel leg before preparing another.");
 const id=p.travelLegId??(state.campaignId+":travel:"+(state.eventSequence??0)+1);
 if(!safeText(id,120))return no("travel-route-required","A travel leg needs a stable ID.");
 if(state.travel.activeLeg?.id===id||(state.abilityState?.useLedger?.travelLeg&&Object.hasOwn(state.abilityState.useLedger.travelLeg,id)))return no("travel-leg-id-already-used","A completed or prepared travel leg ID cannot be reused.");
 // Preserve the Stage 21 metadata-only prepareTravelLeg shape used by Expedition Logistics.
 // Stage 30 full routes must provide origin, destination and estimated Watches.
 const legacySupplySetup=Array.isArray(p.supplyUnits)&&p.origin===undefined&&p.destination===undefined&&p.estimatedWatches===undefined;
 if(legacySupplySetup){
  const actors=(state.npcRoster??[]).filter(x=>x.present!==false).map(x=>({id:x.id,willing:x.willing===true}));
  const prior=state.abilityState??{};
  const stage21=createTravelState({pcId:state.activeCharacter.id,travelLegId:id,travelLegStarted:false,actors,supplyUnits:structuredClone(p.supplyUnits),useLedger:structuredClone(prior.useLedger??createTravelState().useLedger)});
  state.abilityState={...prior,...stage21,encounterId:state.encounter?.id??null,sessionId:state.chapter?.id??prior.sessionId??null,ritualInstances:prior.ritualInstances??{}};
  state.travel.activeLeg={id,started:false,status:"prepared",legacyAbilityOnly:true,supplyUnits:structuredClone(p.supplyUnits)};
  event(state,"TravelLegPrepared","Legacy travel supply metadata prepared for Stage 21 travel abilities.",{travelLegId:id,supplyUnits:p.supplyUnits});
  journal(state,"system","Travel supply metadata prepared for the existing Expedition Logistics ability.",{travelLegId:id});
  return ok("travel-leg-prepared","Travel leg and Stage 21 supply metadata prepared.",{travelLegId:id,legacyAbilityOnly:true});
 }
 if(!safeText(p.origin,120)||!safeText(p.destination,120))return no("travel-route-required","A route needs an origin and destination.");
 if(!Number.isInteger(p.estimatedWatches)||p.estimatedWatches<1||p.estimatedWatches>100)return no("invalid-travel-duration","Travel duration must be 1–100 four-hour Watches.");
 if(Object.hasOwn(initializeResourceState(state).travelProvisionLedger,id))return no("travel-leg-id-already-used","A prior travel provision ledger already uses this route ID.");
 const multiplier=p.dailySupplyMultiplier??(p.harshConditions===true?2:1);
 if(![1,2].includes(multiplier))return no("invalid-travel-supply-rate","Daily provisions are one unit per traveler normally or two in harsh conditions.");
 const travelerIds=Array.isArray(p.travelerIds)?[...new Set(p.travelerIds)]:[state.activeCharacter.id];
 if(!travelerIds.includes(state.activeCharacter.id)||travelerIds.length>10)return no("invalid-travel-party","The sole PC must travel; up to nine accompanying NPCs may be included.");
 for(const npcId of travelerIds){if(npcId===state.activeCharacter.id)continue;const npc=(state.npcRoster??[]).find(x=>x.id===npcId&&x.present!==false);if(!npc||npc.willing!==true)return no("travel-ally-not-willing","Only present, willing NPCs may accompany the PC.");}
 const leg={id,origin:p.origin.trim(),destination:p.destination.trim(),estimatedWatches:p.estimatedWatches,watchesCompleted:0,progress:0,terrain:safeText(p.terrain,100)?p.terrain.trim():"Mixed terrain",weather:safeText(p.weather,100)?p.weather.trim():"Fair",pace:["cautious","normal","fast"].includes(p.pace)?p.pace:"normal",dailySupplyMultiplier:multiplier,travelerIds,travelerCount:travelerIds.length,status:"prepared",started:false,preparedAt:new Date().toISOString(),startedAt:null,completedAt:null,pausedReason:null,watchLog:[],checks:[],hazards:[],complications:[]};
 state.travel.activeLeg=leg;
 const priorAbilityState=state.abilityState??{};
 const actors=(state.npcRoster??[]).filter(x=>x.present!==false).map(x=>({id:x.id,willing:x.willing===true}));
 const stage21=createTravelState({pcId:state.activeCharacter.id,travelLegId:id,travelLegStarted:false,actors,supplyUnits:structuredClone(Array.isArray(p.supplyUnits)?p.supplyUnits:(priorAbilityState.supplyUnits??[])),useLedger:structuredClone(priorAbilityState.useLedger??createTravelState().useLedger)});
 stage21.useLedger.travelLeg??={};stage21.useLedger.travelLeg[id]??={};
 state.abilityState={...priorAbilityState,...stage21,encounterId:state.encounter?.id??null,sessionId:state.chapter?.id??priorAbilityState.sessionId??null,ritualInstances:priorAbilityState.ritualInstances??{}};
 event(state,"TravelLegPrepared","Route prepared from "+leg.origin+" to "+leg.destination+".",{leg});
 journal(state,"system","Travel prepared: "+leg.origin+" → "+leg.destination+" · "+leg.estimatedWatches+" Watches · "+leg.terrain+" · "+leg.weather+".",{travelLegId:id});
 return ok("travel-leg-prepared","Route and travel accounting are prepared.",{travelLeg:structuredClone(leg)});
}
function startTravelLeg(state){
 initializeResourceState(state);const leg=state.travel.activeLeg;
 if(!leg||leg.status!=="prepared")return no("travel-leg-not-prepared","Prepare a route before departure.");
 leg.status="in-progress";leg.started=true;leg.startedAt=new Date().toISOString();state.abilityState.travelLegStarted=true;
 event(state,"TravelLegStarted","The journey from "+leg.origin+" to "+leg.destination+" begins.",{travelLegId:leg.id,travelerIds:leg.travelerIds});
 journal(state,"system","Departed "+leg.origin+" for "+leg.destination+".");
 return ok("travel-leg-started","Travel is underway.",{travelLegId:leg.id});
}
function resolveTravelCheck(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;
 if(!leg||leg.status!=="in-progress")return no("travel-not-underway","A started, unpaused travel leg is required.");
 if(!safeText(p.stakes,600))return no("travel-stakes-required","Declare what is at risk before a travel check.");
 const skills={navigation:["Navigation"],scouting:["Survival","Tracking","Investigation"],quartermaster:["Survival","Crafting"],rearguard:["Animal Handling","Survival"]};
 if(!Object.hasOwn(skills,p.role)||!skills[p.role].includes(p.skill))return no("invalid-travel-role-skill","Choose a valid travel role and one of its listed Skills.");
 const ar=state.activeCharacter.attributes?.[p.attribute],sr=state.activeCharacter.skills?.[p.skill];
 if(!Number.isInteger(ar)||!Number.isInteger(sr))return no("invalid-travel-check-traits","Choose an existing Attribute and Skill.");
 if((state.activeCharacter.injuries??[]).some(x=>x.status==="active"&&x.severity==="Life-Threatening"))return no("character-incapacitated","A Life-Threatening injury prevents ordinary travel checks.");
 const injury=injuryModifierForSkill(state.activeCharacter.injuries,p.skill);if(injury.blocked&&!safeText(p.workaround,400))return no("injury-action-restricted",injury.reason);
 const carry=resourceCheckModifier(state,p.skill,{movementCheck:true,strenuous:true});
 let skillDice=injury.downgradeOneDie||carry.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[sr]):[...SKILL_DICE_BY_RANK[sr]],specializationRecord=null;
 const scopeEvidence=[p.scopeEvidence??"",p.role,leg.terrain??"",leg.weather??"",p.stakes].join(" ");
 const specializationChoice=findApplicableSpecialization(state.activeCharacter,p.skill,scopeEvidence,p.specializationId??null);
 if(!specializationChoice.allowed)return no(specializationChoice.code,specializationChoice.message,{choices:specializationChoice.choices??[]});
 if(specializationChoice.specialization){
  const applied=applySpecializationDieUpgrade({character:state.activeCharacter,skill:p.skill,specializationId:specializationChoice.specialization.id,skillDice,scopeEvidence});
  if(!applied.allowed)return no(applied.code,applied.message);
  skillDice=applied.skillDice;specializationRecord=applied.specialization;
 }
 const check=resolvePoolCheck({attributeRank:ar,skillRank:sr,difficulty:p.difficulty??"moderate",partialAllowed:p.partialAllowed===true,rngState:state.rng.state,skillDiceOverride:skillDice});
 if(check.possible&&check.outcome!=="automatic"){state.rng.state=check.rngState;state.rng.drawCount+=check.rolls.length;}
 const row={id:state.campaignId+":travel-check:"+(leg.checks.length+1),role:p.role,attribute:p.attribute,skill:p.skill,difficulty:p.difficulty??"moderate",stakes:p.stakes.trim(),outcome:check.outcome,possible:check.possible,successes:check.successes,targetSuccesses:check.targetSuccesses,rolls:check.rolls,dice:check.dice,injuryModifier:injury.downgradeOneDie?"injury":null,resourceModifier:carry.reason,specialization:specializationRecord};
 leg.checks.push(row);let complication=null;
 if(["failure","partial","impossible"].includes(check.outcome)&&safeText(p.complication,300)){
  complication={id:p.complicationId??row.id+":complication",description:p.complication.trim(),severity:p.complicationSeverity==="major"?"major":"minor",status:"open",createdAt:new Date().toISOString(),sourceCheckId:row.id};
  if(leg.complications.some(x=>x.id===complication.id))return no("travel-complication-id-exists","That complication ID is already in use.");
  leg.complications.push(complication);
 }
 if(p.hazardId&&["success","automatic"].includes(check.outcome)){const h=leg.hazards.find(x=>x.id===p.hazardId&&x.status==="open");if(h)h.status="resolved";}
 else if(p.hazardId&&check.outcome==="partial"){const h=leg.hazards.find(x=>x.id===p.hazardId&&x.status==="open");if(h)h.status="mitigated";}
 event(state,"TravelCheckResolved","Travel "+p.role+" check: "+check.outcome+".",{travelLegId:leg.id,record:row,complication});
 journal(state,"roll","Travel "+p.role+" · "+p.skill+" — "+check.outcome.toUpperCase()+" ("+check.successes+"/"+check.targetSuccesses+").",{...row,complication});
 return ok("travel-check-resolved","Travel check committed.",{check:row,complication});
}
function recordTravelHazard(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;
 if(!leg||!["in-progress","paused"].includes(leg.status))return no("travel-not-active","A journey must be underway or paused to record a hazard.");
 if(!safeText(p.title,120)||!safeText(p.description,500))return no("travel-hazard-description-required","Describe the hazard and why it matters.");
 const id=p.hazardId??(leg.id+":hazard:"+(leg.hazards.length+1));
 if(!safeText(id,120)||leg.hazards.some(x=>x.id===id))return no("travel-hazard-id-exists","Use a unique hazard ID.");
 const hazard={id,title:p.title.trim(),description:p.description.trim(),severity:p.severity==="major"?"major":"minor",status:"open",createdAt:new Date().toISOString()};
 leg.hazards.push(hazard);event(state,"TravelHazardRecorded","Travel hazard recorded: "+hazard.title+".",{travelLegId:leg.id,hazard});journal(state,"system","Travel hazard: "+hazard.title+" — "+hazard.description,{travelLegId:leg.id,hazardId:id});
 return ok("travel-hazard-recorded","Hazard added to the route.",{hazard});
}
function resolveTravelComplication(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;
 if(!leg)return no("travel-leg-not-found","There is no recorded travel leg.");
 if(!safeText(p.complicationId,120)||!safeText(p.resolution,500))return no("travel-resolution-required","Choose a complication and describe how it was addressed.");
 const row=leg.complications.find(x=>x.id===p.complicationId&&x.status==="open");
 if(!row)return no("travel-complication-not-open","That complication is not open.");
 row.status=p.status==="accepted"?"accepted":"resolved";row.resolution=p.resolution.trim();row.resolvedAt=new Date().toISOString();
 event(state,"TravelComplicationResolved","Travel complication "+row.status+".",{travelLegId:leg.id,complication:row});journal(state,"system","Travel complication "+row.status+": "+row.description+". "+row.resolution);
 return ok("travel-complication-resolved","Travel complication updated.",{complication:row});
}
function applyTravelProvisions(state,leg,day){
 const r=initializeResourceState(state),ledger=r.travelProvisionLedger[leg.id]??{};
 if(ledger[day])return {alreadyApplied:true,consumption:ledger[day],shortage:null};
 const required=leg.travelerCount*leg.dailySupplyMultiplier,consumption={},shortages={};
 for(const type of ["food","water"]){const before=r.expeditionSupplies[type],used=Math.min(before,required);r.expeditionSupplies[type]-=used;consumption[type]=used;if(used<required)shortages[type]=required-used;}
 const deficit=Object.values(shortages).reduce((a,b)=>a+b,0);let check=null;
 if(deficit>0){
  const pc=state.activeCharacter;check=resolvePoolCheck({attributeRank:pc.attributes.Endurance,skillRank:pc.skills.Survival??0,difficulty:"moderate",rngState:state.rng.state});
  if(check.possible&&check.outcome!=="automatic"){state.rng.state=check.rngState;state.rng.drawCount+=check.rolls.length;}
  if(["failure","impossible"].includes(check.outcome))setFatigue(state,r.fatigue.level==="none"?"fatigued":"exhausted","Insufficient food/water during travel day "+day+".");
 }
 const row={day,requiredPerType:required,consumption,shortages,check:check?{outcome:check.outcome,successes:check.successes,targetSuccesses:check.targetSuccesses,rolls:check.rolls}:null,recordedAt:new Date().toISOString()};
 ledger[day]=row;r.travelProvisionLedger[leg.id]=ledger;
 event(state,"TravelProvisionsAccounted","Daily travel provisions accounted for.",{travelLegId:leg.id,...row});
 if(deficit>0)journal(state,"roll","Travel provisions short on day "+day+": "+Object.entries(shortages).map(([k,v])=>k+" "+v).join(", ")+". Endurance/Survival: "+check.outcome+".",row);
 else journal(state,"system","Daily food and water consumed for "+leg.travelerCount+" traveler(s).",{travelLegId:leg.id,...row});
 return {alreadyApplied:false,consumption:row,shortage:deficit>0?row:null};
}
function advanceTravelWatch(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;
 if(state.encounter?.active)return no("time-advance-during-encounter","A Travel Watch cannot advance during structured combat.");
 if(state.magicState?.pendingCast||state.magicState?.pendingRitualId)return no("pending-spell-must-resolve","Resolve the pending magical working before advancing travel.");
 if(!leg||leg.status!=="in-progress")return no("travel-not-underway","Start or resume travel before advancing a Watch.");
 if((p.watches??1)!==1)return no("one-watch-at-a-time","Advance one four-hour Watch at a time so provisions and hazards are not skipped.");
 if(!safeText(p.watchId,160))return no("travel-watch-id-required","Each Travel Watch requires a stable ID so a retried command cannot advance the route twice.");
 if(leg.watchLog.some(row=>row.id===p.watchId))return no("travel-watch-already-recorded","This Travel Watch has already been committed.");
 const day=state.worldTime.day,provisions=applyTravelProvisions(state,leg,day),time=advanceResourceHours(state,4);
 leg.watchesCompleted+=1;leg.progress=Math.min(100,Math.round(100*leg.watchesCompleted/leg.estimatedWatches));
 const watch={id:p.watchId,number:leg.watchesCompleted,day,from:time.from,to:time.to,recordedAt:new Date().toISOString(),provisions};leg.watchLog.push(watch);
 let arrived=false;if(leg.watchesCompleted>=leg.estimatedWatches){leg.status="arrived";leg.completedAt=new Date().toISOString();arrived=true;state.abilityState.travelLegStarted=false;}
 event(state,"TravelWatchAdvanced","A four-hour Travel Watch has elapsed.",{travelLegId:leg.id,watch,arrived});
 journal(state,"system","Travel Watch "+leg.watchesCompleted+"/"+leg.estimatedWatches+": "+leg.origin+" → "+leg.destination+". "+(arrived?"Arrival reached.":"Journey continues."),{travelLegId:leg.id,watch,arrived});
 return ok(arrived?"travel-arrived":"travel-watch-advanced",arrived?"The journey reaches its destination.":"One four-hour Travel Watch completed.",{travelLeg:structuredClone(leg),worldTime:state.worldTime,provisions,arrived});
}
function interruptTravel(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;if(!leg||leg.status!=="in-progress")return no("travel-not-underway","Only an active journey can be interrupted.");
 if(!safeText(p.reason,300))return no("travel-interruption-reason-required","Record why travel is interrupted.");
 leg.status="paused";leg.pausedReason=p.reason.trim();leg.interruptedAt=new Date().toISOString();
 event(state,"TravelInterrupted","Travel interrupted: "+leg.pausedReason+".",{travelLegId:leg.id});journal(state,"system","Travel paused: "+leg.pausedReason);
 return ok("travel-interrupted","Travel paused without losing route progress.",{travelLeg:structuredClone(leg)});
}
function resumeTravel(state){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;if(!leg||leg.status!=="paused")return no("travel-not-paused","There is no interrupted journey to resume.");
 leg.status="in-progress";leg.pausedReason=null;leg.resumedAt=new Date().toISOString();
 event(state,"TravelResumed","Travel resumes along the recorded route.",{travelLegId:leg.id,watchesCompleted:leg.watchesCompleted});journal(state,"system","Travel resumed at "+leg.watchesCompleted+"/"+leg.estimatedWatches+" Watches.");
 return ok("travel-resumed","Previous route progress and provision ledger retained.",{travelLeg:structuredClone(leg)});
}
function completeTravelLeg(state,p){
 const leg=initializeResourceState(state)&&state.travel.activeLeg;
 if(!leg||!["in-progress","paused","prepared","arrived"].includes(leg.status))return no("travel-leg-not-completable","There is no open route to complete.");
 if(leg.watchesCompleted<leg.estimatedWatches&&p.earlyCompletion!==true)return no("travel-route-incomplete","The route still has remaining Watches; early completion needs explicit reason.");
 if(leg.watchesCompleted<leg.estimatedWatches&&!safeText(p.reason,300))return no("early-travel-completion-reason-required","Explain why the remaining route was not traveled.");
 leg.status="completed";leg.completedAt=new Date().toISOString();leg.completionReason=safeText(p.reason,300)?p.reason.trim():"Arrived at destination.";state.abilityState.travelLegStarted=false;
 event(state,"TravelLegCompleted","Travel leg "+leg.id+" completed.",{travelLeg:leg});journal(state,"system","Travel leg completed: "+leg.origin+" → "+leg.destination+". "+leg.completionReason);
 return ok("travel-leg-completed","Travel leg closed.",{travelLeg:structuredClone(leg)});
}
export function reduceResourceCommand(state,type,p={}){
 initializeResourceState(state);
 switch(type){
  case "addInventoryItem":return addInventoryItem(state,p);
  case "consumeInventoryItem":return consumeInventoryItem(state,p);
  case "setInventoryItemEquipped":return setInventoryItemEquipped(state,p);
  case "adjustCurrency":return adjustCurrency(state,p);
  case "adjustExpeditionSupply":return adjustExpeditionSupply(state,p);
  case "prepareTravelLeg":return prepareTravelLeg(state,p);
  case "startTravelLeg":return startTravelLeg(state);
  case "resolveTravelCheck":return resolveTravelCheck(state,p);
  case "recordTravelHazard":return recordTravelHazard(state,p);
  case "resolveTravelComplication":return resolveTravelComplication(state,p);
  case "advanceTravelWatch":return advanceTravelWatch(state,p);
  case "interruptTravel":return interruptTravel(state,p);
  case "resumeTravel":return resumeTravel(state);
  case "completeTravelLeg":return completeTravelLeg(state,p);
  default:return no("unknown-resource-command","Unsupported resource command: "+String(type));
 }
}
export function addRestRecoveryAfterTime(state,day){
 const pc=state.activeCharacter,results=[];
 for(const injury of pc.injuries??[]){
  if(injury.status!=="active"||!injury.treatment)continue;
  if(injury.severity==="Life-Threatening"&&injury.treatment.status!=="stable")continue;
  injury.treatment.recoveryLedger??={};const ledger=injury.treatment.recoveryLedger[day]??{};
  if(ledger.rest===true)continue;
  ledger.rest=true;injury.treatment.recoveryLedger[day]=ledger;injury.treatment.lastRecoveryDay=day;
  const result=addRecoveryPoint(injury,1,day);results.push({injuryId:injury.id,...result});
 }
 return results;
}
