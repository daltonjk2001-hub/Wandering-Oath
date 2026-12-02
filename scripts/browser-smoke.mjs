import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checks = [];
const errors = [];
const sleep = ms => delay(ms);

function assert(value, label) {
  if (!value) throw new Error(`FAIL: ${label}`);
  checks.push(label);
}

async function port() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const value = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return value;
}

async function ready(url, label) {
  const until = Date.now() + 15000;
  let last;
  while (Date.now() < until) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      last = new Error(`HTTP ${response.status}`);
    } catch (error) { last = error; }
    await sleep(100);
  }
  throw new Error(`${label} unavailable: ${last?.message}`);
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
      if (message.id && this.pending.has(message.id)) {
        const item = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(item.timer);
        message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result ?? {});
      }
    });
  }
  send(method, params = {}, timeout = 15000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const response = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result?.value;
  }
  async wait(expression, label, timeout = 20000) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await this.eval(expression).catch(() => false)) return;
      await sleep(100);
    }
    const state = await this.eval("({url:location.href,text:document.body?.innerText?.slice(0,500)})").catch(() => null);
    throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(state)}`);
  }
}

async function readState(cdp, campaignId) {
  return cdp.eval(`(async()=>{
    const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
    try{return await new Promise((resolve,reject)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').get(${JSON.stringify(campaignId)});q.onsuccess=()=>resolve(q.result?.state??null);q.onerror=()=>reject(q.error)})}
    finally{db.close()}
  })()`);
}

async function main() {
  const chromePath = process.env.CHROME_PATH ?? process.env.CHROMIUM_PATH ?? "google-chrome";
  const profile = await mkdtemp(path.join(tmpdir(), "rpg-stage23-"));
  const debugPort = await port();
  const appPort = await port();
  const url = `http://127.0.0.1:${appPort}/`;
  let server, chrome, cdp;
  try {
    server = spawn(process.execPath, [path.join(ROOT, "scripts/dev-server.mjs")], {
      cwd: ROOT, env: { ...process.env, PORT: String(appPort), HOST: "127.0.0.1" }, stdio: "ignore"
    });
    await ready(url, "RPG server");
    chrome = spawn(chromePath, [
      "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
      "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
      "--disable-component-update", "--disable-sync", "--remote-allow-origins=*",
      `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, "about:blank"
    ], { stdio: "ignore" });
    const version = await (await ready(`http://127.0.0.1:${debugPort}/json/version`, "Chrome DevTools")).json();
    const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); });
    cdp = new CDP(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Page.navigate", { url });
    await cdp.wait("!!document.querySelector('#new-campaign')", "home screen");
    assert(await cdp.eval("document.title === 'AI Dungeon Master RPG'"), "PWA home screen loads in a real Chromium tab");
    assert(await cdp.eval("'indexedDB' in window"), "Browser IndexedDB is available");

    await cdp.eval("document.querySelector('#new-campaign').click()");
    await cdp.wait("!!document.querySelector('#create-form')", "campaign creation form");
    await cdp.eval(`
      document.querySelector('[name=campaignName]').value='Stage 23 Browser Verification';
      document.querySelector('[name=characterName]').value='Browser Scout';
      document.querySelector('[name=archetype]').value='scout';
      document.querySelector('[name=setting]').value='Lantern Quay Test Coast';
      document.querySelector('#create-form').requestSubmit();
    `);
    await cdp.wait("!!document.querySelector('#start-session')", "new campaign view");
    assert(await cdp.eval("document.body.innerText.includes('Browser Scout')"), "Campaign creation renders the player character");
    assert(await cdp.eval("!document.querySelector('#start-session').disabled"), "Campaign controls are enabled after initial save completes");
    const campaignRows = await cdp.eval(`(async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('ai-dungeon-master-rpg',2);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const tx=db.transaction('campaigns','readonly');const q=tx.objectStore('campaigns').getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}finally{db.close()}})()`);
    assert(campaignRows.length === 1, "New campaign is written as one IndexedDB campaign record");
    const campaignId = campaignRows[0].campaignId;
    assert(campaignRows[0].state.party.length === 0 && campaignRows[0].state.activeCharacter.role === "player-character", "Solo mode keeps exactly one PC and no NPC party members");

    await cdp.eval("document.querySelector('#start-session').click()");
    await cdp.wait("!!document.querySelector('#end-session')", "chapter start");
    assert(await cdp.eval("document.querySelector('.scene-state')?.innerText.includes('In play')"), "Chapter start updates the play state");
    assert(await cdp.eval("!document.querySelector('#advance-watch').disabled"), "Controls are re-enabled after a saved command completes");
    await cdp.eval(`
      document.querySelector('[name=action]').value='I follow the wet footprints toward the harbor bell.';
      document.querySelector('[name=stakes]').value='The rising tide may erase the trail.';
      document.querySelector('[name=attribute]').value='Awareness';
      document.querySelector('[name=skill]').value='Survival';
      document.querySelector('[name=difficulty]').value='easy';
      document.querySelector('#action-form').requestSubmit();
    `);
    await cdp.wait("document.querySelector('.journal-list')?.innerText.includes('RULES ENGINE')", "mixed-dice journal entry");
    const roll = await cdp.eval("({text:document.querySelector('.journal-list').innerText,dice:document.querySelectorAll('.journal-list .die').length})");
    assert(roll.text.includes("wet footprints") && roll.text.includes("Survival (Awareness)"), "Freeform action resolves a mixed-dice check and enters the journal");
    assert(roll.dice >= 2, "Rendered check shows the Attribute and Skill dice");
    let state = await readState(cdp, campaignId);
    assert(state.journal.some(entry => entry.kind === "roll"), "Resolved check is committed to IndexedDB");
    assert(state.rng.drawCount > 0, "Check persists the deterministic RNG advancement");
    const drawCount = state.rng.drawCount;
    const journalCount = state.journal.length;

    await cdp.eval("document.querySelector('#advance-watch').click()");
    await cdp.wait("document.querySelector('.time-value')?.innerText.includes('12:00')", "four-hour world-time advance");
    state = await readState(cdp, campaignId);
    assert(state.worldTime.elapsedHours === 4 && state.worldTime.hour === 12, "One Watch advances world time by exactly four hours");
    assert(state.rng.drawCount === drawCount && state.journal.length === journalCount + 1, "Time advance preserves prior roll history and does not reroll");

    await cdp.eval("document.querySelector('#to-home').click()");
    await cdp.wait("!!document.querySelector('[data-campaign]')", "saved campaign list");
    await cdp.eval("document.querySelector('[data-campaign]').click()");
    await cdp.wait("!!document.querySelector('#end-session')", "campaign reopen");
    assert(await cdp.eval("document.querySelector('.character-card h2')?.innerText === 'Browser Scout'"), "Reopened campaign restores the same character");
    assert(await cdp.eval("document.querySelector('.time-value')?.innerText.includes('12:00')"), "Reopened campaign restores world time");
    assert(await cdp.eval("document.querySelector('.journal-list')?.innerText.includes('wet footprints')"), "Reopened campaign restores action and roll history");

    await cdp.send("Page.reload", { ignoreCache: true });
    await cdp.wait("!!document.querySelector('[data-campaign]')", "hard reload and campaign list");
    assert(await cdp.eval("document.querySelector('[data-campaign]')?.innerText.includes('Stage 23 Browser Verification')"), "Hard reload reconstructs saved campaigns from IndexedDB");
    await cdp.eval("document.querySelector('[data-campaign]').click()");
    await cdp.wait("!!document.querySelector('#end-session')", "campaign after hard reload");
    assert(await cdp.eval("document.querySelector('.character-card h2')?.innerText === 'Browser Scout'"), "Hard reload restores the saved character");

    const swBefore = await cdp.eval(`(async()=>({
      supported:"serviceWorker" in navigator,
      secure:isSecureContext,
      origin:location.origin,
      registrations:("serviceWorker" in navigator) ? (await navigator.serviceWorker.getRegistrations()).map(r=>({
        scope:r.scope, active:r.active?.state??null, waiting:r.waiting?.state??null,
        installing:r.installing?.state??null, script:r.active?.scriptURL??r.installing?.scriptURL??null
      })) : []
    }))()`);
    console.log("Service worker before explicit registration:", JSON.stringify(swBefore));
    assert(swBefore.supported && swBefore.secure, "Browser supports service workers on this test origin");
    if (!swBefore.registrations.length) {
      await cdp.eval(`(()=>{navigator.serviceWorker.register('/sw.js').then(r=>{window.__stage23SwRegistration={scope:r.scope}},e=>{window.__stage23SwError=e.message});return true})()`);
    }
    await cdp.wait("(async()=>{const regs=await navigator.serviceWorker.getRegistrations();return regs.length>0})()", "service worker registration record", 15000);
    const registrationState = await cdp.eval(`(async()=>{const r=(await navigator.serviceWorker.getRegistrations())[0];return {
      scope:r.scope, active:r.active?.state??null, waiting:r.waiting?.state??null,
      installing:r.installing?.state??null, controller:!!navigator.serviceWorker.controller,
      error:window.__stage23SwError??null
    }})()`);
    console.log("Service worker registration state:", JSON.stringify(registrationState));
    assert(!registrationState.error, "Service worker registration has no script error");
    await cdp.wait("(async()=>{const r=(await navigator.serviceWorker.getRegistrations())[0];return r?.active?.state==='activated'})()", "service worker activation", 20000);
    if (!await cdp.eval("!!navigator.serviceWorker.controller")) {
      // A cache-busting hard reload can bypass the service worker; use a normal navigation here.
      await cdp.send("Page.reload", {});
    }
    await cdp.wait("!!navigator.serviceWorker?.controller", "service worker page control", 15000);
    const sw = await cdp.eval(`(async()=>{const r=(await navigator.serviceWorker.getRegistrations())[0];return {
      controller:!!navigator.serviceWorker.controller,state:r?.active?.state??null,scope:r?.scope??null
    }})()`);
    console.log("Service worker active state:", JSON.stringify(sw));
    assert(sw.controller && sw.state === "activated", "PWA service worker installs, activates, and controls the page");
    await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await cdp.send("Page.reload", { ignoreCache: true });
    await cdp.wait("!!document.querySelector('[data-campaign]')", "offline PWA home", 15000);
    assert(await cdp.eval("document.querySelector('[data-campaign]')?.innerText.includes('Stage 23 Browser Verification')"), "Offline reload restores cached PWA shell and saved campaign list");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    assert(errors.length === 0, `No uncaught browser exceptions (observed ${errors.length})`);
    console.log(`Stage 23 browser smoke: ${checks.length}/${checks.length} PASS`);
    for (const label of checks) console.log(`PASS ${label}`);
    console.log(`Browser: ${version.Browser}`);
  } finally {
    cdp?.ws.close();
    if (chrome && !chrome.killed) chrome.kill("SIGTERM");
    if (server && !server.killed) server.kill("SIGTERM");
    await sleep(250);
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`Stage 23 browser smoke FAILED: ${error.stack ?? error.message}`);
  if (errors.length) console.error("Browser exceptions:", errors);
  process.exitCode = 1;
});
