import { createCampaignState, ARCHETYPES } from "/packages/core/src/campaign-state.mjs";
import { createCampaignSpecification, validateCampaignSpecification, approveCampaignSpecification, campaignSpecificationOverview } from "/packages/core/src/campaign-specification.mjs";
import { generateProceduralWorld } from "/packages/core/src/procedural-world.mjs";
import { CORE_SPELL_LIBRARY, MAGIC_TRADITIONS, MAGIC_SETTING_PROFILES, MAGIC_NONE_SETTING_PROFILE, spellLearningCostAP, magicTraditionPurchaseCost, SPELLCASTING_RANK_BY_GRADE } from "/packages/core/src/magic.mjs";
import { RpgCommandService } from "/packages/core/src/command-service.mjs";
import { IndexedDbCampaignStore } from "/packages/persistence/src/indexeddb-campaign-store.mjs";
import {
  buildFormationCommanderDisclosure, buildBattlefieldMaestroDisclosure,
  buildRitualAuthorityDisclosure, buildArcaneArchitectDisclosure,
} from "/packages/abilities/src/ability-engine.mjs";
import { ABILITY_CATALOGUE, previewGeneralAbilityPurchase } from "/packages/core/src/progression.mjs";
import { ATTRIBUTE_FEATURE_CATALOGUE, SKILL_TECHNIQUE_CATALOGUE, SPECIALIZATION_CATALOGUE, characterCapabilitySummary } from "/packages/core/src/character-capabilities.mjs";
import { CRAFTING_RECIPES, craftingView } from "/packages/core/src/crafting-engine.mjs";
import { socialView } from "/packages/core/src/social-engine.mjs";
import { createLocalDirectorContext, generateLocalDirectorResponse } from "/packages/ai-director/src/local-director.mjs";

const root = document.getElementById("app");
const store = new IndexedDbCampaignStore({ databaseName: "ai-dungeon-master-rpg", version: 2 });
const service = new RpgCommandService(store, { initialStateFactory: id => { throw new Error(`No seed state is available for new campaign ${id}.`); } });
let selectedCampaignId = null;
let selectedState = null;
let selectedRevision = 0;
let busy = false;
let errorMessage = "";
const directorStatus = { ready:true, engine:"Wandering Oath Local Director v1" };
let directorBusy = false;
let directorError = "";
const ATTRIBUTES = ["Might", "Agility", "Endurance", "Intellect", "Awareness", "Presence", "Resolve"];
const SKILL_ATTRIBUTE = {
  "Melee Weapons": "Might", Defense: "Agility", Survival: "Endurance", Tracking: "Awareness", Investigation: "Intellect",
  Spellcasting: "Intellect", "Arcane Lore": "Intellect", Persuasion: "Presence", Insight: "Awareness", Deception: "Presence",
  Athletics: "Might", History: "Intellect", Medicine: "Intellect", "Ranged Weapons": "Agility", Stealth: "Agility",
  Navigation: "Awareness", "Animal Handling": "Awareness", Crafting: "Intellect", "Sleight of Hand": "Agility",
};
const DIFFICULTIES = ["easy", "moderate", "difficult", "veryDifficult", "extreme", "legendary"];
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const label = value => String(value).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
const selected = (a, b) => a === b ? "selected" : "";
const btn = (id, text, cls = "", disabled = false) => `<button id="${id}" class="button ${cls}" ${busy || disabled ? "disabled" : ""}>${text}</button>`;

function latestDirectorAction(state) {
  const entries = state?.journal ?? [];
  const action = [...entries].reverse().find(entry =>
    entry.kind === "player" && entry.sceneId === state.scene?.id && entry.details?.actionType === "declared-action"
  );
  if (!action) return { action:null, roll:null, narration:null, suggestedCheck:null };
  const roll = entries.find(entry => entry.kind === "roll" && (entry.details?.actionId === action.id || entry.details?.action === action.text)) ?? null;
  const narration = [...entries].reverse().find(entry =>
    entry.kind === "director" && entry.details?.mode === "local-engine" &&
    entry.details?.basedOnActionId === action.id && entry.details?.sceneId === state.scene?.id
  ) ?? null;
  return { action, roll, narration, suggestedCheck:narration?.details?.suggestedCheck ?? null };
}

async function askDirectorForLatestAction() {
  if (!selectedCampaignId || !selectedState || directorBusy || !directorStatus.ready) return;
  const current = latestDirectorAction(selectedState);
  if (!current.action || !selectedState.chapter.active || selectedState.scene?.status !== "active") return;
  directorBusy = true;
  directorError = "";
  renderGame();
  try {
    const context = createLocalDirectorContext(selectedState);
    const checkResolution = current.roll?.details ?? null;
    const output = generateLocalDirectorResponse({
      context,
      playerIntent: current.action.text,
      checkResolution,
      declaredStakes: current.action.details?.stakes ?? null,
    });
    const latest = await service.load(selectedCampaignId);
    if (!latest || latest.state.scene?.id !== context.scene.id ||
        latest.state.eventSequence !== context.eventSequence ||
        latestDirectorAction(latest.state).action?.id !== current.action.id) {
      throw new Error("The campaign changed while the Director was evaluating the action. Request a fresh response.");
    }
    const saved = await service.dispatch(selectedCampaignId, "recordDirectorNarration", {
      sceneId: context.scene.id,
      actionId: current.action.id,
      basedOnEventSequence: context.eventSequence,
      narration: output.narration,
      sceneFocus: output.sceneFocus,
      choices: output.choices,
      suggestedCheck: output.suggestedCheck,
      capabilityHints: output.capabilityHints,
    }, latest.revision);
    if (!saved.allowed) throw new Error(saved.message ?? saved.code ?? "Local Director narration was not accepted.");
    const refreshed = await service.load(selectedCampaignId);
    if (refreshed) { selectedState = refreshed.state; selectedRevision = refreshed.revision; }
  } catch (error) {
    directorError = error?.message ?? "Local Director evaluation failed.";
    const refreshed = await service.load(selectedCampaignId).catch(() => null);
    if (refreshed) { selectedState = refreshed.state; selectedRevision = refreshed.revision; }
  } finally {
    directorBusy = false;
    if (selectedState) renderGame();
  }
}

function applyDirectorSuggestedCheck() {
  if (!selectedState || busy) return;
  const current = latestDirectorAction(selectedState);
  if (!current.action || !current.suggestedCheck || current.action.details?.checkResolved === true) return;
  const suggestion = current.suggestedCheck;
  runCommand("submitPlayerAction", {
    declaredActionId: current.action.id,
    stakes: suggestion.stakes,
    check: {
      attribute:suggestion.attribute,
      skill:suggestion.skill,
      difficulty:suggestion.difficulty,
      partialAllowed:suggestion.partialAllowed,
      ...(suggestion.specializationId ? {specializationId:suggestion.specializationId} : {}),
    },
  });
}

function renderCapabilityHints(state,response) {
  const profile = characterCapabilitySummary(state.activeCharacter).capabilities;
  const hints = (response?.details?.capabilityHints ?? []).map(hint=>({hint,row:profile.find(capability=>capability.id===hint.id)})).filter(item=>item.row);
  if (!hints.length) return "";
  return "<div class=\"director-capability-hints\"><strong>Relevant character capabilities</strong>" + hints.map(({hint,row})=>"<article><b>"+escapeHtml(row.name)+"</b><small>"+escapeHtml(hint.reason)+"</small><p>"+escapeHtml(row.rulesText??row.techniqueText??row.scope??"")+"</p></article>").join("") + "</div>";
}
function renderDirectorPanel(state) {
  const current = latestDirectorAction(state);
  const canRequest = Boolean(current.action && state.chapter.active && state.scene?.status === "active");
  const ready = directorStatus.ready;
  const response = current.narration;
  const suggestion = current.suggestedCheck;
  const suggestionReady = Boolean(suggestion && current.action?.details?.checkResolved !== true);
  return `<section class="side-panel ai-panel">
    <div class="panel-heading"><h3>AI Director</h3><span class="director-ready" id="director-status">${ready ? "Local engine ready" : "Unavailable"}</span></div>
    <p class="small-muted">Your in-game Director is built into Wandering Oath. It reads the current campaign and gives context-aware narration, different approaches, and optional check recommendations. It works offline and needs no provider, account, or API key.</p>
    <button id="ask-ai-director" class="button primary small wide" ${busy || directorBusy || !ready || !canRequest ? "disabled" : ""}>${directorBusy ? "The Director is thinking…" : "Ask the Local AI Director about latest action"}</button>
    <div class="ai-mode">NATIVE AI · OFFLINE · NO EXTERNAL PROVIDER</div>
    ${directorError ? `<p class="director-error" role="status">${escapeHtml(directorError)}</p>` : ""}
    ${response ? `<div class="director-response" data-director-response>
      <div class="director-response-label">DIRECTOR NARRATION</div>
      <p>${escapeHtml(response.text)}</p>
      ${response.details?.sceneFocus ? `<small class="director-focus">${escapeHtml(response.details.sceneFocus)}</small>` : ""}
      ${response.details?.choices?.length ? `<div class="director-choices"><strong>Possible approaches</strong>${response.details.choices.map((choice,index)=>`<button type="button" class="director-choice" data-director-choice="${index}"><b>${escapeHtml(choice.label)}</b><span>${escapeHtml(choice.approach)}</span>${choice.risk?`<small>Risk: ${escapeHtml(choice.risk)}</small>`:""}</button>`).join("")}</div>` : ""}
      ${suggestion ? `<div class="director-check"><strong>Suggested check</strong><span>${escapeHtml(suggestion.attribute)} + ${escapeHtml(suggestion.skill)} · ${escapeHtml(label(suggestion.difficulty))}</span><small>${escapeHtml(suggestion.rationale)}</small><p>Stakes: ${escapeHtml(suggestion.stakes)}</p>${suggestionReady ? `<button type="button" id="apply-director-check" class="button subtle small" ${busy ? "disabled" : ""}>Resolve this action with suggested check</button>` : `<small class="director-applied">This action already has a resolved check.</small>`}</div>` : ""}
    </div>` : current.action ? `<p class="small-muted">Latest action: “${escapeHtml(current.action.text.slice(0,180))}${current.action.text.length>180?"…":""}”</p>` : `<p class="small-muted">Record an action in an active scene to give the Director something to evaluate.</p>`}
    ${renderCapabilityHints(state,response)}
    <details class="director-data-details"><summary>How the local Director works</summary>
      <p>All evaluation happens in this app. The Director considers the current scene objective and pressure, your character's Attributes and Skills, injuries and Strain, recorded inventory and expedition supplies, present NPCs and their recorded motives and limits, faction standing, active clocks, and recent campaign events.</p>
      <p>It classifies the approach, compares relevant skills, suggests an appropriate check when one is needed, and interprets only results already produced by the rules engine. It never rolls dice, invents equipment or spells, changes campaign facts, or sends campaign data to an outside service.</p>
    </details>
  </section>`;
}

async function refreshCampaignList() {
  try { return await service.listCampaigns(); }
  catch (error) { errorMessage = error.message; return []; }
}

async function loadCampaign(campaignId) {
  const loaded = await service.load(campaignId);
  if (!loaded) throw new Error("Campaign not found in local saves.");
  selectedCampaignId = campaignId;
  selectedState = loaded.state;
  selectedRevision = loaded.revision;
  renderGame();
}

async function runCommand(type, payload = {}) {
  if (!selectedCampaignId || busy) return;
  busy = true; errorMessage = ""; renderGame();
  try {
    const response = await service.dispatch(selectedCampaignId, type, payload, selectedRevision);
    const loaded = await service.load(selectedCampaignId);
    if (loaded) { selectedState = loaded.state; selectedRevision = loaded.revision; }
    if (!response.allowed) errorMessage = `${response.code}: ${response.message}`;
    else if (response.duplicate) errorMessage = "This command was already committed; the original result was returned without repeating its effects.";
    renderGame();
    return response;
  } catch (error) {
    errorMessage = `Save/command error: ${error.message}`;
    const loaded = await service.load(selectedCampaignId).catch(() => null);
    if (loaded) { selectedState = loaded.state; selectedRevision = loaded.revision; }
    renderGame();
  } finally {
    busy = false;
    if (selectedState) renderGame();
  }
}

function renderHome() {
  selectedCampaignId = null; selectedState = null;
  root.innerHTML = `
    <div class="landing">
      <header class="landing-header"><div class="brand"><img src="/assets/lantern.svg" alt=""><div><div class="eyebrow">OFFLINE-FIRST FANTASY ROLEPLAY</div><div class="brand-title">AI Dungeon Master RPG</div></div></div><span class="status-pill"><i></i> Local engine ready</span></header>
      <section class="hero"><div class="hero-copy"><div class="eyebrow gold">ONE HERO. A WORLD THAT REMEMBERS.</div><h1>Your story begins<br><em>in the choices you make.</em></h1><p>A solo-first, text-driven fantasy RPG built around a flexible mixed-dice system, persistent campaign time, and consequences that survive closing the app.</p><div class="hero-actions"><button id="new-campaign" class="button primary">Create a campaign <span>↗</span></button><div class="hero-note">No party required · Map optional · Saves stay on this device</div></div></div><div class="hero-art" aria-hidden="true"><div class="sun-ring"></div><div class="tower tower-back"></div><div class="tower tower-front"></div><div class="water-line"></div><div class="art-caption">THE MERIDIAN COAST <span>— CHRONICLE I</span></div></div></section>
      <section class="saved-section"><div class="section-heading"><div><div class="eyebrow">YOUR LOCAL CHRONICLES</div><h2>Saved campaigns</h2></div><span class="subtle-copy">Stored privately in this browser</span></div><div id="campaign-list" class="campaign-grid"><div class="empty-state">Loading local campaigns…</div></div></section>
      <footer class="landing-footer"><span>Mixed Dice · Theater of the Mind · One Player Character</span><span>Build 0.1.0 · AI Director · native local engine</span></footer>
    </div>`;
  document.getElementById("new-campaign").addEventListener("click", renderCreateCampaign);
  refreshCampaignList().then(rows => {
    const list = document.getElementById("campaign-list");
    if (!list) return;
    list.innerHTML = rows.length ? rows.map(row => `
      <button class="campaign-card" data-campaign="${escapeHtml(row.campaignId)}">
        <span class="card-topline"><span class="card-sigil">✦</span><span class="card-updated">${escapeHtml(row.status)}</span></span>
        <strong>${escapeHtml(row.name)}</strong><span class="campaign-person">${escapeHtml(row.characterName)} · ${escapeHtml(ARCHETYPES[row.archetype]?.label ?? row.archetype)}</span>
        <span class="campaign-date">Last saved ${escapeHtml(row.updatedAt ? new Date(row.updatedAt).toLocaleString() : "unknown")}</span>
      </button>`).join("") : `<div class="empty-state"><div class="empty-symbol">✧</div><strong>No campaigns yet</strong><span>Create your first chronicle. Your hero will be the only player character; other people in the world remain NPCs.</span></div>`;
    list.querySelectorAll("[data-campaign]").forEach(el => el.addEventListener("click", () => loadCampaign(el.dataset.campaign).catch(e => { errorMessage=e.message; renderHome(); })));
  });
}

