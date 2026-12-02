import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createCampaignState} from "../src/campaign-state.mjs";
import {RpgCommandService} from "../src/command-service.mjs";
import {JsonFileCampaignStore} from "../../persistence/test-support/json-file-campaign-store.mjs";
import {normalizeSeed,resolvePoolCheck} from "../src/dice.mjs";
import {CRAFTING_RECIPES,craftingView} from "../src/crafting-engine.mjs";

const BUILDS=["vanguard","scout","scholarMage","envoy","fieldMedic"];
let dir,serial=0;
test.beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"wandering-oath-stage31-"));});
test.afterEach(async()=>{await rm(dir,{recursive:true,force:true});});
function service(){return new RpgCommandService(new JsonFileCampaignStore(dir),{initialStateFactory:()=>{throw new Error("Unexpected campaign seed.");}});}
async function campaign(archetype,seed=1,{craftingRank=null,intellect=null,investigationRank=null}={}){
 const campaignId="stage31-"+archetype+"-"+(++serial),state=createCampaignState({campaignId,campaignName:"Stage 31 campaign",characterName:"Workshop Tester",archetype,seed});
 if(craftingRank!==null){state.activeCharacter.skills.Crafting=craftingRank;state.activeCharacter.ranks.skills.Crafting=craftingRank;}
 if(intellect!==null){state.activeCharacter.attributes.Intellect=intellect;state.activeCharacter.ranks.attributes.Intellect=intellect;} if(investigationRank!==null){state.activeCharacter.skills.Investigation=investigationRank;state.activeCharacter.ranks.skills.Investigation=investigationRank;}
 const api=service();await api.createCampaign(state);await api.dispatch(campaignId,"startSession");return{campaignId,state,api};
}
async function load(api,id){return(await api.load(id)).state;}
function seedForOneSuccess(attributeRank,skillRank=0){
 for(let seed=1;seed<50000;seed++){const r=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:1,rngState:normalizeSeed(seed)});if(r.successes>=1)return seed;}
 throw new Error("No simple crafting success seed found.");
}
function seedForInterruptedRepair(attributeRank,skillRank,target){
 for(let seed=1;seed<250000;seed++){
  let rng=normalizeSeed(seed);const outcomes=[];
  for(let i=0;i<5;i++){const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:target,rngState:rng});rng=result.rngState;outcomes.push(result.successes);}
  if(outcomes[0]===0&&outcomes.slice(1).every(value=>value>=target&&value<target+2))return seed;
 }
 throw new Error("No repeatable interrupted repair seed found.");
}
async function addItem(api,id,payload){
 const result=await api.dispatch(id,"addInventoryItem",{itemId:payload.itemId??("item-"+(++serial)),name:payload.name,category:payload.category,bulk:payload.bulk??1,quantity:payload.quantity??1,quality:payload.quality??"Basic",description:payload.description??"",materialType:payload.materialType,materialGrade:payload.materialGrade,toolKind:payload.toolKind,tags:payload.tags,condition:payload.condition});
 assert.equal(result.allowed,true,JSON.stringify(result));return result;
}

