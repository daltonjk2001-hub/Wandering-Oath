import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { resolvePoolCheck } from "../packages/core/src/dice.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BASE_URL = process.env.RPG_BASE_URL ?? "http://127.0.0.1";
const candidates = [process.env.CHROME_PATH, process.env.CHROMIUM_PATH, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].filter(Boolean);
const checks = [];
const browserErrors = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
  checks.push(message);
}

async function findExecutable() {
  for (const candidate of candidates) {
    if (candidate.includes(path.sep)) {
      try {
        const { access } = await import("node:fs/promises");
        await access(candidate);
        return candidate;
      } catch { continue; }
    }
    const paths = (process.env.PATH ?? "").split(path.delimiter);
    for (const directory of paths) {
      const full = path.join(directory, candidate);
      try {
        const { access } = await import("node:fs/promises");
        await access(full);
        return full;
      } catch { /* continue */ }
    }
  }
  throw new Error("Chrome/Chromium was not found. Set CHROME_PATH to its executable.");
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForHttp(url, label, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      lastError = new Error(`${label}: HTTP ${response.status}`);
    } catch (error) { lastError = error; }
    await delay(100);
  }
  throw new Error(`${label} did not become ready: ${lastError?.message ?? "unknown error"}`);
}

class DevTools {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    socket.addEventListener("message", event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result ?? {});
      }
    });
    socket.addEventListener("close", () => {
      for (const pending of this.pending.values()) pending.reject(new Error("Chrome DevTools connection closed."));
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Chrome DevTools command timed out: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, { awaitPromise = true, timeoutMs = 15000 } = {}) {
    const response = await this.send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise, userGesture: true,
    }, timeoutMs);
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text ?? "Browser evaluation failed.");
    }
    return response.result?.value;
  }

  async waitFor(expression, label, timeoutMs = 20000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const ready = await this.evaluate(expression).catch(() => false);
      if (ready) return;
      await delay(100);
    }
    const state = await this.evaluate(`({url:location.href,text:document.body?.innerText?.slice(0,700)})`).catch(() => ({}));
    throw new Error(`Timed out waiting for ${label}. Browser state: ${JSON.stringify(state)}`);
  }

  close() { try { this.socket.close(); } catch { /* no-op */ } }
}

async function readCampaignRecords(devtools) {
  return devtools.evaluate(`(async()=>{
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('ai-dungeon-master-rpg',2);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('campaigns','readonly');
        const request=tx.objectStore('campaigns').getAll();
        request.onsuccess=()=>resolve(request.result??[]);
        request.onerror=()=>reject(request.error);
      });
    } finally { db.close(); }
  })()`);
}

function successfulSpellSeed(attributeRank, skillRank, targetSuccesses) {
  for (let seed=1; seed<200000; seed++) {
    const result=resolvePoolCheck({attributeRank,skillRank,targetSuccesses,rngState:seed});
    if (result.possible && result.successes>=targetSuccesses) return seed;
  }
  throw new Error("Could not find a deterministic successful spell seed.");
}