function renderCreateCampaign() {
  let reviewedSpecification = null;
  let reviewedSeed = null;
  let reviewedFoundation = null;
  root.innerHTML = `
    <div class="form-page"><header class="simple-header"><button class="text-button" id="back-home">← Back to campaigns</button><div class="eyebrow">NEW CHRONICLE</div></header>
      <section class="creation-panel"><div class="eyebrow gold">A SOLO ADVENTURE</div><h1>Shape the world first.</h1><p>Describe an original world in your own words. Wandering Oath will show how it interpreted your concept before anything is saved. Hybrid and unusual settings are welcome.</p>
        <form id="create-form" class="creation-form">
          <label>Campaign name<input name="campaignName" maxlength="80" placeholder="The Meridian Engine" value="The Meridian Engine"></label>
          <label>Character name<input name="characterName" required maxlength="60" placeholder="Your character's name" autofocus></label>
          <label>Starting archetype<select name="archetype">${Object.entries(ARCHETYPES).map(([id, item]) => `<option value="${id}" ${selected(id,"scout")}>${escapeHtml(item.label)} — ${escapeHtml(item.description)}</option>`).join("")}</select></label>
          <label>World concept / premise<textarea name="setting" maxlength="800" rows="4" placeholder="Describe the world, its premise, unusual combinations, and anything that must be true.">High fantasy adventure</textarea></label>
          <div class="creation-note"><strong>Solo campaign rule</strong><span>Your campaign begins with exactly one PC. NPCs have their own motives and limits and do not automatically join or obey you.</span></div>
          <details class="tool-details"><summary>Advanced campaign settings</summary>
            <label>Tone<select name="tone"><option value="" selected>Infer from my concept</option><option value="adventurous">Adventurous</option><option value="somber">Somber</option><option value="hopeful">Hopeful</option><option value="gritty">Gritty</option><option value="whimsical">Whimsical</option><option value="tense">Tense</option></select></label>
            <label>Danger / difficulty<select name="difficulty"><option value="easy">Easy</option><option value="moderate" selected>Moderate</option><option value="difficult">Difficult</option><option value="extreme">Extreme</option></select></label>
            <label>Campaign scale<select name="scale"><option value="local">Local</option><option value="regional" selected>Regional</option><option value="continental">Continental</option><option value="planetary">Planetary</option></select></label>
            <label>Technology level<select name="technologyLevel"><option value="" selected>Infer from my concept</option><option value="none">None</option><option value="low">Low</option><option value="industrial">Industrial</option><option value="modern">Modern</option><option value="advanced">Advanced</option></select></label>
            <label>Magic level<select name="magicLevel"><option value="" selected>Infer from my concept</option><option value="none">None</option><option value="rare">Rare</option><option value="common">Common</option><option value="ubiquitous">Ubiquitous</option></select></label>
            <label>Requested themes (comma-separated)<input name="themes" maxlength="500" placeholder="ancient oaths, frontier survival, political intrigue"></label>
            <label>Content boundaries (comma-separated)<input name="contentBoundaries" maxlength="500" placeholder="no graphic violence, no body horror"></label>
            <label>Starting region preference (optional)<input name="startingRegion" maxlength="120" placeholder="coastal forest, orbital border station"></label>
          </details>
          <button class="button primary wide" type="submit">Review Campaign Specification <span>↗</span></button>
        </form>
        <section id="campaign-spec-review" class="creation-note" hidden aria-live="polite"></section>
      </section>
    </div>`;
  document.getElementById("back-home").addEventListener("click", renderHome);
  const form = document.getElementById("create-form");
  const review = document.getElementById("campaign-spec-review");
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(form);
    const specification = createCampaignSpecification({
      rawConcept: data.get("setting"),
      tone: data.get("tone"),
      difficulty: data.get("difficulty"),
      scale: data.get("scale"),
      technologyLevel: data.get("technologyLevel"),
      magicLevel: data.get("magicLevel"),
      themes: data.get("themes"),
      contentBoundaries: data.get("contentBoundaries"),
      startingRegion: data.get("startingRegion"),
    });
    const validation = validateCampaignSpecification(specification);
    const seedWords = new Uint32Array(1);
    crypto.getRandomValues(seedWords);
    const seed = seedWords[0] || 0x6d2b79f5;
    let foundation = null;
    if (validation.valid) {
      try {
        foundation = generateProceduralWorld({
          seed,
          campaignName: data.get("campaignName"),
          characterName: data.get("characterName"),
          archetype: data.get("archetype"),
          specification,
        });
      } catch (error) {
        validation.valid = false;
        validation.errors.push("The generated foundation failed validation: " + error.message);
      }
    }
    reviewedSpecification = validation.valid ? specification : null;
    reviewedSeed = validation.valid ? seed : null;
    reviewedFoundation = validation.valid ? foundation : null;
    const overview = campaignSpecificationOverview(specification);
    const errors = validation.errors.map(message => '<li>' + escapeHtml(message) + '</li>').join("");
    const warnings = overview.warnings.map(message => '<li>' + escapeHtml(message) + '</li>').join("");
    const genres = overview.genre.split(" + ").map(escapeHtml).join(" + ");
    const preview = foundation ? `
      <div class="creation-note"><strong>Generated foundation preview</strong>
        <span><b>${escapeHtml(foundation.identity.name)}</b> · ${escapeHtml(foundation.identity.regionName)}</span>
        <span>Opening: ${escapeHtml(foundation.openingScene.title)}</span>
        <span>Six linked locations · three hidden factions · five hidden NPC dossiers · three side-quest leads · three rumor leads.</span>
      </div>` : "";
    review.hidden = false;
    review.innerHTML = `
      <h2>Review your Campaign Specification</h2>
      <p><strong>Your original concept:</strong> ${escapeHtml(overview.concept)}</p>
      <p><strong>Interpretation:</strong> ${escapeHtml(overview.interpretation)}</p>
      <div class="crafting-workspace">
        <strong>${genres}</strong>
        <small>Tone: ${escapeHtml(overview.tone)} · Difficulty: ${escapeHtml(overview.difficulty)} · Scale: ${escapeHtml(overview.scale)}</small>
        <small>Technology: ${escapeHtml(overview.technologyLevel)} · Magic: ${escapeHtml(overview.magicLevel)}</small>
        <small>Themes: ${escapeHtml(overview.themes.join(", ") || "Interpreted from the premise")}</small>
        <small>Boundaries: ${escapeHtml(overview.contentBoundaries.join(", ") || "No additional boundaries")}</small>
        <small>Starting region: ${escapeHtml(overview.startingRegion)}</small>
      </div>
      ${warnings ? '<p><strong>Interpretation notes</strong></p><ul>' + warnings + '</ul>' : ""}
      ${errors ? '<p><strong>Resolve these conflicts before creating the campaign</strong></p><ul>' + errors + '</ul>' : ""}
      ${preview}
      <p class="microcopy">This is a non-spoiler overview. Hidden faction/NPC dossiers, private knowledge, undiscovered rumors and quest details are not shown. Nothing has been saved yet.</p>
      <div class="form-pair">
        <button type="button" class="button subtle small" id="edit-campaign-specification">Edit specification</button>
        <button type="button" class="button primary small" id="confirm-campaign-generation" ${validation.valid ? "" : "disabled"}>Confirm and create campaign</button>
      </div>`;
    form.querySelectorAll("input,select,textarea,button[type=submit]").forEach(control => { control.disabled = true; });
    document.getElementById("edit-campaign-specification").addEventListener("click", () => {
      form.querySelectorAll("input,select,textarea,button[type=submit]").forEach(control => { control.disabled = false; });
      review.hidden = true;
      form.querySelector('[name=setting]').focus();
    });
    document.getElementById("confirm-campaign-generation")?.addEventListener("click", async () => {
      if (!reviewedSpecification || !reviewedFoundation || reviewedSeed == null || busy) return;
      const campaignId = `campaign-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
      const approvedSpecification = approveCampaignSpecification(reviewedSpecification);
      const campaignState = createCampaignState({
        campaignId,
        campaignName: data.get("campaignName"),
        characterName: data.get("characterName"),
        archetype: data.get("archetype"),
        setting: approvedSpecification.rawConcept,
        campaignSpecification: approvedSpecification,
        seed: reviewedSeed,
      });
      busy = true;
      try {
        await service.createCampaign(campaignState);
        await loadCampaign(campaignId);
      } catch (error) {
        errorMessage = error.message;
        renderCreateCampaign();
      } finally {
        busy = false;
        if (selectedState) renderGame();
      }
    });
  });
}

function optionList(items, current) { return items.map(item => `<option value="${escapeHtml(item)}" ${selected(item,current)}>${escapeHtml(item)}</option>`).join(""); }
function renderJournal(entries) {
  if (!entries.length) return `<div class="journal-empty">Your chronicle is quiet. Declare an action when you're ready.</div>`;
  return [...entries].slice(-45).reverse().map(item => `
    <article class="journal-entry ${escapeHtml(item.kind)}"><div class="entry-meta"><span>${escapeHtml(item.kind === "player" ? "YOU" : item.kind === "roll" ? "RULES ENGINE" : item.kind === "director" ? "DIRECTOR" : item.kind.toUpperCase())}</span><time>${escapeHtml(new Date(item.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}))}</time></div><p>${escapeHtml(item.text)}</p>${item.details?.rolls ? `<div class="dice-row">${item.details.rolls.map(d => `<span class="die ${d.surgePoints ? "surge" : d.successes ? "success" : "failure"}">d${d.sides}<b>${d.face}</b></span>`).join("")}<span class="roll-total">${item.details.successes}/${item.details.targetSuccesses} successes${item.details.surgePoints ? ` · ${item.details.surgePoints} SP` : ""}</span></div>` : ""}</article>`).join("");
}


function renderCombatPanel(state) {
  const pc=state.activeCharacter;
  const combatCapabilities=characterCapabilitySummary(pc);
  const combatSpecializations=combatCapabilities.specializations.filter(row=>row.skill==="Melee Weapons");
  const combat=state.encounter?.active?state.encounter:null;
  const pcCombat=pc.combatProfile??{};
  const declaredAmmo=(state.resourceState?.inventories?.[pc.id]?.items??[]).filter(x=>x.category==="ammunition");
  const availableAmmo=declaredAmmo.filter(x=>x.quantity>0);
  const combatants=combat?.participants??[];
  const activeActor=combatants.find(item=>item.id===combat?.activeActorId)??null;
  const npcCombatants=combatants.filter(item=>item.kind==="npc");
  const targets=npcCombatants.filter(item=>!item.incapacitated);
  const injuryTargets=[
    {id:pc.id,name:pc.name,injuries:pc.injuries??[]},
    ...state.npcRoster.map(npc=>({id:npc.id,name:npc.name,injuries:npc.injuries??[]})),
  ];
  const activeInjuries=injuryTargets.flatMap(target=>target.injuries.filter(injury=>injury.status==="active").map(injury=>({...injury,targetId:target.id,targetName:target.name})));
  const targetOptions=injuryTargets.filter(target=>target.injuries.some(injury=>injury.status==="active"));
  const injuryOptions=activeInjuries.map(injury=>`<option value="${escapeHtml(injury.id)}" data-target="${escapeHtml(injury.targetId)}">${escapeHtml(injury.targetName)} — ${escapeHtml(injury.severity)} (${escapeHtml(injury.bodyArea)})</option>`).join("");
  const actorActionSummary=actor=>{
    if(!actor)return "No active turn";
    const a=actor.actions??{};
    return `Main ${a.mainActionAvailable?"ready":"spent"} · Move ${a.moveAvailable?"ready":"spent"} · Quick ${a.quickInteractionAvailable?"ready":"spent"} · Reaction ${a.reactionAvailable?"ready":"spent"}`;
  };
  const injuryList=activeInjuries.length?activeInjuries.map(injury=>`<div class="injury-row"><div><strong>${escapeHtml(injury.targetName)} · ${escapeHtml(injury.severity)}</strong><span>${escapeHtml(injury.bodyArea)} · ${injury.treatment.recoveryPoints}/${injury.treatment.requiredRecoveryPoints} Recovery Points · ${escapeHtml(injury.treatment.status)}</span>${injury.deterioration?`<small class="danger-text">Deterioration ${injury.deterioration.steps}/${injury.deterioration.maximumSteps}${injury.deterioration.terminalState?` · ${escapeHtml(injury.deterioration.terminalState)}`:""}</small>`:""}</div><span class="injury-tag">${escapeHtml(injury.status)}</span></div>`).join(""):`<div class="small-muted">No active injuries are recorded.</div>`;
  const initiativeSetup=!combat?`<label class="initiative-choice">Your initiative approach<select id="pc-initiative-approach"><option value="aware">Aware · Awareness Core Die</option><option value="prepared">Prepared · Agility Core Die</option></select></label>`:"";
  const actorControls=!combat?`<p class="small-muted">Start structured combat when turn order and action slots matter. NPCs marked combat-capable receive independent initiative and turns; other NPCs remain world actors without automatic combat turns.</p>`:!activeActor?`<p class="small-muted">No active combatant is selected.</p>`:activeActor.kind==="pc"?`
    <div class="combat-current"><div><span class="eyebrow">YOUR TURN · ROUND ${combat.round}</span><strong>${escapeHtml(activeActor.name)}</strong><small>${escapeHtml(actorActionSummary(activeActor))}</small></div><span class="turn-pill">Player Character</span></div>
    <form id="pc-attack-form" class="combat-form">
      <div class="subheading">Attack · Main Action</div>
      <label>Target<select name="targetId" required>${targets.map(target=>`<option value="${escapeHtml(target.id)}">${escapeHtml(target.name)} · ${escapeHtml(target.rangeFromPc)}</option>`).join("")}</select></label>
      <div class="form-pair"><label>Weapon<select name="weaponProfile"><option value="light">Light · Impact 1</option><option value="standard" selected>Standard · Impact 2</option><option value="heavy">Heavy · Impact 3</option><option value="bow">Bow · Impact 2 · Ranged</option></select></label><label>Defense<select name="defenseMode"><option value="passive">Passive Guard</option><option value="active">Active Defense (Reaction)</option></select></label></div>
       ${declaredAmmo.length?`<label>Ammunition<select name="ammunitionItemId">${availableAmmo.length?availableAmmo.map(item=>`<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} · ${item.quantity} remaining</option>`).join(""):`<option value="">No ammunition available</option>`}</select></label>`:""}
      <div class="form-pair"><label>Attribute<select name="attribute">${optionList(Object.keys(pc.attributes),"Might")}</select></label><label>Skill<select name="skill">${optionList(Object.keys(pc.skills),"Melee Weapons")}</select></label></div>
      ${combatSpecializations.length?`<div class="form-pair"><label>Melee Specialization<select name="specializationId"><option value="">None</option>${combatSpecializations.map(row=>`<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)}</option>`).join("")}</select></label><label>Weapon approach<input name="scopeEvidence" maxlength="300" placeholder="e.g. a controlled sword thrust"></label></div>`:""}
      <div class="form-pair"><label>Body area<select name="bodyArea"><option>torso</option><option>head</option><option>arm</option><option>leg</option><option>hand</option></select></label><label>Defense Attribute<select name="defenseAttribute"><option>Agility</option><option>Might</option></select></label></div>
      <label>What is at risk?<input name="stakes" required maxlength="600" placeholder="A miss may leave me exposed to a counterattack."></label>
      <label>Injury tags (comma-separated)<input name="injuryTags" maxlength="160" placeholder="bleeding, impaired grip"></label><label>Affected Skills (comma-separated)<input name="affectedSkills" maxlength="240" placeholder="Melee Weapons, Athletics"></label><label>Possible deterioration cause (only matters for Life-Threatening harm)<input name="deteriorationMechanism" maxlength="160" placeholder="e.g. uncontrolled bleeding"></label>
      <label class="inline-check"><input type="checkbox" name="lethalStakesAcknowledged"> Explicitly acknowledge possible death</label>
      <button class="button primary small" ${targets.length?"":"disabled"}>Resolve attack and save</button>
    </form>
  `:`
    <div class="combat-current"><div><span class="eyebrow">NPC TURN · ROUND ${combat.round}</span><strong>${escapeHtml(activeActor.name)}</strong><small>${escapeHtml(actorActionSummary(activeActor))}</small></div><span class="turn-pill">Independent NPC</span></div>
    <form id="npc-turn-form" class="combat-form">
      <div class="subheading">Resolve NPC behavior</div>
      <label>Defense used by the PC<select name="defenseMode"><option value="passive">Passive Guard</option><option value="active">Active Defense (Reaction)</option></select></label>
      <label>What is at risk for the PC?<input name="stakes" required maxlength="600" placeholder="A hit may cause serious injury."></label>
      <div class="form-pair"><label>Body area<select name="bodyArea"><option>torso</option><option>head</option><option>arm</option><option>leg</option></select></label><label>Affected skill<input name="affectedSkill" maxlength="40" value="Athletics"></label></div>
      <label>Deterioration cause (optional)<input name="deteriorationMechanism" maxlength="160" placeholder="e.g. internal bleeding"></label>
      <label class="inline-check"><input type="checkbox" name="lethalStakesAcknowledged"> Acknowledge possible death</label>
      <button class="button primary small">Resolve NPC turn</button>
    </form>
  `;
  const movementControls=combat&&activeActor?`
    <div class="form-pair compact-forms">
      <form id="combat-move-form" class="combat-form"><div class="subheading">Move</div><label>${activeActor.kind==="pc"?"Reference NPC":"Reference PC"}<select name="targetId">${(activeActor.kind==="pc"?npcCombatants:[{id:pc.id,name:pc.name}]).map(row=>`<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)}</option>`).join("")}</select></label><label>Direction<select name="direction"><option value="closer">One range band closer</option><option value="farther">One range band farther</option></select></label><button class="button subtle small">Use Move</button></form>
      <form id="combat-quick-form" class="combat-form"><div class="subheading">Quick Interaction</div><label>Describe simple interaction<input name="description" required maxlength="240" placeholder="Draw a weapon, open a latch…"></label><button class="button subtle small">Use Quick Interaction</button></form>
    </div>
    <div class="combat-footer">${btn("advance-combat-turn","End active turn","subtle")}</div>
  `:"";
  const gear=`<details class="combat-details"><summary>Defensive equipment and Guard</summary><form id="combat-profile-form" class="combat-form"><label>Actual armor / shield loadout<input name="gearDescription" required maxlength="160" value="${escapeHtml(pcCombat.gearDescription??"Unarmored")}"></label><div class="form-pair"><label>Passive Guard<select name="passiveGuard">${[0,1,2,3,4].map(n=>`<option value="${n}" ${selected(n,pcCombat.passiveGuard??1)}>${n}</option>`).join("")}</select></label><label>Shield Guard bonus<select name="shieldGuardBonus"><option value="0" ${selected(pcCombat.shieldGuardBonus??0,0)}>0</option><option value="1" ${selected(pcCombat.shieldGuardBonus??0,1)}>+1</option></select></label></div><label>Armor Protection<select name="armorProtection">${[0,1,2].map(n=>`<option value="${n}" ${selected(n,pcCombat.armorProtection??0)}>${n}</option>`).join("")}</select></label><button class="button subtle small">Save defense profile</button></form></details>`;
  const care=activeInjuries.length?`<details class="combat-details" ${activeInjuries.some(i=>i.severity==="Life-Threatening")?"open":""}><summary>Treatment and recovery</summary>
    <form id="injury-care-form" class="combat-form"><label>Injury<select name="injuryId">${injuryOptions}</select></label><label>Medical Attribute<select name="attribute"><option>Intellect</option><option>Awareness</option></select></label><label class="inline-check"><input type="checkbox" name="toolsAvailable" checked> Suitable tools / supplies are available</label><label>What is at risk?<input name="stakes" required maxlength="600" value="The injury may worsen without appropriate treatment."></label><label>Current interval identifier (optional but required to advance danger on a failed attempt)<input name="currentIntervalId" maxlength="160" placeholder="e.g. watch-2"></label><label class="inline-check"><input type="checkbox" name="dangerPresent"> A credible deterioration danger remains</label><button class="button primary small">Attempt stabilization</button></form>
    <form id="injury-interval-form" class="combat-form"><div class="subheading">Life-Threatening interval</div><label>Injury<select name="injuryId">${activeInjuries.filter(i=>i.severity==="Life-Threatening"&&i.deterioration).map(i=>`<option value="${escapeHtml(i.id)}" data-target="${escapeHtml(i.targetId)}">${escapeHtml(i.targetName)} · ${escapeHtml(i.severity)}</option>`).join("")}</select></label><label>Unique interval ID<input name="intervalId" required maxlength="160" placeholder="e.g. watch-3"></label><label class="inline-check"><input type="checkbox" name="credibleDanger" required> The stated cause remains a credible danger</label><label class="inline-check"><input type="checkbox" name="definitiveControl"> The cause is now definitively controlled</label><button class="button subtle small">Resolve interval</button></form>
    <form id="injury-recovery-form" class="combat-form"><label>Injury<select name="injuryId">${injuryOptions}</select></label><label>Recovery action<select name="recoveryType"><option value="rest">Safe rest + basic care</option><option value="medicine">Additional daily Medicine check</option><option value="minor">Ordinary Minor care</option></select></label><label class="inline-check"><input type="checkbox" name="safeRest" checked> Safe rest (when selected)</label><label class="inline-check"><input type="checkbox" name="basicCare" checked> Basic care (when selected)</label><label class="inline-check"><input type="checkbox" name="toolsAvailable" checked> Medical tools / facility available</label><button class="button subtle small">Apply selected recovery</button></form>
  </details>`:`<details class="combat-details"><summary>Treatment and recovery</summary><p class="small-muted">There are no active injuries to treat.</p></details>`;
  return `<section class="side-panel combat-panel"><div class="panel-heading"><h3>Combat and injuries</h3><span>${combat?`Round ${combat.round} · ${combatants.length} combatants`:"Not active"}</span></div>
    ${combat?`<div class="initiative-list">${combat.turnOrder.map((id,index)=>{const actor=combatants.find(item=>item.id===id);return actor?`<div class="initiative-entry ${actor.id===combat.activeActorId?"active":""}"><span>${index+1}. ${escapeHtml(actor.name)}${actor.kind==="pc"?" · PC":" · NPC"}</span><strong>${actor.initiative?.successes??0} init</strong></div>`:""}).join("")}</div>`:""}
    ${initiativeSetup}${actorControls}${movementControls}${gear}<details class="combat-details"><summary>Injury records · ${activeInjuries.length} active</summary><div class="injury-list">${injuryList}</div></details>${care}
    ${combat?`<div class="small-muted">Range bands: Engaged → Close → Near → Far → Distant. Melee requires Engaged; bows use Close–Far. A Surge grants its defined successes and SP only; it is not an automatic critical hit.</div>`:""}
  </section>`;
}


