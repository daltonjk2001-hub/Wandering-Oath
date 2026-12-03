import { createDirectorContext, validateDirectorOutput } from "./director-contract.mjs";
import { buildPool, DIFFICULTY_TARGETS, DICE_FACE_RULES, SKILL_DICE_BY_RANK } from "../../core/src/dice.mjs";

const SKILL_ATTRIBUTE = Object.freeze({
  "Animal Handling":"Awareness", "Arcane Lore":"Intellect", Athletics:"Might", Crafting:"Intellect",
  Deception:"Presence", Defense:"Agility", History:"Intellect", Insight:"Awareness",
  Investigation:"Intellect", Medicine:"Intellect", "Melee Weapons":"Might", Navigation:"Awareness",
  Persuasion:"Presence", "Ranged Weapons":"Agility", "Sleight of Hand":"Agility",
  Spellcasting:"Intellect", Stealth:"Agility", Survival:"Endurance", Tracking:"Awareness",
});
const DIFFICULTIES = ["easy","moderate","difficult","veryDifficult","extreme","legendary"];

const INTENTS = [
  { id:"combat", pattern:/\b(attack|fight|strike|shoot|stab|swing|parry|block|dodge|disarm|ambush|defend)\b/i },
  { id:"magic", pattern:/\b(cast|spell|magic|ritual|enchant|channel|invoke|ward)\b/i },
  { id:"social-deception", pattern:/\b(lie|deceive|bluff|mislead|fake|impersonate|conceal the truth)\b/i },
  { id:"social-influence", pattern:/\b(ask|tell|talk|speak|persuade|convince|bargain|negotiate|threaten|intimidate|command|request|question)\b/i },
  { id:"stealth", pattern:/\b(sneak|hide|stealth|creep|silently|quietly|shadow|evade|slip past|conceal myself)\b/i },
  { id:"medicine", pattern:/\b(heal|treat|bandage|stabilize|diagnose|tend|stop the bleeding|examine the wound)\b/i },
  { id:"crafting", pattern:/\b(repair|craft|build|forge|assemble|modify|fix|rig|sabotage|disassemble)\b/i },
  { id:"animal", pattern:/\b(animal|horse|mount|beast|creature|calm|train|handle)\b/i },
  { id:"travel", pattern:/\b(navigate|route|scout|track|follow tracks|forage|hunt|find a path|cross the wilderness)\b/i },
  { id:"physical", pattern:/\b(climb|jump|leap|swim|run|sprint|lift|push|pull|break|force|carry|balance|vault|cross)\b/i },
  { id:"investigation", pattern:/\b(search|inspect|examine|study|look|listen|notice|observe|read|compare|analy[sz]e|trace|identify|decipher)\b/i },
  { id:"survival", pattern:/\b(endure|withstand|survive|weather|resist|shelter|light a fire|ration)\b/i },
];