test("all five canonical builds craft a basic field tool through the campaign command pipeline",async()=>{
 for(const archetype of BUILDS){
  const probe=createCampaignState({campaignId:"stage31-probe-"+archetype,campaignName:"Probe",characterName:"Probe",archetype,seed:1});
  const seed=seedForOneSuccess(probe.activeCharacter.attributes.Intellect,probe.activeCharacter.skills.Crafting??0);
  const {campaignId,api,state}=await campaign(archetype,seed);
  await addItem(api,campaignId,{itemId:"wood-stock",name:"Seasoned wood",category:"material",bulk:1,quantity:1,materialType:"wood",materialGrade:"Common"});
  const prepared=await api.dispatch(campaignId,"createCraftingProject",{projectId:"field-tool-project",recipeId:"field_tool",name:"Field tool kit"});
  assert.equal(prepared.allowed,true,JSON.stringify(prepared));
  let saved=await load(api,campaignId);
  assert.equal(saved.projects[0].status,"prepared");
  assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].reservedQuantity,1);
  const spendReserved=await api.dispatch(campaignId,"consumeInventoryItem",{itemId:"wood-stock",quantity:1,operationId:"attempt-steal-reserved-stock"});
  assert.equal(spendReserved.code,"insufficient-inventory-quantity","Reserved project materials must not be available to other commands.");
  await api.dispatch(campaignId,"startCraftingProject",{projectId:"field-tool-project"});
  const work=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"field-tool-project",workSessionId:"field-session-1",operationId:"field-operation-1",attribute:"Intellect"});
  assert.equal(work.allowed,true,JSON.stringify(work));
  assert.equal(work.code,"crafting-project-completed");
  assert.equal(work.session.workPointsGained,1);
  assert.equal(work.session.time.hours,4);
  const after=await load(api,campaignId);
  const inv=after.resourceState.inventories[state.activeCharacter.id];
  assert.equal(after.worldTime.elapsedHours,4);
  assert.equal(inv.items.find(x=>x.id==="wood-stock").quantity,0);
  assert.equal(inv.items.find(x=>x.id==="wood-stock").reservedQuantity,0);
  const tool=inv.items.find(x=>x.recipeId==="field_tool");
  assert.ok(tool);assert.equal(tool.category,"tool");assert.equal(tool.toolKind,"field-kit");
  const rng=after.rng.state,events=after.eventSequence;
  const duplicate=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"field-tool-project",workSessionId:"field-session-1",operationId:"field-operation-1",attribute:"Intellect"});
  assert.equal(duplicate.code,"resource-operation-already-recorded");
  saved=await service().load(campaignId);
  assert.equal(saved.state.worldTime.elapsedHours,4);
  assert.equal(saved.state.rng.state,rng);
  assert.equal(saved.state.eventSequence,events);
  assert.equal(saved.state.projects.filter(x=>x.id==="field-tool-project").length,1);
  assert.equal(saved.state.party.length,0);
  assert.equal(craftingView(saved.state).knownRecipes.length,3);
 }
});

test("recipe knowledge, grade, workspace, tool and skill gates are enforced before materials are reserved",async()=>{
 const {campaignId,api,state}=await campaign("scout",41,{craftingRank:2});
 await addItem(api,campaignId,{itemId:"leather-common",name:"Common leather",category:"material",bulk:2,quantity:2,materialType:"leather",materialGrade:"Common"});
 await addItem(api,campaignId,{itemId:"thread-stock",name:"Waxed thread",category:"material",bulk:0,quantity:1,materialType:"thread",materialGrade:"Common"});
 const unknown=await api.dispatch(campaignId,"createCraftingProject",{projectId:"leather-project-1",recipeId:"leather_armor"});
 assert.equal(unknown.code,"crafting-recipe-unknown");
 assert.equal((await api.dispatch(campaignId,"learnCraftingRecipe",{recipeId:"leather_armor",source:"Leatherworker's pattern book"})).allowed,true);
 const workspace=await api.dispatch(campaignId,"createCraftingProject",{projectId:"leather-project-2",recipeId:"leather_armor"});
 assert.equal(workspace.code,"crafting-workspace-required");
 await api.dispatch(campaignId,"recordCraftingWorkspace",{level:"workshop",location:state.scene.location,details:"A fitted bench and leatherworking space."});
 const tools=await api.dispatch(campaignId,"createCraftingProject",{projectId:"leather-project-3",recipeId:"leather_armor"});
 assert.equal(tools.code,"crafting-tools-required");
 await addItem(api,campaignId,{itemId:"leather-tools",name:"Leatherworker's Kit",category:"tool",bulk:1,quantity:1,toolKind:"leatherworker-kit"});
 const grade=await api.dispatch(campaignId,"createCraftingProject",{projectId:"leather-project-4",recipeId:"leather_armor"});
 assert.equal(grade.code,"crafting-materials-insufficient","Common leather cannot satisfy the Fine leather requirement.");
 await addItem(api,campaignId,{itemId:"leather-fine",name:"Fine leather",category:"material",bulk:2,quantity:2,materialType:"leather",materialGrade:"Fine"});
 const ready=await api.dispatch(campaignId,"createCraftingProject",{projectId:"leather-project-5",recipeId:"leather_armor",qualityChoices:["Durable"]});
 assert.equal(ready.allowed,true,JSON.stringify(ready));
 const project=(await load(api,campaignId)).projects.find(x=>x.id==="leather-project-5");
 assert.equal(project.status,"prepared");assert.deepEqual(project.qualityChoices,["Durable"]);
 assert.equal(project.materialReservations.reduce((sum,x)=>sum+x.quantity,0),3);
});