function renderMagicPanel(state) {
  const pc=state.activeCharacter, library=state.magicState?.spellLibrary??CORE_SPELL_LIBRARY;
  const profile=state.magicState?.settingProfile??MAGIC_SETTING_PROFILES[0];
  const magicProhibited=state.campaignSpecification?.settings?.magicLevel==="none";
  const traditions=pc.magicTraditions??[];
  const traditionCost=magicTraditionPurchaseCost(traditions.length);
  const traditionOptions=magicProhibited?"":MAGIC_TRADITIONS.filter(row=>!traditions.includes(row.id)).map(row=>'<option value="'+row.id+'">'+escapeHtml(row.name)+' · '+traditionCost+' AP</option>').join("");
  const profileOptions=(magicProhibited?'<option value="none" selected>'+escapeHtml(MAGIC_NONE_SETTING_PROFILE.name)+'</option>':MAGIC_SETTING_PROFILES.map(row=>'<option value="'+row.id+'" '+(row.id===profile.id?"selected":"")+'>'+escapeHtml(row.name)+'</option>').join(""));
  const sourceTypeOptions=["mentor","manuscript","institution","artifact","revelation","lineage","self-study","other"].map(row=>'<option value="'+row+'">'+row+'</option>').join("");
  const sourceQualityOptions=["common","rare","unique"].map(row=>'<option value="'+row+'" '+(row==="rare"?"selected":"")+'>'+row+'</option>').join("");
  const riskRecord=(state.magicState?.riskLedger??[]).filter(row=>row.status==="open").slice(-1)[0]??null;
  const availableMagicBenefits=(state.magicState?.actionBenefits??[]).filter(row=>row.status==="available"&&row.recipientId===pc.id&&row.sceneId===state.scene?.id);
  const authorizationInputs='<label class="inline-check"><input type="checkbox" name="authorizationConfirmed"> Recognized authority authorizes this working</label><label class="inline-check"><input type="checkbox" name="exceptionConfirmed"> Exceptional opportunity permits forbidden magic</label><label>Authority / exception record<input name="authorityRecord" maxlength="300" placeholder="License or exceptional circumstance"></label>';

  const active=state.encounter?.active?state.encounter.participants.find(row=>row.id===state.encounter.activeActorId):null;
  const casterId=active?.id??pc.id;
  const caster=casterId===pc.id?pc:state.npcRoster.find(row=>row.id===casterId);
  const spells=library.filter(spell=>(caster?.knownSpells??[]).includes(spell.id)&&spell.actionTime==="main");
  const ritualSpells=library.filter(spell=>(pc.knownSpells??[]).includes(spell.id)&&spell.actionTime==="ritual");
  const unknown=library.filter(spell=>!(pc.knownSpells??[]).includes(spell.id)&&traditions.includes(MAGIC_TRADITIONS.find(row=>row.name===spell.tradition)?.id)&&spell.grade<=profile.gradeCeiling&&SPELLCASTING_RANK_BY_GRADE[spell.grade-1]<=(pc.skills.Spellcasting??0));
  const capacity=3+(pc.attributes.Resolve??1), threshold=(pc.attributes.Resolve??1)+1, strain=pc.strain??0;
  const pending=state.magicState?.pendingCast??null;
  const components=["verbal","somatic","material","focus","environmental"];
  const componentInputs=components.map(x=>'<label class="inline-check"><input type="checkbox" name="components" value="'+x+'" checked> '+x+'</label>').join("");
  const spellOptions=spells.map(spell=>'<option value="'+escapeHtml(spell.id)+'">'+escapeHtml(spell.name)+' · Grade '+spell.grade+' · '+spell.strainCost+' Strain</option>').join("");
  const learnOptions=unknown.map(spell=>'<option value="'+escapeHtml(spell.id)+'">'+escapeHtml(spell.name)+' · Grade '+spell.grade+' · '+spellLearningCostAP(spell.grade)+' AP · Spellcasting '+SPELLCASTING_RANK_BY_GRADE[spell.grade-1]+'</option>').join("");
  const acquisitionUi=magicProhibited?'<p class="small-muted">Magic: None is locked by this campaign\'s reviewed specification. Traditions, spell learning, rituals, and magical effects are disabled.</p>':`<form id="learn-spell-form" class="combat-form"><div class="subheading">Purchase and learn a spell</div><label>Spell library<select name="spellId" required>${learnOptions}</select></label><label>Source type<select name="sourceType" required>${sourceTypeOptions}</select></label><label>Source quality<select name="sourceQuality" required>${sourceQualityOptions}</select></label><label>How was it learned or acquired?<input name="acquisition" required maxlength="300" placeholder="A mentor taught the warding pattern."></label><label class="inline-check"><input type="checkbox" name="authorizationConfirmed"> Recognized magical authorization confirmed</label><label class="inline-check"><input type="checkbox" name="exceptionConfirmed"> Exceptional opportunity to practice forbidden magic confirmed</label><label>Authority / exception record<input name="authorityRecord" maxlength="300" placeholder="License, sponsor, or exceptional circumstance"></label><button class="button subtle small" ${unknown.length?"":"disabled"}>Pay AP and add to spellbook</button><p class="microcopy">Grade I–V spell costs: 1 / 2 / 4 / 7 / 10 AP. Spellcasting rank, source quality, and campaign restrictions are enforced.</p></form>`;
  const targets=[{id:pc.id,name:pc.name,kind:"pc"},...state.npcRoster.filter(npc=>npc.present!==false).map(npc=>({id:npc.id,name:npc.name,kind:"npc"}))];
  const targetOptions=targets.map(target=>'<option value="'+escapeHtml(target.id)+'">'+escapeHtml(target.name)+(target.kind==="pc"?" · PC":" · NPC")+'</option>').join("");
  const effectLabel=spell=>spell.effect.type==="damage"?"Magical attack":spell.effect.type==="ward"?"Ward":spell.effect.type==="healing"?"Healing":spell.effect.type==="counter"?"Counter-magic":"Utility";
  const pendingSummary=pending?'<div class="magic-pending"><strong>'+escapeHtml(pending.spell.name)+' · '+escapeHtml(pending.roll.outcome.toUpperCase())+'</strong><p>'+escapeHtml(pending.casterName)+' → '+escapeHtml(targets.find(row=>row.id===pending.targetId)?.name??pending.targetId)+' · '+pending.roll.successes+'/'+pending.roll.targetSuccesses+' successes · '+pending.strainPaid+' Strain committed</p><div class="form-pair"><form id="resolve-spell-form" class="combat-form"><div class="subheading">Resolve pending spell</div><label>Defined Surge option<select name="surgeOption"><option value="">Let unspent Surge Point(s) expire</option>'+pending.spell.surgeOptions.filter(x=>(pending.roll.surgePoints??0)>0).map(x=>'<option value="'+x+'">'+(x==="increaseImpact"?"Increase magical Impact +1":"Extend ward duration +1 round")+'</option>').join("")+'</select></label><button class="button primary small">Resolve spell</button></form><form id="interrupt-spell-form" class="combat-form"><div class="subheading">Declare interruption</div><label>Interruption severity<select name="severity"><option value="minor">Minor · 1 success</option><option value="serious">Serious · 2 successes</option><option value="severe">Severe · 3 successes</option></select></label><label>What interrupts the caster?<input name="cause" required maxlength="300" placeholder="A hard impact or sudden loss of footing"></label><button class="button subtle small">Test Resolve</button></form></div></div>':'<div class="small-muted">No spell is awaiting resolution.</div>';
  const counterSpells=(pc.knownSpells??[]).filter(id=>library.some(spell=>spell.id===id&&spell.effect.type==="counter"));
  const canCounter=pending&&pending.casterId!==pc.id&&state.encounter?.active&&counterSpells.length&&state.encounter.participants.some(row=>row.id===pc.id&&row.actions.reactionAvailable);
  const counterUi=canCounter?'<form id="counter-spell-form" class="combat-form"><div class="subheading">Counter incoming magic · Reaction</div><label>Known counter-spell<select name="spellId">'+counterSpells.map(id=>{const spell=library.find(row=>row.id===id);return '<option value="'+escapeHtml(id)+'">'+escapeHtml(spell.name)+'</option>';}).join("")+'</select></label><div class="component-checks">'+componentInputs+'</div>'+authorizationInputs+'<button class="button subtle small">Attempt counter-magic</button></form>':'';
  const activeSustained=pc.sustainedSpell?'<form id="interrupt-sustained-form" class="combat-form"><div class="subheading">Concentration · '+escapeHtml(pc.sustainedSpell.spellName)+'</div><label>Interruption severity<select name="severity"><option value="minor">Minor · 1 success</option><option value="serious">Serious · 2 successes</option><option value="severe">Severe · 3 successes</option></select></label><label>What disrupts concentration?<input name="cause" required maxlength="300" placeholder="A sudden distraction"></label><button class="button subtle small">Check concentration</button></form>':'';
  const ritualId=state.magicState?.pendingRitualId??null;
  const activeRitual=ritualId?state.magicState?.ritualRecords?.[ritualId]??null:null;
  const ritualInstance=ritualId?state.abilityState?.ritualInstances?.[ritualId]??null:null;
  const ritualStage=ritualInstance?.stageOrder?.[ritualInstance.currentStageIndex]??"complete";
  const ritualOptions=ritualSpells.map(spell=>'<option value="'+escapeHtml(spell.id)+'">'+escapeHtml(spell.name)+' · '+spell.ritualPlan.durationHours+'h · '+spell.strainCost+' Strain</option>').join("");
  const ritualUi=activeRitual?'<div class="magic-pending"><strong>Active solo ritual · '+escapeHtml(activeRitual.spell.name)+'</strong><p>Stage: '+escapeHtml(ritualStage)+' · '+activeRitual.progressHours+'/'+activeRitual.ritual.durationHours+' hours · Strain '+(pc.strain??0)+' committed</p>'+(ritualInstance?.checkpointWindowOpen?'<div class="form-pair"><form id="ritual-protect-form" class="combat-form"><input type="hidden" name="stageId" value="'+escapeHtml(ritualInstance.lastCompletedStageId??"")+'"><button class="button subtle small">Protect completed-stage checkpoint</button></form><form id="ritual-next-form" class="combat-form"><button class="button primary small">Begin next ritual stage</button></form></div>':'<form id="ritual-stage-form" class="combat-form"><div class="subheading">Complete '+escapeHtml(ritualStage)+'</div>'+(ritualStage==="preparation"?'<label class="inline-check"><input type="checkbox" name="sitePrepared" required> Ritual site and safeguards are prepared</label><label class="inline-check"><input type="checkbox" name="materialsProvided" '+(activeRitual.ritual.materialCosts>0?"required":"")+'> Recorded materials are provided ('+activeRitual.ritual.materialCosts+')</label>':'')+'<button class="button primary small">Resolve stage</button></form>')+'<form id="ritual-interrupt-form" class="combat-form"><div class="subheading">Interrupt the ritual</div><label>Severity<select name="severity"><option value="minor">Minor · 1 success</option><option value="serious">Serious · 2 successes</option><option value="severe">Severe · 3 successes</option></select></label><label>Interruption tag<select name="tag">'+activeRitual.ritual.qualifyingInterruptionTags.map(tag=>'<option value="'+escapeHtml(tag)+'">'+escapeHtml(tag)+'</option>').join("")+'</select></label><label>What disrupts the working?<input name="cause" required maxlength="300"></label><button class="button subtle small">Test Resolve</button></form><form id="ritual-abandon-form" class="combat-form"><label>Reason for abandoning<input name="reason" required maxlength="300" placeholder="The site becomes unsafe."></label><button class="button subtle small">Abandon ritual (no refund)</button></form></div>':ritualSpells.length&&!state.encounter?.active?'<form id="begin-spell-ritual-form" class="combat-form"><div class="subheading">Begin a solo ritual</div><label>Known ritual spell<select name="spellId">'+ritualOptions+'</select></label><label>Target<select name="targetId">'+targetOptions+'</select></label><div class="subheading">Available components</div><div class="component-checks">'+componentInputs+'</div><label>What is at risk?<input name="stakes" required maxlength="600" placeholder="The long working may fail before its effect takes hold."></label>'+authorizationInputs+'<button class="button primary small">Begin staged ritual · commit Strain</button><p class="microcopy">The stages are fixed in order: Research (Arcane Lore), Preparation (site and materials), Invocation (Spellcasting), and Resolution. Time and Strain are recorded; interruption rules are explicit.</p></form>':'';
  const castUi=spells.length?'<form id="begin-spell-form" class="combat-form"><div class="subheading">Cast a known spell · '+escapeHtml(caster?.name??"Caster")+'</div><label>Spell<select name="spellId">'+spellOptions+'</select></label><label>Target<select name="targetId">'+targetOptions+'</select></label><label>Injury to treat (healing spells only)<select name="injuryId"><option value="">Select injury when required</option>'+targets.flatMap(t=>(t.id===pc.id?pc.injuries??[]:state.npcRoster.find(n=>n.id===t.id)?.injuries??[]).filter(w=>w.status==="active").map(w=>'<option value="'+escapeHtml(w.id)+'">'+escapeHtml(t.name)+' · '+escapeHtml(w.severity)+' · '+escapeHtml(w.bodyArea)+'</option>')).join("")+'</select></label><label>Magical attack defense<select name="defenseMode"><option value="passive">Passive Guard</option><option value="active">Active Defense · target Reaction</option></select></label><div class="subheading">Available components</div><div class="component-checks">'+componentInputs+'</div><label>What is at risk?<input name="stakes" required maxlength="600" placeholder="The spell may fail and leave the caster exposed."></label>'+authorizationInputs+'<button class="button primary small">Begin casting · commit Strain</button><p class="microcopy">A cast rolls Intellect (unless the spell defines another Attribute) + Spellcasting. Failed attempts still spend Strain once casting begins.</p></form>':'<p class="small-muted">'+escapeHtml(caster?.name??"The active caster")+' has no learned spells. The player character can learn a defined spell below.</p>';
  const recoverUi='<form id="recover-strain-form" class="combat-form"><div class="subheading">Recover Strain · outside combat</div><label>Quiet, uninterrupted recovery hours<select name="hours">'+[1,2,3,4,5,6,7,8].map(n=>'<option value="'+n+'" '+(n===1?"selected":"")+'>'+n+' hour'+(n===1?"":"s")+'</option>').join("")+'</select></label><label class="inline-check"><input type="checkbox" name="quiet" checked> Quiet conditions</label><label class="inline-check"><input type="checkbox" name="uninterrupted" checked> Uninterrupted meditation / rest</label><label class="inline-check"><input type="checkbox" name="safeLongRest"> Safe long rest (check for 8 hours to clear all Strain)</label><button class="button subtle small" '+(state.encounter?.active?"disabled":"")+'>Recover Strain</button></form>';
  const benefitUi=availableMagicBenefits.length?'<div class="magic-pending"><strong>Prepared magical advantage</strong>'+availableMagicBenefits.map(row=>'<p>'+escapeHtml(row.spellName)+' · '+escapeHtml(row.bonusDie)+' on the next '+escapeHtml(row.skill)+' check this scene</p>').join("")+'</div>':"";
  const settingUi=`<div class="magic-setting"><div class="subheading">Campaign magic rules</div><p><strong>${escapeHtml(profile.name)}</strong> · ${escapeHtml(profile.visibility)} · sources: ${escapeHtml(profile.availability)} · regulation: ${escapeHtml(profile.regulation)} · risk: ${escapeHtml(profile.risk)} · maximum Grade ${profile.gradeCeiling}</p><p class="microcopy">${escapeHtml(profile.description)}</p><form id="magic-setting-form" class="combat-form"><label>Setting profile<select name="profileId">${profileOptions}</select></label><button class="button subtle small">Apply campaign magic rules</button></form></div>
  <div class="magic-traditions"><div class="subheading">Unlocked traditions</div><p>${traditions.length?traditions.map(id=>escapeHtml(MAGIC_TRADITIONS.find(row=>row.id===id)?.name??id)).join(" · "):"None yet"}</p><form id="unlock-magic-tradition-form" class="combat-form"><label>Unlock a tradition<select name="traditionId">${traditionOptions}</select></label><button class="button subtle small" ${traditionOptions&&(pc.skills.Spellcasting??0)>=1&&pc.ap>=traditionCost?"":"disabled"}>Unlock · ${traditionCost} AP</button><p class="microcopy">First tradition: 3 AP. Each additional tradition: 2 AP. Spellcasting Rank 1 required.</p></form></div>
  ${riskRecord?'<div class="magic-pending"><strong>Open magical risk · '+escapeHtml(riskRecord.level)+'</strong><p>'+escapeHtml(riskRecord.consequence)+'</p><form id="resolve-magic-risk-form" class="combat-form"><input type="hidden" name="riskId" value="'+escapeHtml(riskRecord.id)+'"><label>How was this consequence addressed?<input name="resolution" required maxlength="600" placeholder="Describe the in-world resolution."></label><button class="button subtle small">Record risk resolved</button></form></div>':""}`;
  return '<section class="side-panel magic-panel"><div class="panel-heading"><h3>Spellcraft & Strain</h3><span>'+strain+' / '+capacity+' Strain</span></div><p class="small-muted">Overextended above '+threshold+' Strain · Overloaded at '+capacity+'. '+(strain>threshold&&strain<capacity?"Spellcasting Skill Dice are downgraded until Strain falls.":strain>=capacity?"No new spell can begin until Strain falls below Capacity.":"No Strain penalty is currently active.")+'</p>'+settingUi+benefitUi+'<div class="magic-spellbook"><strong>Known spells · '+(pc.knownSpells??[]).length+'</strong><div class="owned-abilities">'+(pc.knownSpells??[]).map(id=>{const spell=library.find(row=>row.id===id);return spell?'<span>'+escapeHtml(spell.name)+' · G'+spell.grade+'</span>':"";}).join("")+'</div></div>'+acquisitionUi+castUi+ritualUi+pendingSummary+counterUi+activeSustained+recoverUi+'<details class="combat-details"><summary>Define a custom spell</summary><form id="define-spell-form" class="combat-form"><label>Spell record · JSON<textarea name="spellJson" rows="8" required>{"id":"frost_shard","name":"Frost Shard","tradition":"Elemental","grade":1,"actionTime":"main","rangeBands":["Close","Near"],"targetRule":"enemy","effect":{"type":"damage","impact":1,"damageType":"magical","description":"A shard of ice strikes one foe."},"duration":{"type":"instant"},"strainCost":1,"components":["verbal","somatic"],"concentration":false,"counterable":true,"surgeOptions":["increaseImpact"]}</textarea></label><button class="button subtle small">Validate and add to spell library</button><p class="microcopy">The rules engine validates grade, targets, ranges, effect type, components, duration, Strain cost, permissions, and Surge options before saving.</p></form></details></section>';
}

