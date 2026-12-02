import { AP_PRICES, previewAbilityPurchase } from "../../abilities/src/ability-engine.mjs";

export const ATTRIBUTE_ADVANCEMENT_COST = Object.freeze({ 1:4, 2:6, 3:9, 4:13 });
export const SKILL_ADVANCEMENT_COST = Object.freeze({ 0:2, 1:3, 2:4, 3:6, 4:8, 5:10 });
export const GATED_ABILITY_IDS = new Set(["formationCommander", "battlefieldMaestro", "ritualAuthority", "arcaneArchitect"]);

export const ABILITY_CATALOGUE = Object.freeze([
  { id:"combatReadiness", name:"Combat Readiness", family:"Combat", tier:1, costAP:2, prerequisite:null, skill:[ ["MeleeWeapons","Defense"],1 ], attributes:[["Might","Agility"],2] },
  { id:"battlefieldReader", name:"Battlefield Reader", family:"Combat", tier:2, costAP:4, prerequisite:"combatReadiness", skill:[["MeleeWeapons","Defense"],2], attributes:[["Awareness"],2] },
  { id:"coordinatedAssault", name:"Coordinated Assault", family:"Combat", tier:3, costAP:7, prerequisite:"battlefieldReader", skill:[["MeleeWeapons","RangedWeapons"],4], attributes:[["Might","Agility"],3] },
  { id:"formationCommander", name:"Formation Commander", family:"Combat", tier:4, costAP:10, gated:true },
  { id:"battlefieldMaestro", name:"Battlefield Maestro", family:"Combat", tier:5, costAP:14, gated:true },
  { id:"packProtocol", name:"Pack Protocol", family:"Exploration", tier:1, costAP:2, prerequisite:null, skill:[["Survival","Navigation"],1], attributes:[["Awareness","Endurance"],2] },
  { id:"expeditionRoutine", name:"Expedition Routine", family:"Exploration", tier:2, costAP:4, prerequisite:"packProtocol", skill:[["Survival","Navigation"],2], attributes:[["Awareness"],2] },
  { id:"expeditionLogistics", name:"Expedition Logistics", family:"Exploration", tier:3, costAP:7, prerequisite:"expeditionRoutine", skill:[["Survival","Navigation"],4], attributes:[["Awareness","Endurance"],3] },
  { id:"remoteOutfitter", name:"Remote Outfitter", family:"Exploration", tier:4, costAP:10, prerequisite:"expeditionLogistics", skill:[["Survival","Navigation"],5], attributes:[["Intellect","Presence"],4] },
  { id:"unchartedPassage", name:"Uncharted Passage", family:"Exploration", tier:5, costAP:14, prerequisite:"remoteOutfitter", skill:[["Navigation"],6], attributes:[["Agility","Awareness"],5], milestone:true },
  { id:"etiquette", name:"Etiquette", family:"Social", tier:1, costAP:2, prerequisite:null, skill:[["Persuasion","Insight"],1], attributes:[["Presence"],2] },
  { id:"negotiationPivot", name:"Negotiation Pivot", family:"Social", tier:2, costAP:4, prerequisite:"etiquette", skill:[["Persuasion","Insight"],2], attributes:[["Presence"],2] },
  { id:"networkedContact", name:"Networked Contact", family:"Social", tier:3, costAP:7, prerequisite:"negotiationPivot", skill:[["Persuasion"],4], attributes:[["Presence"],3] },
  { id:"brokerNetwork", name:"Broker Network", family:"Social", tier:4, costAP:10, prerequisite:"networkedContact", skill:[["Persuasion"],5], attributes:[["Presence"],4], note:"Requires established relationships with at least two relevant parties." },
  { id:"coalitionArchitect", name:"Coalition Architect", family:"Social", tier:5, costAP:14, prerequisite:"brokerNetwork", skill:[["Persuasion"],6], attributes:[["Presence","Intellect"],5], milestone:true },
  { id:"improviser", name:"Improviser", family:"Crafting / Knowledge", tier:1, costAP:2, prerequisite:null, skill:[["Crafting","Investigation","Medicine"],1], attributes:[["Intellect"],2] },
  { id:"diagnosticMind", name:"Diagnostic Mind", family:"Crafting / Knowledge", tier:2, costAP:4, prerequisite:"improviser", skill:[["Investigation","Crafting","Medicine"],2], attributes:[["Intellect"],2] },
  { id:"fieldEngineer", name:"Field Engineer", family:"Crafting / Knowledge", tier:3, costAP:7, prerequisite:"diagnosticMind", skill:[["Crafting","Investigation"],4], attributes:[["Intellect"],3] },
  { id:"masterworkPlanner", name:"Masterwork Planner", family:"Crafting / Knowledge", tier:4, costAP:10, prerequisite:"fieldEngineer", skill:[["Crafting"],5], attributes:[["Intellect"],4] },
  { id:"grandInnovator", name:"Grand Innovator", family:"Crafting / Knowledge", tier:5, costAP:14, prerequisite:"masterworkPlanner", skill:[["Crafting","Investigation"],6], attributes:[["Intellect"],5], milestone:true },
  { id:"spellShaping", name:"Spell Shaping", family:"Magic", tier:1, costAP:2, prerequisite:null, skill:[["Spellcasting"],1], attributes:[["Resolve","Intellect"],2] },
  { id:"magicalWard", name:"Magical Ward", family:"Magic", tier:2, costAP:4, prerequisite:"spellShaping", skill:[["Spellcasting"],2], attributes:[["Resolve"],2] },
  { id:"counterweave", name:"Counterweave", family:"Magic", tier:3, costAP:7, prerequisite:"magicalWard", skill:[["Spellcasting","ArcaneLore"],4], attributes:[["Resolve","Intellect"],3] },
  { id:"ritualAuthority", name:"Ritual Authority", family:"Magic", tier:4, costAP:10, gated:true },
  { id:"arcaneArchitect", name:"Arcane Architect", family:"Magic", tier:5, costAP:14, gated:true },
]);

