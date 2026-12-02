import { resolvePoolCheck, SKILL_DICE_BY_RANK } from "./dice.mjs";
import { injuryModifierForSkill, skillDiceAfterSeriousInjury } from "./combat-injury.mjs";
import { initializeResourceState, advanceResourceHours } from "./resource-engine.mjs";

const GRADE_RANK={Common:1,Fine:2,Rare:3,Exotic:4};
const WORKSPACE_RANK={field:1,workshop:2,specialist:3};
const QUALITY_OPTIONS=["Durable","Lightweight","Concealable","Reliable","Precise","Efficient"];
const textOk=(value,max=300)=>typeof value==="string"&&value.trim().length>0&&value.length<=max;
const ok=(code,message,extra={})=>({allowed:true,code,message,...extra});
const no=(code,message,extra={})=>({allowed:false,code,message,...extra});

export const CRAFTING_RECIPES=Object.freeze([
 {id:"field_tool",name:"Field Tool Kit",description:"Assemble a compact roll of ordinary hand tools suitable for basic field repairs.",projectClass:"Simple",workPoints:1,targetSuccesses:1,skill:"Crafting",minimumSkillRank:0,attributes:["Intellect","Might"],workspace:"field",tools:[],materials:[{type:"wood",minimumGrade:"Common",quantity:1}],output:{type:"item",name:"Field Tool Kit",category:"tool",bulk:1,toolKind:"field-kit",materialGrade:null,tags:["hand-tool","repair"]},qualityOptions:["Durable","Lightweight","Reliable","Precise"],maximumQualityOptions:1,risk:"A poor fit can leave the kit awkward or unreliable."},
 {id:"field_repair",name:"Field Repair — Damaged Gear",description:"Restore one damaged tool, weapon, armor piece or gear item to intact condition.",projectClass:"Simple",workPoints:1,targetSuccesses:1,skill:"Crafting",minimumSkillRank:0,attributes:["Intellect","Might"],workspace:"field",tools:["field-kit"],materials:[{type:"repair-stock",minimumGrade:"Common",quantity:1}],output:{type:"repair",repairFrom:"damaged",repairTo:"intact"},qualityOptions:["Durable","Reliable"],maximumQualityOptions:1,risk:"A rushed repair may leave the component misaligned."},
 {id:"camp_tool",name:"Camp Tool — Pegs and Wedges",description:"Make a small bundle of durable pegs and wedges for camp or field use.",projectClass:"Simple",workPoints:1,targetSuccesses:1,skill:"Crafting",minimumSkillRank:0,attributes:["Intellect","Might"],workspace:"field",tools:[],materials:[{type:"wood",minimumGrade:"Common",quantity:1}],output:{type:"item",name:"Camp Peg and Wedge Bundle",category:"gear",bulk:1,tags:["camp","woodwork"]},qualityOptions:["Durable","Lightweight","Efficient"],maximumQualityOptions:1,risk:"A rushed cut may waste some usable stock."},
 {id:"broken_repair",name:"Workshop Repair — Broken Equipment",description:"Rebuild a broken tool, weapon, armor piece or gear item using a proper bench and repair stock.",projectClass:"Complex",workPoints:4,targetSuccesses:3,skill:"Crafting",minimumSkillRank:2,attributes:["Intellect","Might"],workspace:"workshop",tools:["repair-kit"],materials:[{type:"repair-stock",minimumGrade:"Common",quantity:2},{type:"metal",minimumGrade:"Common",quantity:1}],output:{type:"repair",repairFrom:"broken",repairTo:"intact"},qualityOptions:["Durable","Reliable","Precise"],maximumQualityOptions:1,risk:"A failed structural repair can worsen the damaged fitting."},
 {id:"basic_weapon",name:"Basic Workshop Weapon",description:"Produce a simple, functional one-handed weapon to an established pattern.",projectClass:"Standard",workPoints:2,targetSuccesses:2,skill:"Crafting",minimumSkillRank:1,attributes:["Might","Intellect"],workspace:"workshop",tools:["smithing-kit"],materials:[{type:"metal",minimumGrade:"Common",quantity:1},{type:"wood",minimumGrade:"Common",quantity:1}],output:{type:"item",name:"Crafted One-Handed Weapon",category:"weapon",bulk:1,tags:["weapon","mundane"]},qualityOptions:["Durable","Lightweight","Reliable"],maximumQualityOptions:1,risk:"A poor temper or balance can compromise the finished weapon."},
 {id:"leather_armor",name:"Fitted Leather Armor",description:"Cut, shape and stitch a protective leather garment to the wearer's measurements.",projectClass:"Complex",workPoints:4,targetSuccesses:3,skill:"Crafting",minimumSkillRank:2,attributes:["Intellect","Might"],workspace:"workshop",tools:["leatherworker-kit"],materials:[{type:"leather",minimumGrade:"Fine",quantity:2},{type:"thread",minimumGrade:"Common",quantity:1}],output:{type:"item",name:"Fitted Leather Armor",category:"armor",bulk:2,tags:["armor","leatherwork"]},qualityOptions:["Durable","Lightweight","Concealable"],maximumQualityOptions:1,risk:"A bad seam can split under strain."},
 {id:"research_dossier",name:"Research Dossier",description:"Conduct a structured investigation and record a coherent answer to a research question.",projectClass:"Complex",workPoints:4,targetSuccesses:3,skill:"Investigation",minimumSkillRank:2,attributes:["Intellect"],workspace:"workshop",tools:["archive-kit"],materials:[{type:"paper",minimumGrade:"Common",quantity:2},{type:"ink",minimumGrade:"Fine",quantity:1}],output:{type:"record",name:"Research Dossier",recordKind:"research"},qualityOptions:["Precise","Reliable"],maximumQualityOptions:1,risk:"A weak source or flawed inference can leave a false conclusion in the record."},
 {id:"field_shelter",name:"Field Shelter Frame",description:"Construct a portable timber frame and lashings for a weather-resistant expedition shelter.",projectClass:"Complex",workPoints:4,targetSuccesses:3,skill:"Crafting",minimumSkillRank:2,attributes:["Might","Intellect"],workspace:"field",tools:["carpenter-kit"],materials:[{type:"wood",minimumGrade:"Common",quantity:3},{type:"rope",minimumGrade:"Common",quantity:2}],output:{type:"item",name:"Field Shelter Frame",category:"gear",bulk:4,tags:["construction","shelter","portable-structure"]},qualityOptions:["Durable","Lightweight","Reliable","Efficient"],maximumQualityOptions:1},
 {id:"precision_instrument",name:"Masterwork Precision Instrument",description:"Build a specialist measuring or diagnostic instrument from fine, carefully fitted components.",projectClass:"Masterwork",workPoints:6,targetSuccesses:4,skill:"Crafting",minimumSkillRank:4,attributes:["Intellect"],workspace:"specialist",tools:["precision-kit"],materials:[{type:"metal",minimumGrade:"Fine",quantity:2},{type:"crystal",minimumGrade:"Rare",quantity:1}],output:{type:"item",name:"Masterwork Precision Instrument",category:"tool",bulk:1,toolKind:"precision",tags:["precision","specialist"]},qualityOptions:["Durable","Lightweight","Reliable","Precise","Efficient"],maximumQualityOptions:2,risk:"A misaligned assembly can ruin the instrument's calibration."}
]);