function renderResourceAndTravelPanel(s) {
 const pc=s.activeCharacter,r=s.resourceState??{},inventory=r.inventories?.[pc.id]??{items:[],currency:0},items=(inventory.items??[]).filter(x=>x.quantity>0),capacity=6+(pc.attributes.Might??1)+(pc.attributes.Endurance??1);
 const bulk=items.reduce((sum,x)=>sum+x.bulk*x.quantity,0),over=Math.max(0,bulk-capacity),enc=over===0?"Unburdened":over<=3?"Burdened":"Overloaded";
 const supplies=r.expeditionSupplies??{food:0,water:0,fuel:0,medicine:0},fatigue=r.fatigue?.level??"none",leg=s.travel.activeLeg,status=leg?.status??"No route";
  const itemRows=items.length?items.map(x=>'<div class="resource-row"><span>'+escapeHtml(x.name)+' · '+escapeHtml(x.category)+' · '+x.bulk+' Bulk × '+x.quantity+(x.reservedQuantity?' · '+x.reservedQuantity+' reserved':'')+(x.equipped?' · equipped':'')+(x.condition&&x.condition!=="intact"?' · '+escapeHtml(x.condition):'')+(x.materialType?' · '+escapeHtml(x.materialType)+' / '+escapeHtml(x.materialGrade):'')+'</span><small>'+escapeHtml(x.quality??"Basic")+'</small>'+(['weapon','armor','tool','gear'].includes(x.category)?'<button type="button" class="button tiny subtle" data-equip-item="'+escapeHtml(x.id)+'" data-equipped="'+(x.equipped?'true':'false')+'">'+(x.equipped?'Unequip':'Equip')+'</button>':'')+(['ammunition','consumable','material'].includes(x.category)?'<button type="button" class="button tiny subtle" data-consume-item="'+escapeHtml(x.id)+'">Use one</button>':'')+(['weapon','armor','tool','gear'].includes(x.category)&&x.condition!=="broken"?'<button type="button" class="button tiny subtle" data-damage-item="'+escapeHtml(x.id)+'">Damage</button>':'')+'</div>').join(""):'<p class="small-muted">No carried items recorded.</p>';
 const route=leg?'<div class="resource-route"><strong>'+escapeHtml(leg.origin)+' → '+escapeHtml(leg.destination)+'</strong><span>'+escapeHtml(status)+' · '+leg.watchesCompleted+'/'+leg.estimatedWatches+' Watches · '+leg.progress+'%</span><small>'+escapeHtml(leg.terrain)+' · '+escapeHtml(leg.weather)+' · '+escapeHtml(leg.pace)+' pace · '+leg.travelerCount+' traveler(s)</small><div class="resource-bar"><i style="width:'+leg.progress+'%"></i></div>'+(status==="prepared"?'<button id="start-travel" class="button subtle small wide">Begin travel</button>':"")+(status==="in-progress"?'<div class="stack-buttons"><button id="advance-travel-watch" class="button primary small wide">Advance 4-hour Watch</button><button id="interrupt-travel" class="button subtle small wide">Interrupt travel</button></div>':"")+(status==="paused"?'<button id="resume-travel" class="button subtle small wide">Resume travel</button>':"")+(["arrived","paused","prepared"].includes(status)?'<button id="complete-travel" class="button subtle small wide">Close travel leg</button>':"")+'<small>Open hazards: '+(leg.hazards??[]).filter(x=>x.status==="open").length+' · Open complications: '+(leg.complications??[]).filter(x=>x.status==="open").length+'</small></div>':'<p class="small-muted">No route prepared.</p>';
 return '<section class="side-panel resource-panel"><div class="panel-heading"><h3>Inventory & equipment</h3><span>'+bulk+'/'+capacity+' Bulk</span></div><div class="resource-summary"><strong>'+enc+'</strong><span>'+inventory.currency+' currency</span></div>'+itemRows+'<details class="combat-details"><summary>Add carried item / equipment</summary><form id="inventory-add-form" class="combat-form"><label>Item name<input name="name" required maxlength="100"></label><div class="form-pair"><label>Category<select name="category"><option>gear</option><option>weapon</option><option>armor</option><option>tool</option><option>ammunition</option><option>consumable</option><option>material</option><option>treasure</option><option>other</option></select></label><label>Bulk each<input name="bulk" type="number" min="0" max="20" value="1" required></label></div><div class="form-pair"><label>Quantity<input name="quantity" type="number" min="1" max="999" value="1" required></label><label>Quality<input name="quality" maxlength="60" value="Basic"></label></div><label>Description<input name="description" maxlength="300"></label><div class="form-pair"><label>Material type (for material stock)<select name="materialType"><option value="">Not a material</option><option>wood</option><option>metal</option><option>leather</option><option>cloth</option><option>thread</option><option>repair-stock</option><option>crystal</option><option>herb</option><option>stone</option><option>alchemical</option></select></label><label>Material grade<select name="materialGrade"><option>Common</option><option>Fine</option><option>Rare</option><option>Exotic</option></select></label></div><label>Tool kind (for tools, e.g. field-kit, smithing-kit)<input name="toolKind" maxlength="80" placeholder="Optional tool kind"></label><label class="inline-check"><input type="checkbox" name="equipped"> Equipped / worn</label><button class="button primary small">Add item</button></form></details><form id="currency-form" class="combat-form"><div class="subheading">Currency transaction</div><div class="form-pair"><label>Change (+/-)<input name="delta" type="number" required></label><label>Reason<input name="reason" required maxlength="100"></label></div><button class="button subtle small">Commit currency change</button></form></section>'+
 '<section class="side-panel resource-panel"><div class="panel-heading"><h3>Expedition supplies</h3><span>Persistent stock</span></div><div class="resource-supplies">'+["food","water","fuel","medicine"].map(k=>'<div><strong>'+supplies[k]+'</strong><small>'+k+'</small></div>').join("")+'</div><form id="supply-adjust-form" class="combat-form"><div class="subheading">Add / consume supplies</div><div class="form-pair"><label>Supply<select name="supplyType"><option>food</option><option>water</option><option>fuel</option><option>medicine</option></select></label><label>Change (+/-)<input name="delta" type="number" required></label></div><button class="button subtle small">Commit supply change</button></form></section>'+
 '<section class="side-panel resource-panel"><div class="panel-heading"><h3>Travel & route</h3><span>'+escapeHtml(status)+'</span></div>'+route+(leg&&["in-progress","paused"].includes(status)?'<details class="combat-details"><summary>Travel checks and hazards</summary><form id="travel-check-form" class="combat-form"><label>Role<select name="role"><option value="navigation">Navigation</option><option value="scouting">Scouting</option><option value="quartermaster">Quartermaster</option><option value="rearguard">Rearguard</option></select></label><div class="form-pair"><label>Attribute<select name="attribute">'+optionList(Object.keys(pc.attributes),"Awareness")+'</select></label><label>Skill<select name="skill">'+optionList(Object.keys(pc.skills),"Navigation")+'</select></label></div><label>Difficulty<select name="difficulty">'+DIFFICULTIES.map(x=>'<option value="'+x+'">'+label(x)+'</option>').join("")+'</select></label><label>Stakes<input name="stakes" required maxlength="600"></label><label>Complication on a poor result (optional)<input name="complication" maxlength="300"></label><button class="button subtle small">Resolve travel check</button></form><form id="travel-hazard-form" class="combat-form"><label>Hazard title<input name="title" required maxlength="120"></label><label>Description<input name="description" required maxlength="500"></label><label>Severity<select name="severity"><option>minor</option><option>major</option></select></label><button class="button subtle small">Record hazard</button></form></details>':"")+'<details class="combat-details"><summary>Prepare a new route</summary><form id="travel-prepare-form" class="combat-form"><div class="form-pair"><label>Origin<input name="origin" required maxlength="120" value="'+escapeHtml(s.scene.location)+'"></label><label>Destination<input name="destination" required maxlength="120"></label></div><div class="form-pair"><label>Estimated Watches<input name="estimatedWatches" type="number" min="1" max="100" value="2" required></label><label>Daily provisions<select name="dailySupplyMultiplier"><option value="1">Normal</option><option value="2">Harsh · double</option></select></label></div><div class="form-pair"><label>Terrain<input name="terrain" maxlength="100" value="Mixed terrain"></label><label>Weather<input name="weather" maxlength="100" value="Fair"></label></div><label>Pace<select name="pace"><option>normal</option><option>cautious</option><option>fast</option></select></label><button class="button primary small">Prepare route</button></form></details></section>'+
 '<section class="side-panel resource-panel"><div class="panel-heading"><h3>Rest & recovery</h3><span>Fatigue: '+escapeHtml(fatigue)+'</span></div><p class="small-muted">Rest advances campaign time, recovers Strain, and may restore injury Recovery Points. It does not create a scene or chapter boundary.</p><form id="take-rest-form" class="combat-form"><label>Duration<select name="hours"><option value="1">Short rest · 1 hour</option><option value="8">Long rest · 8 hours</option><option value="24">Recovery day · 24 hours</option></select></label><label>Provisions for long rest<select name="foodSource"><option value="settlement">Settlement / host provisions</option><option value="carried">Consume carried food and water</option><option value="none">No adequate provisions</option></select></label><label class="inline-check"><input type="checkbox" name="safe" checked> Safe conditions</label><label class="inline-check"><input type="checkbox" name="uninterrupted" checked> Uninterrupted</label><label class="inline-check"><input type="checkbox" name="basicCare" checked> Basic injury care</label><button class="button primary small">Complete rest</button></form></section>';
}

function renderCraftingPanel(s) {
 const view=craftingView(s),pc=s.activeCharacter,known=view.knownRecipes,knownIds=new Set(known.map(x=>x.id));
 const unknown=CRAFTING_RECIPES.filter(x=>!knownIds.has(x.id));
 const damaged=(view.projects.length||true)?(s.resourceState?.inventories?.[pc.id]?.items??[]).filter(x=>["weapon","armor","tool","gear"].includes(x.category)&&["damaged","broken"].includes(x.condition)): [];
 const recipeOptions=known.map(r=>'<option value="'+escapeHtml(r.id)+'">'+escapeHtml(r.name)+' · '+escapeHtml(r.projectClass)+' · '+r.workPoints+' WP · '+r.workspace+'</option>').join("");
 const projectRows=view.projects.length?view.projects.slice().reverse().map(project=>{
   const status=project.status,recipe=known.find(x=>x.id===project.recipeId)??CRAFTING_RECIPES.find(x=>x.id===project.recipeId);
   const controls=status==="prepared"?'<button type="button" class="button primary small wide" data-craft-start="'+escapeHtml(project.id)+'">Start project</button>':
    status==="in-progress"?'<div class="stack-buttons"><form id="craft-work-form-'+escapeHtml(project.id)+'" class="combat-form" data-craft-work="'+escapeHtml(project.id)+'"><div class="subheading">Four-hour Work Session</div><label>Attribute<select name="attribute">'+(project.attributeOptions??["Intellect"]).map(a=>'<option>'+escapeHtml(a)+'</option>').join("")+'</select></label><label>Quality reward (only on a high-margin result)<select name="qualityReward"><option value="">No extra quality choice</option>'+((recipe?.qualityOptions??[]).filter(q=>!(project.qualityChoices??[]).includes(q)).map(q=>'<option>'+escapeHtml(q)+'</option>').join(""))+'</select></label><label>Complication (only when a declared risk materializes)<input name="complication" maxlength="300" placeholder="Optional, specific consequence"></label><button class="button primary small">Resolve Work Session</button></form><button type="button" class="button subtle small wide" data-craft-pause="'+escapeHtml(project.id)+'">Pause project</button></div>':
    status==="paused"?'<button type="button" class="button subtle small wide" data-craft-resume="'+escapeHtml(project.id)+'">Resume project</button>':"";
   const abandon=["prepared","in-progress","paused"].includes(status)?'<button type="button" class="button subtle small wide" data-craft-abandon="'+escapeHtml(project.id)+'">Abandon project</button>':"";
   return '<article class="craft-project"><div class="craft-project-heading"><strong>'+escapeHtml(project.name)+'</strong><span>'+escapeHtml(status)+'</span></div><p>'+escapeHtml(project.projectClass)+' · '+project.workPoints+'/'+project.totalWorkPoints+' Work Points · target '+project.targetSuccesses+' successes</p><div class="craft-progress"><i style="width:'+Math.round(100*project.workPoints/project.totalWorkPoints)+'%"></i></div><small>'+escapeHtml(project.recipeName)+' · '+project.workSessions.length+' Work Session(s) · '+(project.materialsConsumed?'materials invested':'materials reserved')+'</small>'+(project.qualityChoices?.length?'<small>Quality: '+escapeHtml(project.qualityChoices.join(", "))+'</small>':"")+(project.resultSummary?'<small>'+escapeHtml(project.resultSummary)+'</small>':"")+controls+abandon+'</article>';
 }).join(""):'<p class="small-muted">No crafting or repair projects have been started.</p>';
 const damagedOptions=damaged.map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' · '+escapeHtml(x.condition)+'</option>').join("");
 const materialSummary=view.materials.map(x=>'<div class="craft-stock-row"><span>'+escapeHtml(x.name)+' · '+escapeHtml(x.materialType)+' / '+escapeHtml(x.materialGrade)+'</span><strong>'+x.available+' available'+(x.reservedQuantity?' · '+x.reservedQuantity+' reserved':'')+'</strong></div>').join("");
 const toolSummary=view.tools.map(x=>'<div class="craft-stock-row"><span>'+escapeHtml(x.name)+' · '+escapeHtml(x.toolKind??"general tool")+'</span><strong>'+escapeHtml(x.condition)+'</strong></div>').join("");
 return '<section class="side-panel crafting-panel"><div class="panel-heading"><h3>Crafting, Repairs & Projects</h3><span>'+view.projects.filter(x=>["prepared","in-progress","paused"].includes(x.status)).length+' open</span></div><p class="small-muted">Projects use recipes, actual carried materials, tool and workspace requirements, and four-hour Work Sessions. Failed sessions do not spend reserved materials.</p>'+
 '<div class="crafting-workspace"><strong>'+escapeHtml(view.workspace.level)+' workspace</strong><small>'+escapeHtml(view.workspace.location)+' · '+escapeHtml(view.workspace.details)+'</small></div>'+
 '<details class="combat-details"><summary>Record a workspace</summary><form id="craft-workspace-form" class="combat-form"><label>Workspace level<select name="level"><option value="field">Field</option><option value="workshop">Workshop</option><option value="specialist">Specialist</option></select></label><label>Location<input name="location" required maxlength="120" value="'+escapeHtml(s.scene.location)+'"></label><label>Facilities / tools available<input name="details" required maxlength="300" placeholder="Describe the actual bench, forge, or specialist equipment"></label><button class="button subtle small">Record workspace</button></form></details>'+
 '<details class="combat-details"><summary>Known recipes · '+known.length+'</summary><div class="craft-stock">'+known.map(r=>'<div class="craft-stock-row"><span><strong>'+escapeHtml(r.name)+'</strong><small>'+escapeHtml(r.projectClass)+' · '+r.workPoints+' WP · '+r.targetSuccesses+' successes · '+r.workspace+'</small></span></div>').join("")+'</div></details>'+
 (unknown.length?'<details class="combat-details"><summary>Learn a blueprint</summary><form id="craft-learn-form" class="combat-form"><label>Recipe<select name="recipeId">'+unknown.map(r=>'<option value="'+escapeHtml(r.id)+'">'+escapeHtml(r.name)+' · '+escapeHtml(r.projectClass)+'</option>').join("")+'</select></label><label>Blueprint / mentor / source<input name="source" required maxlength="300" placeholder="Who taught you or where the plans came from"></label><button class="button subtle small">Record learned recipe</button></form></details>':"")+
 '<details class="combat-details"><summary>Prepare a project</summary>'+(known.length?'<form id="craft-project-form" class="combat-form"><label>Recipe<select name="recipeId">'+recipeOptions+'</select></label><label>Project name (optional)<input name="name" maxlength="120" placeholder="Use the recipe name"></label>'+(damaged.length?'<label>Repair target<select name="targetItemId"><option value="">Choose for repair recipes</option>'+damagedOptions+'</select></label>':"")+'<label>Quality choices (comma-separated; recipe limit applies)<input name="qualityChoices" maxlength="120" placeholder="Durable, Lightweight"></label><label class="inline-check"><input type="checkbox" name="riskAccepted"> Acknowledge the recipe risk below</label><label>Risk statement<input name="riskDescription" maxlength="300" placeholder="Optional: state the specific risk to be considered"></label><button class="button primary small">Reserve materials and prepare</button></form>':'<p class="small-muted">Learn a recipe before preparing a project.</p>')+'</details>'+
 '<details class="combat-details"><summary>Carried materials · '+view.materials.length+'</summary><div class="craft-stock">'+(materialSummary||'<p class="small-muted">No typed material stock recorded.</p>')+'</div></details>'+
 '<details class="combat-details"><summary>Available tools · '+view.tools.length+'</summary><div class="craft-stock">'+(toolSummary||'<p class="small-muted">No tools recorded.</p>')+'</div></details>'+
 '<div class="craft-project-list">'+projectRows+'</div></section>';
}


