import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCampaignState } from "../src/campaign-state.mjs";
import { RpgCommandService } from "../src/command-service.mjs";
import { JsonFileCampaignStore } from "../../persistence/test-support/json-file-campaign-store.mjs";
import { normalizeSeed, resolvePoolCheck } from "../src/dice.mjs";
import { createInitiative, makeCombatant, normalizeNpcCombatProfile } from "../src/combat-injury.mjs";

let dir;
let serial = 0;
test.beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "wandering-oath-stage33-")); });
test.afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function service() {
  return new RpgCommandService(new JsonFileCampaignStore(dir), {
    initialStateFactory: () => { throw new Error("Unexpected campaign seed request."); },
  });
}
async function load(api, campaignId) {
  return (await api.load(campaignId)).state;
}
function allow(result, message) {
  assert.equal(result.allowed, true, message || JSON.stringify(result));
  return result;
}
function configureExpeditionBuild(state) {
  const pc = state.activeCharacter;
  // Standardized scenario competence preserves each archetype identity while
  // ensuring the same social/travel/crafting challenges are genuinely rollable.
  pc.attributes.Presence = Math.max(3, pc.attributes.Presence);
  pc.attributes.Awareness = Math.max(3, pc.attributes.Awareness);
  pc.attributes.Intellect = Math.max(3, pc.attributes.Intellect);
  pc.skills.Persuasion = Math.max(2, pc.skills.Persuasion ?? 0);
  pc.skills.Navigation = Math.max(1, pc.skills.Navigation ?? 0);
  pc.skills.Crafting = Math.max(1, pc.skills.Crafting ?? 0);
  pc.ranks.attributes.Presence = pc.attributes.Presence;
  pc.ranks.attributes.Awareness = pc.attributes.Awareness;
  pc.ranks.attributes.Intellect = pc.attributes.Intellect;
  pc.ranks.skills.Persuasion = pc.skills.Persuasion;
  pc.ranks.skills.Navigation = pc.skills.Navigation;
  pc.ranks.skills.Crafting = pc.skills.Crafting;
}
function seedForSocialOutcome(attributeRank, skillRank, expected) {
  for (let seed = 1; seed < 200000; seed++) {
    const result = resolvePoolCheck({
      attributeRank, skillRank, difficulty: "moderate", partialAllowed: true,
      rngState: normalizeSeed(seed),
    });
    if (result.outcome === expected) return seed;
  }
  throw new Error("Could not find a deterministic seed for social outcome " + expected + ".");
}
async function addItem(api, campaignId, payload) {
  return allow(await api.dispatch(campaignId, "addInventoryItem", {
    itemId: payload.itemId,
    name: payload.name,
    category: payload.category,
    bulk: payload.bulk ?? 1,
    quantity: payload.quantity ?? 1,
    quality: payload.quality ?? "Basic",
    description: payload.description ?? "",
    materialType: payload.materialType,
    materialGrade: payload.materialGrade,
    toolKind: payload.toolKind,
    tags: payload.tags,
    condition: payload.condition,
  }));
}
async function finishOnePointProject(api, campaignId, projectId, operationPrefix) {
  allow(await api.dispatch(campaignId, "startCraftingProject", { projectId }));
  for (let attempt = 1; attempt <= 30; attempt++) {
    const result = await api.dispatch(campaignId, "craftingWorkSession", {
      projectId,
      workSessionId: projectId + ":session:" + attempt,
      operationId: operationPrefix + ":" + attempt,
      attribute: "Intellect",
    });
    allow(result, "Work Session " + attempt + " for " + projectId + ": " + JSON.stringify(result));
    if (result.project.status === "completed") return result.project;
  }
  throw new Error("Project " + projectId + " did not complete within thirty deterministic Work Sessions.");
}