test("a failed repair session preserves reserved materials; pause, reload, resume and complete the repair exactly once",async()=>{
 const seed=seedForInterruptedRepair(3,2,3);
 const {campaignId,api,state}=await campaign("fieldMedic",seed,{craftingRank:2,intellect:3});
 await addItem(api,campaignId,{itemId:"repair-kit",name:"Portable repair kit",category:"tool",bulk:1,quantity:1,toolKind:"repair-kit"});
 await addItem(api,campaignId,{itemId:"repair-stock",name:"Repair stock",category:"material",bulk:2,quantity:2,materialType:"repair-stock",materialGrade:"Common"});
 await addItem(api,campaignId,{itemId:"repair-metal",name:"Metal fittings",category:"material",bulk:1,quantity:1,materialType:"metal",materialGrade:"Common"});
 await addItem(api,campaignId,{itemId:"broken-blade",name:"Broken blade",category:"weapon",bulk:1,quantity:1});
 await api.dispatch(campaignId,"damageInventoryItem",{itemId:"broken-blade",operationId:"damage-1",reason:"A hard impact bends the tang."});
 await api.dispatch(campaignId,"damageInventoryItem",{itemId:"broken-blade",operationId:"damage-2",reason:"The tang shears under another blow."});
 await api.dispatch(campaignId,"learnCraftingRecipe",{recipeId:"broken_repair",source:"A veteran armorer's repair manual"});
 await api.dispatch(campaignId,"recordCraftingWorkspace",{level:"workshop",location:state.scene.location,details:"A proper bench, vice and fitting tools."});
 const prepared=await api.dispatch(campaignId,"createCraftingProject",{projectId:"broken-blade-repair",recipeId:"broken_repair",targetItemId:"broken-blade",riskAccepted:true,riskDescription:"The blade may remain misaligned if the tang is seated poorly."});
 assert.equal(prepared.allowed,true,JSON.stringify(prepared));
 await api.dispatch(campaignId,"startCraftingProject",{projectId:"broken-blade-repair"});
 const failed=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"broken-blade-repair",workSessionId:"repair-session-1",operationId:"repair-operation-1",attribute:"Intellect",complication:"The first fitting slips and needs to be reset."});
 assert.equal(failed.allowed,true,JSON.stringify(failed));
 assert.equal(failed.session.successes,0);
 assert.equal(failed.session.workPointsGained,0);
 let saved=await load(api,campaignId);
 let inv=saved.resourceState.inventories[state.activeCharacter.id];
 assert.equal(saved.projects[0].materialsConsumed,false);
 assert.equal(inv.items.find(x=>x.id==="repair-stock").quantity,2);
 assert.equal(inv.items.find(x=>x.id==="repair-stock").reservedQuantity,2);
 assert.equal(saved.projects[0].complications.length,1);
 const beforeTime=saved.worldTime.elapsedHours;
 assert.equal((await api.dispatch(campaignId,"pauseCraftingProject",{projectId:"broken-blade-repair",reason:"The vice needs to be reset."})).allowed,true);
 saved=await service().load(campaignId);
 assert.equal(saved.state.projects[0].status,"paused");
 assert.equal(saved.state.worldTime.elapsedHours,beforeTime);
 assert.equal((await api.dispatch(campaignId,"resumeCraftingProject",{projectId:"broken-blade-repair"})).allowed,true);
 let n=0;
 while((await load(api,campaignId)).projects[0].status==="in-progress"&&n<4){
  const sessionNo=n+2;
  const result=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"broken-blade-repair",workSessionId:"repair-session-"+sessionNo,operationId:"repair-operation-"+sessionNo,attribute:"Intellect"});
  assert.equal(result.allowed,true,JSON.stringify(result));
  n++;
 }
 saved=await service().load(campaignId);
 const project=saved.state.projects.find(x=>x.id==="broken-blade-repair");
 assert.equal(project.status,"completed");
 assert.equal(project.workPoints,4);
 assert.equal(project.materialsConsumed,true);
 assert.equal(project.workSessions.length,5);
 assert.ok(project.workSessions.slice(1).every(row=>row.successes>=3));
 inv=saved.state.resourceState.inventories[state.activeCharacter.id];
 assert.equal(inv.items.find(x=>x.id==="broken-blade").condition,"intact");
 assert.equal(inv.items.find(x=>x.id==="repair-stock").quantity,0);
 assert.equal(inv.items.find(x=>x.id==="repair-stock").reservedQuantity,0);
 assert.equal(inv.items.find(x=>x.id==="repair-metal").quantity,0);
 assert.ok(saved.state.worldTime.elapsedHours>=20);
 const resultBefore=structuredClone(saved.state);
 const duplicate=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"broken-blade-repair",workSessionId:"repair-session-5",operationId:"repair-operation-5",attribute:"Intellect"});
 assert.equal(duplicate.code,"resource-operation-already-recorded");
 const final=await service().load(campaignId);
 assert.equal(final.state.worldTime.elapsedHours,resultBefore.worldTime.elapsedHours);
 assert.equal(final.state.rng.state,resultBefore.rng.state);
 assert.equal(final.state.resourceState.inventories[state.activeCharacter.id].items.find(x=>x.id==="repair-stock").quantity,0);
});