function renderSocialPanel(s) {
  const view = socialView(s), events = (s.domainEvents ?? []).slice(-30).reverse();
  const sourceEvents = events.filter(event => ["MixedDiceCheckResolved","WorldDiscoveryGenerated","WorldTreasureClaimed","TravelLegCompleted","EncounterEnded","CraftingProjectCompleted","MagicCastResolved","SpellCastResolved","FactionStandingChanged"].includes(event.type));
  const npcs = s.npcRoster.map(n => '<option value="'+escapeHtml(n.id)+'">'+escapeHtml(n.name)+'</option>').join("");
  const factions = view.factions.map(f => '<option value="'+escapeHtml(f.id)+'">'+escapeHtml(f.name)+'</option>').join("");
  const relationships = view.relationships.map(r => '<option value="'+escapeHtml(r.id)+'">'+escapeHtml(r.npcName)+'</option>').join("");
  const openObligations = view.relationships.flatMap(row => (row.obligations ?? []).filter(item => item.status === "open").map(item => '<option value="'+escapeHtml(row.id)+'__obligation__'+escapeHtml(item.id)+'">'+escapeHtml(row.npcName)+' · '+escapeHtml(item.description)+'</option>')).join("");
  const clocks = view.clocks.filter(x=>x.status==="active").map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' · '+x.progress+'/'+x.segments+'</option>').join("");
  const leverage = view.leverage.filter(x=>x.status==="active").map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.description)+' · '+escapeHtml(x.targetName)+'</option>').join("");
  const eventOptions = events.map(e=>'<option value="'+escapeHtml(e.id)+'">'+escapeHtml(e.summary.slice(0,100))+'</option>').join("");
  const socialSourceEventOptions = sourceEvents.map(e=>'<option value="'+escapeHtml(e.id)+'">'+escapeHtml(e.summary.slice(0,100))+'</option>').join("");
  const targets = s.npcRoster.map(n=>'<option value="npc:'+escapeHtml(n.id)+'">NPC · '+escapeHtml(n.name)+'</option>').join("")+view.factions.map(f=>'<option value="faction:'+escapeHtml(f.id)+'">Faction · '+escapeHtml(f.name)+'</option>').join("");
  const standing = v=>({ "-3":"Enemy","-2":"Hostile","-1":"Wary","0":"Neutral","1":"Favorable","2":"Allied","3":"Devoted" })[String(v)]??"Unknown";
  const list = (values)=>escapeHtml((values??[]).join(" · ")||"Not recorded");
  const relationRows = view.relationships.map(r=>'<article class="craft-project"><div class="craft-project-heading"><strong>'+escapeHtml(r.npcName)+'</strong><span>Attitude '+r.attitude+' · Trust '+r.trust+'/3</span></div><small>Known motives: '+list((r.knownMotives??[]).map(item=>item.fact))+'</small><small>Known limits: '+list((r.knownLimits??[]).map(item=>item.fact))+'</small><small>Obligations: '+r.obligations.filter(x=>x.status==="open").length+' open · Knowledge: '+r.knowledge.length+' recorded</small>'+(r.contact?'<small>Contact: '+escapeHtml(r.contact.role)+' · '+escapeHtml(r.contact.willingness)+' · '+escapeHtml(r.contact.access)+'</small>':"")+'</article>').join("");
  const factionRows = view.factions.map(f=>'<article class="craft-project"><div class="craft-project-heading"><strong>'+escapeHtml(f.name)+'</strong><span>'+standing(f.standing)+' ('+(f.standing>0?"+":"")+f.standing+')</span></div><small>'+escapeHtml(f.identity)+' · '+escapeHtml(f.reach)+' · '+escapeHtml(f.goals)+'</small><small>Leadership: '+list(f.leadership)+' · internal groups '+list(f.internalGroups)+'</small><small>Assets: '+(f.assets??[]).length+' · Rivalries: '+list(f.rivalries)+'</small><small>Vulnerabilities: '+list(f.vulnerabilities)+' · Known relationships: '+list(f.knownRelationships)+'</small><small>Reputation: '+escapeHtml(f.publicReputation??"Not established")+'</small></article>').join("");
  const clockRows = view.clocks.map(x=>'<article class="craft-project"><div class="craft-project-heading"><strong>'+escapeHtml(x.name)+'</strong><span>'+escapeHtml(x.status)+' · '+x.progress+'/'+x.segments+'</span></div><div class="craft-progress"><i style="width:'+Math.round(100*x.progress/x.segments)+'%"></i></div><small>'+escapeHtml(x.goal)+' · '+escapeHtml(x.factionName??"World clock")+'</small><small>Next milestone: '+escapeHtml(x.nextMilestone)+'</small></article>').join("");
  const leverageRows = view.leverage.map(x=>'<article class="craft-project"><div class="craft-project-heading"><strong>'+escapeHtml(x.description)+'</strong><span>'+escapeHtml(x.status)+'</span></div><small>'+escapeHtml(x.targetName)+' · '+escapeHtml(x.visibility)+' · supports: '+escapeHtml(x.supportedRequest)+'</small></article>').join("");
  return '<section class="side-panel social-panel"><div class="panel-heading"><h3>NPC Relationships, Factions & World Clocks</h3><span>'+view.relationships.length+' relationships · '+view.factions.length+' factions</span></div><p class="small-muted">Personal relationships remain separate from collective faction Standing. Leverage is narrow and evidence-backed. Clocks advance only from recorded events.</p>'+
    '<details class="combat-details" open><summary>Living world</summary><div class="craft-project-list">'+(relationRows||'<p class="small-muted">No important NPC relationship records.</p>')+(factionRows||'<p class="small-muted">No significant factions recorded.</p>')+(clockRows||'<p class="small-muted">No goal clocks recorded.</p>')+(leverageRows||'<p class="small-muted">No leverage recorded.</p>')+'</div></details>'+
    '<details class="combat-details"><summary>Record NPC relationship</summary>'+(npcs?'<form id="social-relationship-form" class="combat-form"><label>NPC<select name="npcId">'+npcs+'</select></label><div class="form-pair"><label>Attitude<select name="attitude"><option>-2</option><option>-1</option><option selected>0</option><option>1</option><option>2</option></select></label><label>Trust<select name="trust"><option selected>0</option><option>1</option><option>2</option><option>3</option></select></label></div><label>Motives (comma-separated)<input name="motives" maxlength="600"></label><label>Limits (comma-separated)<input name="limits" maxlength="600"></label><label>Contact role (optional)<input name="contactRole" maxlength="120"></label><label>Contact access (optional)<input name="contactAccess" maxlength="300"></label><label>Contact willingness<select name="contactWillingness"><option>unknown</option><option>willing</option><option>cautious</option><option>unwilling</option></select></label><label>Contact cost<input name="contactCost" maxlength="240"></label><label>Initial obligation (optional)<input name="initialObligation" maxlength="300"></label><label>Obligation direction<select name="initialObligationDirection"><option>mutual</option><option>owed-by-npc</option><option>owed-to-npc</option></select></label><label>Known fact (optional)<input name="knownFact" maxlength="400"></label><label>How was it learned?<input name="knownFactSource" maxlength="300"></label><label>Knowledge visibility<select name="knownFactVisibility"><option>private</option><option>secret</option><option>public</option></select></label><button class="button primary small">Create relationship</button></form>':'<p class="small-muted">Add an NPC before creating a relationship.</p>')+'</details>'+
    '<details class="combat-details"><summary>Record relationship change</summary>'+(relationships?'<form id="social-relationship-event-form" class="combat-form"><label>Relationship<select name="relationshipId">'+relationships+'</select></label><label>What happened?<input name="event" required maxlength="500"></label><label>Why does it matter?<input name="reason" required maxlength="300"></label><label>Supporting recorded campaign event<select name="sourceEventId" required>'+socialSourceEventOptions+'</select></label><div class="form-pair"><label>Attitude change<input name="attitudeDelta" type="number" min="-4" max="4" value="0"></label><label>Trust change<input name="trustDelta" type="number" min="-3" max="3" value="0"></label></div><label>New motive (optional)<input name="addMotive" maxlength="240"></label><label class="inline-check"><input type="checkbox" name="motivePlayerKnown"> This motive has been revealed to the player</label><label>New limit (optional)<input name="addLimit" maxlength="240"></label><label class="inline-check"><input type="checkbox" name="limitPlayerKnown"> This limit has been revealed to the player</label><label>New obligation (optional)<input name="obligation" maxlength="300"></label><label>Direction<select name="obligationDirection"><option>mutual</option><option>owed-by-npc</option><option>owed-to-npc</option></select></label>'+(openObligations?'<label>Resolve an open obligation (optional)<select name="resolveObligation"><option value="">Do not resolve an obligation</option>'+openObligations+'</select></label>':'')+'<label>New knowledge (optional)<input name="knowledgeFact" maxlength="400"></label><label>How was it learned?<input name="knowledgeSource" maxlength="300"></label><label>Knowledge visibility<select name="knowledgeVisibility"><option>private</option><option>secret</option><option>public</option></select></label><button class="button subtle small">Record change</button></form>':'<p class="small-muted">Create a relationship first.</p>')+'</details>'+
    '<details class="combat-details"><summary>Create faction</summary><form id="social-faction-form" class="combat-form"><label>Name<input name="name" required maxlength="120"></label><label>Identity<input name="identity" required maxlength="500"></label><label>Goals<input name="goals" required maxlength="600"></label><label>Methods<input name="methods" required maxlength="500"></label><label>Reach<select name="reach"><option>local</option><option>regional</option><option>national</option><option>international</option><option>setting-specific</option></select></label><label>Public reputation<input name="publicReputation" maxlength="200"></label><label>Leadership (comma-separated)<input name="leadership" maxlength="500"></label><label>Internal groups (comma-separated)<input name="internalGroups" maxlength="500"></label><label>Rivalries (comma-separated)<input name="rivalries" maxlength="500"></label><label>Constraints (comma-separated)<input name="constraints" maxlength="500"></label><label>Vulnerabilities (comma-separated)<input name="vulnerabilities" maxlength="500"></label><label>Known relationships (comma-separated)<input name="knownRelationships" maxlength="500"></label><label>Recorded NPC members<select name="memberNpcIds" multiple>'+npcs+'</select></label><div class="form-pair"><label>Key asset type<select name="assetType"><option>people</option><option>money</option><option>territory</option><option>knowledge</option><option>institutions</option><option>force</option><option>other</option></select></label><label>Key asset<input name="assetDescription" maxlength="300"></label></div><button class="button primary small">Record faction</button></form></details>'+
    '<details class="combat-details"><summary>Update an evolving faction profile</summary>'+(factions?'<form id="social-faction-update-form" class="combat-form"><label>Faction<select name="factionId">'+factions+'</select></label><label>Campaign event prompting the change<select name="sourceEventId">'+eventOptions+'</select></label><label>Why has the faction changed?<input name="reason" required maxlength="400"></label><label>New identity (optional)<input name="identity" maxlength="500"></label><label>New public reputation (optional)<input name="publicReputation" maxlength="200"></label><label>New reach (optional)<select name="reach"><option value="">Keep current reach</option><option>local</option><option>regional</option><option>national</option><option>international</option><option>setting-specific</option></select></label><label>New known relationships (comma-separated, optional)<input name="knownRelationships" maxlength="500"></label><label>New goals (optional)<input name="goals" maxlength="600"></label><label>New methods (optional)<input name="methods" maxlength="500"></label><label>New leadership (comma-separated, optional)<input name="leadership" maxlength="500"></label><label>Internal groups (comma-separated, optional)<input name="internalGroups" maxlength="500"></label><label>New rivalries (comma-separated, optional)<input name="rivalries" maxlength="500"></label><label>New constraints (comma-separated, optional)<input name="constraints" maxlength="500"></label><label>New vulnerabilities (comma-separated, optional)<input name="vulnerabilities" maxlength="500"></label><label>New asset type<select name="assetType"><option>people</option><option>money</option><option>territory</option><option>knowledge</option><option>institutions</option><option>force</option><option>other</option></select></label><label>Additional asset (optional)<input name="assetDescription" maxlength="300"></label><label>Recorded members · replaces current list (empty clears)<select name="memberNpcIds" multiple>'+npcs+'</select></label><button class="button subtle small">Update faction profile</button></form>':'<p class="small-muted">Create a faction first.</p>')+'</details>'+
    '<details class="combat-details"><summary>Change faction Standing</summary>'+(factions?'<form id="social-standing-form" class="combat-form"><label>Faction<select name="factionId">'+factions+'</select></label><label>Standing<select name="value"><option value="-3">-3 · Enemy</option><option value="-2">-2 · Hostile</option><option value="-1">-1 · Wary</option><option value="0">0 · Neutral</option><option value="1">+1 · Favorable</option><option value="2">+2 · Allied</option><option value="3">+3 · Devoted</option></select></label><label>Supporting campaign event<select name="sourceEventId">'+eventOptions+'</select></label><label>Reason<input name="reason" required maxlength="400"></label><label class="inline-check"><input type="checkbox" name="extraordinaryEvent"> Extraordinary event (required for changes greater than one step)</label><button class="button subtle small">Commit Standing</button></form>':'<p class="small-muted">Create a faction first.</p>')+'</details>'+
    '<details class="combat-details"><summary>Record and apply leverage</summary>'+(targets?'<form id="social-leverage-form" class="combat-form"><label>Recognizing NPC or faction<select name="target">'+targets+'</select></label><label>Description<input name="description" required maxlength="400"></label><label>Source<input name="source" required maxlength="300"></label><label>Supporting campaign event<select name="sourceEventId">'+eventOptions+'</select></label><label>Specific supported request<input name="supportedRequest" required maxlength="300"></label><label>Visibility<select name="visibility"><option>public</option><option>secret</option></select></label><button class="button subtle small">Record leverage</button></form>':'<p class="small-muted">Add an NPC or faction first.</p>')+(leverage?'<form id="social-leverage-use-form" class="combat-form"><div class="subheading">Apply leverage</div><label>Leverage<select name="leverageId">'+leverage+'</select></label><label>Exact supported request<input name="request" required maxlength="300"></label><label>Effect<select name="effect"><option value="consume">Consume</option><option value="expose">Expose</option><option value="obligation">Create obligation</option><option value="retain">Retain</option></select></label><label>Outcome<input name="outcome" required maxlength="300"></label><label>Reason<input name="reason" required maxlength="300"></label><label>Obligation when selected<input name="obligation" maxlength="300"></label><button class="button subtle small">Apply leverage</button></form>':'')+'</details>'+
    '<details class="combat-details"><summary>Create goal clock</summary><form id="social-clock-form" class="combat-form"><label>Owner<select name="factionId"><option value="">World-wide</option>'+factions+'</select></label><label>Name<input name="name" required maxlength="140"></label><label>Goal<input name="goal" required maxlength="400"></label><label>Segments<select name="segments"><option>4</option><option>6</option><option>8</option></select></label><label>Visible signs<input name="visibleSigns" maxlength="600"></label><label>Next milestone<input name="nextMilestone" required maxlength="300"></label><label>Completion outcome<input name="completionOutcome" required maxlength="400"></label><button class="button primary small">Create clock</button></form></details>'+
    (clocks&&eventOptions?'<details class="combat-details"><summary>Advance clock from an event</summary><form id="social-clock-advance-form" class="combat-form"><label>Clock<select name="clockId">'+clocks+'</select></label><label>Trigger event<select name="triggerEventId">'+eventOptions+'</select></label><label>Segments<select name="segments"><option>1</option><option>2</option></select></label><label class="inline-check"><input type="checkbox" name="majorBreakthrough"> Two segments represent a major breakthrough</label><label>Causal explanation<input name="explanation" required maxlength="400"></label><button class="button subtle small">Advance clock</button></form></details>':'')+
    (factions?'<details class="combat-details"><summary>Record faction strategic turn</summary><form id="social-faction-turn-form" class="combat-form"><label>Faction<select name="factionId">'+factions+'</select></label><label>Current downtime interval<input name="intervalId" required maxlength="120" value="day:'+s.worldTime.day+':watch:'+s.worldTime.watch+'" readonly></label><label>Supporting recorded campaign event<select name="sourceEventId" required>'+socialSourceEventOptions+'</select></label><label>Action<select name="action"><option>recruit</option><option>investigate</option><option>negotiate</option><option>move-assets</option><option>consolidate</option><option>retaliate</option><option>expand</option><option>retreat</option><option>wait</option></select></label><label>Rationale<input name="rationale" required maxlength="400"></label><label>Outcome<input name="outcome" required maxlength="400"></label><button class="button subtle small">Record faction turn</button></form></details>':'')+
    (npcs?'<details class="combat-details"><summary>Resolve social interaction</summary><form id="social-check-form" class="combat-form"><label>NPC target<select name="npcId">'+npcs+'</select></label><label>Faction (optional)<select name="factionId"><option value="">None</option>'+factions+'</select></label><div class="form-pair"><label>Attribute<select name="attribute">'+optionList(Object.keys(s.activeCharacter.attributes),"Presence")+'</select></label><label>Skill<select name="skill">'+optionList(["Persuasion","Deception","Insight","History"],"Persuasion")+'</select></label></div><label>Difficulty<select name="difficulty">'+DIFFICULTIES.map(x=>'<option value="'+x+'">'+label(x)+'</option>').join("")+'</select></label><label>Request<input name="request" required maxlength="400"></label><label>Other side wants<input name="otherSideWants" required maxlength="300"></label><label>Other side fears<input name="otherSideFears" required maxlength="300"></label><label>Offer / evidence<input name="offer" required maxlength="300"></label><label>Risk / threat<input name="riskThreat" required maxlength="300"></label><label>Stakes<input name="stakes" required maxlength="500"></label><label>Success consequence<input name="successConsequence" required maxlength="300"></label><label>Partial consequence<input name="partialConsequence" required maxlength="300"></label><label>Failure consequence<input name="failureConsequence" required maxlength="300"></label><label>How are NPC limits respected?<input name="limitsConcern" required maxlength="300"></label><label>Approach key<input name="approachKey" required maxlength="100"></label><label class="inline-check"><input type="checkbox" name="partialAllowed"> Allow one-below partial</label><label class="inline-check"><input type="checkbox" name="opposed"> Opposed social check</label><label class="inline-check"><input type="checkbox" name="coreLimitConflict"> Success must remain bounded by a core NPC limit</label><button class="button primary small">Resolve social check</button></form></details>':'')+
    (view.factionTurns.length?'<details class="combat-details"><summary>Recent faction turns · '+view.factionTurns.length+'</summary>'+view.factionTurns.slice(-8).reverse().map(t=>'<p class="microcopy">'+escapeHtml(view.factions.find(f=>f.id===t.factionId)?.name??t.factionId)+' · '+escapeHtml(t.action)+' · '+escapeHtml(t.outcome)+'</p>').join("")+'</details>':'')+
    '</section>';
}

const PROGRESSION_EVIDENCE_TYPES = new Set(["MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed", "TravelLegCompleted", "NpcRelationshipCreated", "NpcRelationshipEventRecorded", "FactionStandingChanged", "CraftingProjectCompleted", "EncounterEnded", "MajorMilestoneRecorded", "MagicCastResolved", "SpellCastResolved"]);
function renderProgressionEvidenceOptions(state) {
  const used = new Set(state.activeCharacter?.progressionEvidenceEventIds ?? []);
  const events = (state.domainEvents || []).filter(event =>
    PROGRESSION_EVIDENCE_TYPES.has(event.type) && !used.has(event.id) &&
    (event.type !== "MixedDiceCheckResolved" || ["success", "partial", "automatic"].includes(event.data?.outcome))
  ).slice(-10);
  return '<option value="">Select unused recorded evidence</option>' + events.map(event =>
    '<option value="' + escapeHtml(event.id) + '">' + escapeHtml(event.summary || event.type) + ' · ' + escapeHtml(event.type) + '</option>'
  ).join("");
}
function renderWorldEvidenceOptions(state, usedEvidenceIds = [], allowedTypes = null) {
  const accepted = new Set(["MixedDiceCheckResolved", "WorldDiscoveryGenerated", "WorldTreasureClaimed", "TravelLegCompleted", "NpcRelationshipCreated", "NpcRelationshipEventRecorded", "FactionStandingChanged", "CraftingProjectCompleted", "EncounterEnded", "MajorMilestoneRecorded", "MagicCastResolved", "SpellCastResolved", "WorldSideQuestCompleted"]);
  const permitted = allowedTypes === null ? accepted : new Set((allowedTypes ?? []).filter(type => accepted.has(type)));
  const globallyUsed = new Set(state.activeCharacter?.progressionEvidenceEventIds ?? []);
  const events = (state.domainEvents || []).filter(event =>
    permitted.has(event.type) && !usedEvidenceIds.includes(event.id) && !globallyUsed.has(event.id) &&
    (event.type !== "MixedDiceCheckResolved" || ["success", "partial", "automatic"].includes(event.data?.outcome))
  ).slice(-10);
  return '<option value="">Select recorded evidence</option>' + events.map(event =>
    '<option value="' + escapeHtml(event.id) + '">' + escapeHtml(event.summary || event.type) + ' · ' + escapeHtml(event.type) + '</option>'
  ).join("");
}