test("Stage 33 expedition campaign matrix crosses social, faction, travel, supplies, crafting, repair and persistence for all five canonical archetypes", async () => {
  const builds = ["vanguard", "scout", "scholarMage", "envoy", "fieldMedic"];
  const desiredOutcomes = ["success", "partial", "failure", "success", "partial"];
  const observedOutcomes = [];

  for (let index = 0; index < builds.length; index++) {
    const archetype = builds[index];
    const campaignId = "stage33-expedition-" + archetype + "-" + (++serial);
    const probe = createCampaignState({
      campaignId: campaignId + "-probe", campaignName: "Mossbridge Expedition",
      characterName: "Roadwarden", archetype, seed: 1,
    });
    configureExpeditionBuild(probe);
    const seed = seedForSocialOutcome(
      probe.activeCharacter.attributes.Presence,
      probe.activeCharacter.skills.Persuasion,
      desiredOutcomes[index],
    );
    const state = createCampaignState({
      campaignId, campaignName: "Mossbridge Expedition",
      characterName: "Roadwarden", archetype, seed,
    });
    configureExpeditionBuild(state);
    const api = service();
    allow(await api.createCampaign(state));
    allow(await api.dispatch(campaignId, "startSession"));

    const pcId = state.activeCharacter.id;
    const npcResult = allow(await api.dispatch(campaignId, "addNpc", {
      id: "mara-" + archetype,
      name: "Mara Venn",
      role: "Canal factor",
      willing: true,
      capable: false,
      attributes: { Might: 2, Agility: 2, Endurance: 2, Intellect: 3, Awareness: 3, Presence: 4, Resolve: 3 },
      skills: { Persuasion: 3, Deception: 2, Insight: 3, History: 2 },
    }));
    const npcId = npcResult.npc.id;

    const relationship = allow(await api.dispatch(campaignId, "createNpcRelationship", {
      npcId, attitude: 0, trust: 0,
      motives: ["Keep the canal workers employed", "Protect the winter grain route"],
      limits: ["Will not abandon the canal workers"],
      obligations: [{ description: "Mara will introduce the PC to the canal foreman", direction: "owed-by-npc" }],
      contact: { role: "Canal factor", access: "Can arrange introductions to the dock and lock crews", willingness: "cautious", cost: "A promise to help the workers" },
    }));
    assert.equal(relationship.relationship.attitude, 0);
    assert.equal(relationship.relationship.trust, 0);

    const faction = allow(await api.dispatch(campaignId, "recordFaction", {
      factionId: "canal-guild-" + archetype,
      name: "Mossbridge Canal Guild",
      identity: "A mutual-aid guild of lock keepers, bargemen and canal workers.",
      goals: "Keep the canal open through winter and protect the lock crews.",
      methods: "Collective bargaining, patrols, maintenance and control of the lock schedules.",
      reach: "regional",
      leadership: ["Three elected lock wardens", "Mara Venn — canal factor"],
      internalGroups: ["Night Lock Committee", "Mutual-Aid Circle"],
      rivalries: ["Toll Collectors"],
      assets: [{ type: "people", description: "Two hundred canal workers" }, { type: "territory", description: "The Mossbridge lock network" }],
      constraints: ["The winter grain route must remain open"],
      vulnerabilities: ["The repair fund is nearly exhausted"],
      knownRelationships: ["The river ferrymen exchange safe-passage notices"],
      memberNpcIds: [npcId],
      publicReputation: "Practical, protective and cautious with outsiders",
    }));
    assert.equal(faction.faction.standing, 0);

    const evidence = allow(await api.dispatch(campaignId, "addJournalNote", {
      text: "The PC returned the missing lock ledger and protected the canal workers during the inspection.",
    }));
    const evidenceEvent = (await load(api, campaignId)).domainEvents.at(-1);
    assert.equal(evidenceEvent.type, "JournalNoteAdded");
    assert.ok(evidenceEvent.data.text.includes("missing lock ledger"));

    const social = allow(await api.dispatch(campaignId, "resolveSocialCheck", {
      npcId, factionId: faction.faction.id,
      attribute: "Presence", skill: "Persuasion", difficulty: "moderate",
      request: "Introduce the PC to the canal foreman",
      otherSideWants: "Keep the canal workers employed through winter",
      otherSideFears: "A failed repair could close the grain route",
      offer: "The PC returned the verified lock ledger",
      riskThreat: "The ledger may expose the toll collectors",
      stakes: "Mara may refuse the introduction or warn the guild leadership",
      successConsequence: "Mara arranges the introduction",
      partialConsequence: "Mara agrees to a private meeting after the next watch",
      failureConsequence: "Mara refuses and asks for independent proof",
      limitsConcern: "The request does not require Mara to abandon the canal workers",
      approachKey: "verified-ledger-and-cooperation",
      partialAllowed: true,
    }));
    assert.equal(social.socialCheck.outcome, desiredOutcomes[index]);
    observedOutcomes.push(social.socialCheck.outcome);
    // Influence resolves the immediate request only; it must not mutate lasting
    // relationship scores or faction Standing without a separate meaningful event.
    let saved = await load(api, campaignId);
    assert.equal(saved.relationships[0].trust, 0);
    assert.equal(saved.relationships[0].attitude, 0);
    assert.equal(saved.factions[0].standing, 0);

    const standing = allow(await api.dispatch(campaignId, "setFactionStanding", {
      factionId: faction.faction.id,
      value: 1,
      sourceEventId: evidenceEvent.id,
      reason: "The PC returned the guild's verified ledger and protected its workers.",
    }));
    assert.equal(standing.standing, 1);

    const profileEvidence = allow(await api.dispatch(campaignId, "addJournalNote", {
      text: "The guild elects a new lock warden and opens a public repair office.",
    }));
    const profileEvent = (await load(api, campaignId)).domainEvents.at(-1);
    const updatedFaction = allow(await api.dispatch(campaignId, "updateFactionProfile", {
      factionId: faction.faction.id,
      sourceEventId: profileEvent.id,
      reason: "The election and new office materially change the guild's organization.",
      leadership: ["Mara Venn — senior lock warden"],
      internalGroups: ["Night Lock Committee", "Public Repair Office"],
      knownRelationships: ["The river ferrymen exchange safe-passage notices", "The millers now fund lock repairs"],
      publicReputation: "A regional guild that publishes repair accounts",
    }));
    assert.equal(updatedFaction.faction.internalGroups[1], "Public Repair Office");

    const leverage = allow(await api.dispatch(campaignId, "recordLeverage", {
      leverageId: "ledger-leverage-" + archetype,
      targetType: "npc", targetId: npcId,
      description: "Verified copy of the missing lock ledger",
      source: "The returned ledger was checked against the public lock register",
      sourceEventId: evidenceEvent.id,
      recognizedBy: [npcId],
      visibility: "secret",
      supportedRequest: "Introduce the PC to the canal foreman",
    }));
    assert.equal(leverage.leverage.status, "active");
    const leverageUse = allow(await api.dispatch(campaignId, "applyLeverage", {
      leverageId: leverage.leverage.id,
      request: "Introduce the PC to the canal foreman",
      effect: "obligation",
      obligation: "The PC will help the guild replace the damaged lock gate",
      outcome: "Mara commits to arranging the introduction",
      reason: "The verified ledger directly supports this specific request",
    }));
    assert.equal(leverageUse.leverage.status, "converted-to-obligation");

    const clock = allow(await api.dispatch(campaignId, "createGoalClock", {
      clockId: "winter-lock-clock-" + archetype,
      factionId: faction.faction.id,
      name: "Restore the winter lock gate",
      goal: "Restore a safe passage for the winter grain barges",
      segments: 4,
      visibleSigns: ["Repair crews work after dusk", "The millers move their grain stores"],
      nextMilestone: "The replacement gate is fitted",
      completionOutcome: "The winter grain route is reopened",
    }));
    allow(await api.dispatch(campaignId, "generateWorldDiscovery", { type: "location" }));
    const turnState = await load(api, campaignId);
    const turnEvent = turnState.domainEvents.filter(event => event.type === "WorldDiscoveryGenerated").at(-1);
    allow(await api.dispatch(campaignId, "recordFactionTurn", {
      factionId: faction.faction.id,
      intervalId: "day:" + turnState.worldTime.day + ":watch:" + turnState.worldTime.watch,
      sourceEventId: turnEvent.id,
      action: "recruit",
      rationale: "The guild needs additional hands before the next freeze",
      outcome: "Two repair crews volunteer for the lock work",
      affectedNpcIds: [npcId],
    }));

    allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
      supplyType: "food", delta: 4, operationId: "food-stock-" + archetype,
    }));
    allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
      supplyType: "water", delta: 4, operationId: "water-stock-" + archetype,
    }));
    allow(await api.dispatch(campaignId, "prepareTravelLeg", {
      travelLegId: "canal-route-" + archetype,
      origin: "Mossbridge",
      destination: "North Lock",
      estimatedWatches: 1,
      terrain: "Canal towpath",
      weather: "Cold rain",
      travelerIds: [pcId, npcId],
      dailySupplyMultiplier: 1,
    }));
    allow(await api.dispatch(campaignId, "startTravelLeg"));
    allow(await api.dispatch(campaignId, "recordTravelHazard", {
      hazardId: "collapsed-lock-bridge-" + archetype,
      title: "Collapsed lock bridge",
      description: "The towpath bridge has fallen into the canal and blocks the direct approach.",
      severity: "major",
    }));
    const travelCheck = allow(await api.dispatch(campaignId, "resolveTravelCheck", {
      role: "navigation",
      attribute: "Awareness",
      skill: "Navigation",
      difficulty: "easy",
      partialAllowed: true,
      stakes: "The travelers may lose the towpath or arrive after the lock crews leave",
      complication: "The detour passes through a flooded service lane",
      complicationId: "flooded-service-lane-" + archetype,
      hazardId: "collapsed-lock-bridge-" + archetype,
    }));
    assert.ok(["success", "partial", "failure"].includes(travelCheck.check.outcome));
    if (travelCheck.complication) {
      const resolvedComplication = allow(await api.dispatch(campaignId, "resolveTravelComplication", {
        complicationId: travelCheck.complication.id,
        resolution: "Mara guides the PC along the raised maintenance path beside the towpath",
        status: "resolved",
      }));
      assert.equal(resolvedComplication.complication.status, "resolved");
    }
    const travelEvent = (await load(api, campaignId)).domainEvents.findLast(row => row.type === "TravelCheckResolved");
    assert.ok(travelEvent);
    const clockAdvance = allow(await api.dispatch(campaignId, "advanceGoalClock", {
      clockId: clock.clock.id,
      segments: 1,
      triggerEventId: travelEvent.id,
      explanation: "The route inspection identifies the failed bridge and lets the guild redirect its repair crews.",
    }));
    assert.equal(clockAdvance.clock.progress, 1);

    const watch = allow(await api.dispatch(campaignId, "advanceTravelWatch", {
      watches: 1,
      watchId: "canal-watch-" + archetype,
    }));
    assert.equal(watch.code, "travel-arrived");
    assert.equal(watch.provisions.consumption.consumption.food, 2);
    assert.equal(watch.provisions.consumption.consumption.water, 2);
    allow(await api.dispatch(campaignId, "completeTravelLeg", {}));
    const completedTravelEvent = (await load(api, campaignId)).domainEvents.findLast(row => row.type === "TravelLegCompleted");
    assert.ok(completedTravelEvent);

    const relationshipEvent = allow(await api.dispatch(campaignId, "recordNpcRelationshipEvent", {
      relationshipId: relationship.relationship.id,
      sourceEventId: completedTravelEvent.id,
      event: "Mara introduces the PC to the canal foreman after the lock inspection.",
      reason: "She followed through after the PC protected the workers and returned the ledger.",
      attitudeDelta: 0,
      trustDelta: 1,
      addMotive: "Secure a durable repair fund before winter",
    }));
    assert.equal(relationshipEvent.relationship.trust, 1);

    await addItem(api, campaignId, {
      itemId: "seasoned-wood-" + archetype, name: "Seasoned lock timber",
      category: "material", bulk: 1, quantity: 1, materialType: "wood", materialGrade: "Common",
    });
    await addItem(api, campaignId, {
      itemId: "repair-stock-" + archetype, name: "Common repair stock",
      category: "material", bulk: 1, quantity: 2, materialType: "repair-stock", materialGrade: "Common",
    });
    await addItem(api, campaignId, {
      itemId: "damaged-shield-" + archetype, name: "Damaged lock-crew shield",
      category: "gear", bulk: 1, quantity: 1, condition: "damaged",
    });

    const fieldTool = allow(await api.dispatch(campaignId, "createCraftingProject", {
      projectId: "field-tool-project-" + archetype,
      recipeId: "field_tool",
      name: "Canal-side field tool kit",
    }));
    assert.equal(fieldTool.project.status, "prepared");
    const completedTool = await finishOnePointProject(api, campaignId, fieldTool.project.id, "field-tool-work-" + archetype);
    assert.equal(completedTool.status, "completed");
    const repair = allow(await api.dispatch(campaignId, "createCraftingProject", {
      projectId: "shield-repair-project-" + archetype,
      recipeId: "field_repair",
      targetItemId: "damaged-shield-" + archetype,
      name: "Repair the lock-crew shield",
    }));
    assert.equal(repair.project.status, "prepared");
    const completedRepair = await finishOnePointProject(api, campaignId, repair.project.id, "shield-repair-work-" + archetype);
    assert.equal(completedRepair.status, "completed");

    saved = await service().load(campaignId);
    const persistedPc = saved.state.activeCharacter;
    const persistedNpc = saved.state.npcRoster.find(row => row.id === npcId);
    const persistedInventory = saved.state.resourceState.inventories[pcId];
    assert.equal(saved.state.party.length, 0);
    assert.equal(saved.state.relationships[0].trust, 1);
    assert.equal(saved.state.relationships[0].obligations.length, 1);
    assert.equal(saved.state.factions[0].standing, 1);
    assert.equal(saved.state.leverage[0].status, "converted-to-obligation");
    assert.equal(saved.state.clocks[0].progress, 1);
    assert.equal(saved.state.factionTurns.length, 1);
    assert.equal(saved.state.travel.activeLeg.status, "completed");
    assert.equal(saved.state.travel.activeLeg.watchesCompleted, 1);
    assert.equal(saved.state.resourceState.expeditionSupplies.food, 2);
    assert.equal(saved.state.resourceState.expeditionSupplies.water, 2);
    assert.ok(persistedInventory.items.some(item => item.toolKind === "field-kit" && item.quantity === 1));
    assert.equal(persistedInventory.items.find(item => item.id === "damaged-shield-" + archetype).condition, "intact");
    assert.equal(persistedPc.strain, 0);
    assert.ok(saved.state.worldTime.elapsedHours >= 12);
    assert.ok(persistedNpc);
    assert.equal(saved.state.eventSequence, saved.state.domainEvents.at(-1).sequence);
    for (let eventIndex = 1; eventIndex < saved.state.domainEvents.length; eventIndex++) {
      assert.equal(saved.state.domainEvents[eventIndex].sequence, saved.state.domainEvents[eventIndex - 1].sequence + 1);
    }
  }

  assert.deepEqual(observedOutcomes, desiredOutcomes);
  assert.ok(new Set(observedOutcomes).size === 3, "The five campaign builds must exercise success, partial and failure social outcomes.");
});