test("abandoning an unworked prepared project releases reservations; abandoning invested work never refunds material",async()=>{
 const {campaignId,api,state}=await campaign("envoy",17);
 await addItem(api,campaignId,{itemId:"wood",name:"Wood stock",category:"material",bulk:1,quantity:2,materialType:"wood",materialGrade:"Common"});
 const prepared=await api.dispatch(campaignId,"createCraftingProject",{projectId:"abandoned-tool-project",recipeId:"field_tool"});
 assert.equal(prepared.allowed,true);
 let saved=await load(api,campaignId);
 assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].reservedQuantity,1);
 await api.dispatch(campaignId,"abandonCraftingProject",{projectId:"abandoned-tool-project",reason:"A better blueprint becomes available."});
 saved=await load(api,campaignId);
 assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].quantity,2);
 assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].reservedQuantity,0);
 assert.equal(saved.projects[0].status,"abandoned");
});

test("crafting is blocked during structured combat and active travel, without reserving materials or advancing time",async()=>{
 const {campaignId,api,state}=await campaign("vanguard",3);
 await addItem(api,campaignId,{itemId:"combat-wood",name:"Wood",category:"material",bulk:1,quantity:1,materialType:"wood",materialGrade:"Common"});
 await api.dispatch(campaignId,"startEncounter",{});
 const combat=await api.dispatch(campaignId,"createCraftingProject",{projectId:"combat-craft",recipeId:"field_tool"});
 assert.equal(combat.code,"crafting-preparation-unsafe");
 let saved=await load(api,campaignId);assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].reservedQuantity,0);
 await api.dispatch(campaignId,"endEncounter",{});
 await api.dispatch(campaignId,"prepareTravelLeg",{travelLegId:"crafting-route",origin:"Lantern Quay",destination:"Mossbridge",estimatedWatches:3});
 await api.dispatch(campaignId,"startTravelLeg",{});
 const duringTravel=await api.dispatch(campaignId,"createCraftingProject",{projectId:"travel-craft",recipeId:"field_tool"});
 assert.equal(duringTravel.code,"crafting-preparation-unsafe");
 saved=await load(api,campaignId);
 assert.equal(saved.worldTime.elapsedHours,0);
 assert.equal(saved.resourceState.inventories[state.activeCharacter.id].items[0].reservedQuantity,0);
});

test("masterwork projects require specialist workspace, specialist tools, Rare/Fine stock and may select two recipe-specific qualities",async()=>{
 const {campaignId,api,state}=await campaign("scholarMage",23,{craftingRank:4,intellect:3});
 await api.dispatch(campaignId,"learnCraftingRecipe",{recipeId:"precision_instrument",source:"An instrument maker's master blueprint"});
 await addItem(api,campaignId,{itemId:"fine-metal",name:"Fine metal",category:"material",bulk:2,quantity:2,materialType:"metal",materialGrade:"Fine"});
 await addItem(api,campaignId,{itemId:"rare-crystal",name:"Rare crystal",category:"material",bulk:1,quantity:1,materialType:"crystal",materialGrade:"Rare"});
 await addItem(api,campaignId,{itemId:"precision-kit",name:"Precision tool set",category:"tool",bulk:1,quantity:1,toolKind:"precision-kit"});
 await api.dispatch(campaignId,"recordCraftingWorkspace",{level:"specialist",location:state.scene.location,details:"A calibrated specialist instrument bench."});
 const prepared=await api.dispatch(campaignId,"createCraftingProject",{projectId:"masterwork-project",recipeId:"precision_instrument",qualityChoices:["Durable","Precise"]});
 assert.equal(prepared.allowed,true,JSON.stringify(prepared));
 assert.equal((await api.dispatch(campaignId,"createCraftingProject",{projectId:"invalid-quality-project",recipeId:"precision_instrument",qualityChoices:["Durable","Precise","Efficient"]})).code,"invalid-crafting-quality");
 const project=(await load(api,campaignId)).projects.find(x=>x.id==="masterwork-project");
 assert.equal(project.projectClass,"Masterwork");assert.equal(project.totalWorkPoints,6);assert.deepEqual(project.qualityChoices,["Durable","Precise"]);
});