function renderGeneratedWorldPanel(state, chapterActive) {
  const world = state.world;
  if (!world || !world.identity) return "";
  const knownLocations = (world.locations || []).filter(row => row.discovered === true || row.status === "discovered");
  const knownQuests = (world.sideQuests || []).filter(row => row.status !== "undiscovered");
  const knownFactions = (world.factions || []).filter(row => row.discovered === true);
  const knownRumors = (world.rumorLeads || []).filter(row => row.status === "discovered" && row.visibility === "discovered");
  const recent = (world.discoveries || []).slice(-6).reverse();
  const discoveryRows = recent.map(row => {
    let action = "";
    if (row.type === "location" && row.location) {
      action = '<button type="button" class="button small subtle" data-explore-world-location="' + escapeHtml(row.location.id) + '" ' + (chapterActive ? "" : "disabled") + '>Explore</button>';
    }
    if (row.type === "treasure") {
      const cache = (world.treasureCaches || []).find(item => item.id === row.id);
      if (cache?.status === "available") action = '<button type="button" class="button small primary" data-claim-world-treasure="' + escapeHtml(row.id) + '">Collect</button>';
      else if (cache?.status === "claimed") action = '<span class="small-muted">Collected</span>';
    }
    if (row.type === "encounter") {
      const generatedEncounter = (world.encounters || []).find(item => item.id === row.id);
      if (generatedEncounter?.status === "prepared") {
        action = '<button type="button" class="button small primary" data-start-world-encounter="' + escapeHtml(row.id) + '" ' + (chapterActive ? "" : "disabled") + '>Start encounter</button>';
      } else if (generatedEncounter?.status === "active") action = '<span class="small-muted">In combat</span>';
      else if (generatedEncounter?.status === "resolved") action = '<span class="small-muted">Resolved</span>';
    }
    if (row.type === "sideQuest") {
      const quest = (world.sideQuests || []).find(item => item.id === row.quest?.id);
      if (quest?.status === "discovered") action = '<button type="button" class="button small subtle" data-accept-world-quest="' + escapeHtml(quest.id) + '">Accept side quest</button>';
      else if (quest?.status === "active") action = '<span class="small-muted">Active</span>';
      else if (quest?.status === "completed") action = '<span class="small-muted">Completed</span>';
    }
    const currentStatus = row.type === "encounter" ? ((world.encounters || []).find(item => item.id === row.id)?.status || row.status) : row.type === "treasure" ? ((world.treasureCaches || []).find(item => item.id === row.id)?.status || row.status) : row.type === "sideQuest" ? ((world.sideQuests || []).find(item => item.id === row.quest?.id)?.status || row.status) : row.status;
    const stateLabel = currentStatus === "prepared" ? "Prepared; not started" : currentStatus === "available" ? "Available to collect" : currentStatus === "discovered" ? "Discovered" : currentStatus;
    return '<article class="world-discovery"><div><strong>' + escapeHtml(row.title) + '</strong><span class="small-muted"> · ' + escapeHtml(label(row.type)) + ' · ' + escapeHtml(stateLabel) + '</span><p>' + escapeHtml(row.summary) + '</p></div>' + action + '</article>';
  }).join("");
  const main = world.mainStory;
  const currentAct = main?.acts?.[main.currentActIndex ?? 0];
  const isFinalAct = Boolean(currentAct && main.currentActIndex === main.acts.length - 1);
  const mainEvidence = renderProgressionEvidenceOptions(state);
  const mainProgress = main?.status === "active" && currentAct && chapterActive
    ? '<form id="main-story-progress-form" class="inline-form"><label>Evidence from the campaign<select name="evidenceEventId" required>' + mainEvidence + '</select></label><label>How did this resolve the act?<input name="resolution" required maxlength="500" placeholder="Describe what the character uncovered or changed."></label>' +
      (isFinalAct ? '<label>Choose the ending<select name="endingPath" required>' + main.endingPaths.map(path => '<option value="' + escapeHtml(path) + '">' + escapeHtml(path) + '</option>').join("") + '</select></label>' : '') +
      '<button class="button small primary" type="submit">Complete current story act · 1 AP</button></form>'
    : main?.status === "completed" ? '<p class="small-muted">Main story completed. Ending: ' + escapeHtml(main.endingPath || "recorded") + '.</p>' : "";
  const activeQuestProgress = knownQuests.filter(quest => quest.status === "active").map(quest => {
    const objective = (quest.objectives || []).find(row => row.status === "active");
    if (!objective) return "";
    const permittedTypes = (objective.evidenceTypes ?? []).filter(type => (quest.evidenceConditions?.allowedTypes ?? []).includes(type));
    const options = renderWorldEvidenceOptions(state, quest.usedEvidenceEventIds || [], permittedTypes);
    return '<details class="tool-details"><summary>' + escapeHtml(quest.title) + '</summary><p><strong>Current objective:</strong> ' + escapeHtml(objective.description) + '</p><form data-quest-progress data-quest-id="' + escapeHtml(quest.id) + '" data-objective-id="' + escapeHtml(objective.id) + '" class="inline-form"><label>Recorded evidence<select name="evidenceEventId" required>' + options + '</select></label><label>How was it resolved?<input name="resolution" required maxlength="500" placeholder="Describe what the character accomplished."></label><button class="button small primary" type="submit">Complete objective</button></form></details>';
  }).join("");
  return '<section class="action-panel generated-world-panel">' +
    '<div class="panel-heading"><div><div class="eyebrow">YOUR GENERATED WORLD</div><h2>' + escapeHtml(world.identity.name) + '</h2></div><span class="free-action-tag">' + escapeHtml(label(world.identity.style)) + '</span></div>' +
    '<p>' + escapeHtml(world.identity.premise) + '</p>' +
    '<details class="tool-details"><summary>Main story · ' + escapeHtml(main?.title || "Campaign mystery") + '</summary>' +
      '<p><strong>Current chapter:</strong> ' + escapeHtml(currentAct?.title || (main?.status === "completed" ? "Completed" : "Not started")) + '</p>' +
      '<p>' + escapeHtml(currentAct?.objective || "The main story has reached its conclusion.") + '</p>' +
      mainProgress +
      '<small class="small-muted">Story progress requires a recorded campaign event and your confirmation. Each completed act awards 1 AP. The final act records the ending you choose.</small>' +
    '</details>' +
    '<details class="tool-details"><summary>Known places and side quests</summary>' +
      '<p><strong>Known places:</strong> ' + (knownLocations.length ? knownLocations.map(row => escapeHtml(row.name)).join(" · ") : "None recorded yet.") + '</p>' +
      '<p><strong>Known side quests:</strong> ' + (knownQuests.length ? knownQuests.map(row => escapeHtml(row.title) + " (" + escapeHtml(label(row.status)) + ")").join(" · ") : "No side quests discovered yet.") + '</p>' +
      '<p><strong>Known factions:</strong> ' + (knownFactions.length ? knownFactions.map(row => escapeHtml(row.name)).join(" · ") : "No factions encountered yet.") + '</p>' +
      '<p><strong>Rumor leads:</strong> ' + (knownRumors.length ? knownRumors.map(row => escapeHtml(row.title) + " — " + escapeHtml(row.clue)).join(" · ") : "No rumors have been uncovered yet.") + '</p>' +
      activeQuestProgress +
    '</details>' +
    '<form id="world-discovery-form" class="inline-form">' +
      '<label>Ask the Director to generate<select name="type">' +
        '<option value="location">A new place to explore</option><option value="sideQuest">A side-quest lead</option><option value="npc">A new character to meet</option><option value="faction">A faction to encounter</option><option value="rumor">A rumor or lead to investigate</option><option value="treasure">A hidden treasure cache</option><option value="encounter">A prepared encounter</option>' +
      '</select></label>' +
      '<button class="button small primary" type="submit" ' + (chapterActive ? "" : "disabled") + '>Generate discovery</button>' +
    '</form>' +
    '<div class="world-discoveries">' + (discoveryRows || '<p class="small-muted">No additional discoveries recorded yet. Explore, investigate, and ask what lies beyond the current scene.</p>') + '</div>' +
  '</section>';
}

function renderGame() {
  if (!selectedState) return renderHome();
  const s = selectedState, pc = s.activeCharacter;
  const skills = Object.entries(pc.skills).filter(([, rank]) => rank > 0).map(([name]) => name);
  const firstSkill = skills[0] ?? "Investigation";
  const journal = s.journal ?? [];
  const owned = pc.ownedAbilities ?? [];
  const capabilityProfile = characterCapabilitySummary(pc);
  const ownedSpecializations = capabilityProfile.specializations;
  const ownedSkillTechniques = capabilityProfile.skillTechniques;
  const active = s.chapter.active;
  const encounter = s.encounter?.active;
  const pcCombatant = encounter ? s.encounter.participants.find(actor=>actor.id===pc.id) : null;
  const pcCanUseMainAction = !encounter || (s.encounter.activeActorId===pc.id && pcCombatant?.actions.mainActionAvailable===true);
  const supplyUnits = s.abilityState?.supplyUnits ?? [];
  root.innerHTML = `
    <div class="game-shell">
      <header class="game-header"><div class="brand compact"><img src="/assets/lantern.svg" alt=""><div><div class="eyebrow">AI DUNGEON MASTER RPG</div><div class="brand-title">${escapeHtml(s.meta.name)}</div></div></div><div class="header-actions"><span class="save-indicator"><i></i> Saved locally · rev ${s.revision ?? selectedRevision}</span><button class="text-button" id="to-home">All campaigns</button></div></header>
      ${errorMessage ? `<div class="notice ${errorMessage.startsWith("Save/") ? "danger" : "warning"}" role="status">${escapeHtml(errorMessage)}</div>` : ""}
      <main class="game-layout">
        <aside class="sidebar">
          <section class="character-card"><div class="character-orb">${escapeHtml(pc.name.slice(0,1).toUpperCase())}</div><div class="eyebrow">YOUR PLAYER CHARACTER</div><h2>${escapeHtml(pc.name)}</h2><div class="character-role">${escapeHtml(ARCHETYPES[pc.archetype]?.label ?? pc.archetype)}</div><div class="character-setting">${escapeHtml(s.meta.setting)}</div><div class="stat-strip"><div><b>${pc.ap}</b><span>Unspent AP</span></div><div><b>${s.chapter.number}</b><span>Chapter</span></div><div><b>${s.worldTime.day}</b><span>World day</span></div></div><div class="starting-ability"><span>Starting ability</span><strong>${escapeHtml(pc.startingAbility)}</strong></div></section>
          <section class="side-panel"><div class="panel-heading"><h3>Attributes</h3><span>Core Die</span></div><div class="attribute-list">${Object.entries(pc.attributes).map(([name, rank]) => `<div><span>${escapeHtml(name)}</span><strong>Rank ${rank} · d${({1:4,2:6,3:8,4:10,5:12})[rank]}</strong></div>`).join("")}</div></section>
          <section class="side-panel"><div class="panel-heading"><h3>Skills</h3><span>Rank</span></div><div class="attribute-list">${Object.entries(pc.skills).filter(([,rank])=>rank>0).map(([name,rank])=>`<div><span>${escapeHtml(name)}</span><strong>${rank}</strong></div>`).join("")}</div></section>
          <section class="side-panel compact-state"><div class="panel-heading"><h3>World time</h3><span>Persistent</span></div><div class="time-value">Day ${s.worldTime.day} · ${String(s.worldTime.hour).padStart(2,"0")}:00</div><div class="small-muted">${s.worldTime.elapsedHours} hours elapsed · ${s.worldTime.watch} of day</div>${btn("advance-watch","Advance 4-hour Watch","subtle wide",Boolean(encounter)||s.travel.activeLeg?.status==="in-progress")}</section>
        </aside>
        <section class="play-column">
          <div class="scene-heading"><div><div class="eyebrow gold">${active ? `CHAPTER ${s.chapter.number} · ACTIVE` : `CHAPTER ${s.chapter.number} · PAUSED`}</div><h1>${escapeHtml(s.scene.title)}</h1><div class="scene-location">${escapeHtml(s.scene.location)}</div></div><div class="scene-state ${active ? "live" : "paused"}"><i></i>${active ? "In play" : "Paused"}</div></div>
          <div class="scene-brief"><div><span class="brief-label">IMMEDIATE OBJECTIVE</span><p>${escapeHtml(s.scene.objective)}</p></div>${s.scene.pressure ? `<div><span class="brief-label">PRESSURE</span><p>${escapeHtml(s.scene.pressure)}</p></div>` : ""}</div>
          ${renderGeneratedWorldPanel(s, active)}
          <div class="play-actions">${active ? btn("end-session","End chapter","subtle") : btn("start-session","Begin chapter","primary")}${btn("new-scene-toggle","New scene","subtle")}${encounter ? btn("end-encounter","End encounter","subtle") : btn("start-encounter","Start structured encounter","subtle")}</div>
          <details id="new-scene-details" class="tool-details"><summary>Set up a new scene</summary><form id="scene-form" class="inline-form"><label>Scene title<input name="title" required maxlength="140" placeholder="A Place to Stand"></label><label>Location<input name="location" list="world-location-options" maxlength="140" value="${escapeHtml(s.scene.location)}"></label><datalist id="world-location-options">${(s.world?.locations ?? []).filter(row => row.discovered === true || row.status === "discovered").map(row => `<option value="${escapeHtml(row.name)}"></option>`).join("")}</datalist><label>Immediate objective<input name="objective" required maxlength="500" placeholder="What is the immediate situation?" ></label><label>Pressure / stakes<input name="pressure" maxlength="500" placeholder="What makes this situation urgent?"></label><button class="button small primary">Begin scene</button></form></details>
          <section class="action-panel"><div class="panel-heading"><div><div class="eyebrow">PLAYER INTENT</div><h2>What do you do?</h2></div><span class="free-action-tag">Freeform actions</span></div><form id="action-form"><textarea name="action" required maxlength="3000" rows="3" placeholder="Describe exactly what your character attempts. You are not limited to suggested actions."></textarea><label class="stakes-field">What is at risk if this check fails?<input name="stakes" maxlength="600" placeholder="Time is running out; the tide may erase the trail."></label><div class="roll-controls"><label>Attribute<select name="attribute">${optionList(Object.keys(pc.attributes),"Awareness")}</select></label><label>Skill<select name="skill">${optionList(Object.keys(pc.skills),firstSkill)}</select></label><label>Difficulty<select name="difficulty">${DIFFICULTIES.map(x=>`<option value="${x}" ${selected(x,"moderate")}>${label(x)}</option>`).join("")}</select></label><label class="check-option"><input type="checkbox" name="partialAllowed"> Allow declared one-below partial result</label></div><div class="form-pair"><label>Specialization<select name="specializationId"><option value="">None</option>${ownedSpecializations.map(row=>"<option value=\""+escapeHtml(row.id)+"\">"+escapeHtml(row.name)+" · "+escapeHtml(row.skill)+"</option>").join("")}</select></label><label>Skill Technique<select name="skillTechniqueId"><option value="">None</option>${ownedSkillTechniques.map(row=>"<option value=\""+escapeHtml(row.id)+"\">"+escapeHtml(row.tier)+" · "+escapeHtml(row.name)+" ("+escapeHtml(row.skill)+")</option>").join("")}</select></label></div><div class="form-actions"><button type="button" id="record-action" class="button subtle" ${active && pcCanUseMainAction ? "" : "disabled"}>Record without a roll</button><button type="submit" class="button primary" ${active && pcCanUseMainAction ? "" : "disabled"}>Resolve check and save <span>↗</span></button></div><p class="microcopy">One Attribute Core Die + one Skill pool. The engine checks whether the target is mathematically possible before rolling. Stakes and partial outcomes should be established first.</p></form></section>
          ${renderCombatPanel(s)}
           ${renderMagicPanel(s)}
          <section class="journal-panel"><div class="panel-heading"><div><div class="eyebrow">CANONICAL CAMPAIGN JOURNAL</div><h2>What has happened</h2></div><span class="entry-count">${journal.length} entries</span></div><div class="journal-list">${renderJournal(journal)}</div></section>
        </section>
        <aside class="rightbar">
          <section class="side-panel"><div class="panel-heading"><h3>Campaign controls</h3><span>Save-safe</span></div><p class="small-muted">Every action is committed to local storage with a command ID. Reloading the app does not refresh abilities, time, or chapter limits.</p><div class="stack-buttons">${btn("award-ap-toggle","Award progression AP","subtle wide")}${btn("npc-toggle","Add / track NPC","subtle wide")}${btn("note-toggle","Add journal note","subtle wide")}${btn("milestone-toggle","Record major milestone","subtle wide")}</div>
            <div id="award-ap-panel" class="hidden-form"><form id="award-ap-form"><label>AP amount<select name="amount"><option>1</option><option>2</option><option>3</option></select></label><label>Meaningful progress reason<input name="reason" required maxlength="400" placeholder="Secured the river crossing"></label><label>Recorded campaign evidence<select name="evidenceEventId" required>${renderProgressionEvidenceOptions(s)}</select></label><button class="button primary small">Award AP</button></form></div>
            <div id="npc-panel" class="hidden-form"><form id="npc-form"><label>NPC name<input name="name" required maxlength="120" placeholder="Mara, the ferryman"></label><label>Role<input name="role" maxlength="80" value="Potential ally"></label><label class="inline-check"><input type="checkbox" name="willing"> Currently willing</label><label class="inline-check"><input type="checkbox" name="capable"> Capable in combat</label><label>Known spell IDs (comma-separated)<input name="knownSpells" maxlength="300" placeholder="ember_bolt, spellbreak"></label><label class="inline-check"><input type="checkbox" name="magicAuthorized"> Recognized magical authority authorizes this NPC</label><label class="inline-check"><input type="checkbox" name="magicException"> Exceptional opportunity permits forbidden magic</label><label>Authority / exception record<input name="magicAuthorityRecord" maxlength="300" placeholder="License, sponsor, or exceptional circumstance"></label><div class="form-pair"><label>Intellect Rank<select name="spellIntellect"><option >1</option><option selected>2</option><option >3</option><option >4</option><option >5</option></select></label><label>Resolve Rank<select name="spellResolve"><option >1</option><option selected>2</option><option >3</option><option >4</option><option >5</option></select></label></div><label>Spellcasting Skill Rank<select name="spellcastingRank"><option selected>0</option><option >1</option><option >2</option><option >3</option><option >4</option><option >5</option><option >6</option></select></label><div class="form-pair"><label>Starting range<select name="rangeFromPc"><option>Engaged</option><option selected>Close</option><option>Near</option><option>Far</option><option>Distant</option></select></label><label>Behavior<select name="behavior"><option value="aggressive">Aggressive</option><option value="defensive">Defensive</option><option value="withdraw">Withdraw</option></select></label></div><div class="form-pair"><label>Passive Guard<select name="passiveGuard"><option>0</option><option selected>1</option><option>2</option><option>3</option><option>4</option></select></label><label>Armor Protection<select name="armorProtection"><option selected>0</option><option>1</option><option>2</option></select></label></div><button class="button primary small">Add NPC</button></form></div>
            <div id="note-panel" class="hidden-form"><form id="note-form"><label>Campaign note<textarea name="text" rows="3" required maxlength="4000" placeholder="An important clue, promise, or unresolved question…"></textarea></label><button class="button primary small">Save note</button></form></div>
            <div id="milestone-panel" class="hidden-form"><form id="milestone-form"><label>Major milestone<input name="description" required maxlength="500" placeholder="The harbor factions agreed to a truce"></label><label>Recorded campaign evidence<select name="evidenceEventId" required>${renderProgressionEvidenceOptions(s)}</select></label><label class="inline-check"><input type="checkbox" name="confirmed" required> This milestone occurred in play</label><button class="button primary small">Record milestone</button></form></div>
          </section>
          <section class="side-panel"><div class="panel-heading"><h3>Structured encounter</h3><span>${encounter ? `Round ${s.encounter.round}` : "Not active"}</span></div><p class="small-muted">Theater-of-the-mind is the default. NPCs are tracked separately and never become extra PCs.</p>${encounter ? `<div class="tool-inline"><label>Opening created by a resolved PC action<input id="opening-description" placeholder="The guard is distracted by the bell"></label>${btn("create-opening","Record clear opening","subtle wide")}</div>` : `<div class="small-muted">Start an encounter when initiative and structured actions matter.</div>`}</section>
          ${renderResourceAndTravelPanel(s)}
          ${renderCraftingPanel(s)}
          ${renderSocialPanel(s)}
          <section class="side-panel"><div class="panel-heading"><h3>Progression & abilities</h3><span>${pc.ap} AP available</span></div>
            <div class="small-muted">Starting package: <strong>${escapeHtml(pc.startingAbility)}</strong></div><div class="owned-abilities">${owned.length ? owned.map(x=>`<span>${escapeHtml(label(x))}</span>`).join("") : `<span>None purchased</span>`}</div>
            <details class="progress-details"><summary>Advance an Attribute or Skill</summary><form id="advance-attribute-form" class="hidden-form visible"><label>Attribute<select name="attribute">${optionList(ATTRIBUTES, "Might")}</select></label><label>New Attribute Feature (required at Rank 3–5)<select name="featureChoice"><option value="">Choose a published feature</option>${ATTRIBUTE_FEATURE_CATALOGUE.map(row=>"<option value=\""+escapeHtml(row.id)+"\">"+escapeHtml(row.attribute)+" "+row.rank+" · "+escapeHtml(row.name)+"</option>").join("")}</select></label><button class="button small primary">Advance Attribute</button></form><form id="advance-skill-form" class="hidden-form visible"><label>Skill<select name="skill">${optionList(Object.keys(pc.skills), firstSkill)}</select></label><label>Technique choice (required at Rank 4 and 6)<select name="techniqueChoice"><option value="">Choose a published Rank 4/6 technique</option>${SKILL_TECHNIQUE_CATALOGUE.map(row=>"<option value=\""+escapeHtml(row.name)+"\">"+escapeHtml(row.skill)+" · "+escapeHtml(row.tier)+" · "+escapeHtml(row.name)+"</option>").join("")}</select></label><button class="button small primary">Advance Skill</button></form></details><form id="specialization-buy-form" class="hidden-form visible"><label>New Specialization · 4 AP<select name="specializationId">${SPECIALIZATION_CATALOGUE.filter(row=>!ownedSpecializations.some(ownedRow=>ownedRow.id===row.id)).map(row=>"<option value=\""+escapeHtml(row.id)+"\" "+(pc.skills[row.skill]<1?"disabled":"")+">"+escapeHtml(row.name)+" · "+escapeHtml(row.skill)+(pc.skills[row.skill]<1?" · requires Rank 1":"")+"</option>").join("")}</select></label><button class="button subtle small">Purchase Specialization</button></form><details class="progress-details"><summary>Character capabilities · ${capabilityProfile.total} recorded</summary><div class="small-muted"><b>Attribute Features</b>${capabilityProfile.attributeFeatures.map(row=>"<p>"+escapeHtml(row.attribute)+" "+row.rank+" · "+escapeHtml(row.name)+"</p>").join("")}<b>Skill Techniques</b>${ownedSkillTechniques.map(row=>"<p>"+escapeHtml(row.skill)+" · "+escapeHtml(row.tier)+" · "+escapeHtml(row.name)+"</p>").join("")}<b>Specializations</b>${ownedSpecializations.map(row=>"<p>"+escapeHtml(row.name)+" · "+escapeHtml(row.skill)+"<small>"+escapeHtml(row.scope)+" Die upgrade capped at d12; distinct technique: "+escapeHtml(row.techniqueName)+"</small></p>").join("")}</div></details>
            <div class="ability-buy"><label for="ability-choice">Ability catalogue</label><select id="ability-choice">${ABILITY_CATALOGUE.map(item=>`<option value="${item.id}">${escapeHtml(item.name)} · Tier ${item.tier} · ${item.costAP} AP</option>`).join("")}</select><button id="preview-ability" class="button subtle wide small">Review requirements</button><div id="ability-purchase-preview"></div></div>
            ${owned.includes("coordinatedAssault") && encounter ? `<div class="tool-inline"><label>Existing feature<select id="feature-kind"><option value="lever">Lever</option><option value="barrier">Barrier</option><option value="obstruction">Obstruction</option><option value="line_of_sight">Line of sight</option><option value="other_environmental">Other environmental feature</option></select></label>${btn("activate-coordinated","Use Solo Tempo Follow-Through","subtle wide")}</div>` : ""}
          </section>

          ${owned.length ? `<section class="side-panel ability-use-panel"><div class="panel-heading"><h3>Activate a purchased ability</h3><span>${owned.length} owned</span></div><form id="character-ability-form" class="inline-form"><label>Purchased ability<select name="abilityId">${ABILITY_CATALOGUE.filter(item=>owned.includes(item.id)).map(item=>`<option value="${item.id}">${escapeHtml(item.name)} · ${escapeHtml(item.family)}</option>`).join("")}</select></label><label>Ability request (JSON)<textarea name="request" rows="5" required spellcheck="false" placeholder='{"action":"...","targetId":"..."}'>{}</textarea></label><button class="button primary small">Activate ability</button></form><p class="microcopy">Use the action and fields documented for the selected ability. Requests must reference campaign records, carried items, known spells, or established NPCs and factions. Successful use is saved to the campaign journal. Abilities do not roll dice or bypass subsystem costs.</p></section>` : ""}
          ${renderDirectorPanel(s)}
        </aside>
      </main>
      <footer class="game-footer"><span>One PC · NPC autonomy · Mixed dice · Theater of the Mind</span><span>${escapeHtml(s.meta.rulesVersion)} · local IndexedDB</span></footer>
    </div>`;
  bindGameEvents();
}

