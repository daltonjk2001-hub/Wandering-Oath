import { validateDirectorOutput } from "./director-contract.mjs";

const CONTEXT_KEYS = new Set([
  "schemaVersion", "world", "campaign", "scene", "worldTime", "playerCharacter",
  "npcs", "relationships", "factions", "clocks", "resources", "encounter", "travel",
]);
const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

export class LocalModelAdapterError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "LocalModelAdapterError";
    this.code = code;
  }
}

function validateRequest(request) {
  if (!isRecord(request) || Object.keys(request).some(key => !["schemaVersion", "task", "playerAction", "context"].includes(key))) {
    throw new LocalModelAdapterError("invalid-request", "Model request has an unsupported shape.");
  }
  if (request.schemaVersion !== "director-model-request.v1" || request.task !== "director-response") {
    throw new LocalModelAdapterError("invalid-request", "Model request schema or task is unsupported.");
  }
  if (typeof request.playerAction !== "string" || request.playerAction.trim().length < 1 || request.playerAction.length > 2000) {
    throw new LocalModelAdapterError("invalid-request", "Player action must contain 1–2000 characters.");
  }
  if (!isRecord(request.context) || request.context.schemaVersion !== "model-visible-director.v1" ||
      Object.keys(request.context).some(key => !CONTEXT_KEYS.has(key)) ||
      !isRecord(request.context.playerCharacter) ||
      !isRecord(request.context.playerCharacter.attributes) ||
      !isRecord(request.context.playerCharacter.skills) ||
      !isRecord(request.context.playerCharacter.capabilities) ||
      !Array.isArray(request.context.playerCharacter.capabilities.capabilities) ||
      !Array.isArray(request.context.playerCharacter.capabilities.specializations)) {
    throw new LocalModelAdapterError("invalid-context", "Model context is not the approved model-visible Director projection.");
  }
}

/**
 * Calls a replaceable local runtime with data only—no tools, commands, storage,
 * RNG, network client, or reducer capability is supplied. The returned proposal
 * is validated against the existing Stage 34 Director output contract.
 *
 * This adapter does not select or implement a concrete inference runtime.
 */
export async function generateLocalModelDirectorResponse(runtime, request, {
  signal = undefined,
  timeoutMs = 15000,
  maxOutputTokens = 900,
} = {}) {
  validateRequest(request);
  if (!runtime || typeof runtime.generate !== "function") {
    throw new LocalModelAdapterError("runtime-unavailable", "No compatible local model runtime is available.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
      !Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 4096) {
    throw new LocalModelAdapterError("invalid-runtime-limits", "Local model request limits are outside the approved bounds.");
  }
  if (signal?.aborted) throw new LocalModelAdapterError("cancelled", "Local model request was cancelled.");

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  let timeout;
  let abortListener;
  try {
    const aborted = new Promise((_, reject) => {
      abortListener = () => reject(new LocalModelAdapterError(
        signal?.aborted ? "cancelled" : "timeout",
        signal?.aborted ? "Local model request was cancelled." : "Local model request exceeded its time limit.",
      ));
      controller.signal.addEventListener("abort", abortListener, { once: true });
    });
    timeout = setTimeout(() => controller.abort(new Error("Local model request timed out.")), timeoutMs);
    const safeContext = deepFreeze(structuredClone(request.context));
    const input = Object.freeze({
      schemaVersion: request.schemaVersion,
      task: request.task,
      playerAction: request.playerAction.trim(),
      context: safeContext,
    });
    const raw = await Promise.race([
      Promise.resolve().then(() => runtime.generate({
        input,
        signal: controller.signal,
        maxOutputTokens,
      })),
      aborted,
    ]);
    if (controller.signal.aborted) {
      throw new LocalModelAdapterError(signal?.aborted ? "cancelled" : "timeout",
        signal?.aborted ? "Local model request was cancelled." : "Local model request exceeded its time limit.");
    }
    try {
      return validateDirectorOutput(raw, safeContext);
    } catch (error) {
      throw new LocalModelAdapterError("invalid-output", error.message);
    }
  } catch (error) {
    if (error instanceof LocalModelAdapterError) throw error;
    if (controller.signal.aborted) {
      throw new LocalModelAdapterError(signal?.aborted ? "cancelled" : "timeout",
        signal?.aborted ? "Local model request was cancelled." : "Local model request exceeded its time limit.");
    }
    throw new LocalModelAdapterError("runtime-failure", "Local model runtime failed: " + String(error?.message ?? error));
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
    if (abortListener) controller.signal.removeEventListener("abort", abortListener);
  }
}
