import { createCampaignState, ARCHETYPES } from "/packages/core/src/campaign-state.mjs";
import { RpgCommandService } from "/packages/core/src/command-service.mjs";
import { IndexedDbCampaignStore } from "/packages/persistence/src/indexeddb-campaign-store.mjs";
import {
  buildFormationCommanderDisclosure, buildBattlefieldMaestroDisclosure,
  buildRitualAuthorityDisclosure, buildArcaneArchitectDisclosure,
} from "/packages/abilities/src/ability-engine.mjs";
import { ABILITY_CATALOGUE, previewGeneralAbilityPurchase } from "/packages/core/src/progression.mjs";

const root = document.getElementById("app");
const store = new IndexedDbCampaignStore({ databaseName: "ai-dungeon-master-rpg", version: 2 });
const service = new RpgCommandService(store, { initialStateFactory: id => { throw new Error(`No seed state is available for new campaign ${id}.`); } });
let selectedCampaignId = null;
let selectedState = null;
let selectedRevision = 0;
let busy = false;
let errorMessage = "";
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
const btn = (id, text, cls = "") => `<button id="${id}" class="button ${cls}" ${busy ? "disabled" : ""}>${text}</button>`;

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
      <footer class="landing-footer"><span>Mixed Dice · Theater of the Mind · One Player Character</span><span>Build 0.1.0 · AI provider not connected</span></footer>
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
  root.innerHTML = `
    <div class="form-page"><header class="simple-header"><button class="text-button" id="back-home">← Back to campaigns</button><div class="eyebrow">NEW CHRONICLE</div></header>
      <section class="creation-panel"><div class="eyebrow gold">A SOLO ADVENTURE</div><h1>Who enters the story?</h1><p>Choose a starting profile. These are starting directions, not rigid classes; your character can develop beyond their archetype.</p>
        <form id="create-form" class="creation-form">
          <label>Campaign name<input name="campaignName" maxlength="80" placeholder="The Meridian Engine" value="The Meridian Engine"></label>
          <label>Character name<input name="characterName" required maxlength="60" placeholder="Your character's name" autofocus></label>
          <label>Starting archetype<select name="archetype">${Object.entries(ARCHETYPES).map(([id, item]) => `<option value="${id}" ${selected(id,"scout")}>${escapeHtml(item.label)} — ${escapeHtml(item.description)}</option>`).join("")}</select></label>
          <label>Setting / world<input name="setting" maxlength="100" value="The Meridian Coast"></label>
          <div class="creation-note"><strong>Solo campaign rule</strong><span>Your campaign begins with exactly one PC. You can meet, recruit, and work with NPCs, but they keep their own motives, consent, and actions.</span></div>
          <button class="button primary wide" type="submit">Create and enter campaign <span>↗</span></button>
        </form>
      </section>
    </div>`;
  document.getElementById("back-home").addEventListener("click", renderHome);
  document.getElementById("create-form").addEventListener("submit", async event => {
    event.preventDefault(); if (busy) return;
    const data = new FormData(event.currentTarget);
    const characterName = data.get("characterName").trim();
    const campaignId = `campaign-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    const state = createCampaignState({ campaignId, campaignName: data.get("campaignName"), characterName, archetype: data.get("archetype"), setting: data.get("setting") });
    busy = true;
    try {
      await service.createCampaign(state);
      await loadCampaign(campaignId);
    } catch (error) { errorMessage=error.message; renderCreateCampaign(); }
    finally {
      busy = false;
      if (selectedState) renderGame();
    }
  });
}

function optionList(items, current) { return items.map(item => `<option value="${escapeHtml(item)}" ${selected(item,current)}>${escapeHtml(item)}</option>`).join(""); }
function renderJournal(entries) {
  if (!entries.length) return `<div class="journal-empty">Your chronicle is quiet. Declare an action when you're ready.</div>`;
  return [...entries].slice(-45).reverse().map(item => `
    <article class="journal-entry ${escapeHtml(item.kind)}"><div class="entry-meta"><span>${escapeHtml(item.kind === "player" ? "YOU" : item.kind === "roll" ? "RULES ENGINE" : item.kind === "director" ? "DIRECTOR" : item.kind.toUpperCase())}</span><time>${escapeHtml(new Date(item.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}))}</time></div><p>${escapeHtml(item.text)}</p>${item.details?.rolls ? `<div class="dice-row">${item.details.rolls.map(d => `<span class="die ${d.surgePoints ? "surge" : d.successes ? "success" : "failure"}">d${d.sides}<b>${d.face}</b></span>`).join("")}<span class="roll-total">${item.details.successes}/${item.details.targetSuccesses} successes${item.details.surgePoints ? ` · ${item.details.surgePoints} SP` : ""}</span></div>` : ""}</article>`).join("");
}

function renderGame() {
  if (!selectedState) return renderHome();
  const s = selectedState, pc = s.activeCharacter;
  const skills = Object.entries(pc.skills).filter(([, rank]) => rank > 0).map(([name]) => name);
  const firstSkill = skills[0] ?? "Investigation";
  const journal = s.journal ?? [];
  const owned = pc.ownedAbilities ?? [];
  const active = s.chapter.active;
  const encounter = s.encounter?.active;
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
          <section class="side-panel compact-state"><div class="panel-heading"><h3>World time</h3><span>Persistent</span></div><div class="time-value">Day ${s.worldTime.day} · ${String(s.worldTime.hour).padStart(2,"0")}:00</div><div class="small-muted">${s.worldTime.elapsedHours} hours elapsed · ${s.worldTime.watch} of day</div>${btn("advance-watch","Advance 4-hour Watch","subtle wide")}</section>
        </aside>
        <section class="play-column">
          <div class="scene-heading"><div><div class="eyebrow gold">${active ? `CHAPTER ${s.chapter.number} · ACTIVE` : `CHAPTER ${s.chapter.number} · PAUSED`}</div><h1>${escapeHtml(s.scene.title)}</h1><div class="scene-location">${escapeHtml(s.scene.location)}</div></div><div class="scene-state ${active ? "live" : "paused"}"><i></i>${active ? "In play" : "Paused"}</div></div>
          <div class="scene-brief"><div><span class="brief-label">IMMEDIATE OBJECTIVE</span><p>${escapeHtml(s.scene.objective)}</p></div>${s.scene.pressure ? `<div><span class="brief-label">PRESSURE</span><p>${escapeHtml(s.scene.pressure)}</p></div>` : ""}</div>
          <div class="play-actions">${active ? btn("end-session","End chapter","subtle") : btn("start-session","Begin chapter","primary")}${btn("new-scene-toggle","New scene","subtle")}${encounter ? btn("end-encounter","End encounter","subtle") : btn("start-encounter","Start structured encounter","subtle")}</div>
          <details id="new-scene-details" class="tool-details"><summary>Set up a new scene</summary><form id="scene-form" class="inline-form"><label>Scene title<input name="title" required maxlength="140" placeholder="A Place to Stand"></label><label>Location<input name="location" maxlength="140" value="${escapeHtml(s.scene.location)}"></label><label>Immediate objective<input name="objective" required maxlength="500" placeholder="What is the immediate situation?" ></label><label>Pressure / stakes<input name="pressure" maxlength="500" placeholder="What makes this situation urgent?"></label><button class="button small primary">Begin scene</button></form></details>
          <section class="action-panel"><div class="panel-heading"><div><div class="eyebrow">PLAYER INTENT</div><h2>What do you do?</h2></div><span class="free-action-tag">Freeform actions</span></div><form id="action-form"><textarea name="action" required maxlength="3000" rows="3" placeholder="Describe exactly what your character attempts. You are not limited to suggested actions."></textarea><label class="stakes-field">What is at risk if this check fails?<input name="stakes" maxlength="600" placeholder="Time is running out; the tide may erase the trail."></label><div class="roll-controls"><label>Attribute<select name="attribute">${optionList(Object.keys(pc.attributes),"Awareness")}</select></label><label>Skill<select name="skill">${optionList(Object.keys(pc.skills),firstSkill)}</select></label><label>Difficulty<select name="difficulty">${DIFFICULTIES.map(x=>`<option value="${x}" ${selected(x,"moderate")}>${label(x)}</option>`).join("")}</select></label><label class="check-option"><input type="checkbox" name="partialAllowed"> Allow declared one-below partial result</label></div><div class="form-actions"><button type="button" id="record-action" class="button subtle">Record without a roll</button><button type="submit" class="button primary" ${active ? "" : "disabled"}>Resolve check and save <span>↗</span></button></div><p class="microcopy">One Attribute Core Die + one Skill pool. The engine checks whether the target is mathematically possible before rolling. Stakes and partial outcomes should be established first.</p></form></section>
          <section class="journal-panel"><div class="panel-heading"><div><div class="eyebrow">CANONICAL CAMPAIGN JOURNAL</div><h2>What has happened</h2></div><span class="entry-count">${journal.length} entries</span></div><div class="journal-list">${renderJournal(journal)}</div></section>
        </section>
        <aside class="rightbar">
          <section class="side-panel"><div class="panel-heading"><h3>Campaign controls</h3><span>Save-safe</span></div><p class="small-muted">Every action is committed to local storage with a command ID. Reloading the app does not refresh abilities, time, or chapter limits.</p><div class="stack-buttons">${btn("award-ap-toggle","Award progression AP","subtle wide")}${btn("npc-toggle","Add / track NPC","subtle wide")}${btn("note-toggle","Add journal note","subtle wide")}${btn("milestone-toggle","Record major milestone","subtle wide")}</div>
            <div id="award-ap-panel" class="hidden-form"><form id="award-ap-form"><label>AP amount<select name="amount"><option>1</option><option>2</option><option>3</option></select></label><label>Meaningful progress reason<input name="reason" required maxlength="400" placeholder="Secured the river crossing"></label><button class="button primary small">Award AP</button></form></div>
            <div id="npc-panel" class="hidden-form"><form id="npc-form"><label>NPC name<input name="name" required maxlength="120" placeholder="Mara, the ferryman"></label><label>Role<input name="role" maxlength="80" value="Potential ally"></label><label class="inline-check"><input type="checkbox" name="willing"> Currently willing</label><label class="inline-check"><input type="checkbox" name="capable"> Capable in combat</label><button class="button primary small">Add NPC</button></form></div>
            <div id="note-panel" class="hidden-form"><form id="note-form"><label>Campaign note<textarea name="text" rows="3" required maxlength="4000" placeholder="An important clue, promise, or unresolved question…"></textarea></label><button class="button primary small">Save note</button></form></div>
            <div id="milestone-panel" class="hidden-form"><form id="milestone-form"><label>Major milestone<input name="description" required maxlength="500" placeholder="The harbor factions agreed to a truce"></label><label class="inline-check"><input type="checkbox" name="confirmed" required> This milestone occurred in play</label><button class="button primary small">Record milestone</button></form></div>
          </section>
          <section class="side-panel"><div class="panel-heading"><h3>Structured encounter</h3><span>${encounter ? `Round ${s.encounter.round}` : "Not active"}</span></div><p class="small-muted">Theater-of-the-mind is the default. NPCs are tracked separately and never become extra PCs.</p>${encounter ? `<div class="tool-inline"><label>Opening created by a resolved PC action<input id="opening-description" placeholder="The guard is distracted by the bell"></label>${btn("create-opening","Record clear opening","subtle wide")}</div>` : `<div class="small-muted">Start an encounter when initiative and structured actions matter.</div>`}</section>
          <section class="side-panel"><div class="panel-heading"><h3>Travel & supplies</h3><span>${s.travel.activeLeg?.started ? "On the road" : "No active leg"}</span></div><p class="small-muted">Travel is tracked in four-hour Watches. Existing supply units can be tracked without generating new resources.</p>${s.travel.activeLeg ? `<div class="small-muted">Leg ${escapeHtml(s.travel.activeLeg.id)} · ${supplyUnits.length} supply units</div>${s.abilityState.travelLegStarted ? "" : btn("start-travel","Begin travel leg","subtle wide")}` : btn("prepare-travel","Prepare travel leg","subtle wide")}</section>
          <section class="side-panel"><div class="panel-heading"><h3>Progression & abilities</h3><span>${pc.ap} AP available</span></div>
            <div class="small-muted">Starting package: <strong>${escapeHtml(pc.startingAbility)}</strong></div><div class="owned-abilities">${owned.length ? owned.map(x=>`<span>${escapeHtml(label(x))}</span>`).join("") : `<span>None purchased</span>`}</div>
            <details class="progress-details"><summary>Advance an Attribute or Skill</summary><form id="advance-attribute-form" class="hidden-form visible"><label>Attribute<select name="attribute">${optionList(ATTRIBUTES, "Might")}</select></label><label>New feature choice (required at Rank 3–5)<input name="featureChoice" maxlength="160" placeholder="Select a published feature"></label><button class="button small primary">Advance Attribute</button></form><form id="advance-skill-form" class="hidden-form visible"><label>Skill<select name="skill">${optionList(Object.keys(pc.skills), firstSkill)}</select></label><label>Technique choice (required at Rank 4 and 6)<input name="techniqueChoice" maxlength="160" placeholder="Select a published technique"></label><button class="button small primary">Advance Skill</button></form></details>
            <div class="ability-buy"><label for="ability-choice">Ability catalogue</label><select id="ability-choice">${ABILITY_CATALOGUE.map(item=>`<option value="${item.id}">${escapeHtml(item.name)} · Tier ${item.tier} · ${item.costAP} AP</option>`).join("")}</select><button id="preview-ability" class="button subtle wide small">Review requirements</button><div id="ability-purchase-preview"></div></div>
            ${owned.includes("coordinatedAssault") && encounter ? `<div class="tool-inline"><label>Existing feature<select id="feature-kind"><option value="lever">Lever</option><option value="barrier">Barrier</option><option value="obstruction">Obstruction</option><option value="line_of_sight">Line of sight</option><option value="other_environmental">Other environmental feature</option></select></label>${btn("activate-coordinated","Use Solo Tempo Follow-Through","subtle wide")}</div>` : ""}
          </section>
          <section class="side-panel ai-panel"><div class="panel-heading"><h3>AI Director</h3><span class="not-ready">Not connected</span></div><p class="small-muted">The current app uses a bounded local fallback for check outcomes and journal prompts. A real AI provider adapter has not been connected; it cannot secretly change canonical state.</p><div class="ai-mode">LOCAL RULES MODE</div></section>
        </aside>
      </main>
      <footer class="game-footer"><span>One PC · NPC autonomy · Mixed dice · Theater of the Mind</span><span>${escapeHtml(s.meta.rulesVersion)} · local IndexedDB</span></footer>
    </div>`;
  bindGameEvents();
}

function bindGameEvents() {
  document.getElementById("to-home")?.addEventListener("click", renderHome);
  document.getElementById("start-session")?.addEventListener("click", () => runCommand("startSession"));
  document.getElementById("end-session")?.addEventListener("click", () => runCommand("endSession"));
  document.getElementById("advance-watch")?.addEventListener("click", () => runCommand("advanceWatch", { watches: 1 }));
  document.getElementById("start-encounter")?.addEventListener("click", () => runCommand("startEncounter"));
  document.getElementById("end-encounter")?.addEventListener("click", () => runCommand("endEncounter"));
  document.getElementById("create-opening")?.addEventListener("click", () => runCommand("createOpening", { description: document.getElementById("opening-description")?.value }));
  document.getElementById("new-scene-toggle")?.addEventListener("click", () => { const el = document.getElementById("new-scene-details"); el.open = !el.open; });
  document.getElementById("scene-form")?.addEventListener("submit", event => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    runCommand("beginScene", { title: data.get("title"), location: data.get("location"), objective: data.get("objective"), pressure: data.get("pressure"), confirmTransition: true });
  });
  document.getElementById("action-form")?.addEventListener("submit", event => { event.preventDefault(); const data = new FormData(event.currentTarget); runAction(data, true); });
  document.getElementById("record-action")?.addEventListener("click", () => { const form = document.getElementById("action-form"); runAction(new FormData(form), false); });
  document.getElementById("award-ap-toggle")?.addEventListener("click", () => togglePanel("award-ap-panel"));
  document.getElementById("npc-toggle")?.addEventListener("click", () => togglePanel("npc-panel"));
  document.getElementById("note-toggle")?.addEventListener("click", () => togglePanel("note-panel"));
  document.getElementById("milestone-toggle")?.addEventListener("click", () => togglePanel("milestone-panel"));
  document.getElementById("award-ap-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("awardAP", { amount:Number(d.get("amount")), reason:d.get("reason") }); });
  document.getElementById("npc-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("addNpc", { name:d.get("name"), role:d.get("role"), willing:d.has("willing"), capable:d.has("capable") }); });
  document.getElementById("note-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("addJournalNote", { text:d.get("text") }); });
  document.getElementById("milestone-form")?.addEventListener("submit", event => { event.preventDefault(); const d=new FormData(event.currentTarget); runCommand("markMilestone", { description:d.get("description"), confirmed:d.has("confirmed") }); });
  document.getElementById("prepare-travel")?.addEventListener("click", () => runCommand("prepareTravelLeg", { supplyUnits: [
    { id:`${selectedCampaignId}:supply:water`, ownerId:selectedState.activeCharacter.id, category:"ordinary", currentUse:"drink", compatibleUses:["drink","wash"], accessible:true, status:"available", committed:false },
    { id:`${selectedCampaignId}:supply:lamp-oil`, ownerId:selectedState.activeCharacter.id, category:"ordinary", currentUse:"light", compatibleUses:["light","equipment-maintenance"], accessible:true, status:"available", committed:false },
  ] }));
  document.getElementById("start-travel")?.addEventListener("click", () => runCommand("markTravelLegStarted"));
  document.getElementById("advance-attribute-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(event.currentTarget);
    runCommand("advanceAttribute", { attribute:d.get("attribute"), featureChoice:d.get("featureChoice") });
  });
  document.getElementById("advance-skill-form")?.addEventListener("submit", event => {
    event.preventDefault(); const d = new FormData(event.currentTarget);
    runCommand("advanceSkill", { skill:d.get("skill"), techniqueChoice:d.get("techniqueChoice") });
  });
  document.getElementById("preview-ability")?.addEventListener("click", previewAbilityForPurchase);
  document.getElementById("activate-coordinated")?.addEventListener("click", () => {
    const f = document.getElementById("feature-kind").value;
    runCommand("activateCoordinatedAssault", { request: { mode:"solo", encounterId:selectedState.encounter.id, round:selectedState.encounter.round, feature:{ exists:true, reachable:true, kind:f, nonDamaging:true, ordinarilyMainAction:true, requiresCheck:false } } });
  });
}

function togglePanel(id) {
  const panel = document.getElementById(id); if (panel) panel.classList.toggle("visible");
}
function runAction(data, withCheck) {
  const payload = { action: data.get("action") };
  if (withCheck) { payload.stakes = data.get("stakes"); payload.check = { attribute:data.get("attribute"), skill:data.get("skill"), difficulty:data.get("difficulty"), partialAllowed:data.has("partialAllowed") }; }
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