const APPROACHES = Object.freeze({
  combat: [
    ["Control the ground","Use cover, distance, and the immediate terrain to limit the opponent's options.","Giving ground may surrender the position you wanted to hold."],
    ["Create an opening","Draw the threat into a commitment, then act when its guard or attention shifts.","A mistimed feint may leave you exposed."],
    ["Break contact","Prioritize a route to safety or a better position instead of trading blows.","The opponent may keep pressure on you as you withdraw."],
  ],
  magic: [
    ["Use a known working","Choose only a spell or tradition already recorded on your character sheet.","Casting still follows the spell's grade, strain, components, and interruption rules."],
    ["Study the magical structure","Use established clues and Arcane Lore to understand what is present before committing power.","Analysis may cost time while the scene pressure continues."],
    ["Change the nonmagical conditions","Use position, tools, or help rather than assuming an unrecorded spell exists.","The practical route may be slower, but it avoids inventing magical capability."],
  ],
  "social-deception": [
    ["Build a credible cover","Keep the story narrow and consistent with facts already established.","A contradiction may damage trust or expose the deception."],
    ["Test what they know","Ask a question that reveals their information without volunteering yours.","A guarded person may answer only part of it."],
    ["Offer a verifiable detail","Anchor the claim in evidence the NPC can actually observe.","The detail may invite closer scrutiny."],
  ],
  "social-influence": [
    ["Appeal to a motive","Frame the request around a motive or obligation already recorded for the person.","They may agree only within the limits they have stated."],
    ["Offer a concrete exchange","Put a specific benefit, service, or concession on the table.","A bargain can create an obligation that must be tracked."],
    ["Ask for a smaller commitment","Seek one useful fact or immediate step instead of full agreement.","The larger objective remains unresolved."],
  ],
  stealth: [
    ["Use cover and timing","Move when sightlines or attention are naturally disrupted by the established scene.","A delay may let the scene's pressure advance."],
    ["Create a distraction","Give observers a different, plausible focus before moving.","The distraction may draw attention to the wrong place—or to you."],
    ["Find another route","Look for a path that avoids the watched space rather than testing it directly.","The alternate route may be longer or less certain."],
  ],
  medicine: [
    ["Stabilize first","Address the immediate danger before attempting more involved treatment.","A temporary fix may not restore full function."],
    ["Diagnose the cause","Use Medicine and the evidence available before choosing a treatment.","The diagnosis may take time while other pressures continue."],
    ["Check your actual supplies","Use only medicine or tools that are present in the recorded inventory.","Missing supplies cannot be assumed into existence."],
  ],
  crafting: [
    ["Inspect before altering","Identify the damaged part, material, and likely failure point first.","A rushed repair may consume time or worsen the damage."],
    ["Use recorded tools and materials","Build the plan around items that exist in your inventory.","The project cannot proceed without required materials."],
    ["Make a temporary workaround","Aim for a limited, clearly described function rather than a perfect repair.","The fix may need later replacement or further work."],
  ],
  animal: [
    ["Read its behavior","Watch posture, distance, and responses before moving closer.","A frightened animal may still bolt or defend itself."],
    ["Reduce the threat","Lower pressure through distance, calm movement, and a clear escape path.","Trust may take more than one interaction."],
    ["Use a known handling method","Rely on recorded training, tools, and the creature's established behavior.","Do not assume the animal is trained or friendly."],
  ],
  travel: [
    ["Scout before committing","Find a route and identify hazards before the group commits to it.","Scouting costs time while the environment continues to change."],
    ["Follow reliable signs","Use tracks, landmarks, and information already established in the campaign.","Old or misleading signs may lead away from the objective."],
    ["Ask a local source","Use a present NPC's actual knowledge and willingness, if established.","The source may have limits, motives, or a price."],
  ],
  physical: [
    ["Prepare the route","Use leverage, footing, and available equipment before making the move.","Preparation takes time and the opportunity may narrow."],
    ["Take the direct attempt","Commit to the obstacle using the strongest relevant physical skill.","A poor result may cost position, time, or equipment as declared."],
    ["Change the geometry","Look for a different angle, handhold, or way to reduce the obstacle.","The alternate route may introduce a different exposure."],
  ],
  investigation: [
    ["Read the evidence","Compare physical details and separate observed facts from assumptions.","A false lead may cost time while the pressure continues."],
    ["Change your vantage point","Look at the scene from a different angle or in different conditions.","The new view may reveal only part of the answer."],
    ["Question a present witness","Use an NPC who is actually present and consider their recorded motives and limits.","A witness may know only what they saw or choose not to share it."],
  ],
  survival: [
    ["Conserve strength","Choose a slower, sustainable method that avoids unnecessary exertion.","The slower pace may allow another pressure to advance."],
    ["Use the environment","Seek shelter, water, warmth, or cover based on what is actually present.","The environment may not provide everything you need."],
    ["Spend recorded supplies","Use food, water, fuel, or medicine only when the campaign inventory shows it exists.","Using supplies reduces the stock available later."],
  ],
  general: [
    ["Gather one more fact","Clarify the part of the situation that matters most before committing.","The situation may change while you investigate."],
    ["Use a resource you already have","Build the approach around recorded skills, equipment, contacts, or obligations.","An existing resource may have limits or a cost."],
    ["Change the problem","Try a different angle instead of repeating an approach that has not worked.","A new route may expose a different risk."],
  ],
});

