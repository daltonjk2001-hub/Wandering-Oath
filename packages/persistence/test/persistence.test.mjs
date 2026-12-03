import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CampaignAbilityService } from "../src/campaign-ability-service.mjs";
import {
  createEncounterState, createTravelState, createRitualState,
  createEligibleSoloRitual, createMultiParticipantRitual,
  buildFormationCommanderDisclosure,
} from "../src/ability-engine.mjs";
import { JsonFileCampaignStore } from "../test-support/json-file-campaign-store.mjs";

let root;
let campaignCounter = 0;
test.beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "stage22-campaign-")); });
test.afterEach(async () => { await rm(root, { recursive: true, force: true }); });

function service(store = new JsonFileCampaignStore(root)) {
  return new CampaignAbilityService(store, {
    initialStateFactory: campaignId => ({ campaignId, abilityState: {}, activeCharacter: { ap: 0, ownedAbilities: [], ranks: { skills: {}, attributes: {} } } }),
  });
}
function command(type, payload, extra = {}) {
  return {
    campaignId: extra.campaignId ?? `campaign-${++campaignCounter}`,
    commandId: extra.commandId ?? `cmd-${cryptoId()}`,
    type, payload,
    ...(extra.expectedRevision === undefined ? {} : { expectedRevision: extra.expectedRevision }),
  };
}
function cryptoId() { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }

function encounterCampaign() {
  return {
    campaignId: "vanguard-solo",
    abilityState: createEncounterState({ encounterId: "encounter-17" }),
    activeCharacter: { ap: 0, ownedAbilities: ["coordinatedAssault"], ranks: { skills: {}, attributes: {} } },
  };
}
function travelCampaign() {
  return {
    campaignId: "scout-travel",
    abilityState: createTravelState({
      travelLegId: "leg-44", travelLegStarted: false,
      supplyUnits: [{ id: "water-flask-1", ownerId: "pc", currentUse: "wash", compatibleUses: ["wash", "drink"], accessible: true, status: "available" }],
    }),
    activeCharacter: { ap: 0, ownedAbilities: ["expeditionLogistics"], ranks: { skills: {}, attributes: {} } },
  };
}
function soloRitualCampaign() {
  return {
    campaignId: "mage-ritual",
    abilityState: createRitualState(),
    activeCharacter: { ap: 0, ownedAbilities: ["ritualAuthority"], ranks: { skills: {}, attributes: {} } },
  };
}

test("Coordinated Assault command replay after constructing a new service is idempotent", async () => {
  const firstService = service();
  const seed = encounterCampaign();
  // Seed is represented as initial campaign state in the first accepted event.
  const seedCommand = command("activateCoordinatedAssault", {
    request: { mode: "solo", encounterId: "encounter-17", round: 1,
      feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } },
  }, { campaignId: seed.campaignId, commandId: "ca-once" });
  const initialService = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const first = await initialService.execute(seedCommand);
  assert.equal(first.allowed, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.revision, 1);

  const afterReload = service(new JsonFileCampaignStore(root));
  const replay = await afterReload.execute(seedCommand);
  assert.equal(replay.allowed, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.revision, 1);
  const loaded = await afterReload.load(seed.campaignId);
  assert.equal(loaded.state.abilityState.quickInteractionAvailable, false);
  assert.equal(loaded.state.abilityState.useLedger.encounter["encounter-17"].coordinatedAssault.mode, "solo");
});

test("new commandId cannot repeat the same once-per-encounter ability after reload", async () => {
  const seed = encounterCampaign();
  const firstService = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const payload = { request: { mode: "solo", encounterId: "encounter-17", round: 1,
    feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } } };
  const first = await firstService.execute(command("activateCoordinatedAssault", payload, { campaignId: seed.campaignId, commandId: "ca-1" }));
  assert.equal(first.allowed, true);
  const newPage = service(new JsonFileCampaignStore(root));
  const replayAsNewIntent = await newPage.execute(command("activateCoordinatedAssault", payload, { campaignId: seed.campaignId, commandId: "ca-2" }));
  assert.equal(replayAsNewIntent.allowed, false);
  assert.equal(replayAsNewIntent.code, "encounter-use-spent");
  assert.equal(replayAsNewIntent.revision, 1);
});