function bindGameEvents() {
  document.getElementById("begin-spell-ritual-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("beginSpellRitual",{spellId:d.get("spellId"),targetId:d.get("targetId"),availableComponents:d.getAll("components"),stakes:d.get("stakes"),authorizationConfirmed:d.has("authorizationConfirmed"),exceptionConfirmed:d.has("exceptionConfirmed"),authorityRecord:d.get("authorityRecord")});
  });
  document.getElementById("ritual-stage-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("completeSpellRitualStage",{ritualId:selectedState.magicState.pendingRitualId,sitePrepared:d.has("sitePrepared"),materialsProvided:d.has("materialsProvided")});
  });
  document.getElementById("ritual-next-form")?.addEventListener("submit",event=>{
    event.preventDefault();runCommand("beginNextSpellRitualStage",{ritualId:selectedState.magicState.pendingRitualId});
  });
  document.getElementById("ritual-protect-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("protectSpellRitualCheckpoint",{ritualId:selectedState.magicState.pendingRitualId,stageId:d.get("stageId")});
  });
  document.getElementById("ritual-interrupt-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("interruptSpellRitual",{ritualId:selectedState.magicState.pendingRitualId,severity:d.get("severity"),tag:d.get("tag"),cause:d.get("cause")});
  });
  document.getElementById("ritual-abandon-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("abandonSpellRitual",{ritualId:selectedState.magicState.pendingRitualId,reason:d.get("reason")});
  });

  document.getElementById("resolve-magic-risk-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("resolveMagicRisk",{riskId:d.get("riskId"),resolution:d.get("resolution")});
  });
  document.getElementById("magic-setting-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("setMagicSettingProfile",{profileId:d.get("profileId")});
  });
  document.getElementById("unlock-magic-tradition-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("unlockMagicTradition",{traditionId:d.get("traditionId")});
  });
  document.getElementById("learn-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("learnSpell",{spellId:d.get("spellId"),acquisition:d.get("acquisition"),sourceType:d.get("sourceType"),sourceQuality:d.get("sourceQuality"),authorizationConfirmed:d.has("authorizationConfirmed"),exceptionConfirmed:d.has("exceptionConfirmed"),authorityRecord:d.get("authorityRecord")});
  });
  document.getElementById("define-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    try{runCommand("defineSpell",{spell:JSON.parse(d.get("spellJson"))});}
    catch(error){errorMessage="Invalid spell JSON: "+error.message;renderGame();}
  });
  document.getElementById("begin-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("beginSpellCast",{casterId:selectedState.encounter?.active?selectedState.encounter.activeActorId:selectedState.activeCharacter.id,spellId:d.get("spellId"),targetId:d.get("targetId"),injuryId:d.get("injuryId"),defenseMode:d.get("defenseMode"),availableComponents:d.getAll("components"),stakes:d.get("stakes"),authorizationConfirmed:d.has("authorizationConfirmed"),exceptionConfirmed:d.has("exceptionConfirmed"),authorityRecord:d.get("authorityRecord")});
  });
  document.getElementById("resolve-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("resolveSpellCast",{castId:selectedState.magicState.pendingCast?.id,surgeOption:d.get("surgeOption")||undefined});
  });
  document.getElementById("interrupt-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("interruptSpellCast",{severity:d.get("severity"),cause:d.get("cause")});
  });
  document.getElementById("interrupt-sustained-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("interruptSustainedSpell",{casterId:selectedState.activeCharacter.id,severity:d.get("severity"),cause:d.get("cause")});
  });
  document.getElementById("counter-spell-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("counterSpell",{countererId:selectedState.activeCharacter.id,spellId:d.get("spellId"),availableComponents:d.getAll("components"),authorizationConfirmed:d.has("authorizationConfirmed"),exceptionConfirmed:d.has("exceptionConfirmed"),authorityRecord:d.get("authorityRecord")});
  });
  document.getElementById("recover-strain-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("recoverStrain",{hours:Number(d.get("hours")),quiet:d.has("quiet"),uninterrupted:d.has("uninterrupted"),safeLongRest:d.has("safeLongRest")});
  });

  document.getElementById("to-home")?.addEventListener("click", renderHome);
  document.getElementById("start-session")?.addEventListener("click", () => runCommand("startSession"));
  document.getElementById("end-session")?.addEventListener("click", () => runCommand("endSession"));
  document.getElementById("advance-watch")?.addEventListener("click", () => runCommand("advanceWatch", { watches: 1, watchId: crypto.randomUUID() }));
  document.getElementById("start-encounter")?.addEventListener("click", () => runCommand("startEncounter", { pcInitiativeApproach:document.getElementById("pc-initiative-approach")?.value ?? "aware" }));
  document.getElementById("end-encounter")?.addEventListener("click", () => runCommand("endEncounter"));
  document.getElementById("create-opening")?.addEventListener("click", () => runCommand("createOpening", { description: document.getElementById("opening-description")?.value }));
  document.getElementById("combat-profile-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("configureCombatProfile",{gearDescription:d.get("gearDescription"),passiveGuard:Number(d.get("passiveGuard")),shieldGuardBonus:Number(d.get("shieldGuardBonus")),armorProtection:Number(d.get("armorProtection"))});
  });
  document.getElementById("pc-attack-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    const profiles={
      light:{name:"Light weapon",impact:1,damageType:"physical",range:"melee"},
      standard:{name:"Standard weapon",impact:2,damageType:"physical",range:"melee"},
      heavy:{name:"Heavy weapon",impact:3,damageType:"physical",range:"melee"},
      bow:{name:"Bow",impact:2,damageType:"physical",range:"ranged"},
    };
    runCommand("combatAttack",{
      attackerId:selectedState.encounter.activeActorId,targetId:d.get("targetId"),weapon:profiles[d.get("weaponProfile")],
      attribute:d.get("attribute"),skill:d.get("skill"),defenseMode:d.get("defenseMode"),defenseAttribute:d.get("defenseAttribute"),
      specializationId:d.get("specializationId")||undefined,scopeEvidence:d.get("scopeEvidence")||undefined,
      bodyArea:d.get("bodyArea"),injuryTags:d.get("injuryTags").split(",").map(x=>x.trim()).filter(Boolean),affectedSkills:d.get("affectedSkills").split(",").map(x=>x.trim()).filter(Boolean),stakes:d.get("stakes"),deteriorationMechanism:d.get("deteriorationMechanism"),
      lethalStakesAcknowledged:d.has("lethalStakesAcknowledged"),
      ammunitionItemId:d.get("ammunitionItemId")||undefined,ammunitionOperationId:d.get("ammunitionItemId")?crypto.randomUUID():undefined,
    });
  });
  document.getElementById("npc-turn-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("resolveNpcTurn",{defenseMode:d.get("defenseMode"),stakes:d.get("stakes"),bodyArea:d.get("bodyArea"),affectedSkills:[d.get("affectedSkill")].filter(Boolean),deteriorationMechanism:d.get("deteriorationMechanism"),lethalStakesAcknowledged:d.has("lethalStakesAcknowledged")});
  });
  document.getElementById("combat-move-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("moveCombatant",{actorId:selectedState.encounter.activeActorId,targetId:d.get("targetId"),direction:d.get("direction")});
  });
  document.getElementById("combat-quick-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("combatQuickInteraction",{actorId:selectedState.encounter.activeActorId,description:d.get("description")});
  });
  document.getElementById("advance-combat-turn")?.addEventListener("click",()=>runCommand("advanceCombatTurn",{}));
  document.getElementById("injury-care-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);const selectedOption=event.currentTarget.elements.injuryId.selectedOptions[0];
    runCommand("treatInjury",{targetId:selectedOption?.dataset.target??selectedState.activeCharacter.id,injuryId:d.get("injuryId"),attribute:d.get("attribute"),toolsAvailable:d.has("toolsAvailable"),stakes:d.get("stakes"),currentIntervalId:d.get("currentIntervalId"),dangerPresent:d.has("dangerPresent")});
  });
  document.getElementById("injury-interval-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);const selectedOption=event.currentTarget.elements.injuryId.selectedOptions[0];
    runCommand("advanceInjuryInterval",{targetId:selectedOption?.dataset.target??selectedState.activeCharacter.id,injuryId:d.get("injuryId"),intervalId:d.get("intervalId"),credibleDanger:d.has("credibleDanger"),definitiveControl:d.has("definitiveControl")});
  });
  document.getElementById("injury-recovery-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);const selectedOption=event.currentTarget.elements.injuryId.selectedOptions[0];
    const targetId=selectedOption?.dataset.target??selectedState.activeCharacter.id;const base={targetId,injuryId:d.get("injuryId")};
    if(d.get("recoveryType")==="rest") runCommand("applyRestRecovery",{...base,safeRest:d.has("safeRest"),basicCare:d.has("basicCare")});
    else if(d.get("recoveryType")==="medicine") runCommand("applyMedicineRecovery",{...base,toolsAvailable:d.has("toolsAvailable"),attribute:"Intellect"});
    else runCommand("provideMinorCare",{...base,basicCare:d.has("basicCare")});
  });

  document.getElementById("ask-ai-director")?.addEventListener("click", () => { askDirectorForLatestAction(); });
  document.querySelectorAll("[data-director-choice]")?.forEach(button => button.addEventListener("click", () => {
    const current = latestDirectorAction(selectedState);
    const choice = current.narration?.details?.choices?.[Number(button.dataset.directorChoice)];
    const field = document.querySelector('#action-form textarea[name="action"]');
    if (field && choice) { field.value = choice.approach; field.focus(); }
  }));
  document.getElementById("apply-director-check")?.addEventListener("click", applyDirectorSuggestedCheck);
  document.getElementById("new-scene-toggle")?.addEventListener("click", () => { const el = document.getElementById("new-scene-details"); el.open = !el.open; });
  document.getElementById("scene-form")?.addEventListener("submit", event => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    runCommand("beginScene", { title: data.get("title"), location: data.get("location"), objective: data.get("objective"), pressure: data.get("pressure"), confirmTransition: true });
  });
  document.getElementById("world-discovery-form")?.addEventListener("submit", event => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    runCommand("generateWorldDiscovery", { type: data.get("type") });
  });
  document.querySelectorAll("[data-start-world-encounter]").forEach(button => button.addEventListener("click", () => runCommand("startWorldEncounter", { encounterId: button.dataset.startWorldEncounter })));
  document.querySelectorAll("[data-explore-world-location]").forEach(button => button.addEventListener("click", () => {
    const location = selectedState?.world?.locations?.find(row => row.id === button.dataset.exploreWorldLocation);
    if (!location) return;
    runCommand("beginScene", { title: "Exploring " + location.name, location: location.name, objective: "Explore this newly discovered place and learn what is happening here.", pressure: "Unknown dangers and opportunities may be present.", confirmTransition: true });
  }));
  document.querySelectorAll("[data-claim-world-treasure]").forEach(button => button.addEventListener("click", () => runCommand("claimWorldTreasure", { discoveryId: button.dataset.claimWorldTreasure })));
  document.querySelectorAll("[data-accept-world-quest]").forEach(button => button.addEventListener("click", () => runCommand("acceptWorldQuest", { questId: button.dataset.acceptWorldQuest })));
  document.getElementById("main-story-progress-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(event.currentTarget);
    runCommand("advanceMainStory", {
      confirmed: true, evidenceEventId: d.get("evidenceEventId"),
      resolution: d.get("resolution"),
      ...(d.get("endingPath") ? { endingPath: d.get("endingPath") } : {}),
    });
  });
  document.querySelectorAll("[data-quest-progress]").forEach(form => form.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(form);
    runCommand("completeWorldQuestObjective", {
      questId: form.dataset.questId, objectiveId: form.dataset.objectiveId,
      confirmed: true, evidenceEventId: d.get("evidenceEventId"), resolution: d.get("resolution"),
    });
  }));
  document.getElementById("action-form")?.addEventListener("submit", event => { event.preventDefault(); const data = new FormData(event.currentTarget); runAction(data, true); });
  document.getElementById("record-action")?.addEventListener("click", () => { const form = document.getElementById("action-form"); runAction(new FormData(form), false); });
  document.getElementById("award-ap-toggle")?.addEventListener("click", () => togglePanel("award-ap-panel"));
  document.getElementById("npc-toggle")?.addEventListener("click", () => togglePanel("npc-panel"));
  document.getElementById("note-toggle")?.addEventListener("click", () => togglePanel("note-panel"));
  document.getElementById("milestone-toggle")?.addEventListener("click", () => togglePanel("milestone-panel"));
  document.getElementById("award-ap-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("awardAP", { amount:Number(d.get("amount")), reason:d.get("reason"), evidenceEventId:d.get("evidenceEventId") }); });
  document.getElementById("npc-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d=new FormData(event.currentTarget); const capable=d.has("capable");
    const combat=capable?{
      rangeFromPc:d.get("rangeFromPc"),behavior:d.get("behavior"),passiveGuard:Number(d.get("passiveGuard")),armorProtection:Number(d.get("armorProtection")),
    }:null;
    runCommand("addNpc", { name:d.get("name"), role:d.get("role"), willing:d.has("willing"), capable, combat, knownSpells:String(d.get("knownSpells")??"").split(",").map(x=>x.trim()).filter(Boolean), magicAuthorization:{authorizationConfirmed:d.has("magicAuthorized"),exceptionConfirmed:d.has("magicException"),authorityRecord:d.get("magicAuthorityRecord")}, attributes:{Intellect:Number(d.get("spellIntellect")),Resolve:Number(d.get("spellResolve"))}, skills:{"Spellcasting":Number(d.get("spellcastingRank"))} });
  });
  document.getElementById("note-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("addJournalNote", { text:d.get("text") }); });
  document.getElementById("milestone-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("markMilestone", { description:d.get("description"), confirmed:d.has("confirmed"), evidenceEventId:d.get("evidenceEventId") }); });
  document.querySelectorAll("[data-damage-item]")?.forEach(button=>button.addEventListener("click",()=>runCommand("damageInventoryItem",{itemId:button.dataset.damageItem,operationId:crypto.randomUUID(),reason:"Damage recorded from the campaign fiction."})));
  document.getElementById("craft-workspace-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("recordCraftingWorkspace",{level:d.get("level"),location:d.get("location"),details:d.get("details")});});
  document.getElementById("craft-learn-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("learnCraftingRecipe",{recipeId:d.get("recipeId"),source:d.get("source")});});
  document.getElementById("craft-project-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("createCraftingProject",{projectId:crypto.randomUUID(),recipeId:d.get("recipeId"),name:d.get("name"),targetItemId:d.get("targetItemId")||undefined,qualityChoices:String(d.get("qualityChoices")??"").split(",").map(x=>x.trim()).filter(Boolean),riskAccepted:d.has("riskAccepted"),riskDescription:d.get("riskDescription")});});
  document.querySelectorAll("[data-craft-start]")?.forEach(button=>button.addEventListener("click",()=>runCommand("startCraftingProject",{projectId:button.dataset.craftStart})));
  document.querySelectorAll("[data-craft-pause]")?.forEach(button=>button.addEventListener("click",()=>runCommand("pauseCraftingProject",{projectId:button.dataset.craftPause,reason:"Work paused by the player."})));
  document.querySelectorAll("[data-craft-resume]")?.forEach(button=>button.addEventListener("click",()=>runCommand("resumeCraftingProject",{projectId:button.dataset.craftResume})));
  document.querySelectorAll("[data-craft-abandon]")?.forEach(button=>button.addEventListener("click",()=>runCommand("abandonCraftingProject",{projectId:button.dataset.craftAbandon,reason:"Project abandoned by the player."})));
  document.querySelectorAll("[data-craft-work]")?.forEach(form=>form.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("craftingWorkSession",{projectId:form.dataset.craftWork,workSessionId:crypto.randomUUID(),operationId:crypto.randomUUID(),attribute:d.get("attribute"),qualityReward:d.get("qualityReward")||undefined,complication:d.get("complication")});}));
  document.getElementById("inventory-add-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("addInventoryItem",{itemId:crypto.randomUUID(),name:d.get("name"),category:d.get("category"),bulk:Number(d.get("bulk")),quantity:Number(d.get("quantity")),quality:d.get("quality"),description:d.get("description"),materialType:d.get("materialType")||undefined,materialGrade:d.get("materialGrade"),toolKind:d.get("toolKind")||undefined,equipped:d.has("equipped")});});
  document.querySelectorAll("[data-consume-item]")?.forEach(button=>button.addEventListener("click",()=>runCommand("consumeInventoryItem",{itemId:button.dataset.consumeItem,quantity:1,operationId:crypto.randomUUID()})));
  document.querySelectorAll("[data-equip-item]")?.forEach(button=>button.addEventListener("click",()=>runCommand("setInventoryItemEquipped",{itemId:button.dataset.equipItem,equipped:button.dataset.equipped!=="true"})));
  document.getElementById("currency-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("adjustCurrency",{delta:Number(d.get("delta")),reason:d.get("reason"),operationId:crypto.randomUUID()});});
  document.getElementById("supply-adjust-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("adjustExpeditionSupply",{supplyType:d.get("supplyType"),delta:Number(d.get("delta")),operationId:crypto.randomUUID()});});
  document.getElementById("travel-prepare-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("prepareTravelLeg",{travelLegId:crypto.randomUUID(),origin:d.get("origin"),destination:d.get("destination"),estimatedWatches:Number(d.get("estimatedWatches")),dailySupplyMultiplier:Number(d.get("dailySupplyMultiplier")),terrain:d.get("terrain"),weather:d.get("weather"),pace:d.get("pace")});});
  document.getElementById("start-travel")?.addEventListener("click",()=>runCommand("startTravelLeg",{}));
  document.getElementById("advance-travel-watch")?.addEventListener("click",()=>runCommand("advanceTravelWatch",{watches:1,watchId:crypto.randomUUID()}));
  document.getElementById("interrupt-travel")?.addEventListener("click",()=>runCommand("interruptTravel",{reason:"The journey is interrupted by the current situation."}));
  document.getElementById("resume-travel")?.addEventListener("click",()=>runCommand("resumeTravel",{}));
  document.getElementById("complete-travel")?.addEventListener("click",()=>runCommand("completeTravelLeg",{earlyCompletion:true,reason:"The route was concluded or abandoned here."}));
  document.getElementById("travel-check-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("resolveTravelCheck",{role:d.get("role"),attribute:d.get("attribute"),skill:d.get("skill"),difficulty:d.get("difficulty"),stakes:d.get("stakes"),complication:d.get("complication")});});
  document.getElementById("travel-hazard-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("recordTravelHazard",{title:d.get("title"),description:d.get("description"),severity:d.get("severity")});});
  document.getElementById("take-rest-form")?.addEventListener("submit",event=>{event.preventDefault();const d=new FormData(event.currentTarget);runCommand("takeRest",{restId:crypto.randomUUID(),hours:Number(d.get("hours")),foodSource:d.get("foodSource"),safe:d.has("safe"),uninterrupted:d.has("uninterrupted"),basicCare:d.has("basicCare")});});

  const socialList = value => String(value ?? "").split(",").map(x=>x.trim()).filter(Boolean);
  document.getElementById("social-relationship-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    const contact = d.get("contactRole")?.trim() && d.get("contactAccess")?.trim()
      ? {role:d.get("contactRole"),access:d.get("contactAccess"),willingness:d.get("contactWillingness"),cost:d.get("contactCost")} : undefined;
    const obligations=d.get("initialObligation")?.trim()?[{description:d.get("initialObligation"),direction:d.get("initialObligationDirection")}]:[];const knowledge=d.get("knownFact")?.trim()&&d.get("knownFactSource")?.trim()?[{fact:d.get("knownFact"),source:d.get("knownFactSource"),visibility:d.get("knownFactVisibility")}]:[];
    runCommand("createNpcRelationship",{npcId:d.get("npcId"),attitude:Number(d.get("attitude")),trust:Number(d.get("trust")),motives:socialList(d.get("motives")),limits:socialList(d.get("limits")),contact,obligations,knowledge});
  });
  document.getElementById("social-relationship-event-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    const resolved=d.get("resolveObligation")?String(d.get("resolveObligation")).split("__obligation__"):[];const relationshipId=resolved[0]||d.get("relationshipId");const knowledge=d.get("knowledgeFact")?.trim()&&d.get("knowledgeSource")?.trim()?{fact:d.get("knowledgeFact"),source:d.get("knowledgeSource"),visibility:d.get("knowledgeVisibility")}:undefined;
    runCommand("recordNpcRelationshipEvent",{relationshipId,event:d.get("event"),reason:d.get("reason"),sourceEventId:d.get("sourceEventId"),motivePlayerKnown:d.has("motivePlayerKnown"),limitPlayerKnown:d.has("limitPlayerKnown"),attitudeDelta:Number(d.get("attitudeDelta")),trustDelta:Number(d.get("trustDelta")),obligation:d.get("obligation")?.trim()?{description:d.get("obligation"),direction:d.get("obligationDirection")}:undefined,resolveObligationId:resolved[1],knowledge,addMotive:d.get("addMotive")?.trim()||undefined,addLimit:d.get("addLimit")?.trim()||undefined});
  });
  document.getElementById("social-faction-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget), asset=d.get("assetDescription")?.trim();
    runCommand("recordFaction",{name:d.get("name"),identity:d.get("identity"),goals:d.get("goals"),methods:d.get("methods"),reach:d.get("reach"),publicReputation:d.get("publicReputation"),leadership:socialList(d.get("leadership")),internalGroups:socialList(d.get("internalGroups")),rivalries:socialList(d.get("rivalries")),constraints:socialList(d.get("constraints")),vulnerabilities:socialList(d.get("vulnerabilities")),knownRelationships:socialList(d.get("knownRelationships")),memberNpcIds:d.getAll("memberNpcIds"),assets:asset?[{type:d.get("assetType"),description:asset}]:[]});
  });
  document.getElementById("social-faction-update-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget),payload={factionId:d.get("factionId"),sourceEventId:d.get("sourceEventId"),reason:d.get("reason")};
    for(const key of ["identity","publicReputation","goals","methods"])if(d.get(key)?.trim())payload[key]=d.get(key).trim();
    if(d.get("reach"))payload.reach=d.get("reach");
    for(const key of ["leadership","internalGroups","rivalries","constraints","vulnerabilities","knownRelationships"])if(d.get(key)?.trim())payload[key]=socialList(d.get(key));
    const assetDescription=d.get("assetDescription")?.trim();if(assetDescription){const existing=selectedState.factions.find(row=>row.id===payload.factionId)?.assets??[];payload.assets=[...existing,{type:d.get("assetType"),description:assetDescription}];}
    payload.memberNpcIds=d.getAll("memberNpcIds");runCommand("updateFactionProfile",payload);
  });
  document.getElementById("social-standing-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("setFactionStanding",{factionId:d.get("factionId"),value:Number(d.get("value")),sourceEventId:d.get("sourceEventId"),reason:d.get("reason"),extraordinaryEvent:d.has("extraordinaryEvent")});
  });
  document.getElementById("social-leverage-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget),targetValue=String(d.get("target")),separator=targetValue.indexOf(":"),targetType=targetValue.slice(0,separator),targetId=targetValue.slice(separator+1);
    runCommand("recordLeverage",{leverageId:crypto.randomUUID(),targetType,targetId,description:d.get("description"),source:d.get("source"),sourceEventId:d.get("sourceEventId"),recognizedBy:[targetId],supportedRequest:d.get("supportedRequest"),visibility:d.get("visibility")});
  });
  document.getElementById("social-leverage-use-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("applyLeverage",{leverageId:d.get("leverageId"),request:d.get("request"),effect:d.get("effect"),outcome:d.get("outcome"),reason:d.get("reason"),obligation:d.get("obligation")});
  });
  document.getElementById("social-clock-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("createGoalClock",{clockId:crypto.randomUUID(),factionId:d.get("factionId")||undefined,name:d.get("name"),goal:d.get("goal"),segments:Number(d.get("segments")),visibleSigns:socialList(d.get("visibleSigns")),nextMilestone:d.get("nextMilestone"),completionOutcome:d.get("completionOutcome")});
  });
  document.getElementById("social-clock-advance-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("advanceGoalClock",{clockId:d.get("clockId"),triggerEventId:d.get("triggerEventId"),segments:Number(d.get("segments")),majorBreakthrough:d.has("majorBreakthrough"),explanation:d.get("explanation")});
  });
  document.getElementById("social-faction-turn-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("recordFactionTurn",{factionId:d.get("factionId"),intervalId:d.get("intervalId"),sourceEventId:d.get("sourceEventId"),action:d.get("action"),rationale:d.get("rationale"),outcome:d.get("outcome")});
  });
  document.getElementById("social-check-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("resolveSocialCheck",{npcId:d.get("npcId"),factionId:d.get("factionId")||undefined,attribute:d.get("attribute"),skill:d.get("skill"),difficulty:d.get("difficulty"),request:d.get("request"),otherSideWants:d.get("otherSideWants"),otherSideFears:d.get("otherSideFears"),offer:d.get("offer"),riskThreat:d.get("riskThreat"),stakes:d.get("stakes"),successConsequence:d.get("successConsequence"),partialConsequence:d.get("partialConsequence"),failureConsequence:d.get("failureConsequence"),limitsConcern:d.get("limitsConcern"),approachKey:d.get("approachKey"),partialAllowed:d.has("partialAllowed"),opposed:d.has("opposed"),coreLimitConflict:d.has("coreLimitConflict")});
  });

  document.getElementById("advance-attribute-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(event.currentTarget);
    runCommand("advanceAttribute", { attribute:d.get("attribute"), featureChoice:d.get("featureChoice") });
  });
  document.getElementById("advance-skill-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(event.currentTarget);
    runCommand("advanceSkill", { skill:d.get("skill"), ...(d.get("techniqueChoice") ? {techniqueChoice:d.get("techniqueChoice")} : {}) });
  });
  document.getElementById("specialization-buy-form")?.addEventListener("submit",event=>{
    event.preventDefault();const d=new FormData(event.currentTarget);
    runCommand("purchaseSpecialization",{specializationId:d.get("specializationId")});
  });
  document.getElementById("preview-ability")?.addEventListener("click", previewAbilityForPurchase);
  document.getElementById("character-ability-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const request = JSON.parse(data.get("request") || "{}");
      runCommand("activateCharacterAbility", { abilityId:data.get("abilityId"), request });
    } catch (error) {
      errorMessage = "Ability request must be valid JSON: " + (error?.message ?? "invalid request");
      renderGame();
    }
  });
  document.getElementById("activate-coordinated")?.addEventListener("click", () => {
    const f = document.getElementById("feature-kind").value;
    runCommand("activateCoordinatedAssault", { request: { mode:"solo", encounterId:selectedState.encounter.id, round:selectedState.encounter.round, feature:{ exists:true, reachable:true, kind:f, nonDamaging:true, ordinarilyMainAction:true, requiresCheck:false } } });
  });
}