const hash = value => {
  let n = 2166136261;
  for (const char of String(value)) { n ^= char.codePointAt(0); n = Math.imul(n,16777619); }
  return n >>> 0;
};

function classifyIntent(intent) {
  return INTENTS.find(item => item.pattern.test(intent))?.id ?? "general";
}

function sceneDifficulty(context, intentId, playerIntent) {
  let index = 1; // A meaningful uncertain task starts at Moderate.
  const hard = /\b(guard|unseen|without being noticed|heavily guarded|under fire|pursuit|chase|escape|locked|reinforced|collapsing|racing against|no time|last chance)\b/i.test(playerIntent);
  const advantage = /\b(crowd|cover|shadows|distraction|prepared|with help|with a tool|leverage|known route|high ground)\b/i.test(playerIntent);
  if (hard) index++;
  if (advantage) index--;
  const activeClock = (context.clocks??[]).some(clock =>
    clock.status==="active" && clock.segments>0 && clock.progress/clock.segments >= 0.75
  );
  const urgentPressure = /\b(rising|closing|soon|urgent|alarm|pursuit|collaps|flood|fire|storm|chasing|deadline|last chance)\b/i.test(context.scene.pressure ?? "");
  const pressureTokens = (context.scene.pressure ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const intentTokens = new Set((playerIntent.toLowerCase().match(/[a-z]{4,}/g) ?? [])
    .filter(word => !["with","from","that","this","then","them","your","into","past","using"].includes(word)));
  const pressureRelevant = pressureTokens.some(word => intentTokens.has(word)) ||
    (["travel","physical","survival"].includes(intentId) && urgentPressure);
  if (activeClock || (urgentPressure && pressureRelevant)) index++;
  return DIFFICULTIES[Math.max(0,Math.min(DIFFICULTIES.length-1,index))];
}

function maximumSuccesses(dice) {
  return dice.reduce((total,sides) => {
    const rules=DICE_FACE_RULES[sides];
    return total+Math.max(
      rules.success.length ? 1 : 0,
      rules.surge.length ? 2 : 0,
    );
  },0);
}

function chooseCheck(context, intentId, playerIntent) {
  const { attributes, skills } = context.playerCharacter;
  const skillOptions = {
    combat: /\b(shoot|arrow|bow|crossbow|ranged)\b/i.test(playerIntent)
      ? ["Ranged Weapons","Melee Weapons","Defense"] : ["Melee Weapons","Defense","Ranged Weapons"],
    magic: ["Spellcasting","Arcane Lore"],
    "social-deception": ["Deception","Insight","Persuasion"],
    "social-influence": /\b(listen|read|notice|sense)\b/i.test(playerIntent)
      ? ["Insight","Persuasion","Deception"] : ["Persuasion","Insight","Deception"],
    stealth: ["Stealth","Sleight of Hand"],
    medicine: ["Medicine","Survival"],
    crafting: ["Crafting","Investigation"],
    animal: ["Animal Handling","Insight"],
    travel: /\b(track|tracks|trail|footprints)\b/i.test(playerIntent)
      ? ["Tracking","Survival","Navigation"] : ["Navigation","Survival","Tracking"],
    physical: ["Athletics","Melee Weapons","Survival"],
    investigation: /\b(listen|hear|sound|voice|footstep)\b/i.test(playerIntent)
      ? ["Insight","Investigation","Tracking"] : ["Investigation","Insight","History","Arcane Lore"],
    survival: ["Survival","Athletics"],
    general: ["Insight","Investigation","Survival"],
  }[intentId] ?? ["Investigation"];
  const available = skillOptions.filter(skill => Object.hasOwn(skills,skill));
  const ordered = (available.length ? available : Object.keys(skills))
    .sort((a,b) => (Number(skills[b])||0)-(Number(skills[a])||0));
  const difficulty = sceneDifficulty(context,intentId,playerIntent);
  const target = DIFFICULTY_TARGETS[difficulty];
  for (const skill of ordered) {
    const attribute = SKILL_ATTRIBUTE[skill] && Object.hasOwn(attributes,SKILL_ATTRIBUTE[skill])
      ? SKILL_ATTRIBUTE[skill] : Object.keys(attributes)[0];
    const rank = Number(skills[skill])||0;
    const intentText = playerIntent.toLowerCase();
    const specialization = (context.playerCharacter.capabilities?.specializations ?? []).find(row =>
      row.skill === skill && row.scopeKeywords.some(keyword=>intentText.includes(keyword.toLowerCase()))
    );
    let skillDiceOverride;
    if (specialization) {
      skillDiceOverride = [...(SKILL_DICE_BY_RANK[rank] ?? [])];
      let index = -1;
      for (let i=0;i<skillDiceOverride.length;i++) {
        if (skillDiceOverride[i] < 12 && (index < 0 || skillDiceOverride[i] > skillDiceOverride[index])) index=i;
      }
      if (index >= 0) skillDiceOverride[index] = Math.min(12,skillDiceOverride[index]+2);
    }
    const pool = buildPool(Number(attributes[attribute]),rank,{skillDiceOverride});
    if (maximumSuccesses(pool) >= target) return { attribute,skill,rank,difficulty,pool,specializationId:specialization?.id ?? null };
  }
  return null;
}

function relevantCapabilityHints(context, check) {
  if (!check) return [];
  const profile = context.playerCharacter.capabilities ?? {};
  const rows = [];
  const selectedSpecialization = (profile.specializations ?? []).find(row=>row.id===check.specializationId);
  if (selectedSpecialization) rows.push({
    id:selectedSpecialization.id,
    reason:`Its focused die upgrade fits this ${check.skill} approach; ${selectedSpecialization.techniqueName} remains a separate, bounded technique.`,
  });
  for (const technique of (profile.skillTechniques ?? []).filter(row=>row.skill===check.skill).slice(0,2)) {
    rows.push({id:technique.id,reason:`Unlocked ${technique.tier} Technique for ${check.skill}. Apply only its listed trigger and limits; it does not add dice.`});
  }
  for (const feature of (profile.attributeFeatures ?? []).filter(row=>row.attribute===check.attribute).slice(0,1)) {
    rows.push({id:feature.id,reason:`Recorded ${check.attribute} milestone feature. Use only its authored rule; no effect is inferred from the name alone.`});
  }
  return rows.slice(0,4);
}

function relevantContentHints(context,intentId,playerIntent) {
  const world=context.worldContent??{},intent=playerIntent.toLowerCase(),rows=[];
  const add=(record,reason)=>{if(record&&rows.length<4&&!rows.some(row=>row.id===record.id))rows.push({id:record.id,reason});};
  if(world.currentLocation)add(world.currentLocation,"Current location from the campaign database; use only its recorded features and hazards.");
  const quest=(world.quests??[]).find(row=>row.status==="active")??(world.quests??[])[0];
  if(quest)add(quest,quest.currentObjective?"Active objective: "+quest.currentObjective:"Quest record available; do not mark it complete without cited campaign evidence.");
  const rumor=(world.rumors??[]).find(row=>(row.name+" "+row.text).toLowerCase().split(/\W+/).some(word=>word.length>3&&intent.includes(word)));
  if(rumor)add(rumor,"Known rumor only; its status is "+rumor.truthStatus+". Do not narrate it as established fact.");
  const npc=(world.presentNpcs??[]).find(row=>intent.includes(row.name.toLowerCase())||intent.includes(row.role.toLowerCase()));
  if(npc)add(npc,"Campaign NPC record. Respect this person's recorded motives, knowledge, and limits.");
  const event=(world.activeEvents??[])[0];
  if(event)add(event,"Triggered world event; describe its recorded pressure without applying consequences automatically.");
  const encounter=(world.preparedEncounters??[]).find(row=>!row.locationIds?.length||row.locationIds.includes(world.currentLocation?.id));
  if(encounter&&["combat","travel","investigation"].includes(intentId))add(encounter,"Prepared encounter template at or near this location; it has not begun unless the campaign says so.");
  return rows.slice(0,4);
}

function relevantNpc(context) {
  const npc = (context.worldContent?.presentNpcs??[]).find(row=>row.name===(context.npcs?.[0]?.name)) ?? context.npcs?.[0];
  if (!npc) return null;
  const relationship = (context.relationships??[]).find(row => row.npcName === npc.name);
  return { ...npc, relationship };
}

function makeChoices(context, intentId, seed, check) {
  const templates = [...(APPROACHES[intentId] ?? APPROACHES.general)];
  const npc = relevantNpc(context);
  const relationshipText = npc?.relationship?.motives?.[0];
  const hasTool = (context.resources?.items??[]).some(item => item.category==="tool" && item.condition!=="broken");
  const hasMedicine = (context.resources?.items??[]).some(item => item.category==="consumable" && /medicine|bandage|healer|potion/i.test(item.name));
  if (intentId==="crafting" && !hasTool) {
    templates[1] = ["Work with what is on hand","First identify which recorded item can serve as a tool; do not assume specialist equipment.","A makeshift method may be slower or less reliable."];
  }
  if (intentId==="medicine" && !hasMedicine) {
    templates[2] = ["Seek an alternative treatment","Use a recorded skill or available material rather than assuming medicine is in the pack.","The treatment may be limited without proper supplies."];
  }
  if (npc && ["social-influence","social-deception","investigation","travel"].includes(intentId)) {
    const line = relationshipText ? `Use what is known of ${npc.name}'s motive: ${relationshipText}.` : `Ask ${npc.name} only about what they could reasonably have witnessed.`;
    templates[2] = ["Involve "+npc.name,line,npc.relationship?.limits?.[0] ? "Respect the stated limit: "+npc.relationship.limits[0]+"." : "Their cooperation is not guaranteed."];
  }
  if (check && ["investigation","travel","physical","stealth","survival"].includes(intentId)) {
    const strong = templates[0];
    templates[0] = [`Lean on ${check.skill}`,strong[1],strong[2]];
  }
  const offset = seed % templates.length;
  return templates.slice(offset).concat(templates.slice(0,offset))
    .map(([label,approach,risk]) => ({ label,approach,risk }));
}

function clipIntent(intent) { return intent.length > 900 ? intent.slice(0,900) + "…" : intent; }

function actionFrame(context, intentId, playerIntent, check, checkUnavailable = false) {
  const action = clipIntent(playerIntent);
  const place = context.scene.location || context.scene.title || "the current scene";
  const pressure = context.scene.pressure
    ? `The pressure remains clear: ${context.scene.pressure}`
    : `The scene objective remains: ${context.scene.objective || "make meaningful progress"}.`;
  const world=context.worldContent??{};
  const activeQuest=(world.quests??[]).find(row=>row.status==="active");
  const contentFrame=[
    world.currentLocation?`The campaign database records this as ${world.currentLocation.name}: ${world.currentLocation.summary}`: "",
    activeQuest?.currentObjective?`The active quest objective is: ${activeQuest.currentObjective}`: "",
    world.rumors?.length?`Known rumor (unverified): ${world.rumors[0].text}`:"",
    world.activeEvents?.length?`Triggered world event: ${world.activeEvents[0].description}`:"",
  ].filter(Boolean).join(" ");
  const focus = context.scene.objective || context.scene.title;
  const character = context.playerCharacter.name || "You";
  const intros = {
    combat:`${character}, this is a tactical decision at ${place}. The Director will not invent an enemy turn, damage, or position change; use the combat rules for those.`,
    magic:"Magic is governed by the recorded spell catalogue, tradition, grade, Strain, and casting rules. The Director can help frame the situation, but cannot create a spell or bypass those rules.",
    "social-deception":"The social situation depends on what the other person knows, wants, and refuses. A convincing story cannot erase an established motive or limit.",
    "social-influence":"The response depends on the other person's recorded motives, trust, obligations, and limits—not on a presumed willingness to agree.",
    stealth:"Concealment depends on sightlines, attention, and timing. A quiet description does not itself decide whether you remain unseen.",
    medicine:"Treatment must fit the injury, available expertise, and supplies actually recorded in the campaign.",
    crafting:"The repair or project must fit the recorded tools, materials, skill, and project rules.",
    animal:"The creature's behavior remains independent; familiarity or cooperation is never assumed without campaign evidence.",
    travel:"Route-finding must respect the current travel leg, navigation conditions, supplies, and hazards already recorded.",
    physical:"The obstacle is resolved only through the declared action and rules; the narration does not grant movement or success for free.",
    investigation:"Separate what is observed from what is inferred. The Director will not turn an uncertain clue into established truth.",
    survival:"The environment and your recorded supplies matter. The Director will not add food, water, shelter, or gear to your inventory.",
    general:"The attempt stays open until the rules engine resolves any meaningful uncertainty.",
  };
  const uncertainty = check
    ? `A fitting rules check is ${check.attribute} + ${check.skill} at ${check.difficulty.replace(/[A-Z]/g," $&").toLowerCase()} difficulty. That is a recommendation, not a roll.`
    : checkUnavailable
      ? "The available Attribute and Skill pools cannot reach this task's target. No dice are rolled and no impossible check is suggested. Change the approach, find leverage, or improve the circumstances first."
      : "No check is recommended yet; resolve this as a straightforward interaction or choose a more specific approach.";
  return {
    narration:`${intros[intentId] ?? intros.general} You attempt: “${action}” ${pressure} ${contentFrame} ${uncertainty}`,
    sceneFocus:focus || place,
  };
}

function outcomeFrame(context, playerIntent, check) {
  const action = clipIntent(playerIntent);
  const stakes = check.stakes ? `Declared stakes: ${check.stakes}` : "Use only the stakes declared before the roll.";
  const place = context.scene.location || "this scene";
  const pressure = context.scene.pressure
    ? `The standing pressure remains: ${context.scene.pressure}`
    : "Any unresolved scene objective remains in play.";
  switch (check.outcome) {
    case "impossible":
      return {
        narration:`The rules engine determines that this target is beyond the current pool's theoretical maximum. No dice were rolled, and the attempt is not treated as a failed roll. Change the method, gain leverage, or alter the circumstances before trying again. ${stakes}`,
        sceneFocus:"Find a materially different approach",
      };
    case "automatic":
      return {
        narration:`The rules engine finds no meaningful uncertainty here: the straightforward part of “${action}” resolves without a roll in ${place}. This does not clear unrelated scene pressure. ${pressure}`,
        sceneFocus:context.scene.objective || "Choose what to address next",
      };
    case "success":
      return {
        narration:`The check succeeds. Your declared approach—“${action}”—achieves its immediate objective at ${place}. Apply the result and any earned Surges through the rules engine; do not treat this as clearing every remaining obstacle. ${pressure}`,
        sceneFocus:context.scene.objective || "Decide how to use the opening",
      };
    case "partial":
      return {
        narration:`The check produces a partial success: you make real progress on “${action}”, but the declared cost or complication also applies. ${stakes} Keep the benefit and the cost together; do not upgrade this to an unqualified success. ${pressure}`,
        sceneFocus:"Carry the progress and its cost forward",
      };
    case "failure":
    default:
      return {
        narration:`The check fails to achieve its immediate objective. The setback must stay within the declared stakes, not become an arbitrary catastrophe. ${stakes} The scene remains playable, and the next choice belongs to you. ${pressure}`,
        sceneFocus:"Choose a new tactic or address the consequence",
      };
  }
}

function shouldRecommendCheck(context, intentId, playerIntent) {
  if (intentId==="combat") return false;
  if (context.travel?.active && intentId==="travel") return false;
  if (intentId==="magic") return false;
  if (/^\s*(i\s+)?(walk|sit|stand|open|close|pick up|put down|wait|enter|leave)\b/i.test(playerIntent.trim())) return false;
  if (/\b(without (anyone|being) (notic|seeing)|automatically|for free)\b/i.test(playerIntent)) return false;
  return true;
}

/**
 * Native Wandering Oath Director: local intent analysis, situation evaluation,
 * approach planning and outcome interpretation. It makes no network requests
 * and never rolls dice or mutates campaign state.
 */
export function generateLocalDirectorResponse({ context, playerIntent, checkResolution = null, declaredStakes = null }) {
  if (!context || context.schemaVersion!==1 || typeof playerIntent!=="string" || !playerIntent.trim() || playerIntent.length>3000) {
    throw new TypeError("A valid campaign context and player intent are required.");
  }
  const intent = playerIntent.trim();
  const intentId = classifyIntent(intent);
  const seed = hash(`${context.scene.id}|${context.eventSequence}|${intent}`);
  const checkEligible = !checkResolution && shouldRecommendCheck(context,intentId,intent);
  const check = checkEligible ? chooseCheck(context,intentId,intent) : null;
  const frame = checkResolution ? outcomeFrame(context,intent,checkResolution) : actionFrame(context,intentId,intent,check,checkEligible && !check);
  const output = {
    narration:frame.narration,
    sceneFocus:frame.sceneFocus,
    choices:makeChoices(context,intentId,seed,check),
    suggestedCheck:check ? {
      attribute:check.attribute,
      skill:check.skill,
      difficulty:check.difficulty,
      stakes:typeof declaredStakes === 'string' && declaredStakes.trim() ? declaredStakes.trim().slice(0,600) : stakesFor(intentId,context),
      rationale:`This approach primarily tests ${check.skill}; ${check.attribute} is its governing Attribute. Difficulty reflects the recorded skill rank and active scene pressure.${check.specializationId ? " The character's recorded specialization also fits the described approach and may be applied within its defined scope." : ""}`,
      partialAllowed:true,
      ...(check.specializationId ? {specializationId:check.specializationId} : {}),
    } : null,
    capabilityHints:relevantCapabilityHints(context,check),
    contentHints:relevantContentHints(context,intentId,intent),
  };
  return validateDirectorOutput(output,context,{ checkResolution });
}

function stakesFor(intentId,context) {
  const pressure=context.scene.pressure || "the current situation";
  const lines={
    combat:"A poor result may cost position or expose you to a counterattack; use the encounter rules for damage and turn order.",
    magic:"A spell attempt must be declared and resolved through the spellcasting rules; the Director does not replace that process.",
    "social-deception":"The other person may notice an inconsistency, withhold information, or lose trust according to the social rules.",
    "social-influence":"The request may be refused or accepted only in part; the person's recorded limits still apply.",
    stealth:"Exposure or delay may worsen the situation while "+pressure+".",
    medicine:"Treatment may be incomplete or take longer, allowing the injury's existing consequences to remain.",
    crafting:"The repair may be incomplete or consume the time and materials declared before the attempt.",
    animal:"The animal may remain wary or withdraw; do not assume it attacks or obeys.",
    travel:"A mistaken route or delay may consume time or supplies as the travel rules allow.",
    physical:"A loss of footing, position, or time may occur as declared before the attempt.",
    investigation:"A false lead or delay may allow "+pressure+" to advance.",
    survival:"The effort may cost time or supplies, or leave the underlying hazard unresolved.",
    general:"The attempt may cost time, expose a risk, or fail to reveal the information sought while "+pressure+".",
  };
  return lines[intentId] ?? lines.general;
}

export function createLocalDirectorContext(state) {
  return createDirectorContext(state);
}