test("Expedition Logistics designation survives reload and duplicate execution cannot redirect twice", async () => {
  const seed = travelCampaign();
  const firstPage = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const designated = await firstPage.execute(command("designateSoloContingency", {
    request: { unitId: "water-flask-1", originalUse: "wash", fallbackUse: "drink" },
  }, { campaignId: seed.campaignId, commandId: "supply-designate" }));
  assert.equal(designated.allowed, true);

  const reloadedPage = service(new JsonFileCampaignStore(root));
  const departure = await reloadedPage.execute(command("markTravelLegStarted", {}, { campaignId: seed.campaignId, commandId: "travel-start" }));
  assert.equal(departure.allowed, true);
  const executePayload = { request: { needForeseeable: true, atTravelWatchTransition: true, baselineWouldRequireSeparateStop: true, baselineReorganizationStopHours: 4 } };
  const applied = await reloadedPage.execute(command("executeSoloContingency", executePayload, { campaignId: seed.campaignId, commandId: "supply-redirect" }));
  assert.equal(applied.allowed, true);
  assert.equal(applied.supplyUnitsCreated, 0);
  assert.equal(applied.timeSavedHours, 4);

  const nextReload = service(new JsonFileCampaignStore(root));
  const repeatedSameId = await nextReload.execute(command("executeSoloContingency", executePayload, { campaignId: seed.campaignId, commandId: "supply-redirect" }));
  assert.equal(repeatedSameId.duplicate, true);
  const repeatedNewId = await nextReload.execute(command("executeSoloContingency", executePayload, { campaignId: seed.campaignId, commandId: "supply-redirect-2" }));
  assert.equal(repeatedNewId.allowed, false);
  assert.equal(repeatedNewId.code, "travel-leg-use-spent");
  const loaded = await nextReload.load(seed.campaignId);
  assert.equal(loaded.state.abilityState.supplyUnits.length, 1);
  assert.equal(loaded.state.abilityState.supplyUnits[0].currentUse, "drink");
  assert.equal(loaded.state.abilityState.soloContingency.redirected, true);
});

test("direct persistence commands reject Ritual Authority requests without the purchased ability",async()=>{
  const seed=soloRitualCampaign();
  seed.campaignId="mage-ritual-no-ownership";
  seed.activeCharacter.ownedAbilities=[];
  const direct=new CampaignAbilityService(new JsonFileCampaignStore(root),{initialStateFactory:()=>seed});
  const ritual=createEligibleSoloRitual({id:"ritual-direct-owner-gate"});
  const commands=[
    ["beginGroupRitual",{ritual,participants:[],assignments:{}}],
    ["resolveGroupRitualContribution",{ritual,request:{roleId:"lead"}}],
    ["beginSoloRitual",{ritual}],
    ["recordCompletedRitualStage",{ritualId:ritual.id,stageId:"stage-1"}],
    ["beginNextRitualStage",{ritualId:ritual.id}],
    ["protectRitualCheckpoint",{ritual,request:{stageId:"stage-1",afterStageBeforeNext:true}}],
    ["applyRitualInterruption",{ritual,request:{tag:"disturbance"}}],
    ["endRitualInstance",{ritualId:ritual.id}]
  ];
  for(const [type,payload] of commands){
    const result=await direct.execute(command(type,payload,{
      campaignId:seed.campaignId,commandId:"unowned-"+type
    }));
    assert.equal(result.allowed,false,type);
    assert.equal(result.code,"ability-not-owned",type);
  }
  const loaded=await direct.load(seed.campaignId);
  assert.deepEqual(loaded.state.abilityState.ritualInstances,{});
});

test("Ritual checkpoint and protected-stage consumption survive multiple reloads", async () => {
  const seed = soloRitualCampaign();
  const ritual = createEligibleSoloRitual({ id: "ritual-55", stageLossByTag: { disturbance: ["stage-1", "stage-2"] } });
  const firstPage = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  assert.equal((await firstPage.execute(command("beginSoloRitual", { ritual }, { campaignId: seed.campaignId, commandId: "ritual-begin" }))).allowed, true);
  assert.equal((await firstPage.execute(command("recordCompletedRitualStage", { ritualId: ritual.id, stageId: "stage-1" }, { campaignId: seed.campaignId, commandId: "stage-1-done" }))).allowed, true);

  const afterReload = service(new JsonFileCampaignStore(root));
  const duplicateStage = await afterReload.execute(command("recordCompletedRitualStage", { ritualId: ritual.id, stageId: "stage-1" }, { campaignId: seed.campaignId, commandId: "stage-1-done" }));
  assert.equal(duplicateStage.duplicate, true);
  const protectedResult = await afterReload.execute(command("protectRitualCheckpoint", { ritual, request: { stageId: "stage-1", afterStageBeforeNext: true } }, { campaignId: seed.campaignId, commandId: "checkpoint-protect" }));
  assert.equal(protectedResult.allowed, true);

  const anotherReload = service(new JsonFileCampaignStore(root));
  assert.equal((await anotherReload.execute(command("beginNextRitualStage", { ritualId: ritual.id }, { campaignId: seed.campaignId, commandId: "stage-2-begin" }))).allowed, true);
  const interruption = await anotherReload.execute(command("applyRitualInterruption", { ritual, request: { tag: "disturbance" } }, { campaignId: seed.campaignId, commandId: "ritual-interruption" }));
  assert.equal(interruption.allowed, true);
  assert.equal(interruption.checkpointConsumed, true);
  const loaded = await anotherReload.load(seed.campaignId);
  const instance = loaded.state.abilityState.ritualInstances[ritual.id];
  assert.deepEqual(instance.stageProgress, ["stage-1"]);
  assert.equal(instance.protectionConsumed, true);
  assert.equal(instance.protectedStageId, null);
});

