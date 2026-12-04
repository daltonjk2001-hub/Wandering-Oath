import test from "node:test";
import assert from "node:assert/strict";
import { generateLocalModelDirectorResponse, LocalModelAdapterError } from "../src/model-adapter.mjs";

function context() {
  return {
    schemaVersion:"model-visible-director.v1",
    world:null,
    campaign:{name:"Test",setting:"Fantasy"},
    scene:{title:"At the crossing",location:"Old Ford",objective:"Find a safe route",status:"active"},
    worldTime:{day:1,watch:1,hour:8,minute:0,elapsedHours:0},
    playerCharacter:{
      name:"Ari",attributes:{Might:2,Presence:2},skills:{Athletics:2,Navigation:2},
      capabilities:{capabilities:[],specializations:[]},
    },
    npcs:[],relationships:[],factions:[],clocks:[],resources:{},encounter:{active:false,round:0},travel:{active:false,status:""},
  };
}
function request(overrides = {}) {
  return {
    schemaVersion:"director-model-request.v1",
    task:"director-response",
    playerAction:"I study the river crossing.",
    context:context(),
    ...overrides,
  };
}
const validOutput = { narration:"The current pulls hard against the old stones.", choices:[] };

test("sends only bounded data and validates model output with the existing Director contract", async () => {
  let received;
  const result = await generateLocalModelDirectorResponse({
    async generate(args) { received = args; return validOutput; },
  }, request());
  assert.equal(result.narration, validOutput.narration);
  assert.equal(received.input.schemaVersion, "director-model-request.v1");
  assert.equal(received.input.context.schemaVersion, "model-visible-director.v1");
  assert.equal(Object.isFrozen(received.input.context), true);
  assert.equal(Object.isFrozen(received.input.context.playerCharacter.attributes), true);
  assert.equal(Object.isFrozen(request().context), false, "adapter must not freeze caller-owned context");
  assert.equal(Object.hasOwn(received, "tools"), false);
  assert.equal(Object.hasOwn(received, "commands"), false);
  assert.equal(Object.hasOwn(received, "storage"), false);
  assert.equal(Object.hasOwn(received, "rng"), false);
  assert.equal(Object.hasOwn(received, "network"), false);
});

test("rejects extra request keys and non-model-visible context", async () => {
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:async()=>validOutput }, request({ privilegedTool:"commitState" })),
    error => error instanceof LocalModelAdapterError && error.code === "invalid-request",
  );
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:async()=>validOutput }, request({ context:{...context(),campaignId:"save-secret"} })),
    error => error instanceof LocalModelAdapterError && error.code === "invalid-context",
  );
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:async()=>validOutput }, request({
      context:{...context(),playerCharacter:{...context().playerCharacter,capabilities:{}}},
    })),
    error => error instanceof LocalModelAdapterError && error.code === "invalid-context",
  );
});

test("rejects hallucinated Attribute/Skill references through Stage 34 validation", async () => {
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:async()=>({
      narration:"I will use a made-up trait.",
      choices:[],
      suggestedCheck:{attribute:"Luck",skill:"Navigation",difficulty:"moderate",stakes:"The route may be lost.",partialAllowed:true},
    }) }, request()),
    error => error instanceof LocalModelAdapterError && error.code === "invalid-output",
  );
});

test("rejects malformed model output and unknown output keys", async () => {
  for (const output of [{ narration:"A result.", tools:["mutate"] }, { choices:[] }, "not-json"]) {
    await assert.rejects(
      generateLocalModelDirectorResponse({ generate:async()=>output }, request()),
      error => error instanceof LocalModelAdapterError && error.code === "invalid-output",
    );
  }
});

test("returns a clear error when no local runtime is installed", async () => {
  await assert.rejects(
    generateLocalModelDirectorResponse(null, request()),
    error => error instanceof LocalModelAdapterError && error.code === "runtime-unavailable",
  );
});

test("cancels a running local inference request", async () => {
  const controller = new AbortController();
  const pending = generateLocalModelDirectorResponse({
    generate:({signal})=>new Promise((resolve,reject)=>{
      signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
    }),
  }, request(), { signal:controller.signal, timeoutMs:10000 });
  controller.abort();
  await assert.rejects(pending, error => error instanceof LocalModelAdapterError && error.code === "cancelled");
});

test("enforces bounded timeout and runtime limits", async () => {
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:()=>new Promise(()=>{}) }, request(), { timeoutMs:5 }),
    error => error instanceof LocalModelAdapterError && error.code === "timeout",
  );
  await assert.rejects(
    generateLocalModelDirectorResponse({ generate:async()=>validOutput }, request(), { maxOutputTokens:99999 }),
    error => error instanceof LocalModelAdapterError && error.code === "invalid-runtime-limits",
  );
});