function maxRank(character, names, kind) {
  const source = kind === "skill" ? character.ranks?.skills ?? {} : character.ranks?.attributes ?? {};
  return Math.max(0, ...names.map(name => Number(source[name] ?? 0)));
}

export function previewGeneralAbilityPurchase(character, abilityId) {
  if (GATED_ABILITY_IDS.has(abilityId)) {
    const preview = previewAbilityPurchase(character, abilityId);
    return { ...preview, gated:true };
  }
  const ability = ABILITY_CATALOGUE.find(item => item.id === abilityId);
  if (!ability) return { eligible:false, abilityId, costAP:null, missing:["Unknown ability ID"] };
  const missing = [];
  const owned = new Set(character.ownedAbilities ?? []);
  if (owned.has(ability.id)) missing.push("Ability is already owned");
  if (ability.prerequisite && !owned.has(ability.prerequisite)) missing.push(`${ABILITY_CATALOGUE.find(item => item.id === ability.prerequisite)?.name ?? ability.prerequisite} prerequisite`);
  const skillSpec = ability.skill;
  if (skillSpec && maxRank(character, skillSpec[0], "skill") < skillSpec[1]) missing.push(`One of ${skillSpec[0].join(" / ")} Rank ${skillSpec[1]}+`);
  const attrSpec = ability.attributes;
  if (attrSpec && maxRank(character, attrSpec[0], "attribute") < attrSpec[1]) missing.push(`One of ${attrSpec[0].join(" / ")} Rank ${attrSpec[1]}+`);
  if (ability.milestone && character.majorCampaignMilestone !== true) missing.push("Major campaign milestone");
  if (ability.id === "brokerNetwork" && Number(character.relevantEstablishedRelationships ?? 0) < 2) missing.push("Two established relationships with relevant parties");
  if (!Number.isFinite(character.ap) || character.ap < ability.costAP) missing.push(`At least ${ability.costAP} AP`);
  return { eligible:missing.length===0, abilityId, costAP:ability.costAP, missing, ability, gated:false };
}

export function commitGeneralAbilityPurchase(character, abilityId) {
  const preview = previewGeneralAbilityPurchase(character, abilityId);
  if (preview.gated) return { allowed:false, code:"use-gated-purchase-command", message:"This purchase requires its mandatory Stage 21 disclosure and purchase command." };
  if (!preview.eligible) return { allowed:false, code:"purchase-prerequisite-failed", message:"The ability purchase is not eligible.", missing:preview.missing, preview };
  character.ap -= preview.costAP;
  character.ownedAbilities ??= [];
  character.ownedAbilities.push(abilityId);
  return { allowed:true, code:"ability-purchased", message:`${preview.ability.name} purchased for ${preview.costAP} AP.`, costAP:preview.costAP, remainingAP:character.ap };
}

export function abilityTierCost(tier) { return [null, AP_PRICES.tierI, AP_PRICES.tierII, AP_PRICES.tierIII, AP_PRICES.tierIV, AP_PRICES.tierV][tier] ?? null; }
