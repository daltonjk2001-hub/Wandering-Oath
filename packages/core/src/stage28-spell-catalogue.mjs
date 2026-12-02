// Stage 28 catalogue expansion. Effects are restricted to handlers implemented by
// Stage 26; utility spells grant one bounded, same-scene Skill die benefit.
const ritualPlan = (grade, materialCosts = grade >= 5 ? 2 : 1) => {
  const hours = grade >= 5 ? 12 : 8;
  const each = hours / 4;
  return {
    singleCasterEligible:true,
    stages:["research","preparation","invocation","resolution"],
    durationHours:hours,
    stageHours:{research:each,preparation:each,invocation:each,resolution:each},
    materialCosts,
    qualifyingInterruptionTags:["site-disturbed","pattern-fracture"],
    stageLossByTag:{
      "site-disturbed":["preparation"],
      "pattern-fracture":["research","invocation"],
    },
    failureConsequences:"The working's stored pattern collapses; consumed materials, spent time, and Strain are not refunded.",
  };
};

function spell({id,name,tradition,grade,description,effect,actionTime="main",rangeBands=["Engaged","Close"],targetRule="self",duration={type:"instant"},components=["verbal","somatic"],concentration=false,attribute="Intellect",counterable=true,surgeOptions,marginEnhancements,partialEffect,permission,ritualMaterials}) {
  const strainCost=grade;
  const base={
    id,name,tradition,grade,requiredSuccesses:grade,actionTime,rangeBands,targetRule,area:null,
    effect:{...effect,description},duration,strainCost,components,concentration,counterable,
    surgeOptions:surgeOptions??(effect.type==="damage"?["increaseImpact"]:effect.type==="ward"&&duration.type==="rounds"?["extendDuration"]:[]),
    marginEnhancements:marginEnhancements??(
      effect.type==="damage"&&grade>=3?{strong:"increaseImpact",exceptional:"increaseImpact"}:
      effect.type==="ward"&&duration.type==="rounds"?{strong:"extendDuration"}:{}
    ),
    permission:permission??(grade<4?null:actionTime==="ritual"
      ? {kind:"ritual",details:"This high-grade working must be completed through the four-stage single-caster ritual procedure."}
      : {kind:"setting-rule",details:"This high-grade working is available only where the campaign profile permits its grade and the Director records its setting authority."}),
    attribute,
  };
  if(actionTime==="ritual")base.ritualPlan=ritualPlan(grade,ritualMaterials);
  if(effect.type==="damage"&&effect.impact>1)base.partialEffect={type:"damage",impact:effect.impact-1,damageType:"magical",description:"The force manifests at reduced Impact."};
  if(effect.type==="ward"&&effect.guardBonus>1)base.partialEffect={type:"ward",guardBonus:effect.guardBonus-1,description:"A lesser ward forms."};
  if(effect.type==="healing"&&effect.recoveryPoints>1)base.partialEffect={type:"healing",mode:"recovery",recoveryPoints:effect.recoveryPoints-1,description:"The restorative pattern advances less recovery."};
  if(effect.type==="utility"&&effect.bonusSkill)base.partialEffect={type:"utility",bonusSkill:effect.bonusSkill,bonusDie:"d4",description:"The insight is incomplete but still offers a small opening."};
  return base;
}
const utility=(id,name,tradition,grade,bonusSkill,description,options={})=>spell({
  id,name,tradition,grade,description,
  effect:{type:"utility",bonusSkill,bonusDie:options.bonusDie??(grade>=5?"d10":grade>=4?"d8":"d6")},
  targetRule:options.targetRule??"selfOrAlly",
  rangeBands:options.rangeBands??["Engaged","Close"],
  actionTime:options.actionTime??"main",
  duration:{type:"instant"},
  components:options.components??["verbal","somatic"],
  attribute:options.attribute??"Intellect",
  ...options,
});
const damage=(id,name,tradition,grade,impact,description,options={})=>spell({
  id,name,tradition,grade,description,effect:{type:"damage",impact,damageType:"magical",wardPierce:options.wardPierce??0},
  targetRule:"enemy",rangeBands:options.rangeBands??["Close","Near","Far"],
  components:options.components??["verbal","somatic"],
  attribute:options.attribute??"Intellect",
  ...options,
});
const ward=(id,name,tradition,grade,guardBonus,rounds,description,options={})=>spell({
  id,name,tradition,grade,description,effect:{type:"ward",guardBonus},
  targetRule:options.targetRule??"selfOrAlly",
  rangeBands:options.rangeBands??["Engaged","Close"],
  duration:options.duration??{type:"rounds",rounds},
  concentration:options.concentration??false,
  components:options.components??["verbal","somatic"],
  ...options,
});
const healing=(id,name,tradition,grade,recoveryPoints,description,options={})=>spell({
  id,name,tradition,grade,description,effect:{type:"healing",mode:"recovery",recoveryPoints},
  targetRule:"injury",rangeBands:["Engaged","Close"],
  components:options.components??["verbal","somatic","material"],
  ...options,
});
const counter=(id,name,grade,description,options={})=>spell({
  id,name,tradition:"Counter-magic",grade,description,
  effect:{type:"counter",counterBonus:options.counterBonus??0},actionTime:"reaction",targetRule:"enemy",
  rangeBands:options.rangeBands??["Engaged","Close","Near","Far"],
  duration:{type:"instant"},components:options.components??["verbal","somatic"],
  concentration:false,counterable:false,attribute:options.attribute??"Intellect",
  permission:options.permission,
});