test("group ritual participants and contributions survive reload without double-counting a role", async () => {
  const seed = soloRitualCampaign();
  seed.campaignId = "group-ritual-persistence";
  const ritual = createMultiParticipantRitual({ id: "group-ritual-88", multiParticipantRoles: [
    { id: "lead", mandatory: true, qualification: "spell-lead", requiredContribution: "stabilize", stageOrder: ["prepare"] },
    { id: "anchor", mandatory: true, qualification: "ward-anchor", requiredContribution: "anchor", stageOrder: ["prepare"], handoffAfterRoles: ["lead"] },
  ] });
  const participants = [
    { id: "npc-lead", willing: true, qualifications: ["spell-lead"] },
    { id: "npc-anchor", willing: true, qualifications: ["ward-anchor"] },
  ];
  const s1 = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const started = await s1.execute(command("beginGroupRitual", { ritual, participants, assignments: { lead: "npc-lead", anchor: "npc-anchor" } }, { campaignId: seed.campaignId, commandId: "group-start" }));
  assert.equal(started.allowed, true);
  const leadPayload = { ritual, request: { roleId: "lead", actorId: "npc-lead", stageId: "prepare", checkSucceeded: true } };
  assert.equal((await s1.execute(command("resolveGroupRitualContribution", leadPayload, { campaignId: seed.campaignId, commandId: "lead-prepare" }))).allowed, true);

  const s2 = service(new JsonFileCampaignStore(root));
  const duplicateLead = await s2.execute(command("resolveGroupRitualContribution", leadPayload, { campaignId: seed.campaignId, commandId: "lead-prepare" }));
  assert.equal(duplicateLead.duplicate, true);
  const anchor = await s2.execute(command("resolveGroupRitualContribution", { ritual, request: { roleId: "anchor", actorId: "npc-anchor", stageId: "prepare", checkSucceeded: true } }, { campaignId: seed.campaignId, commandId: "anchor-prepare" }));
  assert.equal(anchor.allowed, true);
  assert.equal(anchor.stageAdvanced, true);
  const state = await s2.load(seed.campaignId);
  assert.equal(state.state.abilityState.ritualInstances[ritual.id].contributions.length, 2);
});

test("purchase disclosure and AP deduction survive reload and cannot be replayed for a second deduction", async () => {
  const seed = {
    campaignId: "vanguard-purchase",
    abilityState: {},
    activeCharacter: { ap: 10, ownedAbilities: ["coordinatedAssault"], ranks: { skills: { Defense: 5 }, attributes: { Presence: 4 } } },
  };
  const disclosure = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: 1 });
  const s1 = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const shown = await s1.execute(command("recordPurchaseDisclosureShown", { abilityId: "formationCommander", disclosure }, { campaignId: seed.campaignId, commandId: "show-fc" }));
  assert.equal(shown.allowed, true);
  const committed = await s1.execute(command("commitAbilityPurchase", { abilityId: "formationCommander" }, { campaignId: seed.campaignId, commandId: "buy-fc" }));
  assert.equal(committed.allowed, true);
  assert.equal(committed.remainingAP, 0);

  const s2 = service(new JsonFileCampaignStore(root));
  const replay = await s2.execute(command("commitAbilityPurchase", { abilityId: "formationCommander" }, { campaignId: seed.campaignId, commandId: "buy-fc" }));
  assert.equal(replay.duplicate, true);
  const newPurchaseIntent = await s2.execute(command("commitAbilityPurchase", { abilityId: "formationCommander" }, { campaignId: seed.campaignId, commandId: "buy-fc-again" }));
  assert.equal(newPurchaseIntent.allowed, false);
  const loaded = await s2.load(seed.campaignId);
  assert.equal(loaded.state.activeCharacter.ap, 0);
  assert.deepEqual(loaded.state.activeCharacter.ownedAbilities, ["coordinatedAssault", "formationCommander"]);
});