function recipeFor(id){return CRAFTING_RECIPES.find(row=>row.id===id)??null;}
function craftingState(state){
 const resources=initializeResourceState(state);
 resources.crafting??={knownRecipesByOwner:{},workspaceByOwner:{},activeProjectByOwner:{}};
 const c=resources.crafting;
 c.knownRecipesByOwner??={};c.workspaceByOwner??={};c.activeProjectByOwner??={};
 const pcId=state.activeCharacter.id;
 c.knownRecipesByOwner[pcId]??=["field_tool","field_repair","camp_tool"];
 c.workspaceByOwner[pcId]??={level:"field",location:state.scene?.location??"Unknown",details:"Portable field workspace",recordedAt:null};
 state.projects??=[];
 return c;
}
function emit(state,type,summary,data={}){
 state.eventSequence=(state.eventSequence??0)+1;
 const row={id:state.campaignId+":event:"+state.eventSequence,sequence:state.eventSequence,type,summary,data:structuredClone(data),at:new Date().toISOString()};
 state.domainEvents??=[];state.domainEvents.push(row);state.meta.updatedAt=row.at;return row;
}
function note(state,kind,content,details={}){
 state.journal??=[];const row={id:state.campaignId+":journal:"+(state.journal.length+1),kind,text:content,details:structuredClone(details),at:new Date().toISOString(),sceneId:state.scene?.id??null,chapterId:state.chapter?.id??null};
 state.journal.push(row);if(state.journal.length>1000)state.journal.splice(0,state.journal.length-1000);return row;
}
function inventory(state,ownerId=state.activeCharacter.id){return initializeResourceState(state).inventories[ownerId]??null;}
function activeProject(state,ownerId=state.activeCharacter.id){const c=craftingState(state),id=c.activeProjectByOwner[ownerId];return state.projects.find(project=>project.id===id&&project.status==="in-progress")??null;}
function projectById(state,id){return state.projects.find(row=>row.id===id)??null;}
function availableQuantity(item){return Math.max(0,item.quantity-(item.reservedQuantity??0));}
function toolAvailable(inv,toolKind){
 return inv.items.some(item=>item.quantity>0&&item.category==="tool"&&item.condition!=="broken"&&(item.toolKind===toolKind||(item.tags??[]).includes(toolKind)));
}
function workspaceAvailable(state,recipe,ownerId){
 const c=craftingState(state),workspace=c.workspaceByOwner[ownerId]??{level:"field",location:state.scene?.location};
 const level=WORKSPACE_RANK[workspace.level]??0,required=WORKSPACE_RANK[recipe.workspace]??99;
 if(level<required)return {allowed:false,reason:"This project requires a "+recipe.workspace+" workspace; the current recorded workspace is "+(workspace.level??"none")+"."};
 if(workspace.location&&state.scene?.location&&workspace.location!==state.scene.location)return {allowed:false,reason:"The recorded workspace is at "+workspace.location+", not the current location "+state.scene.location+"."};
 return {allowed:true,workspace:structuredClone(workspace)};
}
function materialPlan(inv,requirements){
 const plan=[];
 for(const requirement of requirements){
  let remaining=requirement.quantity;
  const candidates=inv.items.filter(item=>item.category==="material"&&item.materialType===requirement.type&&GRADE_RANK[item.materialGrade]>=GRADE_RANK[requirement.minimumGrade]&&availableQuantity(item)>0)
   .sort((a,b)=>(GRADE_RANK[a.materialGrade]??0)-(GRADE_RANK[b.materialGrade]??0)||String(a.id).localeCompare(String(b.id)));
  for(const item of candidates){
   if(remaining<=0)break;
   const quantity=Math.min(remaining,availableQuantity(item));
   if(quantity>0){plan.push({itemId:item.id,materialType:requirement.type,materialGrade:item.materialGrade,quantity});remaining-=quantity;}
  }
  if(remaining>0)return {allowed:false,missing:{materialType:requirement.type,minimumGrade:requirement.minimumGrade,quantity:remaining}};
 }
 return {allowed:true,plan};
}
function requiredToolsMissing(inv,recipe){return recipe.tools.filter(kind=>!toolAvailable(inv,kind));}
function validateWorkspaceTools(state,ownerId,recipe){
 const inv=inventory(state,ownerId),workspace=workspaceAvailable(state,recipe,ownerId);
 if(!inv)return {allowed:false,code:"crafting-inventory-not-found",message:"No inventory exists for the project lead."};
 if(!workspace.allowed)return {allowed:false,code:"crafting-workspace-required",message:workspace.reason};
 const missingTools=requiredToolsMissing(inv,recipe);
 if(missingTools.length)return {allowed:false,code:"crafting-tools-required",message:"Missing required tool(s): "+missingTools.join(", ")+".",missingTools};
 return {allowed:true,workspace:workspace.workspace,inventory:inv};
}
function releaseReservations(state,project){
 const inv=inventory(state,project.ownerId);
 for(const reservation of project.materialReservations??[]){
  const item=inv?.items.find(row=>row.id===reservation.itemId);
  if(item)item.reservedQuantity=Math.max(0,(item.reservedQuantity??0)-reservation.quantity);
 }
 project.materialReservations=[];project.reservationsReleasedAt=new Date().toISOString();
}
function commitMaterials(state,project){
 const inv=inventory(state,project.ownerId);
 for(const reservation of project.materialReservations??[]){
  const item=inv?.items.find(row=>row.id===reservation.itemId);
  if(!item||item.quantity<reservation.quantity||(item.reservedQuantity??0)<reservation.quantity)return false;
 }
 for(const reservation of project.materialReservations??[]){
  const item=inv.items.find(row=>row.id===reservation.itemId);
  item.quantity-=reservation.quantity;item.reservedQuantity-=reservation.quantity;item.lastConsumedAt=new Date().toISOString();
 }
 project.materialsConsumed=true;project.materialsConsumedAt=new Date().toISOString();
 return true;
}
function projectEligibility(state,recipe,ownerId,targetItemId){
 const pc=state.activeCharacter,rank=pc.skills?.[recipe.skill]??0;
 if(rank<recipe.minimumSkillRank)return {allowed:false,code:"crafting-skill-rank-required",message:recipe.skill+" Rank "+recipe.minimumSkillRank+" is required for this recipe.",requiredRank:recipe.minimumSkillRank,currentRank:rank};
 const setup=validateWorkspaceTools(state,ownerId,recipe);
 if(!setup.allowed)return setup;
 if(recipe.output.type==="repair"){
  if(!textOk(targetItemId,120))return {allowed:false,code:"repair-target-required",message:"Choose the damaged or broken inventory item to repair."};
  const target=setup.inventory.items.find(row=>row.id===targetItemId);
  if(!target||!["weapon","armor","tool","gear"].includes(target.category))return {allowed:false,code:"repair-target-not-found",message:"The repair target must be a carried weapon, armor piece, tool or gear item."};
  if(target.condition!==recipe.output.repairFrom)return {allowed:false,code:"repair-target-condition-mismatch",message:"This recipe repairs "+recipe.output.repairFrom+" items, but the selected item is "+(target.condition??"intact")+"."};
 }
 return {allowed:true,...setup};
}
function learnRecipe(state,p){
 const c=craftingState(state),recipe=recipeFor(p.recipeId),pc=state.activeCharacter;
 if(!recipe)return no("crafting-recipe-not-found","That recipe is not in the current campaign catalogue.");
 if(!textOk(p.source,300))return no("crafting-recipe-source-required","Record the blueprint, mentor, manual or other in-world source before learning a recipe.");
 const list=c.knownRecipesByOwner[pc.id];
 if(list.includes(recipe.id))return no("crafting-recipe-already-known","This recipe is already known.");
 list.push(recipe.id);
 emit(state,"CraftingRecipeLearned",pc.name+" learns "+recipe.name+".",{ownerId:pc.id,recipeId:recipe.id,source:p.source.trim()});
 note(state,"system","Crafting recipe learned: "+recipe.name+". Source: "+p.source.trim()+".",{recipeId:recipe.id,source:p.source.trim()});
 return ok("crafting-recipe-learned","Recipe added to the character's known blueprints.",{recipeId:recipe.id,knownRecipes:[...list]});
}
function recordWorkspace(state,p){
 const c=craftingState(state),ownerId=state.activeCharacter.id;
 if(state.encounter?.active||state.travel?.activeLeg?.status==="in-progress")return no("workspace-recording-unsafe","Record or change a workshop only outside combat and active travel.");
 if(!Object.hasOwn(WORKSPACE_RANK,p.level)||!textOk(p.location,120)||!textOk(p.details,300))return no("invalid-crafting-workspace","Choose Field, Workshop or Specialist and describe its location and facilities.");
 const workspace={level:p.level,location:p.location.trim(),details:p.details.trim(),recordedAt:new Date().toISOString()};
 c.workspaceByOwner[ownerId]=workspace;
 emit(state,"CraftingWorkspaceRecorded","Crafting workspace recorded: "+p.level+" at "+p.location+".",{ownerId,workspace});
 note(state,"system","Crafting workspace recorded: "+p.level+" at "+p.location+".",{ownerId,workspace});
 return ok("crafting-workspace-recorded","Crafting workspace saved.",{workspace});
}
function createProject(state,p){
 const c=craftingState(state),ownerId=state.activeCharacter.id,recipe=recipeFor(p.recipeId);
 if(!recipe)return no("crafting-recipe-not-found","Choose a published recipe from the current catalogue.");
 if(!textOk(p.projectId,160))return no("crafting-project-id-required","A stable project ID is required.");
 if(projectById(state,p.projectId))return no("crafting-project-id-used","That project ID already exists; project records are never reused.");
 if(!c.knownRecipesByOwner[ownerId].includes(recipe.id))return no("crafting-recipe-unknown","Learn the recipe from an in-world blueprint or mentor before preparing this project.");
 if(state.encounter?.active||state.travel?.activeLeg?.status==="in-progress")return no("crafting-preparation-unsafe","Prepare projects outside structured combat and active travel.");
 const eligibility=projectEligibility(state,recipe,ownerId,p.targetItemId);
 if(!eligibility.allowed)return eligibility;
 const selected=Array.isArray(p.qualityChoices)?[...new Set(p.qualityChoices)]:[];
 if(selected.length>recipe.maximumQualityOptions||selected.some(choice=>!recipe.qualityOptions.includes(choice)))return no("invalid-crafting-quality","Choose only the quality options listed for this recipe (maximum "+recipe.maximumQualityOptions+").");
 const plan=materialPlan(eligibility.inventory,recipe.materials);
 if(!plan.allowed)return no("crafting-materials-insufficient","Not enough suitable materials for this recipe.",{missing:plan.missing});
 for(const row of plan.plan){const item=eligibility.inventory.items.find(x=>x.id===row.itemId);item.reservedQuantity=(item.reservedQuantity??0)+row.quantity;}
 const project={
  id:p.projectId.trim(),type:recipe.output.type==="repair"?"repair":recipe.output.type==="record"?"research":recipe.id==="field_shelter"?"construction":"craft",recipeId:recipe.id,recipeName:recipe.name,recipeSnapshot:structuredClone(recipe),
  name:textOk(p.name,120)?p.name.trim():recipe.name,ownerId,createdAt:new Date().toISOString(),status:"prepared",
  projectClass:recipe.projectClass,totalWorkPoints:recipe.workPoints,targetSuccesses:recipe.targetSuccesses,workPoints:0,
  skill:recipe.skill,minimumSkillRank:recipe.minimumSkillRank,attributeOptions:[...recipe.attributes],workspace:recipe.workspace,preparedWorkspace:structuredClone(eligibility.workspace),
  requiredTools:[...recipe.tools],materialReservations:plan.plan,materialsConsumed:false,
  qualityChoices:selected,riskAccepted:p.riskAccepted===true,riskDescription:p.riskAccepted===true&&textOk(p.riskDescription,300)?p.riskDescription.trim():null,
  targetItemId:recipe.output.type==="repair"?p.targetItemId:null,workSessions:[],complications:[],resultItemId:null,completedAt:null,
 };
 state.projects.push(project);
 emit(state,"CraftingProjectPrepared","Crafting project prepared: "+project.name+".",{project});
 note(state,"system","Crafting project prepared: "+project.name+" · "+project.projectClass+" · "+project.totalWorkPoints+" Work Points · "+recipe.materials.map(x=>x.quantity+" "+x.minimumGrade+" "+x.type).join(", ")+".",{projectId:project.id,recipeId:recipe.id});
 return ok("crafting-project-prepared","Project prepared; materials are reserved but are not consumed until the first successful work progress.",{project:structuredClone(project)});
}
function startProject(state,p){
 const c=craftingState(state),project=projectById(state,p.projectId);
 if(!project||project.ownerId!==state.activeCharacter.id)return no("crafting-project-not-found","Choose one of your recorded projects.");
 if(project.status!=="prepared")return no("crafting-project-not-prepared","Only a prepared project can be started.");
 if(activeProject(state,project.ownerId))return no("crafting-project-already-active","Finish, pause or abandon the active project before starting another.");
 const recipe=recipeFor(project.recipeId),eligible=projectEligibility(state,recipe,project.ownerId,project.targetItemId);
 if(!eligible.allowed)return eligible;
 project.status="in-progress";project.startedAt=new Date().toISOString();c.activeProjectByOwner[project.ownerId]=project.id;
 emit(state,"CraftingProjectStarted","Work begins on "+project.name+".",{projectId:project.id});
 note(state,"system","Crafting project started: "+project.name+".");
 return ok("crafting-project-started","Project is active; each Work Session takes four hours.",{project:structuredClone(project)});
}
function completeProject(state,project){
 const inv=inventory(state,project.ownerId),recipe=project.recipeSnapshot;
 if(recipe.output.type==="record"){
  const record={id:project.id+":record",projectId:project.id,ownerId:project.ownerId,kind:recipe.output.recordKind??"research",title:project.name,recipeId:recipe.id,createdAt:new Date().toISOString(),qualityOptions:[...project.qualityChoices],sourceMaterials:structuredClone(project.materialReservations),workSessionIds:project.workSessions.map(row=>row.id)};
  state.researchRecords??=[];state.researchRecords.push(record);
  project.resultItemId=record.id;project.resultSummary=record.title+" recorded in the campaign research archive";
 }else if(recipe.output.type==="repair"){
  const target=inv.items.find(row=>row.id===project.targetItemId);
  if(!target||target.condition!==recipe.output.repairFrom)return false;
  target.condition=recipe.output.repairTo;target.repairedAt=new Date().toISOString();target.repairProjectId=project.id;
  project.resultItemId=target.id;project.resultSummary=target.name+" repaired to "+target.condition;
 }else{
  const output=recipe.output,itemId=project.id+":output";
  if(inv.items.some(row=>row.id===itemId))return false;
  const item={id:itemId,name:output.name,category:output.category,bulk:output.bulk,quantity:1,reservedQuantity:0,equipped:false,quality:project.qualityChoices.length?project.qualityChoices.join(" + "):"Basic",qualityOptions:[...project.qualityChoices],description:"Crafted from "+recipe.name+".",materialType:null,materialGrade:output.materialGrade??null,toolKind:output.toolKind??null,tags:[...(output.tags??[])],condition:"intact",recipeId:recipe.id,craftedAt:new Date().toISOString()};
  inv.items.push(item);project.resultItemId=itemId;project.resultSummary=item.name+" added to inventory";
 }
 project.status="completed";project.completedAt=new Date().toISOString();
 const c=craftingState(state);if(c.activeProjectByOwner[project.ownerId]===project.id)delete c.activeProjectByOwner[project.ownerId];
 emit(state,"CraftingProjectCompleted","Crafting project completed: "+project.name+".",{projectId:project.id,resultItemId:project.resultItemId,resultSummary:project.resultSummary});
 note(state,"system","Crafting project completed: "+project.name+". "+project.resultSummary+".",{projectId:project.id,resultItemId:project.resultItemId});
 return true;
}
function workSession(state,p){
 const c=craftingState(state),project=projectById(state,p.projectId),pc=state.activeCharacter,resources=initializeResourceState(state);
 if(!textOk(p.operationId,160))return no("crafting-session-id-required","A unique operation ID is required for exactly-once Work Session progress.");
 if(resources.operationLedger[p.operationId])return no("resource-operation-already-recorded","This Work Session operation has already been committed.");
 if(!project||project.ownerId!==pc.id)return no("crafting-project-not-found","Choose one of your recorded projects.");
 if(project.status!=="in-progress"||c.activeProjectByOwner[pc.id]!==project.id)return no("crafting-project-not-active","Start or resume this project before recording work.");
 if(state.encounter?.active||state.travel?.activeLeg?.status==="in-progress"||state.magicState?.pendingCast||state.magicState?.pendingRitualId)return no("crafting-work-session-unsafe","A Work Session cannot run during combat, active travel, or a pending magical working.");
 if(!textOk(p.workSessionId,160))return no("crafting-session-id-required","A unique Work Session ID is required for exactly-once progress.");
 if(project.workSessions.some(session=>session.id===p.workSessionId))return no("crafting-work-session-already-recorded","This Work Session ID has already been committed.");
 const recipe=project.recipeSnapshot,eligible=projectEligibility(state,recipe,pc.id,project.targetItemId);
 if(!eligible.allowed)return eligible;
 const attribute=p.attribute??recipe.attributes[0],attributeRank=pc.attributes?.[attribute],skillRank=pc.skills?.[recipe.skill]??0;
 if(!recipe.attributes.includes(attribute)||!Number.isInteger(attributeRank)||!Number.isInteger(skillRank))return no("crafting-check-traits-invalid","Choose one of the Attribute options permitted by the recipe.");
 const injury=injuryModifierForSkill(pc.injuries,recipe.skill);
 if(injury.blocked&&!textOk(p.workaround,400))return no("crafting-action-restricted",injury.reason);
 const override=injury.downgradeOneDie?skillDiceAfterSeriousInjury(SKILL_DICE_BY_RANK[skillRank]):undefined;
 const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses:project.targetSuccesses,rngState:state.rng.state,skillDiceOverride:override});
 if(!result.possible)return no("crafting-check-impossible","This Work Session target exceeds the character's current maximum possible pool result; improve the required Attribute or Skill first.",{maximumPossibleSuccesses:result.maximumPossibleSuccesses,targetSuccesses:result.targetSuccesses});
 const margin=result.successes-project.targetSuccesses;
 let gained=margin>=2?2:margin>=0?1:0,qualityReward=null;
 if(margin>=3&&textOk(p.qualityReward,40)&&recipe.qualityOptions.includes(p.qualityReward)&&!project.qualityChoices.includes(p.qualityReward)&&project.qualityChoices.length<recipe.maximumQualityOptions){
  qualityReward=p.qualityReward;project.qualityChoices.push(qualityReward);gained=1;
 }
 let complication=null;
 if(result.successes===0&&project.riskAccepted&&project.riskDescription&&textOk(p.complication,300)){
  complication={id:project.id+":complication:"+(project.complications.length+1),description:p.complication.trim(),risk:project.riskDescription,status:"open",createdAt:new Date().toISOString()};
  project.complications.push(complication);
 }
 // Materials remain reserved after an unsuccessful session; they become invested only
 // when the project gains its first Work Point.
 if(gained>0&&!project.materialsConsumed){
  if(!commitMaterials(state,project))return no("crafting-material-reservation-invalid","Reserved materials are no longer present; no project progress or time was committed.");
 }
 const time=advanceResourceHours(state,4);
 state.rng.state=result.rngState;state.rng.drawCount+=result.rolls.length;
 project.workPoints=Math.min(project.totalWorkPoints,project.workPoints+gained);
 const session={id:p.workSessionId,operationId:p.operationId,number:project.workSessions.length+1,attribute,skill:recipe.skill,skillRank,attributeRank,targetSuccesses:project.targetSuccesses,successes:result.successes,outcome:result.outcome,rolls:result.rolls,dice:result.dice,margin,workPointsGained:gained,workPointsAfter:project.workPoints,qualityReward,time:{from:time.from,to:time.to,hours:4},complication,recordedAt:new Date().toISOString()};
 project.workSessions.push(session);
 resources.operationLedger[p.operationId]={type:"craftingWorkSession",details:{projectId:project.id,workSessionId:p.workSessionId,workPointsGained:gained},recordedAt:new Date().toISOString()};
 emit(state,"CraftingWorkSessionCompleted","Work Session "+session.number+" on "+project.name+": "+result.outcome+".",{projectId:project.id,session});
 note(state,"roll","Crafting Work Session "+session.number+" · "+recipe.skill+" "+result.outcome.toUpperCase()+" ("+result.successes+"/"+project.targetSuccesses+"). "+gained+" Work Point(s) gained; progress "+project.workPoints+"/"+project.totalWorkPoints+".",{projectId:project.id,...session});
 if(project.workPoints>=project.totalWorkPoints){
  if(!completeProject(state,project))return no("crafting-project-completion-failed","Project reached its Work Point target but its output could not be safely committed.");
 }
 return ok(project.status==="completed"?"crafting-project-completed":"crafting-work-session-recorded",project.status==="completed"?"Project complete: "+project.resultSummary+".":"Work Session recorded.",{project:structuredClone(project),session,worldTime:state.worldTime});
}
function pauseProject(state,p){
 const c=craftingState(state),project=projectById(state,p.projectId);
 if(!project||project.ownerId!==state.activeCharacter.id||project.status!=="in-progress")return no("crafting-project-not-active","Choose your active project to pause.");
 project.status="paused";project.pausedAt=new Date().toISOString();project.pauseReason=textOk(p.reason,300)?p.reason.trim():"Work paused.";
 if(c.activeProjectByOwner[project.ownerId]===project.id)delete c.activeProjectByOwner[project.ownerId];
 emit(state,"CraftingProjectPaused","Crafting project paused: "+project.name+".",{projectId:project.id,reason:project.pauseReason});
 note(state,"system","Crafting project paused: "+project.name+". "+project.pauseReason,{projectId:project.id});
 return ok("crafting-project-paused","Project paused; its Work Points and reserved or invested materials remain recorded.",{project:structuredClone(project)});
}
function resumeProject(state,p){
 const c=craftingState(state),project=projectById(state,p.projectId);
 if(!project||project.ownerId!==state.activeCharacter.id||project.status!=="paused")return no("crafting-project-not-paused","Choose one of your paused projects.");
 if(activeProject(state,project.ownerId))return no("crafting-project-already-active","Another crafting project is already active.");
 const recipe=project.recipeSnapshot,eligible=projectEligibility(state,recipe,project.ownerId,project.targetItemId);
 if(!eligible.allowed)return eligible;
 project.status="in-progress";project.resumedAt=new Date().toISOString();c.activeProjectByOwner[project.ownerId]=project.id;
 emit(state,"CraftingProjectResumed","Crafting project resumed: "+project.name+".",{projectId:project.id});
 note(state,"system","Crafting project resumed: "+project.name+".",{projectId:project.id});
 return ok("crafting-project-resumed","Project resumed with its recorded Work Points and material state.",{project:structuredClone(project)});
}
function abandonProject(state,p){
 const c=craftingState(state),project=projectById(state,p.projectId);
 if(!project||project.ownerId!==state.activeCharacter.id||!["prepared","in-progress","paused"].includes(project.status))return no("crafting-project-not-open","Choose an open project to abandon.");
 if(!project.materialsConsumed)releaseReservations(state,project);
 project.status="abandoned";project.abandonedAt=new Date().toISOString();project.abandonReason=textOk(p.reason,300)?p.reason.trim():"Project abandoned.";
 if(c.activeProjectByOwner[project.ownerId]===project.id)delete c.activeProjectByOwner[project.ownerId];
 emit(state,"CraftingProjectAbandoned","Crafting project abandoned: "+project.name+".",{projectId:project.id,materialsConsumed:project.materialsConsumed,reason:project.abandonReason});
 note(state,"system","Crafting project abandoned: "+project.name+". "+(project.materialsConsumed?"Invested materials remain spent.":"Reserved materials were returned to available inventory."),{projectId:project.id});
 return ok("crafting-project-abandoned","Project closed without duplicating or refunding invested materials.",{project:structuredClone(project)});
}
function damageInventoryItem(state,p){
 const resources=initializeResourceState(state),bad=resources.operationLedger[p.operationId];
 if(!textOk(p.operationId,160))return no("operation-id-required","A unique damage operation ID is required.");
 if(bad)return no("resource-operation-already-recorded","This damage event has already been recorded.");
 const inv=inventory(state),item=inv?.items.find(row=>row.id===p.itemId);
 if(!item||!["weapon","armor","tool","gear"].includes(item.category))return no("damageable-item-not-found","Choose a carried weapon, armor item, tool or gear item.");
 const next=item.condition==="intact"?"damaged":item.condition==="damaged"?"broken":null;
 if(!next)return no("item-already-broken","This item is already broken.");
 item.condition=next;item.damagedAt=new Date().toISOString();item.damageDescription=textOk(p.reason,300)?p.reason.trim():"Damage recorded in play.";
 resources.operationLedger[p.operationId]={type:"damageInventoryItem",details:{itemId:item.id,from:next==="damaged"?"intact":"damaged",to:next},recordedAt:new Date().toISOString()};
 emit(state,"InventoryItemDamaged",item.name+" is now "+next+".",{itemId:item.id,condition:next,reason:item.damageDescription});
 note(state,"system",item.name+" is now "+next+". "+item.damageDescription,{itemId:item.id,condition:next});
 return ok("inventory-item-damaged","Item condition updated.",{item:structuredClone(item)});
}
export function reduceCraftingCommand(state,type,payload={}){
 craftingState(state);
 switch(type){
  case "learnCraftingRecipe":return learnRecipe(state,payload);
  case "recordCraftingWorkspace":return recordWorkspace(state,payload);
  case "createCraftingProject":return createProject(state,payload);
  case "startCraftingProject":return startProject(state,payload);
  case "craftingWorkSession":return workSession(state,payload);
  case "pauseCraftingProject":return pauseProject(state,payload);
  case "resumeCraftingProject":return resumeProject(state,payload);
  case "abandonCraftingProject":return abandonProject(state,payload);
  case "damageInventoryItem":return damageInventoryItem(state,payload);
  default:return no("unknown-crafting-command","Unsupported crafting command: "+String(type));
 }
}
export function craftingView(state,ownerId=state.activeCharacter.id){
 const c=craftingState(state),inv=inventory(state,ownerId);
 return {
  knownRecipes:[...(c.knownRecipesByOwner[ownerId]??[])].map(id=>recipeFor(id)).filter(Boolean),
  workspace:structuredClone(c.workspaceByOwner[ownerId]??{level:"field",location:state.scene?.location??"Unknown"}),
  projects:state.projects.filter(project=>project.ownerId===ownerId).map(project=>structuredClone(project)),
  activeProjectId:c.activeProjectByOwner[ownerId]??null,
  materials:(inv?.items??[]).filter(item=>item.category==="material").map(item=>({id:item.id,name:item.name,materialType:item.materialType,materialGrade:item.materialGrade,quantity:item.quantity,available:availableQuantity(item),reservedQuantity:item.reservedQuantity??0})),
  tools:(inv?.items??[]).filter(item=>item.category==="tool"&&item.quantity>0).map(item=>({id:item.id,name:item.name,toolKind:item.toolKind,condition:item.condition}))
 };
}
