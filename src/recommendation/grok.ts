import { RecommendationError } from "./types.ts";
import type { GrokCompleteRequest, RecommendationModel } from "./types.ts";

/** Model id published in the Grok models guide: https://docs.grok.com/developers/models */
export const DOCUMENTED_DEFAULT_MODEL = "grok-4.7";

export const DEFAULT_API_BASE = "https://api.x.ai/v1";

export function resolveModel(explicit?: string): string {
  const fromOption = explicit?.trim();
  if (fromOption) return fromOption;
  const fromEnv = process.env.GROK_MODEL?.trim();
  if (fromEnv) return fromEnv;
  return DOCUMENTED_DEFAULT_MODEL;
}

export function createGrokModel(options?: {
  fetch?: typeof fetch;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}): RecommendationModel {
  assertServer();
  const apiKey = options?.apiKey?.trim() || process.env.XAI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new RecommendationError(
      "missing_api_key",
      "XAI_API_KEY est absent. Injecte-le côté serveur, par exemple via 1Password.",
    );
  }
  const fetchImpl = options?.fetch ?? fetch;
  const model = resolveModel(options?.model);
  const baseUrl = (options?.baseUrl ?? DEFAULT_API_BASE).replace(/\/$/, "");

  return {
    async complete(request) {
      const signal = AbortSignal.any([
        request.signal,
        AbortSignal.timeout(request.timeoutMs),
      ]);
      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}/responses`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody(model, request)),
          signal,
        });
      } catch (error) {
        const kind = abortKind(signal, error);
        if (kind === "timeout") {
          throw new RecommendationError("timeout", "L'appel à Grok a dépassé le délai.");
        }
        if (kind === "aborted") {
          throw new RecommendationError("aborted", "Recommandation annulée.");
        }
        throw new RecommendationError("api_error", "L'appel à Grok a échoué.", true);
      }

      if (!response.ok) {
        throw httpError(response.status, await safeErrorMessage(response));
      }

      const contentType = response.headers.get("content-type") ?? "";
      const payload = contentType.includes("text/event-stream")
        ? await readEventStream(response)
        : extractOutputText(await response.json());
      return parseModelJson(payload);
    },
  };
}

export function requestBody(model: string, request: GrokCompleteRequest): Record<string, unknown> {
  return {
    model,
    reasoning: { effort: "low" },
    max_output_tokens: request.purpose === "verification" ? 700 : 1400,
    prompt_cache_key: `santa-elf-recommendation-${request.purpose}`,
    stream: true,
    input: [
      { role: "system", content: request.instructions },
      { role: "user", content: request.input },
    ],
    text: {
      format: {
        type: "json_schema",
        name: request.schemaName,
        strict: true,
        schema: request.schema,
      },
    },
  };
}

function assertServer(): void {
  if ("window" in globalThis && globalThis.window !== undefined) {
    throw new RecommendationError(
      "api_error",
      "Le moteur de recommandation s'exécute uniquement côté serveur.",
    );
  }
}

function httpError(status: number, detail: string): RecommendationError {
  const message = `Grok a répondu ${status}${detail ? ` : ${detail}` : ""}.`;
  if (status === 401 || status === 403) {
    return new RecommendationError("missing_api_key", message);
  }
  const retryable = status === 408 || status === 429 || status >= 500;
  return new RecommendationError("api_error", message, retryable);
}

async function safeErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: unknown } };
    const message = body?.error?.message;
    return typeof message === "string" ? message.slice(0, 300) : "";
  } catch {
    return "";
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

function abortKind(signal: AbortSignal, error: unknown): "timeout" | "aborted" | undefined {
  if (isTimeout(signal.reason) || isTimeout(error)) return "timeout";
  if (signal.aborted) return "aborted";
  return undefined;
}

export function extractOutputText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") return record.output_text;
  if (typeof record.text === "string" && record.type === "response.output_text.done") {
    return record.text;
  }
  const nested =
    record.response && typeof record.response === "object"
      ? (record.response as Record<string, unknown>)
      : undefined;
  if (nested && typeof nested.output_text === "string") return nested.output_text;
  const output = Array.isArray(record.output)
    ? record.output
    : nested && Array.isArray(nested.output)
      ? nested.output
      : [];
  const parts: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (entry.type === "reasoning") continue;
    if (!Array.isArray(entry.content)) continue;
    for (const part of entry.content) {
      if (!part || typeof part !== "object") continue;
      const block = part as Record<string, unknown>;
      if (block.type === "output_text" && typeof block.text === "string") parts.push(block.text);
    }
  }
  return parts.join("");
}

export async function readEventStream(response: Response): Promise<string> {
  if (!response.body) {
    throw new RecommendationError("invalid_response", "Grok n'a rien renvoyé.", true);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let streamed = "";
  let finalText = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\n\n/);
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const parsed = consumeFrame(frame);
      if (!parsed) continue;
      if (parsed.failed) {
        throw new RecommendationError("api_error", parsed.failed, true);
      }
      if (parsed.delta) streamed += parsed.delta;
      if (parsed.finalText) finalText = parsed.finalText;
    }
  }
  if (buffer.trim()) {
    const parsed = consumeFrame(buffer);
    if (parsed?.failed) throw new RecommendationError("api_error", parsed.failed, true);
    if (parsed?.delta) streamed += parsed.delta;
    if (parsed?.finalText) finalText = parsed.finalText;
  }
  const text = finalText || streamed;
  if (!text.trim()) {
    throw new RecommendationError("invalid_response", "Grok n'a renvoyé aucun texte utile.", true);
  }
  return text;
}

function consumeFrame(frame: string): { delta?: string; finalText?: string; failed?: string } | undefined {
  const dataLines: string[] = [];
  let eventName = "";
  for (const line of frame.split(/\n/)) {
    if (line.startsWith("event:")) eventName = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  if (eventName.includes("reasoning")) return undefined;
  if (dataLines.length === 0) return undefined;
  const raw = dataLines.join("\n");
  if (raw === "[DONE]") return undefined;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!data || typeof data !== "object") return undefined;
  const record = data as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : "";
  if (type.includes("reasoning") || eventName.includes("reasoning")) return undefined;
  if (type.includes("failed") || type === "error") {
    const message =
      typeof record.message === "string"
        ? record.message
        : "La génération Grok a échoué.";
    return { failed: message.slice(0, 300) };
  }
  if (type === "response.output_text.delta" && typeof record.delta === "string") {
    return { delta: record.delta };
  }
  if (type === "response.output_text.done" && typeof record.text === "string") {
    return { finalText: record.text };
  }
  if (type === "response.completed") {
    return { finalText: extractOutputText(record.response ?? record) };
  }
  return undefined;
}

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new RecommendationError("invalid_response", "La réponse Grok n'est pas du JSON valide.", true);
  }
}