test("reused commandId with changed payload is rejected and cannot mutate state", async () => {
  const seed = encounterCampaign();
  const s1 = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const firstPayload = { request: { mode: "solo", encounterId: "encounter-17", round: 1, feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } } };
  await s1.execute(command("activateCoordinatedAssault", firstPayload, { campaignId: seed.campaignId, commandId: "stable-key" }));
  const changedPayload = { request: { mode: "solo", encounterId: "encounter-17", round: 1, feature: { exists: true, reachable: true, kind: "barrier", nonDamaging: true, ordinarilyMainAction: true } } };
  const conflict = await s1.execute(command("activateCoordinatedAssault", changedPayload, { campaignId: seed.campaignId, commandId: "stable-key" }));
  assert.equal(conflict.allowed, false);
  assert.equal(conflict.code, "command-id-conflict");
  const loaded = await s1.load(seed.campaignId);
  assert.equal(loaded.state.abilityState.useLedger.encounter["encounter-17"].coordinatedAssault.mode, "solo");
});

test("stale expectedRevision is rejected before command execution", async () => {
  const seed = encounterCampaign();
  const s1 = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const first = await s1.execute(command("markTravelLegStarted", {}, { campaignId: "travel-revision", commandId: "depart", expectedRevision: 0 }));
  // This seeded campaign has no travel leg, so the first request is blocked and does not advance revision.
  assert.equal(first.allowed, false);
  assert.equal(first.revision, 0);
  const fresh = await s1.execute(command("markTravelLegStarted", {}, { campaignId: "travel-revision", commandId: "depart-2", expectedRevision: 9 }));
  assert.equal(fresh.allowed, false);
  assert.equal(fresh.code, "stale-campaign-revision");
});

test("two service instances racing the same command commit only once", async () => {
  const seed = encounterCampaign();
  const a = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const b = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const cmd = command("activateCoordinatedAssault", { request: { mode: "solo", encounterId: "encounter-17", round: 1,
    feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } } }, { campaignId: seed.campaignId, commandId: "racing-ca" });
  const [one, two] = await Promise.all([a.execute(cmd), b.execute(cmd)]);
  assert.equal([one, two].filter(x => x.allowed && !x.duplicate).length, 1);
  assert.equal([one, two].filter(x => x.allowed && x.duplicate).length, 1);
  const loaded = await a.load(seed.campaignId);
  assert.equal(loaded.revision, 1);
});

test("blocked command receipt survives reload but rejected draft mutations are discarded", async () => {
  const seed = encounterCampaign();
  const s1 = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const blocked = await s1.execute(command("activateCoordinatedAssault", { request: { mode: "solo", encounterId: "encounter-17", round: 1, feature: null } }, { campaignId: seed.campaignId, commandId: "invalid-ca" }));
  assert.equal(blocked.allowed, false);
  const loaded = await s1.load(seed.campaignId);
  assert.equal(loaded.revision, 0);
  assert.deepEqual(loaded.state.abilityState.useLedger, seed.abilityState.useLedger);
  const replay = await service(new JsonFileCampaignStore(root)).execute(command("activateCoordinatedAssault", { request: { mode: "solo", encounterId: "encounter-17", round: 1, feature: null } }, { campaignId: seed.campaignId, commandId: "invalid-ca" }));
  assert.equal(replay.duplicate, true);
  assert.equal(replay.code, blocked.code);
});

test("durable outbox replays the same commandId after a crash between commit and acknowledgement", async () => {
  const seed = encounterCampaign();
  const originalStore = new JsonFileCampaignStore(root);
  const originalPage = new CampaignAbilityService(originalStore, { initialStateFactory: () => seed });
  const cmd = command("activateCoordinatedAssault", { request: { mode: "solo", encounterId: "encounter-17", round: 1,
    feature: { exists: true, reachable: true, kind: "lever", nonDamaging: true, ordinarilyMainAction: true } } }, { campaignId: seed.campaignId, commandId: "outbox-crash-window" });
  await originalStore.enqueuePendingCommand(cmd);
  const committedBeforeCrash = await originalPage.execute(cmd);
  assert.equal(committedBeforeCrash.allowed, true);
  // Simulated crash: do not acknowledge/remove the outbox item.

  const restoredPage = new CampaignAbilityService(new JsonFileCampaignStore(root), { initialStateFactory: () => seed });
  const recovered = await restoredPage.replayPending(seed.campaignId);
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].duplicate, true);
  assert.equal((await restoredPage.replayPending(seed.campaignId)).length, 0);
  const loaded = await restoredPage.load(seed.campaignId);
  assert.equal(loaded.revision, 1);
  assert.equal(loaded.state.abilityState.useLedger.encounter["encounter-17"].coordinatedAssault.mode, "solo");
});

test("outbox rejects reuse of one commandId with a changed payload", async () => {
  const store = new JsonFileCampaignStore(root);
  const one = command("markTravelLegStarted", {}, { campaignId: "outbox-campaign", commandId: "same-outbox-key" });
  const two = command("markTravelLegStarted", { changed: true }, { campaignId: "outbox-campaign", commandId: "same-outbox-key" });
  await store.enqueuePendingCommand(one);
  await assert.rejects(() => store.enqueuePendingCommand(two), /pending-command-id-conflict/);
});
