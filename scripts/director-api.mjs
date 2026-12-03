import { getDirectorProviderStatus, requestDirectorResponse } from "../packages/ai-director/src/provider.mjs";

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
  const declared = Number(request.headers["content-length"] ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    const error = new Error("AI Director request is too large.");
    error.statusCode = 413;
    throw error;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("AI Director request is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch {
    const error = new Error("AI Director request must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

export function createDirectorApiHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  clock = () => Date.now(),
  maxRequestsPerMinute = 8,
} = {}) {
  const rateWindows = new Map();
  return async function directorApi(request, response, url = new URL(request.url, "http://" + (request.headers.host ?? "localhost"))) {
    if (url.pathname !== "/api/director/status" && url.pathname !== "/api/director/respond") return false;

    if (url.pathname === "/api/director/status") {
      if (request.method !== "GET") {
        sendJson(response, 405, { error: "method-not-allowed" });
        return true;
      }
      sendJson(response, 200, getDirectorProviderStatus(env));
      return true;
    }

    if (request.method !== "POST") {
      sendJson(response, 405, { error: "method-not-allowed" });
      return true;
    }
    const site = request.headers["sec-fetch-site"];
    if (site === "cross-site") {
      sendJson(response, 403, { error: "cross-origin-request-blocked" });
      return true;
    }
    const origin = request.headers.origin;
    if (!origin) {
      sendJson(response, 403, { error: "origin-required" });
      return true;
    }
    try {
      if (new URL(origin).host !== request.headers.host) {
        sendJson(response, 403, { error: "cross-origin-request-blocked" });
        return true;
      }
    } catch {
      sendJson(response, 403, { error: "invalid-origin" });
      return true;
    }
    if (!String(request.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
      sendJson(response, 415, { error: "application-json-required" });
      return true;
    }
    const status = getDirectorProviderStatus(env);
    if (!status.configured) {
      sendJson(response, 503, { error: "director-not-configured", reason: status.reason });
      return true;
    }

    const address = request.socket?.remoteAddress ?? "unknown";
    const now = clock();
    const recent = (rateWindows.get(address) ?? []).filter(timestamp => now - timestamp < 60000);
    if (recent.length >= maxRequestsPerMinute) {
      sendJson(response, 429, { error: "rate-limit-exceeded" });
      return true;
    }
    recent.push(now);
    rateWindows.set(address, recent);

    try {
      const body = await readJsonBody(request);
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          Object.keys(body).some(key => !["context", "playerIntent", "checkResolution"].includes(key))) {
        sendJson(response, 400, { error: "invalid-director-request" });
        return true;
      }
      const result = await requestDirectorResponse(body, { env, fetchImpl });
      sendJson(response, 200, result);
    } catch (error) {
      const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 400;
      sendJson(response, statusCode, { error: error.message || "director-request-failed" });
    }
    return true;
  };
}