function togglePanel(id) {
  const panel = document.getElementById(id); if (panel) panel.classList.toggle("visible");
}
function runAction(data, withCheck) {
  const payload = { action: data.get("action"), stakes: data.get("stakes") };
  if (withCheck) payload.check = { attribute:data.get("attribute"), skill:data.get("skill"), difficulty:data.get("difficulty"), partialAllowed:data.has("partialAllowed"), ...(data.get("specializationId")?{specializationId:data.get("specializationId")}:{ }), ...(data.get("skillTechniqueId")?{skillTechniqueId:data.get("skillTechniqueId")}:{ }) };
  runCommand("submitPlayerAction", payload);
}

async function previewAbilityForPurchase() {
  const host = document.getElementById("ability-purchase-preview");
  const abilityId = document.getElementById("ability-choice")?.value;
  if (!host || !abilityId || !selectedState) return;
  const preview = previewGeneralAbilityPurchase(selectedState.activeCharacter, abilityId);
  let disclosure = null;
  if (preview.gated) {
    if (abilityId === "formationCommander") {
      const known = selectedState.npcRoster.filter(npc => npc.present !== false && npc.willing === true && npc.capable === true).length;
      disclosure = buildFormationCommanderDisclosure({ knownWillingCapableCombatAllies: known, potentialNpcCombatAllies: selectedState.npcRoster.filter(npc => npc.present !== false) });
    } else if (abilityId === "battlefieldMaestro") disclosure = buildBattlefieldMaestroDisclosure();
    else if (abilityId === "ritualAuthority") disclosure = buildRitualAuthorityDisclosure(selectedState);
    else if (abilityId === "arcaneArchitect") disclosure = buildArcaneArchitectDisclosure(selectedState);
  }
  const missing = preview.missing ?? [];
  host.innerHTML = `<div class="purchase-preview"><div class="purchase-cost">${preview.costAP ?? "—"} AP</div><strong>${escapeHtml(preview.ability?.name ?? label(abilityId))}</strong>${missing.length ? `<ul>${missing.map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>` : `<p>All current purchase gates are satisfied.</p>`}${disclosure ? `<div class="disclosure-copy"><b>Required disclosure</b><p>${escapeHtml(disclosure.warning ?? "The specified prerequisites and availability conditions will apply.")}</p><small>Tier IV + Tier V combined: 24 AP · canonical reference route: ${disclosure.canonicalRouteAP ?? disclosure.capstone?.canonicalRouteAP ?? "see catalogue"} AP</small></div>` : preview.ability?.note ? `<p>${escapeHtml(preview.ability.note)}</p>` : ""}<button id="commit-ability-purchase" class="button primary small" ${preview.eligible ? "" : "disabled"}>Confirm purchase</button></div>`;
  document.getElementById("commit-ability-purchase")?.addEventListener("click", async () => {
    if (!preview.eligible) return;
    if (preview.gated) {
      const shown = await runCommand("recordPurchaseDisclosureShown", { abilityId, disclosure });
      if (shown?.allowed) await runCommand("commitAbilityPurchase", { abilityId });
    } else {
      await runCommand("purchaseGeneralAbility", { abilityId });
    }
  });
}

async function init() {
  if (!("indexedDB" in window)) {
    root.innerHTML = `<div class="fatal-state"><h1>Local saves unavailable</h1><p>This browser does not provide IndexedDB. Use a modern browser with site storage enabled.</p></div>`;
    return;
  }
  try {
    await store.open();
    const rows = await service.listCampaigns();
    for (const row of rows) {
      try { await service.replayPending(row.campaignId); } catch (error) { console.warn("Pending command recovery failed", row.campaignId, error); }
    }
    renderHome();
    if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("/sw.js").catch(error => console.warn("Service worker registration failed", error));
  } catch (error) {
    root.innerHTML = `<div class="fatal-state"><h1>Campaign storage could not open</h1><p>${escapeHtml(error.message)}</p><p>Check that local site storage is enabled, then reload.</p></div>`;
  }
}

init();