function magicCombatSeed(pc, npcProfile, pcId) {
  const pcCombatant = makeCombatant({
    id: pcId, name: pc.name, kind: "pc",
    attributes: pc.attributes, skills: pc.skills,
    passiveGuard: 1, armorProtection: 0,
    magicalGuardBonus: 0, injuries: pc.injuries,
  });
  const npcCombatant = makeCombatant({
    id: "gate-raider", name: "Gate Raider", kind: "npc",
    attributes: npcProfile.attributes, skills: npcProfile.skills,
    passiveGuard: npcProfile.passiveGuard, armorProtection: npcProfile.armorProtection,
    weapon: npcProfile.weapon, rangeFromPc: npcProfile.rangeFromPc,
    behavior: npcProfile.behavior, injuries: [],
  });
  for (let seed = 1; seed < 250000; seed++) {
    const initiative = createInitiative([pcCombatant, npcCombatant], normalizeSeed(seed));
    if (initiative.order[0] !== pcId) continue;
    const cast = resolvePoolCheck({
      attributeRank: pc.attributes.Intellect, skillRank: pc.skills.Spellcasting,
      targetSuccesses: 1, rngState: initiative.rngState,
    });
    if (cast.outcome !== "success") continue;
    const npcAttack = resolvePoolCheck({
      attributeRank: npcProfile.attributes.Might,
      skillRank: npcProfile.skills["Melee Weapons"],
      targetSuccesses: 3,
      rngState: cast.rngState,
    });
    if (npcAttack.successes !== 3) continue;
    const emergencyMedicine = resolvePoolCheck({
      attributeRank: pc.attributes.Intellect,
      skillRank: pc.skills.Medicine,
      targetSuccesses: 2,
      rngState: npcAttack.rngState,
    });
    if (emergencyMedicine.outcome !== "success") continue;
    const dailyMedicine = resolvePoolCheck({
      attributeRank: pc.attributes.Intellect,
      skillRank: pc.skills.Medicine,
      difficulty: "moderate",
      rngState: emergencyMedicine.rngState,
    });
    if (dailyMedicine.outcome === "success") return seed;
  }
  throw new Error("Could not find a deterministic seed for the magic/combat/treatment campaign arc.");
}