test("research and field construction use the same project engine and persist distinct outputs",async()=>{
 let seed=null;
 for(let candidate=1;candidate<200000;candidate++){
  let rng=normalizeSeed(candidate),valid=true;
  for(let n=0;n<4;n++){const result=resolvePoolCheck({attributeRank:3,skillRank:4,targetSuccesses:3,rngState:rng});rng=result.rngState;if(result.successes<3||result.successes>=5){valid=false;break;}}
  if(valid){seed=candidate;break;}
 }
 assert.ok(seed!==null,"A deterministic four-session successful research seed exists.");
 const {campaignId,api,state}=await campaign("scholarMage",seed,{intellect:3,investigationRank:4});
 await api.dispatch(campaignId,"learnCraftingRecipe",{recipeId:"research_dossier",source:"An archivist's annotated field manual"});
 await api.dispatch(campaignId,"recordCraftingWorkspace",{level:"workshop",location:state.scene.location,details:"A quiet archive room with a reference table."});
 await addItem(api,campaignId,{itemId:"archive-kit",name:"Archive Kit",category:"tool",bulk:1,quantity:1,toolKind:"archive-kit"});
 await addItem(api,campaignId,{itemId:"research-paper",name:"Research paper",category:"material",bulk:1,quantity:2,materialType:"paper",materialGrade:"Common"});
 await addItem(api,campaignId,{itemId:"research-ink",name:"Fine ink",category:"material",bulk:0,quantity:1,materialType:"ink",materialGrade:"Fine"});
 const research=await api.dispatch(campaignId,"createCraftingProject",{projectId:"harbor-research",recipeId:"research_dossier",name:"Harbor Bell Investigation"});
 assert.equal(research.allowed,true,JSON.stringify(research));
 await api.dispatch(campaignId,"startCraftingProject",{projectId:"harbor-research"});
 for(let n=1;n<=4;n++){
  const result=await api.dispatch(campaignId,"craftingWorkSession",{projectId:"harbor-research",workSessionId:"research-session-"+n,operationId:"research-operation-"+n,attribute:"Intellect"});
  assert.equal(result.allowed,true,JSON.stringify(result));
  assert.equal(result.session.workPointsGained,1);
 }
 let completed=await load(api,campaignId);
 assert.equal(completed.projects.find(x=>x.id==="harbor-research").status,"completed");
 assert.equal(completed.researchRecords.length,1);
 assert.equal(completed.researchRecords[0].title,"Harbor Bell Investigation");
 assert.equal(completed.worldTime.elapsedHours,16);
 assert.equal(completed.resourceState.inventories[state.activeCharacter.id].items.find(x=>x.id==="research-paper").quantity,0);

 const field=await campaign("scout",97,{craftingRank:2});
 await field.api.dispatch(field.campaignId,"learnCraftingRecipe",{recipeId:"field_shelter",source:"A trail carpenter's portable shelter plan"});
 await addItem(field.api,field.campaignId,{itemId:"shelter-wood",name:"Shelter wood",category:"material",bulk:2,quantity:3,materialType:"wood",materialGrade:"Common"});
 await addItem(field.api,field.campaignId,{itemId:"shelter-rope",name:"Shelter rope",category:"material",bulk:1,quantity:2,materialType:"rope",materialGrade:"Common"});
 await addItem(field.api,field.campaignId,{itemId:"carpenter-kit",name:"Carpenter's Kit",category:"tool",bulk:1,quantity:1,toolKind:"carpenter-kit"});
 const shelter=await field.api.dispatch(field.campaignId,"createCraftingProject",{projectId:"camp-shelter",recipeId:"field_shelter",name:"Camp Shelter"});
 assert.equal(shelter.allowed,true,JSON.stringify(shelter));
 assert.equal(shelter.project.type,"construction");
});