async function main() {
  const chromePath = await findExecutable();
  const profile = await mkdtemp(path.join(tmpdir(), "rpg-stage23-chrome-"));
  const debugPort = await freePort();
  const appPort = await freePort();
  const appUrl = `${BASE_URL}:${appPort}/`;
  let server;
  let chrome;
  let devtools;
  try {
    server = spawn(process.execPath, [path.join(ROOT, "scripts/dev-server.mjs")], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(appPort), HOST: "127.0.0.1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let serverOutput = "";
    server.stdout.on("data", chunk => { serverOutput += chunk.toString(); });
    server.stderr.on("data", chunk => { serverOutput += chunk.toString(); });
    await waitForHttp(appUrl, "RPG development server").catch(error => { throw new Error(`${error.message}\n${serverOutput}`); });

    chrome = spawn(chromePath, [
      "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
      "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
      "--disable-component-update", "--disable-sync", "--remote-allow-origins=*",
      `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, "about:blank",
    ], { stdio: "ignore" });
    const version = await waitForHttp(`http://127.0.0.1:${debugPort}/json/version`, "Chrome DevTools");
    const browserVersion = await version.json();
    const targetResponse = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(appUrl)}`, { method: "PUT" });
    if (!targetResponse.ok) throw new Error(`Unable to open a browser tab: HTTP ${targetResponse.status}`);
    const target = await targetResponse.json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    devtools = new DevTools(socket);
    socket.addEventListener("message", event => {
      try {
        const item = JSON.parse(event.data);
        if (item.method === "Runtime.exceptionThrown") {
          const details=item.params.exceptionDetails??{};
          browserErrors.push({
            type:"exception",text:details.text,
            description:details.exception?.description??null,
            url:details.url??null,lineNumber:details.lineNumber??null,columnNumber:details.columnNumber??null,
            stack:details.stackTrace?.callFrames?.slice(0,6)??[],
          });
        }
        if (item.method === "Log.entryAdded" && item.params.entry.level === "error") {
          const entry=item.params.entry??{};
          browserErrors.push({type:"console",text:entry.text,url:entry.url??null,lineNumber:entry.lineNumber??null});
        }
      } catch { /* ignore non-protocol messages */ }
    });
    await devtools.send("Page.enable");
    await devtools.send("Runtime.enable");
    await devtools.send("Log.enable");
    await devtools.send("Network.enable");
    await devtools.send("Page.navigate", { url: appUrl });
    await devtools.waitFor(`!!document.querySelector('#new-campaign')`, "home screen");
    assert(await devtools.evaluate(`document.title === 'AI Dungeon Master RPG'`), "PWA home page loads in Chromium");
    assert(await devtools.evaluate(`!!('indexedDB' in window)`), "Browser exposes IndexedDB");

    await devtools.evaluate(`document.querySelector('#new-campaign').click()`);
    await devtools.waitFor(`!!document.querySelector('#create-form')`, "campaign creation form");
    await devtools.evaluate(`
      document.querySelector('[name=campaignName]').value='Stage 23 Browser Verification';
      document.querySelector('[name=characterName]').value='Browser Scout';
      document.querySelector('[name=archetype]').value='scholarMage';
      document.querySelector('[name=setting]').value='The Meridian Coast';
      document.querySelector('#create-form').requestSubmit();
    `);
    await devtools.waitFor(`!!document.querySelector('#start-session')`, "new campaign view");
    assert(await devtools.evaluate(`document.body.innerText.includes('Browser Scout')`), "Campaign creation stores and renders the one player character");
    let records = await readCampaignRecords(devtools);
    assert(records.length === 1, "New campaign creates exactly one local campaign record");
    const created = records[0];
    assert(created.state.party.length === 0 && created.state.activeCharacter.role === "player-character", "Solo campaign has one PC and does not put NPCs into a PC party");
    assert(created.state.activeCharacter.name === "Browser Scout", "Character identity survives initial IndexedDB write");
    assert(created.state.worldContent?.packId==="meridian-coast"&&created.state.worldContent?.currentLocationId==="loc-lantern-quay", "Stage 37 selects and seeds the matching Meridian Coast content pack");
    assert(await devtools.evaluate(`!!document.querySelector('.world-content-panel')&&document.querySelector('.world-content-panel')?.innerText.includes('World content')`), "Stage 37 campaign database panel renders in the browser");

    await devtools.evaluate(`document.querySelector('#start-session').click()`);
    await devtools.waitFor(`!!document.querySelector('#end-session')`, "chapter start");
    assert(await devtools.evaluate(`document.querySelector('.scene-state')?.innerText.includes('In play')`), "Chapter lifecycle starts and updates the rendered scene state");
    assert(await devtools.evaluate(`document.querySelector('#director-status')?.innerText === 'Local engine ready'`), "AI Director reports the native offline engine as ready");
    assert(await devtools.evaluate(`document.querySelector('.ai-panel')?.innerText.includes('NO EXTERNAL PROVIDER')`), "AI Director clearly discloses that it runs locally without an external provider");

    await devtools.evaluate(`
      document.querySelector('[name=action]').value='I compare the harbor glyphs with my field notes.';
      document.querySelector('[name=stakes]').value='The old symbol may conceal a false passage.';
      document.querySelector('[name=attribute]').value='Intellect';
      document.querySelector('[name=skill]').value='Investigation';
      document.querySelector('[name=difficulty]').value='easy';
      document.querySelector('#action-form').requestSubmit();
    `);
    await devtools.waitFor(`document.querySelector('.journal-list')?.innerText.includes('RULES ENGINE')`, "mixed-dice journal result");
    const roll = await devtools.evaluate(`({text:document.querySelector('.journal-list').innerText, dice:document.querySelectorAll('.journal-list .die').length})`);
    assert(roll.text.includes("field notes") && roll.text.includes("Investigation (Intellect)"), "Freeform action resolves through a mixed-dice check and records the journal result");
    assert(roll.dice >= 2, "Mixed-dice result displays the Attribute and Skill dice");
    assert(await devtools.evaluate(`document.querySelector('#ask-ai-director')?.disabled === false && document.querySelector('.ai-panel')?.innerText.includes('Latest action:')`), "The native Director becomes available after a player action is recorded");
    await devtools.evaluate(`document.querySelector('#ask-ai-director').click()`);
    await devtools.waitFor(`!!document.querySelector('[data-director-response]')`, "native Director narration");
    const directorText = await devtools.evaluate(`document.querySelector('[data-director-response]')?.innerText ?? ''`);
    assert(directorText.includes('DIRECTOR NARRATION'), "The native Director persists and displays campaign-aware narration: " + directorText.slice(0,1200));
    assert(directorText.toLowerCase().includes('possible approaches'), "The native Director should display distinct possible approaches; actual response: " + directorText.slice(0,1200));
    assert(await devtools.evaluate(`document.querySelectorAll('[data-director-choice]').length === 3`), "The native Director offers three distinct player-selected approaches");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#action-form');
      form.elements.action.value='I sneak past the harbor guard using the crowd and shadows.';
      form.elements.stakes.value='The guard may notice me and raise the alarm.';
      document.querySelector('#record-action').click();
    })()`);
    await devtools.waitFor(`document.querySelector('.journal-list')?.innerText.includes('sneak past the harbor guard')`, "record stealth approach without rolling");
    await devtools.evaluate(`document.querySelector('#ask-ai-director').click()`);
    await devtools.waitFor(`!!document.querySelector('#apply-director-check')`, "native Director check recommendation");
    const suggestion = await devtools.evaluate(`document.querySelector('.director-check')?.innerText ?? ''`);
    assert(suggestion.includes('Stealth') && suggestion.includes('Agility'), "The Director recommends the character's relevant Agility + Stealth check");
    assert(suggestion.includes('The guard may notice me and raise the alarm.'), "The Director preserves the exact risk the player declared before the check");
    await devtools.evaluate(`document.querySelector('#apply-director-check').click()`);
    await devtools.waitFor(`document.querySelector('.journal-list')?.innerText.includes('Stealth (Agility)')`, "player-confirmed Director check resolves through the rules engine");
    const campaignAfterDirectorCheck = await readCampaignRecords(devtools);
    const directorPlayerActions = campaignAfterDirectorCheck[0]?.state?.journal?.filter(entry => entry.kind === 'player' && entry.text.includes('sneak past the harbor guard')) ?? [];
    const directorRolls = campaignAfterDirectorCheck[0]?.state?.journal?.filter(entry => entry.kind === 'roll' && entry.details?.actionId === directorPlayerActions[0]?.id) ?? [];
    const directorCheckDiagnostic = JSON.stringify({
      actionCount:directorPlayerActions.length,
      actions:directorPlayerActions.map(entry=>({id:entry.id,text:entry.text,details:entry.details})),
      rollCount:directorRolls.length,
      rolls:directorRolls.map(entry=>({text:entry.text,actionId:entry.details?.actionId,outcome:entry.details?.outcome})),
      recordCount:campaignAfterDirectorCheck.length,
    });
    assert(directorPlayerActions.length === 1 && directorRolls.length === 1 && directorPlayerActions[0]?.details?.checkResolved === true, "Player confirmation resolves the same declared action once without creating a duplicate action: " + directorCheckDiagnostic);

    // Award enough earned AP for two tradition unlocks and two Grade I spell purchases.
    for (let count=0; count<3; count++) {
      await devtools.evaluate(`(()=>{
        const form=document.querySelector('#award-ap-form');
        form.elements.amount.value='3';
        form.elements.reason.value='Stage 27 browser test progression award.';
        form.requestSubmit();
      })()`);
      const expectedAp=(count+1)*3;
      await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.activeCharacter?.ap===${expectedAp}})()`, "Stage 27 AP award");
    }
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#magic-setting-form');
      form.elements.profileId.value='open';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.settingProfile?.id==='open'})()`, "campaign magic profile persistence");
    assert((await readCampaignRecords(devtools))[0].state.magicState.settingProfile.id==='open', "Magic setting profile is configurable and persisted through the campaign command pipeline");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#unlock-magic-tradition-form');
      form.elements.traditionId.value='warding';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.activeCharacter?.magicTraditions?.includes('warding')===true&&rows[0]?.state?.activeCharacter?.ap===6})()`, "Warding tradition purchase");
    assert((await readCampaignRecords(devtools))[0].state.activeCharacter.magicTraditions.includes('warding'), "First magical tradition costs 3 AP and is recorded on the player character");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#learn-spell-form');
      form.elements.spellId.value='aegis_ward';
      form.elements.acquisition.value='The harbor keeper taught the protective ward.';
      form.elements.sourceType.value='mentor';
      form.elements.sourceQuality.value='rare';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.activeCharacter?.knownSpells?.includes('aegis_ward')===true})()`, "spell learned in browser");
    assert((await readCampaignRecords(devtools))[0].state.activeCharacter.knownSpells.includes('aegis_ward'), "Spellbook records a learned spell through the campaign command pipeline");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#begin-spell-form');
      form.elements.spellId.value='aegis_ward';
      form.elements.targetId.value='${created.state.activeCharacter.id}';
      form.elements.stakes.value='The ward may fail before the next attack.';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.pendingCast?.spell?.id==='aegis_ward'&&rows[0]?.state?.activeCharacter?.strain===1})()`, "pending cast and Strain commit");
    assert((await readCampaignRecords(devtools))[0].state.magicState.pendingCast?.spell?.id==='aegis_ward', "Browser cast begins with a persisted pending spell");
    await devtools.evaluate(`document.querySelector('#resolve-spell-form').requestSubmit()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.pendingCast===null&&rows[0]?.state?.activeCharacter?.strain===1})()`, "spell resolution and Strain persistence");
    const magicState=(await readCampaignRecords(devtools))[0].state;
    assert(magicState.activeCharacter.strain===1 && magicState.magicState.pendingCast===null, "Browser spell resolution commits spent Strain and clears the pending cast");
    const browserRitual = {
      id:"browser_sanctuary_rite", name:"Browser Sanctuary Rite", grade:1, actionTime:"ritual",
      rangeBands:["Engaged"], targetRule:"self",
      effect:{type:"ward",guardBonus:1,description:"A scene-long protective sanctuary."},
      duration:{type:"scene"}, strainCost:1, components:["verbal"], concentration:false,
      counterable:true, surgeOptions:[],
      ritualPlan:{
        singleCasterEligible:true,
        stages:["research","preparation","invocation","resolution"],
        durationHours:4,
        stageHours:{research:1,preparation:1,invocation:1,resolution:1},
        materialCosts:0,
        qualifyingInterruptionTags:["disturbance"],
        stageLossByTag:{disturbance:["research"]},
        failureConsequences:"The protective pattern disperses."
      }
    };
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#define-spell-form');
      form.elements.spellJson.value=${JSON.stringify(JSON.stringify({id:"browser_sanctuary_rite",name:"Browser Sanctuary Rite",grade:1,actionTime:"ritual",rangeBands:["Engaged"],targetRule:"self",effect:{type:"ward",guardBonus:1,description:"A scene-long protective sanctuary."},duration:{type:"scene"},strainCost:1,components:["verbal"],concentration:false,counterable:true,surgeOptions:[],ritualPlan:{singleCasterEligible:true,stages:["research","preparation","invocation","resolution"],durationHours:4,stageHours:{research:1,preparation:1,invocation:1,resolution:1},materialCosts:0,qualifyingInterruptionTags:["disturbance"],stageLossByTag:{disturbance:["research"]},failureConsequences:"The protective pattern disperses."}}))};
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.spellLibrary?.some(spell=>spell.id==='browser_sanctuary_rite')===true})()`, "ritual spell definition persisted");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#unlock-magic-tradition-form');
      form.elements.traditionId.value='unaligned';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.activeCharacter?.magicTraditions?.includes('unaligned')===true&&rows[0]?.state?.activeCharacter?.ap===3})()`, "Unaligned tradition purchase");
    const catalogueChoices=await devtools.evaluate(`(()=>{
      const select=document.querySelector('#learn-spell-form select[name="spellId"]');
      const options=[...select.options];
      return {
        measured:options.find(option=>option.value==='measured_insight')?.textContent??null,
        gradeFourVisible:options.some(option=>option.value==='concordance_rite'),
        gradeFiveVisible:options.some(option=>option.value==='primal_synthesis')
      };
    })()`);
    assert(catalogueChoices.measured?.includes("Measured Insight")&&catalogueChoices.measured.includes("Grade 1")&&catalogueChoices.measured.includes("1 AP")&&catalogueChoices.measured.includes("Spellcasting 1"), "Stage 28 spell-learning UI exposes the catalogue spell with its AP cost and rank prerequisite");
    assert(!catalogueChoices.gradeFourVisible&&!catalogueChoices.gradeFiveVisible, "Spell-learning UI filters Grades IV–V above the character's Spellcasting Rank");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#learn-spell-form');
      form.elements.spellId.value='measured_insight';
      form.elements.acquisition.value='A quiet mentor taught the measured reading of intent.';
      form.elements.sourceType.value='mentor';
      form.elements.sourceQuality.value='common';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();const pc=rows[0]?.state?.activeCharacter;return pc?.knownSpells?.includes('measured_insight')===true&&pc?.spellAcquisitions?.measured_insight?.costAP===1&&pc?.ap===2})()`, "Stage 28 catalogue spell acquisition");
    assert((await readCampaignRecords(devtools))[0].state.activeCharacter.knownSpells.includes('measured_insight'), "Measured Insight is learned from the Stage 28 catalogue through the browser UI");

    // Seed this browser-only utility cast for a deterministic full success.
    // Scholar-Mage starts at Intellect 3 / Spellcasting 4; Strain is still below the overextended threshold.
    const utilitySeed=successfulSpellSeed(3,4,1);
    await devtools.evaluate(`(async()=>{
      const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
      try {
        await new Promise((resolve,reject)=>{
          const tx=db.transaction('campaigns','readwrite');
          const store=tx.objectStore('campaigns');
          const request=store.get('${created.campaignId}');
          request.onsuccess=()=>{const row=request.result;if(!row){reject(new Error("Campaign record missing during deterministic browser setup."));return;}row.state.rng.state=${utilitySeed};store.put(row);};
          request.onerror=()=>reject(request.error);
          tx.oncomplete=resolve;
          tx.onerror=()=>reject(tx.error);
        });
      } finally { db.close(); }
    })()`);
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#begin-spell-form');
      form.elements.spellId.value='measured_insight';
      form.elements.targetId.value='${created.state.activeCharacter.id}';
      form.elements.stakes.value="The measured reading may fail to reveal the keeper's intent.";
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.pendingCast?.spell?.id==='measured_insight'&&rows[0]?.state?.magicState?.pendingCast?.roll?.outcome==='success'})()`, "Stage 28 utility spell pending cast");
    await devtools.evaluate(`document.querySelector('#resolve-spell-form').requestSubmit()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.actionBenefits?.some(row=>row.spellId==='measured_insight'&&row.skill==='Insight'&&row.bonusDie==='d6'&&row.status==='available')===true})()`, "Stage 28 utility benefit persistence");
    assert(await devtools.evaluate(`document.querySelector('.magic-panel')?.innerText.includes('Prepared magical advantage')&&document.querySelector('.magic-panel')?.innerText.includes('Insight')`), "Utility spell result renders its prepared Skill benefit in the spellcraft UI");
    let utilityBenefit=(await readCampaignRecords(devtools))[0].state.magicState.actionBenefits.find(row=>row.spellId==='measured_insight');
    assert(utilityBenefit?.status==='available'&&utilityBenefit.bonusDie==='d6', "Measured Insight creates one persisted d6 Insight benefit");

    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#action-form');
      form.elements.action.value='I inspect the harbor seal for signs of tampering.';
      form.elements.stakes.value='The mark may conceal a false authority.';
      form.elements.attribute.value='Intellect';
      form.elements.skill.value='Investigation';
      form.elements.difficulty.value='easy';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`document.querySelector('.journal-list')?.innerText.includes('harbor seal')`, "unrelated skill check after utility spell");
    utilityBenefit=(await readCampaignRecords(devtools))[0].state.magicState.actionBenefits.find(row=>row.spellId==='measured_insight');
    assert(utilityBenefit?.status==='available', "An unrelated Investigation check does not consume the prepared Insight benefit");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#action-form');
      form.elements.action.value='I read the harbor keeper’s intent through the measured insight.';
      form.elements.stakes.value='Misreading the keeper may close the only safe passage.';
      form.elements.attribute.value='Intellect';
      form.elements.skill.value='Insight';
      form.elements.difficulty.value='easy';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`document.querySelector('.journal-list')?.innerText.includes('measured insight')`, "matching Insight check");
    utilityBenefit=(await readCampaignRecords(devtools))[0].state.magicState.actionBenefits.find(row=>row.spellId==='measured_insight');
    assert(utilityBenefit?.status==='consumed', "The next matching Insight check consumes the prepared utility benefit exactly once");

    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#learn-spell-form');
      form.elements.spellId.value='browser_sanctuary_rite';
      form.elements.acquisition.value='The browser test character copied the rite from a test folio.';
      form.elements.sourceType.value='manuscript';
      form.elements.sourceQuality.value='rare';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.activeCharacter?.knownSpells?.includes('browser_sanctuary_rite')===true})()`, "ritual spell learned");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#begin-spell-ritual-form');
      form.elements.spellId.value='browser_sanctuary_rite';
      form.elements.targetId.value='${created.state.activeCharacter.id}';
      form.elements.stakes.value='The long ritual may be abandoned before its sanctuary takes hold.';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.pendingRitualId&&rows[0]?.state?.activeCharacter?.strain===3})()`, "pending ritual and Strain commit");
    const ritualPending=(await readCampaignRecords(devtools))[0].state;
    assert(ritualPending.magicState.pendingRitualId && ritualPending.activeCharacter.strain===3, "Browser ritual initiation persists the active ritual and paid Strain");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#ritual-abandon-form');
      form.elements.reason.value='Browser smoke test closes the pending ritual safely.';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.magicState?.pendingRitualId===null&&rows[0]?.state?.activeCharacter?.strain===3})()`, "ritual abandonment persistence");
    const abandonedRitual=(await readCampaignRecords(devtools))[0].state;
    assert(abandonedRitual.magicState.pendingRitualId===null && abandonedRitual.activeCharacter.strain===3, "Browser ritual abandonment clears pending state without refunding Strain");



    let state = await devtools.evaluate(`(async()=>{
      const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
      try { return await new Promise((resolve,reject)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').get('${created.campaignId}');q.onsuccess=()=>resolve(q.result?.state??null);q.onerror=()=>reject(q.error)}); }
      finally { db.close(); }
    })()`);
    assert(state?.journal?.some(entry => entry.kind === "roll"), "Resolved check is committed to IndexedDB");
    assert(state?.rng?.drawCount > 0, "Successful check persists its deterministic RNG advancement");
    const drawsAfterCheck = state.rng.drawCount;
    const journalAfterCheck = state.journal.length;

    await devtools.evaluate(`document.querySelector('#advance-watch').click()`);
    await devtools.waitFor(`document.querySelector('.time-value')?.innerText.includes('12:00')`, "four-hour watch advancement");
    state = await devtools.evaluate(`(async()=>{
      const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
      try { return await new Promise((resolve,reject)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').get('${created.campaignId}');q.onsuccess=()=>resolve(q.result?.state??null);q.onerror=()=>reject(q.error)}); }
      finally { db.close(); }
    })()`);
    assert(state.worldTime.elapsedHours === 4 && state.worldTime.hour === 12, "World time advances exactly one four-hour Watch");
    assert(state.rng.drawCount === drawsAfterCheck && state.journal.length === journalAfterCheck + 1, "Time advancement does not reroll or erase prior journal history");

    await devtools.evaluate(`document.querySelector('#npc-toggle').click()`);
    await devtools.waitFor(`document.querySelector('#npc-panel')?.classList.contains('visible')`, "NPC creation panel");
    await devtools.evaluate(`(()=>{
      const form=document.querySelector('#npc-form');
      form.elements.name.value='Harbor Guard';
      form.elements.role.value='Hostile sentry';
      form.elements.capable.checked=true;
      form.elements.rangeFromPc.value='Engaged';
      form.elements.behavior.value='aggressive';
      form.elements.passiveGuard.value='0';
      form.elements.armorProtection.value='0';
      form.requestSubmit();
    })()`);
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.npcRoster?.some(n=>n.name==='Harbor Guard'&&n.capable===true)})()`, "capable NPC save");
    records = await readCampaignRecords(devtools);
    const combatNpcId = records[0].state.npcRoster.find(npc=>npc.name==='Harbor Guard').id;
    assert(records[0].state.party.length===0 && records[0].state.npcRoster.length===1, "Combatant is stored as an NPC, never added to the player party");

    await devtools.evaluate(`(()=>{const form=document.querySelector('#social-relationship-form');form.elements.npcId.value='${combatNpcId}';form.elements.attitude.value='1';form.elements.trust.value='0';form.elements.motives.value='Protect the dockworkers, keep the harbor open';form.elements.limits.value='Will not betray the dockworkers';form.elements.contactRole.value='Harbor factor';form.elements.contactAccess.value='Can arrange a meeting with the dock foremen';form.elements.contactWillingness.value='cautious';form.elements.initialObligation.value='Mara owes the PC a safe introduction';form.elements.initialObligationDirection.value='owed-by-npc';form.elements.knownFact.value='The watch changed patrol routes at midnight';form.elements.knownFactSource.value='Mara witnessed the patrol herself';form.elements.knownFactVisibility.value='secret';form.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.relationships?.some(row=>row.npcId===combatNpcId))break;await delay(50);}
    const socialRelationship=records[0].state.relationships.find(row=>row.npcId===combatNpcId);
    assert(socialRelationship?.attitude===1&&socialRelationship.trust===0&&socialRelationship.motives.length===2&&socialRelationship.motives.includes("Protect the dockworkers")&&socialRelationship.limits.length===1&&socialRelationship.contact?.willingness==="cautious"&&socialRelationship.obligations.length===1&&socialRelationship.knowledge[0]?.source==="Mara witnessed the patrol herself", "Stage 32 NPC relationship UI stores independent Attitude and Trust, motives, limits, contact, obligation and sourced knowledge");

    await devtools.evaluate(`(()=>{const form=document.querySelector('#social-faction-form');form.elements.name.value='Lantern Dock Guild';form.elements.identity.value='Harbor workers and merchants';form.elements.goals.value='Keep the harbor open and independent';form.elements.methods.value='Negotiation and collective action';form.elements.reach.value='regional';form.elements.leadership.value='Mara Venn, three elected wardens';form.elements.internalGroups.value='Night Watch Committee, Mutual-Aid Circle';form.elements.knownRelationships.value='River Ferrymen — mutual aid';form.elements.rivalries.value='Customs Office';form.elements.constraints.value='Cannot close during winter supply season';form.elements.vulnerabilities.value='Mutual-aid fund is fragile';form.elements.assetType.value='people';form.elements.assetDescription.value='Two hundred harbor workers';form.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.factions?.some(row=>row.name==='Lantern Dock Guild'))break;await delay(50);}
    const socialFaction=records[0].state.factions.find(row=>row.name==='Lantern Dock Guild');
    assert(socialFaction?.standing===0&&socialFaction.reach==='regional'&&socialFaction.assets.length===1&&socialFaction.internalGroups.length===2&&socialFaction.knownRelationships.length===1, "Stage 32 faction UI records assets, reach, identity, internal groups, known relationships and neutral starting Standing");

    await devtools.evaluate(`(()=>{const form=document.querySelector('#social-clock-form');form.elements.factionId.value='${socialFaction.id}';form.elements.name.value='Secure the east quay';form.elements.goal.value='Gain control of the quay registry';form.elements.segments.value='4';form.elements.visibleSigns.value='Night meetings, clerk avoids questions';form.elements.nextMilestone.value='The clerk accepts the first payment';form.elements.completionOutcome.value='The guild controls the registry';form.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.clocks?.some(row=>row.name==='Secure the east quay'))break;await delay(50);}
    const socialClock=records[0].state.clocks.find(row=>row.name==='Secure the east quay');
    assert(socialClock?.segments===4&&socialClock.factionId===socialFaction.id&&socialClock.progress===0, "Stage 32 faction goal clock starts at zero with a four-segment objective");

    await devtools.evaluate(`document.querySelector('#note-toggle').click();const f=document.querySelector('#note-form');f.elements.text.value='The PC publicly exposed the false harbor levy and protected the workers.';f.requestSubmit()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.domainEvents?.some(ev=>ev.type==='JournalNoteAdded'&&ev.data?.text?.includes('false harbor levy')))break;await delay(50);}
    const socialEvidence=records[0].state.domainEvents.findLast(ev=>ev.type==='JournalNoteAdded'&&ev.data?.text?.includes('false harbor levy'));
    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-standing-form');f.elements.factionId.value='${socialFaction.id}';f.elements.value.value='1';f.elements.sourceEventId.value='${socialEvidence.id}';f.elements.reason.value='The PC protected the guild workers with verified evidence.';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.factions.find(x=>x.id===socialFaction.id)?.standing===1)break;await delay(50);}
    assert(records[0].state.factions.find(x=>x.id===socialFaction.id)?.standing===1, "Stage 32 faction Standing changes only when tied to a recorded campaign event");
    await devtools.evaluate(`document.querySelector('#note-toggle').click();const factionEvidenceForm=document.querySelector('#note-form');factionEvidenceForm.elements.text.value='The guild elected Mara as a new warden and opened a contact office.';factionEvidenceForm.requestSubmit()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.domainEvents?.some(ev=>ev.type==='JournalNoteAdded'&&ev.data?.text?.includes('elected Mara')))break;await delay(50);}
    const factionUpdateEvidence=records[0].state.domainEvents.findLast(ev=>ev.type==='JournalNoteAdded'&&ev.data?.text?.includes('elected Mara'));
    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-faction-update-form');f.elements.factionId.value='${socialFaction.id}';f.elements.sourceEventId.value='${factionUpdateEvidence.id}';f.elements.reason.value='A new warden and contact office changed the faction profile.';f.elements.identity.value='A regional harbor mutual-aid guild';f.elements.publicReputation.value='Reliable protectors of dock workers';f.elements.reach.value='national';f.elements.goals.value='Protect harbor labor rights across the northern coast';f.elements.methods.value='Negotiation, mutual aid and public advocacy';f.elements.leadership.value='Mara Venn, elected senior warden';f.elements.internalGroups.value='Night Watch Committee, Mutual-Aid Circle';f.elements.rivalries.value='Customs Office';f.elements.constraints.value='Avoid closing the winter supply route';f.elements.vulnerabilities.value='Mutual-aid fund remains fragile';f.elements.knownRelationships.value='River Ferrymen — mutual aid';f.elements.assetType.value='knowledge';f.elements.assetDescription.value='An authenticated chart of the northern coastal passages';for(const o of f.elements.memberNpcIds.options)o.selected=o.value==='${combatNpcId}';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.factions.find(x=>x.id===socialFaction.id)?.reach==='national')break;await delay(50);}
    const evolvedFaction=records[0].state.factions.find(x=>x.id===socialFaction.id);
    assert(evolvedFaction?.reach==='national'&&evolvedFaction.internalGroups.length===2&&evolvedFaction.knownRelationships.length===1&&evolvedFaction.assets.length===2&&evolvedFaction.memberNpcIds.includes(combatNpcId), "Stage 32 event-grounded faction editor evolves reach, assets, contacts, groups and NPC membership");

    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-relationship-event-form');f.elements.relationshipId.value='${socialRelationship.id}';f.elements.event.value='Mara fulfilled her promise and introduced the PC to the watch captain.';f.elements.reason.value='Mara followed through on the recorded obligation.';f.elements.attitudeDelta.value='0';f.elements.trustDelta.value='1';f.elements.resolveObligation.value='${socialRelationship.id}__obligation__${socialRelationship.obligations[0].id}';f.elements.knowledgeFact.value='The watch captain meets at dawn';f.elements.knowledgeSource.value='Mara personally arranged the meeting';f.elements.knowledgeVisibility.value='private';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.relationships.find(x=>x.id===socialRelationship.id)?.trust===1)break;await delay(50);}
    const evolvedRelationship=records[0].state.relationships.find(x=>x.id===socialRelationship.id);
    assert(evolvedRelationship?.trust===1&&evolvedRelationship.obligations[0].status==='resolved'&&evolvedRelationship.knowledge.length===2, "Stage 32 relationship editor resolves obligations and records sourced NPC knowledge");


    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-leverage-form');f.elements.target.value='npc:${combatNpcId}';f.elements.description.value='Verified copy of the falsified watch ledger';f.elements.source.value='Copied from and checked against the public harbor registry';f.elements.sourceEventId.value='${socialEvidence.id}';f.elements.supportedRequest.value='Introduce the PC to the dock foreman';f.elements.visibility.value='secret';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.leverage?.some(x=>x.description==='Verified copy of the falsified watch ledger'))break;await delay(50);}
    const socialLeverage=records[0].state.leverage.find(x=>x.description==='Verified copy of the falsified watch ledger');
    assert(socialLeverage?.status==='active'&&socialLeverage.recognizedBy.includes(combatNpcId), "Stage 32 leverage UI preserves its source, recognition, visibility, and exact request scope");

    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-leverage-use-form');f.elements.leverageId.value='${socialLeverage.id}';f.elements.request.value='Introduce the PC to the dock foreman';f.elements.effect.value='consume';f.elements.outcome.value='The NPC agrees to arrange the introduction';f.elements.reason.value='The verified ledger gives the request credible support';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.leverage.find(x=>x.id===socialLeverage.id)?.status==='consumed')break;await delay(50);}
    assert(records[0].state.leverage.find(x=>x.id===socialLeverage.id)?.status==='consumed', "Stage 32 leverage application consumes the asset only for its supported request");

    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-clock-advance-form');f.elements.clockId.value='${socialClock.id}';f.elements.triggerEventId.value='${socialEvidence.id}';f.elements.segments.value='1';f.elements.explanation.value='The public evidence drew attention to the guild objective.';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.clocks.find(x=>x.id===socialClock.id)?.progress===1)break;await delay(50);}
    assert(records[0].state.clocks.find(x=>x.id===socialClock.id)?.advances[0]?.triggerEventId===socialEvidence.id, "Stage 32 goal clock advances with a causal reference to a real campaign event");

    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-faction-turn-form');f.elements.factionId.value='${socialFaction.id}';f.elements.intervalId.value='day-1-downtime-1';f.elements.action.value='investigate';f.elements.rationale.value='The false levy may threaten guild independence.';f.elements.outcome.value='The guild questions the quay clerk.';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.factionTurns?.length===1)break;await delay(50);}
    assert(records[0].state.factionTurns?.length===1&&records[0].state.factionTurns[0].action==='investigate', "Stage 32 faction turn is recorded once within its strategic interval");

    await devtools.evaluate(`(()=>{const f=document.querySelector('#social-check-form');f.elements.npcId.value='${combatNpcId}';f.elements.factionId.value='${socialFaction.id}';f.elements.attribute.value='Presence';f.elements.skill.value='Persuasion';f.elements.difficulty.value='easy';f.elements.request.value='Arrange a meeting with the dock wardens';f.elements.otherSideWants.value='Keep the harbor open';f.elements.otherSideFears.value='A public scandal';f.elements.offer.value='Verified evidence';f.elements.riskThreat.value='The source may be identified';f.elements.stakes.value='The NPC may refuse the meeting';f.elements.successConsequence.value='The NPC agrees to arrange a meeting';f.elements.partialConsequence.value='The NPC offers a private conversation';f.elements.failureConsequence.value='The NPC refuses';f.elements.limitsConcern.value='The request does not require betrayal of the workers';f.elements.approachKey.value='evidence-meeting';f.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0].state.socialChecks?.length===1)break;await delay(50);}
    assert(records[0].state.socialChecks?.length===1&&records[0].state.factions.find(x=>x.id===socialFaction.id)?.standing===1, "Stage 32 social check is persisted without automatically changing faction Standing");

    await devtools.evaluate(`document.querySelector('#start-encounter').click()`);
    await devtools.waitFor(`!!document.querySelector('#pc-attack-form') || !!document.querySelector('#npc-turn-form')`, "structured combat turn UI");
    let combatState=(await readCampaignRecords(devtools))[0].state;
    assert(combatState.encounter?.active===true && combatState.encounter.participants.length===2, "Combat start creates initiative for exactly one PC and one capable NPC");
    assert(combatState.party.length===0, "Combat initiative does not convert the NPC into a PC party member");
    if(combatState.encounter.activeActorId===combatState.activeCharacter.id){
      await devtools.evaluate(`(()=>{const form=document.querySelector('#pc-attack-form');form.elements.targetId.value='${combatNpcId}';form.elements.weaponProfile.value='standard';form.elements.attribute.value='Might';form.elements.skill.value='Melee Weapons';form.elements.defenseMode.value='passive';form.elements.stakes.value='A miss may leave the Scout exposed to a counterattack.';form.requestSubmit()})()`);
    } else {
      await devtools.evaluate(`(()=>{const form=document.querySelector('#npc-turn-form');form.elements.defenseMode.value='passive';form.elements.stakes.value='The guard may injure the Scout while pressing the attack.';form.elements.bodyArea.value='torso';form.requestSubmit()})()`);
    }
    await devtools.waitFor(`(async()=>{const rows=await (async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result??[]);q.onerror=()=>j(q.error)})}finally{db.close()}})();return rows[0]?.state?.encounter?.combatLog?.length===1})()`, "committed browser combat action");
    combatState=(await readCampaignRecords(devtools))[0].state;
    assert(combatState.encounter.combatLog.length===1, "Combat form submits and commits a deterministic attack resolution through IndexedDB");
    assert(combatState.encounter.participants.some(actor=>actor.id===combatState.encounter.combatLog[0].attackerId), "Combat journal records a valid independent combatant as its attacker");
    await devtools.evaluate(`document.querySelector('#end-encounter').click()`);
    await devtools.waitFor(`document.querySelector('#start-encounter') && !document.querySelector('#end-encounter')`, "combat closure");
    combatState=(await readCampaignRecords(devtools))[0].state;
    assert(combatState.encounter.active===false, "Encounter can be closed and campaign returns to freeform play");

    await devtools.evaluate(`document.querySelector('#to-home').click()`);
    await devtools.waitFor(`!!document.querySelector('[data-campaign]')`, "saved campaign list");
    await devtools.evaluate(`document.querySelector('[data-campaign]').click()`);
    await devtools.waitFor(`!!document.querySelector('#end-session')`, "campaign reopen");
    assert(await devtools.evaluate(`document.querySelector('.character-card h2')?.innerText === 'Browser Scout'`), "Saved campaign reopens with the same player character");
    assert(await devtools.evaluate(`document.querySelector('.time-value')?.innerText.includes('12:00')`), "Saved campaign reopens with persistent world time");
    const reopenedCampaign = (await readCampaignRecords(devtools))[0]?.state;
    assert(reopenedCampaign?.journal?.some(entry => entry.kind === 'player' && entry.text.includes('field notes')) &&
      reopenedCampaign?.journal?.some(entry => entry.kind === 'roll' && entry.details?.skill === 'Investigation'),
      "Saved campaign reopens with its prior action and check journal in IndexedDB (journal UI shows only the latest 45 entries)");

    await devtools.send("Page.reload", { ignoreCache: true });
    await devtools.waitFor(`!!document.querySelector('[data-campaign]')`, "application hard reload and save list");
    assert(await devtools.evaluate(`document.querySelector('[data-campaign]')?.innerText.includes('Stage 23 Browser Verification')`), "Hard reload restores the saved campaign list from IndexedDB");
    await devtools.evaluate(`document.querySelector('[data-campaign]').click()`);
    await devtools.waitFor(`!!document.querySelector('#end-session')`, "campaign restore after hard reload");
    assert(await devtools.evaluate(`document.querySelector('.character-card h2')?.innerText === 'Browser Scout'`), "Hard reload restores the saved character");
    const reloadedMagic=(await readCampaignRecords(devtools))[0].state;
    assert(reloadedMagic.activeCharacter.knownSpells.includes('measured_insight')&&reloadedMagic.magicState.actionBenefits.some(row=>row.spellId==='measured_insight'&&row.status==='consumed'), "Stage 28 utility spellbook and consumed benefit survive campaign reload");

    // Stage 30 resource, inventory, travel, and rest UI integration.
    assert(await devtools.evaluate(`document.querySelectorAll('.resource-panel').length===4`), "Stage 30 inventory, supplies, travel, and rest panels render in the solo campaign UI");
    const stage30Before=(await readCampaignRecords(devtools))[0].state;
    const stage30ElapsedBefore=stage30Before.worldTime.elapsedHours;
    const stage30ChapterId=stage30Before.chapter.id;
    const stage30StrainBefore=stage30Before.activeCharacter.strain;
    await devtools.evaluate(`(()=>{const form=document.querySelector('#inventory-add-form');form.closest('details').open=true;form.elements.name.value='Browser Field Kit';form.elements.category.value='tool';form.elements.bulk.value='1';form.elements.quantity.value='1';form.elements.quality.value='Fine';form.elements.description.value='A compact tool kit for the browser verification.';form.elements.equipped.checked=true;form.requestSubmit()})()`);
    await devtools.waitFor(`document.querySelector('.resource-panel')?.innerText.includes('Browser Field Kit')`, "Stage 30 inventory item render");
    let stage30State=(await readCampaignRecords(devtools))[0].state;
    let fieldKit=stage30State.resourceState.inventories[stage30State.activeCharacter.id].items.find(item=>item.name==='Browser Field Kit');
    assert(fieldKit?.bulk===1&&fieldKit.quantity===1&&fieldKit.equipped===true, "Stage 30 inventory item, quality, Bulk, and equipped state persist through the browser UI");
    await devtools.evaluate(`document.querySelector('[data-equip-item="${fieldKit.id}"]')?.click()`);
    await devtools.waitFor(`document.querySelector('[data-equip-item="${fieldKit.id}"]')?.dataset.equipped==='false'`, "Stage 30 equipment toggle");
    stage30State=(await readCampaignRecords(devtools))[0].state;
    fieldKit=stage30State.resourceState.inventories[stage30State.activeCharacter.id].items.find(item=>item.name==='Browser Field Kit');
    assert(fieldKit?.equipped===false, "Stage 30 equip/unequip command persists equipment changes");
    await devtools.evaluate(`(()=>{const form=document.querySelector('#currency-form');form.elements.delta.value='25';form.elements.reason.value='Browser test reward';form.requestSubmit()})()`);
    await devtools.waitFor(`document.querySelector('.resource-summary')?.innerText.includes('25 currency')`, "Stage 30 currency transaction");
    stage30State=(await readCampaignRecords(devtools))[0].state;
    assert(stage30State.resourceState.inventories[stage30State.activeCharacter.id].currency===25, "Stage 30 currency ledger records the browser transaction");
    for (const supplyType of ['food','water']) {
      await devtools.evaluate(`(()=>{const form=document.querySelector('#supply-adjust-form');form.elements.supplyType.value='${supplyType}';form.elements.delta.value='5';form.requestSubmit()})()`);
      await devtools.waitFor(`document.querySelectorAll('.resource-supplies strong')[${supplyType==='food'?0:1}]?.innerText==='5'`, "Stage 30 " + supplyType + " stock");
    }
    stage30State=(await readCampaignRecords(devtools))[0].state;
    assert(stage30State.resourceState.expeditionSupplies.food===5&&stage30State.resourceState.expeditionSupplies.water===5, "Stage 30 food and water stock is stored independently in campaign state");
    await devtools.evaluate(`(()=>{const form=document.querySelector('#travel-prepare-form');form.closest('details').open=true;form.elements.origin.value='Lantern Quay';form.elements.destination.value='Mossbridge';form.elements.estimatedWatches.value='1';form.elements.dailySupplyMultiplier.value='1';form.elements.terrain.value='Woodland track';form.elements.weather.value='Rain';form.elements.pace.value='normal';form.requestSubmit()})()`);
    await devtools.waitFor(`!!document.querySelector('#start-travel')`, "Stage 30 route preparation");
    await devtools.evaluate(`document.querySelector('#start-travel').click()`);
    await devtools.waitFor(`document.querySelector('#advance-travel-watch')&&document.body.innerText.includes('in-progress')`, "Stage 30 route departure");
    await devtools.evaluate(`document.querySelector('#advance-travel-watch').click()`);
    for(let attempt=0;attempt<80;attempt++){stage30State=(await readCampaignRecords(devtools))[0].state;if(stage30State.travel.activeLeg?.status==='arrived')break;await new Promise(resolve=>setTimeout(resolve,50));}
    assert(stage30State.travel.activeLeg?.status==='arrived', "Stage 30 four-hour Travel Watch command commits its arrival state");
    assert(stage30State.worldTime.elapsedHours===stage30ElapsedBefore+4&&stage30State.travel.activeLeg.watchLog.length===1, "Stage 30 route progress and four-hour world-time advance commit together");
    assert(stage30State.resourceState.expeditionSupplies.food===4&&stage30State.resourceState.expeditionSupplies.water===4, "Stage 30 daily food and water provisions are consumed once during the route Watch");
    await devtools.evaluate(`(()=>{const form=document.querySelector('#take-rest-form');form.elements.hours.value='1';form.elements.foodSource.value='settlement';form.elements.safe.checked=true;form.elements.uninterrupted.checked=true;form.elements.basicCare.checked=true;form.requestSubmit()})()`);
    for(let attempt=0;attempt<80;attempt++){stage30State=(await readCampaignRecords(devtools))[0].state;if(Object.values(stage30State.resourceState.restLedger??{}).some(row=>row.hours===1))break;await new Promise(resolve=>setTimeout(resolve,50));}
    assert(Object.values(stage30State.resourceState.restLedger??{}).some(row=>row.hours===1), "Stage 30 one-hour Short Rest is committed to the persistent rest ledger");
    assert(stage30State.worldTime.elapsedHours===stage30ElapsedBefore+5, "Stage 30 one-hour Short Rest advances actual campaign time");
    assert(stage30State.activeCharacter.strain===Math.max(0,stage30StrainBefore-1), "Stage 30 Short Rest recovers one point of Strain through the existing magic engine");
    assert(stage30State.chapter.id===stage30ChapterId&&stage30State.party.length===0, "Stage 30 rest does not fabricate a chapter boundary or add a second PC");
    assert(stage30State.resourceState.expeditionSupplies.food===4&&stage30State.resourceState.expeditionSupplies.water===4, "Stage 30 Short Rest does not charge Long Rest provisions");

    // Stage 31 — material metadata, project reservation and completed Work Session.
    let stage31State=(await readCampaignRecords(devtools))[0].state;
    const stage31PcId=stage31State.activeCharacter.id;
    const stage31ClockBefore=stage31State.worldTime.elapsedHours;
    const stage31Seed=successfulSpellSeed(stage31State.activeCharacter.attributes.Intellect,stage31State.activeCharacter.skills.Crafting??0,1);
    const seedWrite="(async()=>{const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});try{await new Promise((resolve,reject)=>{const tx=db.transaction('campaigns','readwrite');const store=tx.objectStore('campaigns');const request=store.get('"+created.campaignId+"');request.onsuccess=()=>{request.result.state.rng.state="+stage31Seed+";store.put(request.result)};request.onerror=()=>reject(request.error);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}finally{db.close()}})()";
    await devtools.evaluate(seedWrite);
    await devtools.evaluate("(()=>{const form=document.querySelector('#inventory-add-form');form.closest('details').open=true;form.elements.name.value='Browser Wood Stock';form.elements.category.value='material';form.elements.bulk.value='1';form.elements.quantity.value='1';form.elements.quality.value='Basic';form.elements.materialType.value='wood';form.elements.materialGrade.value='Common';form.requestSubmit()})()");
    for(let attempt=0;attempt<80;attempt++){stage31State=(await readCampaignRecords(devtools))[0].state;if(stage31State.resourceState.inventories[stage31PcId].items.some(item=>item.name==='Browser Wood Stock'&&item.materialType==='wood'&&item.materialGrade==='Common'))break;await delay(50);}
    const browserWood=stage31State.resourceState.inventories[stage31PcId].items.find(item=>item.name==='Browser Wood Stock');
    assert(browserWood?.materialType==='wood'&&browserWood.materialGrade==='Common', "Stage 31 material type and grade are stored through the inventory UI");
    await devtools.evaluate("(()=>{const form=document.querySelector('#craft-project-form');form.closest('details').open=true;form.elements.recipeId.value='field_tool';form.elements.name.value='Browser Field Tool Kit';form.requestSubmit()})()");
    for(let attempt=0;attempt<80;attempt++){stage31State=(await readCampaignRecords(devtools))[0].state;if(stage31State.projects.some(project=>project.recipeId==='field_tool'&&project.status==='prepared'))break;await delay(50);}
    let browserProject=stage31State.projects.find(project=>project.recipeId==='field_tool');
    assert(browserProject?.status==='prepared'&&stage31State.resourceState.inventories[stage31PcId].items.find(item=>item.id===browserWood.id).reservedQuantity===1, "Stage 31 project preparation reserves the exact material quantity");
    await devtools.evaluate("document.querySelector('[data-craft-start=\""+browserProject.id+"\"]').click()");
    for(let attempt=0;attempt<80;attempt++){stage31State=(await readCampaignRecords(devtools))[0].state;browserProject=stage31State.projects.find(project=>project.id===browserProject.id);if(browserProject?.status==='in-progress')break;await delay(50);}
    assert(browserProject?.status==='in-progress', "Stage 31 project starts from the project control");
    await devtools.evaluate("document.querySelector('#craft-work-form-"+browserProject.id+"').requestSubmit()");
    for(let attempt=0;attempt<80;attempt++){stage31State=(await readCampaignRecords(devtools))[0].state;browserProject=stage31State.projects.find(project=>project.id===browserProject.id);if(browserProject?.status==='completed')break;await delay(50);}
    assert(browserProject?.status==='completed', "Stage 31 Work Session completes the prepared field project through the player UI");
    const craftedFieldTool=stage31State.resourceState.inventories[stage31PcId].items.find(item=>item.recipeId==='field_tool');
    assert(craftedFieldTool?.toolKind==='field-kit'&&stage31State.resourceState.inventories[stage31PcId].items.find(item=>item.id===browserWood.id).quantity===0, "Stage 31 crafted output is added and reserved material is consumed once");
    assert(stage31State.worldTime.elapsedHours===stage31ClockBefore+4&&stage31State.party.length===0, "Stage 31 Work Session advances four hours without adding another PC");

    // Re-establish a known pack location after the Stage 30 travel exercise so location-bound world items are tested at their authored site.
    if(await devtools.evaluate(`!!document.querySelector('#complete-travel')`)){
      await devtools.evaluate(`document.querySelector('#complete-travel').click()`);
      for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.travel?.activeLeg?.status==='completed')break;await delay(50);}
    }
    await devtools.evaluate(`(()=>{const details=document.querySelector('#new-scene-details');details.open=true;const form=document.querySelector('#scene-form');form.elements.title.value='Return to Lantern Quay';form.elements.location.value='Lantern Quay';form.elements.objective.value='Review the harbor warning records.';form.elements.pressure.value='The tide is turning.';form.requestSubmit();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.currentLocationId==='loc-lantern-quay')break;await delay(50);}
    assert(records[0].state.worldContent.currentLocationId==='loc-lantern-quay', "Stage 37 current location synchronizes to a new scene established at a library location");

    // Stage 37 — instantiate setting content, claim an item, record quest/rumor/world-event progress, and author a campaign record.
    const contentPanelReady=await devtools.evaluate(`document.querySelector('.world-content-panel')?.innerText.includes('meridian-coast')===true`);
    assert(contentPanelReady, "Stage 37 content panel identifies the selected reusable setting pack");
    await devtools.evaluate(`(()=>{const browse=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Browse reusable content'));browse.open=true;const button=document.querySelector('[data-world-add="npcs|npc-mara-vell"]');button.click();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.instances?.npcs?.some(row=>row.contentId==='npc-mara-vell'))break;await delay(50);}
    assert(records[0].state.npcRoster.some(row=>row.sourceContentId==='npc-mara-vell'&&row.present===true), "Stage 37 NPC instantiation adds a location-present authored NPC to the existing campaign roster");
    await devtools.evaluate(`(()=>{const browse=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Browse reusable content'));browse.open=true;document.querySelector('[data-world-add="items|item-signal-lantern"]').click();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.instances?.items?.some(row=>row.contentId==='item-signal-lantern'&&row.status==='available'))break;await delay(50);}
    assert(records[0].state.worldContent.instances.items.some(row=>row.contentId==='item-signal-lantern'&&row.status==='available'), "Stage 37 world item becomes available at its authored location without entering inventory");
    await devtools.evaluate(`document.querySelector('[data-world-claim="item-signal-lantern"]').click()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.resourceState?.inventories?.[records[0].state.activeCharacter.id]?.items?.some(row=>row.name==='Signal Lantern'))break;await delay(50);}
    assert(records[0].state.resourceState.inventories[records[0].state.activeCharacter.id].items.some(row=>row.name==='Signal Lantern'&&row.toolKind==='signal-lantern'), "Stage 37 claimed item transfers through the authoritative inventory ledger");
    await devtools.evaluate(`(()=>{const section=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Campaign quests'));section.open=true;const form=document.querySelector('#world-quest-form');form.elements.contentId.value='quest-bell-sequence';form.elements.operation.value='complete-objective';form.elements.objectiveId.value='objective-bell-observe';form.elements.evidenceTags.value='observation';form.elements.sourceEventId.selectedIndex=1;form.requestSubmit();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.questProgress?.['quest-bell-sequence']?.objectiveStates?.['objective-bell-observe']==='complete')break;await delay(50);}
    assert(records[0].state.worldContent.questProgress['quest-bell-sequence'].objectiveStates['objective-bell-observe']==='complete', "Stage 37 quest objective advances with required evidence and an existing campaign event");
    await devtools.evaluate(`(()=>{const section=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Browse reusable content'));section.open=true;const details=[...section.querySelectorAll('.world-content-category')].find(row=>row.innerText.startsWith('World Events'));details.open=true;document.querySelector('[data-world-add="worldEvents|event-bell-signal-drift"]').click();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.instances?.worldEvents?.some(row=>row.contentId==='event-bell-signal-drift'))break;await delay(50);}
    await devtools.evaluate(`(()=>{const section=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Rumors and world events'));section.open=true;const form=document.querySelector('#world-rumor-form');form.elements.contentId.value='rumor-early-bell';form.elements.sourceEventId.selectedIndex=1;form.requestSubmit();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.rumorDiscoveries?.some(row=>row.contentId==='rumor-early-bell'))break;await delay(50);}
    assert(records[0].state.worldContent.rumorDiscoveries.some(row=>row.contentId==='rumor-early-bell'&&row.truthStatus==='unverified'), "Stage 37 discovered rumor is persisted as unverified, not treated as fact");
    await devtools.evaluate(`(()=>{const form=document.querySelector('#world-event-form');form.elements.contentId.value='event-bell-signal-drift';form.elements.operation.value='trigger';form.elements.sourceEventId.selectedIndex=1;form.elements.notes.value='The harbor bell discrepancy is recorded.';form.requestSubmit();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.worldEventStates?.['event-bell-signal-drift']?.status==='triggered')break;await delay(50);}
    assert(records[0].state.worldContent.worldEventStates['event-bell-signal-drift'].status==='triggered', "Stage 37 world event moves to triggered only after an explicit source-backed transition");
    await devtools.evaluate(`(()=>{const section=[...document.querySelectorAll('.world-content-browser')].find(row=>row.innerText.includes('Author custom content'));section.open=true;const form=document.querySelector('#world-content-custom-form');form.elements.contentType.value='locations';form.elements.recordJson.value=JSON.stringify({id:'custom-old-quay-garden',name:'Old Quay Garden',summary:'A small walled garden beside the harbor lanes.',tags:['garden','harbor'],region:'Meridian Coast',description:'A salt-worn courtyard with a rain cistern.',features:['Stone benches','Rain cistern'],hazards:['Loose flagstones'],connectedLocationIds:['loc-lantern-quay']});form.requestSubmit();})()`);
    for(let attempt=0;attempt<80;attempt++){records=await readCampaignRecords(devtools);if(records[0]?.state?.worldContent?.customRecords?.locations?.some(row=>row.id==='custom-old-quay-garden'))break;await delay(50);}
    assert(records[0].state.worldContent.customRecords.locations.some(row=>row.id==='custom-old-quay-garden'), "Stage 37 custom campaign content is schema-validated and persisted");
    const swRegistration = await devtools.evaluate(`(async()=>{
      const reg=await navigator.serviceWorker.ready;
      return {controlled:!!navigator.serviceWorker.controller,active:reg.active?.state??null};
    })()`);
    assert(swRegistration.active === "activated", "PWA service worker installs and activates");
    if (!swRegistration.controlled) {
      // The preceding IndexedDB persistence check intentionally used a hard reload.
      // Use ordinary navigation here so Chrome allows the activated worker to control the page.
      await devtools.send("Page.reload");
      await devtools.waitFor(`!!navigator.serviceWorker?.controller`, "service worker control after normal navigation", 20000).catch(async error => {
        const diagnostic = await devtools.evaluate(`(async()=>{
          const regs=await navigator.serviceWorker.getRegistrations();
          return {controller:navigator.serviceWorker.controller?.scriptURL??null,registrations:regs.map(reg=>({scope:reg.scope,active:reg.active?.state??null,installing:reg.installing?.state??null,waiting:reg.waiting?.state??null})),cacheNames:await caches.keys()};
        })()`);
        throw new Error("Service worker did not control the page after normal navigation: " + error.message + ". Diagnostics: " + JSON.stringify(diagnostic));
      });
    }
    const swReady = await devtools.evaluate(`(async()=>{const reg=await navigator.serviceWorker.ready;return {controlled:!!navigator.serviceWorker.controller,active:reg.active?.state??null}})()`);
    assert(swReady.controlled && swReady.active === "activated", "PWA service worker controls the page");
    const contentCache=await devtools.evaluate(`(async()=>({library:!!await caches.match('/packages/content/src/world-content-library.mjs'),engine:!!await caches.match('/packages/core/src/world-content-engine.mjs')}))()`);
    assert(contentCache.library&&contentCache.engine, "Stage 37 content library and campaign engine are included in the PWA offline precache");
    await devtools.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await devtools.send("Page.reload");
    await devtools.waitFor(`!!document.querySelector('[data-campaign]')`, "offline cached application shell", 15000);
    assert(await devtools.evaluate(`document.querySelector('[data-campaign]')?.innerText.includes('Stage 23 Browser Verification')`), "Offline reload restores the PWA shell and saved campaign list");
    await devtools.evaluate(`document.querySelector('[data-campaign]').click()`);
    await devtools.waitFor(`!!document.querySelector('.world-content-panel')`, "saved world content campaign opens while offline", 15000);
    assert(await devtools.evaluate(`document.querySelector('.world-content-panel')?.innerText.includes('meridian-coast')===true`), "Offline campaign reopen loads the saved Stage 37 database and cached content pack");
    await devtools.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    assert(browserErrors.length === 0, `Browser runtime has no uncaught errors (${browserErrors.length})`);
    console.log(`Stage 23–37 browser smoke: ${checks.length}/${checks.length} PASS`);
    for (const check of checks) console.log(`PASS ${check}`);
    console.log(`Browser: ${browserVersion.Browser}`);
  } finally {
    devtools?.close();
    if (chrome && !chrome.killed) chrome.kill("SIGTERM");
    if (server && !server.killed) server.kill("SIGTERM");
    await delay(250);
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`Stage 23–37 browser smoke FAILED: ${error.stack ?? error.message}`);
  if (browserErrors.length) console.error("Browser errors:", browserErrors);
  process.exitCode = 1;
});
