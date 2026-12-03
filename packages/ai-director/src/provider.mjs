import { buildDirectorMessages, parseDirectorOutput } from "./director-contract.mjs";

function readConfig(env) {
  const apiKey = typeof env.AI_DIRECTOR_API_KEY === "string" ? env.AI_DIRECTOR_API_KEY.trim() : "";
  const model = typeof env.AI_DIRECTOR_MODEL === "string" ? env.AI_DIRECTOR_MODEL.trim() : "";
  const base = typeof env.AI_DIRECTOR_BASE_URL === "string" && env.AI_DIRECTOR_BASE_URL.trim()
    ? env.AI_DIRECTOR_BASE_URL.trim()
    : "https://api.openai.com/v1";
  let url;
  try { url = new URL(base); }
  catch { return { error: "invalid-base-url" }; }
  const localHttp = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && localHttp)) || url.username || url.password || url.search || url.hash) {
    return { error: "base-url-must-be-https" };
  }
  url.pathname = url.pathname.replace(/\/+$/, "");
  const endpoint = url.pathname.endsWith("/chat/completions")
    ? url
    : new URL((url.pathname.endsWith("/v1") ? url.pathname : url.pathname + "/v1") + "/chat/completions", url.origin);
  return { apiKey, model, endpoint: endpoint.toString(), error: null };
}

export function getDirectorProviderStatus(env = process.env) {
  const config = readConfig(env);
  if (config.error) return { configured: false, provider: "OpenAI-compatible", model: "", reason: config.error };
  if (!config.apiKey) return { configured: false, provider: "OpenAI-compatible", model: config.model, reason: "missing-api-key" };
  if (!config.model) return { configured: false, provider: "OpenAI-compatible", model: "", reason: "missing-model" };
  return { configured: true, provider: "OpenAI-compatible", model: config.model, reason: null };
}

export async function requestDirectorResponse(request, {
  env = process.env,
  fetchImpl = globalThis.fetch,
  signal = AbortSignal.timeout(45000),
} = {}) {
  const config = readConfig(env);
  if (config.error) {
    const error = new Error("AI Director server configuration is invalid: " + config.error + ".");
    error.statusCode = 503;
    throw error;
  }
  if (!config.apiKey || !config.model) {
    const error = new Error("AI Director is not configured. Set AI_DIRECTOR_API_KEY and AI_DIRECTOR_MODEL on the server.");
    error.statusCode = 503;
    throw error;
  }
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");
  const messages = buildDirectorMessages(request);
  let response;
  try {
    response = await fetchImpl(config.endpoint, {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        "Authorization": "Bearer " + config.apiKey,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({ model: config.model, messages, temperature: 0.7, max_tokens: 1200 }),
    });
  } catch (error) {
    const failure = new Error(error?.name === "TimeoutError" ? "AI Director request timed out." : "AI Director provider could not be reached.");
    failure.statusCode = 502;
    throw failure;
  }
  const raw = await response.text();
  if (raw.length > 128000) {
    const error = new Error("AI Director provider response exceeded the size limit.");
    error.statusCode = 502;
    throw error;
  }
  let payload;
  try { payload = JSON.parse(raw); }
  catch {
    const error = new Error("AI Director provider returned invalid JSON.");
    error.statusCode = 502;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("AI Director provider returned HTTP " + response.status + ".");
    error.statusCode = 502;
    throw error;
  }
  const content = payload?.choices?.[0]?.message?.content;
  const output = parseDirectorOutput(content, request.context, { checkResolution: request.checkResolution ?? null });
  return { output, provider: "OpenAI-compatible", model: config.model };
}