export const STAGE28_SPELL_LIBRARY = Object.freeze([
  // Unaligned — independent workings that do not claim a specialist tradition.
  utility("measured_insight","Measured Insight","Unaligned",1,"Insight","A quiet inner alignment steadies the caster's next attempt to read intent."),
  healing("unbound_mending","Unbound Mending","Unaligned",2,1,"A simple restorative pattern advances one Recovery Point on an eligible injury."),
  ward("discordant_aegis","Discordant Aegis","Unaligned",3,1,3,"A shifting, unspecialized ward frustrates one incoming line of pressure."),
  utility("concordance_rite","Concordance Pattern","Unaligned",4,"Investigation","A carefully researched pattern reveals a useful connection and grants one prepared investigative opening.",{actionTime:"main",rangeBands:["Engaged"],targetRule:"self",components:["verbal","material","focus"]}),
  ward("primal_synthesis","Primal Synthesis","Unaligned",5,2,0,"A completed synthesis surrounds one willing recipient with a scene-long protective pattern.",{actionTime:"main",duration:{type:"scene"},rangeBands:["Engaged","Close"],components:["verbal","somatic","material","focus"]}),

  // Elemental — direct and environmental forces.
  utility("gale_step","Gale Step","Elemental",2,"Athletics","A controlled current carries the caster through difficult footing and steadies the next Athletics attempt.",{attribute:"Agility",components:["verbal","somatic","environmental"]}),
  damage("rime_lance","Rime Lance","Elemental",3,2,"A spear of compressed frost strikes one visible enemy and can inflict magical Harm.",{components:["verbal","somatic","material"]}),
  utility("tempest_compass_rite","Tempest Compass","Elemental",4,"Navigation","A focused reading of wind, pressure, and distant weather prepares one reliable route-finding attempt.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],components:["verbal","environmental","focus"]}),
  damage("starfall_conduit","Starfall Conduit","Elemental",5,3,"A rare alignment channels a falling star's force through one layer of magical protection into one hostile target.",{attribute:"Resolve",wardPierce:1,components:["verbal","somatic","material","environmental"],permission:{kind:"setting-rule",details:"The campaign must permit Grade V magic and establish a visible celestial or elemental source for the conduit."}}),

  // Evocation — force shaped into a deliberate impact.
  damage("force_dart","Force Dart","Evocation",1,1,"A compact impulse of force strikes one enemy at short range."),
  damage("rupture_bolt","Rupture Bolt","Evocation",2,2,"A tightly compressed bolt bursts against one enemy with increased magical Impact."),
  damage("sundering_ray","Sundering Ray","Evocation",4,3,"A focused beam of force overwhelms a single target's defense with major magical Impact.",{attribute:"Resolve",components:["verbal","somatic","focus"],permission:{kind:"setting-rule",details:"The campaign must permit Grade IV magic and record the source of authority for this exceptional evocation."}}),
  damage("worldbreaker_beam","Worldbreaker Beam","Evocation",5,3,"A legendary line of force pierces up to two points of magical warding before striking a hostile target.",{attribute:"Resolve",wardPierce:2,components:["verbal","somatic","material","focus"],permission:{kind:"setting-rule",details:"The campaign must permit Grade V magic and the Director must establish a campaign-scale source or event that makes this beam possible."}}),

  // Warding — barriers and defensive patterns.
  ward("hearthveil","Hearthveil","Warding",2,1,3,"A steady protective veil surrounds one willing recipient for three combat rounds.",{concentration:true,components:["verbal","somatic","focus"]}),
  ward("sanctuary_sigil","Sanctuary Sigil","Warding",3,2,2,"A prepared sigil grants a stronger short-lived Guard bonus to one willing recipient.",{concentration:true,components:["somatic","material","focus"]}),
  ward("citadel_rite","Citadel Barrier","Warding",4,2,0,"A layered barrier protects one willing recipient until the current scene ends.",{actionTime:"main",duration:{type:"scene"},targetRule:"selfOrAlly",rangeBands:["Engaged","Close"],components:["verbal","somatic","material","focus"]}),
  ward("unbroken_bastion","Unbroken Bastion","Warding",5,3,0,"An exceptional bastion establishes a stronger scene-long protection for one willing recipient.",{actionTime:"main",duration:{type:"scene"},targetRule:"selfOrAlly",rangeBands:["Engaged","Close"],components:["verbal","somatic","material","focus"]}),

  // Restoration — recovery and preservation of living systems.
  healing("stitching_grace","Stitching Grace","Restoration",1,1,"A gentle restorative touch advances one Recovery Point on an eligible injury."),
  healing("staunching_grace","Staunching Grace","Restoration",3,2,"A deep restorative working advances up to two Recovery Points on one eligible injury.",{components:["verbal","somatic","material","focus"]}),
  healing("deep_restoration_rite","Deep Restoration","Restoration",4,3,"An advanced restorative working advances three Recovery Points on an eligible injury without stabilizing Life-Threatening harm.",{actionTime:"main",components:["verbal","somatic","material","focus"]}),
  ward("lifespring_ward","Lifespring Ward","Restoration",5,3,0,"A long restorative rite establishes a powerful scene-long protective ward around an injured but conscious ally.",{actionTime:"main",duration:{type:"scene"},components:["verbal","somatic","material","focus"]}),

  // Counter-magic — reactions against a currently resolving hostile spell.
  counter("sever_thread","Sever Thread",1,"A quick counter-pattern contests one currently resolving hostile spell."),
  counter("null_weave","Null Weave",3,"A practiced counter-weave can cancel a more demanding hostile spell.",{counterBonus:1,rangeBands:["Engaged","Close","Near","Far"]}),
  counter("grand_counterseal","Grand Counterseal",4,"A rare counterseal contests high-grade hostile magic with a disciplined reaction.",{counterBonus:2,rangeBands:["Engaged","Close","Near","Far"],permission:{kind:"setting-rule",details:"The campaign must permit Grade IV counter-magic and identify a recognized counter-seal tradition or institution."}}),
  counter("absolute_censure","Absolute Censure",5,"A legendary counter-pattern contests a resolving hostile working with exceptional reliability; it cannot reverse completed magic.",{counterBonus:3,rangeBands:["Close","Near","Far","Distant"],attribute:"Resolve",permission:{kind:"setting-rule",details:"The campaign must permit Grade V counter-magic and establish a unique source of authority or an exceptional counter-magic tradition."}}),

  // Divination — perception, evidence, and routes.
  utility("whisper_of_direction","Whisper of Direction","Divination",1,"Navigation","A brief omen points toward the most promising route through the immediate area."),
  utility("echo_of_evidence","Echo of Evidence","Divination",2,"Investigation","A focused reading highlights one relevant trace or inconsistency in the current scene."),
  utility("fateful_glimpse","Fateful Glimpse","Divination",3,"Insight","A short vision reveals a useful cue about intent, timing, or immediate danger."),
  utility("oracles_vigil","Oracle's Vigil","Divination",4,"Investigation","A sustained divination reveals one significant connection in the current mystery.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],components:["verbal","material","focus"]}),
  utility("thread_of_destiny","Thread of Destiny","Divination",5,"Insight","A legendary omen identifies the strongest immediate lead and sharpens one subsequent reading of intent.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],components:["verbal","material","focus","environmental"]}),

  // Illusion — bounded changes to perception and concealment.
  utility("veil_of_quiet","Veil of Quiet","Illusion",1,"Stealth","A brief veil muffles the caster's outline and prepares one careful movement."),
  utility("borrowed_face","Borrowed Face","Illusion",2,"Deception","A temporary perceptual mask supports one deliberate attempt to misdirect a witness.",{attribute:"Presence"}),
  utility("mirror_step","Mirror Step","Illusion",3,"Sleight of Hand","A momentary afterimage conceals the caster's hands during one precise manipulation.",{attribute:"Agility"}),
  utility("thousandfold_masque","Thousandfold Masque","Illusion",4,"Deception","A staged glamour grants one prepared opportunity to sustain a convincing disguise.",{actionTime:"main",targetRule:"selfOrAlly",rangeBands:["Engaged"],attribute:"Presence",components:["verbal","somatic","material","focus"]}),
  utility("unseen_passage","Unseen Passage","Illusion",5,"Stealth","A legendary concealment prepares one recipient for a difficult passage without making them literally invisible.",{actionTime:"main",targetRule:"selfOrAlly",rangeBands:["Engaged","Close"],attribute:"Presence",components:["verbal","somatic","material","focus"]}),

  // Transmutation — bounded changes that aid craft and protection.
  utility("soften_stone","Soften Stone","Transmutation",1,"Crafting","A small section of worked material becomes temporarily easier to shape or repair."),
  utility("tempered_hands","Tempered Hands","Transmutation",2,"Crafting","The caster briefly aligns a tool or material for a more exact craft operation."),
  ward("mutable_guard","Mutable Guard","Transmutation",3,2,2,"A transformed surface shifts to blunt one incoming line of pressure.",{components:["somatic","material","focus"]}),
  ward("living_alloy_rite","Living Alloy Shell","Transmutation",4,2,4,"An advanced transformation establishes a resilient fixed-duration shell for one willing recipient.",{actionTime:"main",targetRule:"selfOrAlly",rangeBands:["Engaged"],components:["verbal","somatic","material","focus"]}),
  utility("architects_change","Architect's Change","Transmutation",5,"Crafting","A legendary material pattern reveals a viable transformation plan and grants one major craft opening.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],components:["verbal","somatic","material","focus"]}),

  // Binding — restraint, seals, and controlled boundaries.
  utility("binding_knot","Binding Knot","Binding",1,"Athletics","A force-knot catches a loose line or limb and aids one attempt to secure or restrain it.",{attribute:"Might"}),
  ward("warding_chain","Warding Chain","Binding",2,1,2,"A chain-pattern protects one willing recipient while holding a boundary."),
  ward("seal_of_the_gate","Seal of the Gate","Binding",3,2,2,"A defined seal strengthens one barrier and grants a short-lived protective Guard bonus."),
  ward("iron_covenant","Iron Covenant Pattern","Binding",4,2,0,"A carefully layered covenant establishes a scene-long ward around one willing recipient.",{actionTime:"main",duration:{type:"scene"},rangeBands:["Engaged","Close"],components:["verbal","somatic","material","focus"]}),
  utility("name_bound_chain","Name-Bound Chain","Binding",5,"Athletics","A legendary binding pattern identifies a target's leverage point and prepares one decisive restraint attempt.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],attribute:"Presence",components:["verbal","material","focus"]}),

  // Creation — temporary force, tools, and constructs within defined limits.
  utility("makers_touch","Maker's Touch","Creation",1,"Crafting","A temporary pattern guides one careful repair or simple fabrication attempt."),
  ward("construct_wall","Construct Wall","Creation",2,1,2,"A temporary force wall provides a brief defensive Guard bonus to one willing recipient."),
  damage("manifest_arsenal","Manifest Arsenal","Creation",3,2,"A bounded construct forms into a single forceful strike against one visible enemy.",{components:["verbal","somatic","material"]}),
  ward("guardian_effigy","Guardian Effigy","Creation",4,2,0,"A complex construct raises a scene-long protective effigy for one willing recipient.",{actionTime:"main",duration:{type:"scene"},rangeBands:["Engaged","Close"],components:["verbal","somatic","material","focus"]}),
  utility("impossible_forge","Impossible Forge","Creation",5,"Crafting","A legendary pattern prepares one extraordinary but still physically bounded crafting attempt.",{actionTime:"main",targetRule:"self",rangeBands:["Engaged"],components:["verbal","somatic","material","focus"]}),
]);