test("Stage 33 magic-under-fire campaign crosses spellcasting, combat, injury treatment, inventory, supplies, rest and long-term recovery", async () => {
  const campaignId = "stage33-ward-under-fire-" + (++serial);
  const state = createCampaignState({
    campaignId, campaignName: "The Gate Under Ash",
    characterName: "Aster Vale", archetype: "fieldMedic", seed: 1,
  });
  const pc = state.activeCharacter;
  pc.attributes.Intellect = 5;
  pc.attributes.Resolve = 3;
  pc.skills.Spellcasting = 6;
  pc.skills.Medicine = 6;
  pc.ranks.attributes.Intellect = 5;
  pc.ranks.attributes.Resolve = 3;
  pc.ranks.skills.Spellcasting = 6;
  pc.ranks.skills.Medicine = 6;
  pc.ap = 100;
  pc.strain = 0;

  const npcCombat = normalizeNpcCombatProfile({
    rangeFromPc: "Engaged",
    passiveGuard: 0,
    armorProtection: 0,
    behavior: "aggressive",
    attributes: { Might: 5, Agility: 2, Endurance: 3, Intellect: 2, Awareness: 3, Presence: 2, Resolve: 2 },
    skills: { "Melee Weapons": 6, Defense: 0 },
    weapon: { name: "Gate Raider's hammer", impact: 2, damageType: "physical", range: "melee", attribute: "Might", skill: "Melee Weapons" },
  });
  const seed = magicCombatSeed(pc, npcCombat, pc.id);
  state.rng.state = normalizeSeed(seed);
  const api = service();
  allow(await api.createCampaign(state));
  allow(await api.dispatch(campaignId, "startSession"));
  allow(await api.dispatch(campaignId, "setMagicSettingProfile", { profileId: "open" }));
  allow(await api.dispatch(campaignId, "unlockMagicTradition", { traditionId: "warding" }));
  allow(await api.dispatch(campaignId, "learnSpell", {
    spellId: "aegis_ward",
    sourceType: "mentor",
    sourceQuality: "common",
    acquisition: "A watch-healer teaches the protective Aegis ward before the gate is assaulted.",
  }));
  await addItem(api, campaignId, {
    itemId: "medical-kit", name: "Field Medical Kit",
    category: "tool", bulk: 1, quantity: 1, toolKind: "medical-kit",
  });
  await addItem(api, campaignId, {
    itemId: "bandages", name: "Sterile bandages",
    category: "consumable", bulk: 0, quantity: 1, tags: ["medicine", "bandage"],
  });
  allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
    supplyType: "food", delta: 2, operationId: "gate-food-stock",
  }));
  allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
    supplyType: "water", delta: 2, operationId: "gate-water-stock",
  }));
  const enemy = allow(await api.dispatch(campaignId, "addNpc", {
    id: "gate-raider",
    name: "Gate Raider",
    role: "Assaulting raider",
    capable: true,
    combat: npcCombat,
  }));
  assert.equal(enemy.npc.capable, true);

  const started = allow(await api.dispatch(campaignId, "startEncounter", { encounterId: "gate-assault" }));
  assert.equal(started.activeActorId, pc.id);
  const cast = allow(await api.dispatch(campaignId, "beginSpellCast", {
    spellId: "aegis_ward",
    targetId: pc.id,
    availableComponents: ["verbal", "somatic"],
    stakes: "The ward may fail and leave Aster exposed to the first hammer strike.",
  }));
  assert.equal(cast.roll.outcome, "success");
  allow(await api.dispatch(campaignId, "resolveSpellCast", { castId: cast.castId }));
  let saved = await load(api, campaignId);
  assert.equal(saved.activeCharacter.magicEffects.length, 1);
  assert.equal(saved.encounter.participants.find(row => row.id === pc.id).magicalGuardBonus, 1);

  allow(await api.dispatch(campaignId, "advanceCombatTurn", {}));
  assert.equal((await load(api, campaignId)).encounter.activeActorId, enemy.npc.id);
  const npcTurn = allow(await api.dispatch(campaignId, "resolveNpcTurn", {
    stakes: "The raider risks leaving the gate undefended to strike Aster.",
    defenseMode: "passive",
    bodyArea: "arm",
    affectedSkills: ["Athletics", "Survival"],
  }));
  assert.equal(npcTurn.npcTurnEnded, true);
  assert.equal(npcTurn.attack.hit, true);
  assert.equal(npcTurn.attack.harm, 2);
  assert.equal(npcTurn.injury.severity, "Serious");
  assert.equal(npcTurn.nextActorId, pc.id);

  const treatment = allow(await api.dispatch(campaignId, "treatInjury", {
    targetId: pc.id,
    injuryId: npcTurn.injury.id,
    toolsAvailable: true,
    attribute: "Intellect",
    stakes: "The fracture and bleeding may worsen if Aster does not stabilize the arm.",
  }));
  assert.equal(treatment.treatment.treatmentResult, "stabilized");
  saved = await load(api, campaignId);
  assert.equal(saved.activeCharacter.injuries[0].treatment.status, "stable");
  assert.equal(saved.activeCharacter.injuries[0].treatment.recoveryPoints, 1);

  allow(await api.dispatch(campaignId, "endEncounter"));
  allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
    supplyType: "food", delta: 2, operationId: "gate-rest-food-stock",
  }));
  allow(await api.dispatch(campaignId, "adjustExpeditionSupply", {
    supplyType: "water", delta: 2, operationId: "gate-rest-water-stock",
  }));
  const rest = allow(await api.dispatch(campaignId, "takeRest", {
    restId: "gate-long-rest",
    hours: 8,
    safe: true,
    uninterrupted: true,
    foodSource: "carried",
    basicCare: true,
  }));
  assert.equal(rest.code, "rest-completed");
  assert.equal(rest.hours, 8);
  const bandageUse = allow(await api.dispatch(campaignId, "consumeInventoryItem", {
    itemId: "bandages", quantity: 1, operationId: "gate-bandage-use",
  }));
  assert.equal(bandageUse.item.quantity, 0);
  const recovery = allow(await api.dispatch(campaignId, "applyMedicineRecovery", {
    injuryId: npcTurn.injury.id,
    toolsAvailable: true,
    attribute: "Intellect",
  }));
  assert.equal(recovery.code, "medicine-recovery-applied");

  saved = await service().load(campaignId);
  const wound = saved.state.activeCharacter.injuries.find(row => row.id === npcTurn.injury.id);
  assert.equal(saved.state.activeCharacter.strain, 0);
  assert.equal(saved.state.worldTime.elapsedHours, 8);
  assert.equal(saved.state.resourceState.expeditionSupplies.food, 3);
  assert.equal(saved.state.resourceState.expeditionSupplies.water, 3);
  assert.equal(saved.state.resourceState.inventories[pc.id].items.find(item => item.id === "bandages").quantity, 0);
  assert.equal(wound.treatment.recoveryPoints, 3);
  assert.equal(wound.status, "healed");
  assert.ok(saved.state.domainEvents.some(row => row.type === "SpellCastResolved"));
  assert.ok(saved.state.domainEvents.some(row => row.type === "CombatAttackResolved"));
  assert.ok(saved.state.domainEvents.some(row => row.type === "InjuryTreatmentAttempted"));
  assert.ok(saved.state.domainEvents.some(row => row.type === "RestCompleted"));
  assert.ok(saved.state.domainEvents.some(row => row.type === "MedicineRecoveryApplied"));
  assert.equal(saved.state.party.length, 0);
  assert.equal(saved.state.eventSequence, saved.state.domainEvents.at(-1).sequence);
});
