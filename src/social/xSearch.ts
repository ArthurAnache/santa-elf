import { citationUrl, collectEvidence, outputText, summarizeXResponse } from "./evidence.ts";
import { filterSuggestions, isSensitiveText } from "./interests.ts";
import { parseHandle, profileUrl } from "./parseHandle.ts";
import { previewToken, requirePermission, withToken } from "./registry.ts";
import { SocialError } from "./types.ts";
import type { CitedPost, InterestSuggestion, ProfilePreview, XSearchClient } from "./types.ts";

const DEFAULT_MODEL = "grok-4.7";
const API_BASE = "https://api.x.ai/v1";

export async function previewHandle(input: {
  permission: boolean;
  handleOrUrl: string;
  client?: XSearchClient;
  mock?: boolean;
  debug?: boolean;
}): Promise<
  | { status: "preview"; preview: ProfilePreview; debug?: Record<string, unknown> }
  | { status: "unavailable"; handle: string; profile_url: string; debug?: Record<string, unknown> }
> {
  requirePermission(input.permission);
  const handle = parseHandle(input.handleOrUrl);
  if (!handle) {
    throw new SocialError("invalid_handle", "Indique un identifiant X ou une URL de profil x.com.");
  }
  if (input.mock === true) {
    return {
      status: "unavailable",
      handle,
      profile_url: profileUrl(handle),
      ...(input.debug ? { debug: { x_search_called: false, reason: "mock" } } : {}),
    };
  }
  const client = input.client ?? createXSearchClient();
  const payload = await client.search(handle, "preview");
  const debug = input.debug ? summarizeXResponse(payload) : undefined;
  const evidence = collectEvidence(payload, handle);
  const citations = citedPosts(outputText(payload), evidence.urls, handle);
  const stated = profileFields(outputText(payload));
  const display_name = evidence.display_name ?? (citations.length > 0 ? stated.display_name : undefined);
  const description = evidence.description ?? (citations.length > 0 ? stated.description : undefined);
  if (citations.length === 0 && !display_name && !description) {
    return { status: "unavailable", handle, profile_url: profileUrl(handle), ...(debug ? { debug } : {}) };
  }
  return {
    status: "preview",
    ...(debug ? { debug } : {}),
    preview: withToken({
      handle,
      profile_url: profileUrl(handle),
      ...(display_name ? { display_name } : {}),
      ...(description ? { description } : {}),
      ...(citations.length > 0 ? { citations } : {}),
    }),
  };
}

export async function suggestInterests(input: {
  permission: boolean;
  confirmed: boolean;
  preview: ProfilePreview;
  client?: XSearchClient;
  mock?: boolean;
}): Promise<InterestSuggestion[]> {
  requirePermission(input.permission);
  if (input.confirmed !== true || input.preview.confirmation_token !== previewToken(input.preview)) {
    throw new SocialError(
      "confirmation_required",
      "Confirme le profil affiché avant d'en extraire des centres d'intérêt.",
    );
  }
  if (input.mock === true) return [];
  const client = input.client ?? createXSearchClient();
  const payload = await client.search(input.preview.handle, "interests");
  const evidence = collectEvidence(payload, input.preview.handle);
  const parsed = parseJson(outputText(payload));
  return filterSuggestions(parsed, evidence.urls, input.preview.handle);
}

export function createXSearchClient(options?: {
  fetch?: typeof fetch;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}): XSearchClient {
  assertServer();
  const apiKey = options?.apiKey?.trim() || process.env.XAI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new SocialError(
      "missing_api_key",
      "XAI_API_KEY est absent. Injecte-le côté serveur, par exemple via 1Password.",
    );
  }
  const fetchImpl = options?.fetch ?? fetch;
  const model = options?.model?.trim() || process.env.GROK_MODEL?.trim() || DEFAULT_MODEL;
  const timeoutMs = options?.timeoutMs ?? readTimeout();

  return {
    async search(handle, purpose) {
      const signal = AbortSignal.timeout(timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(`${API_BASE}/responses`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody(model, handle, purpose)),
          signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
          throw new SocialError("timeout", "La lecture du profil public a dépassé le délai.");
        }
        throw new SocialError("api_error", "La lecture du profil public a échoué.");
      }
      if (!response.ok) {
        throw new SocialError("api_error", `Grok a répondu ${response.status}.`);
      }
      return response.json();
    },
  };
}

function requestBody(model: string, handle: string, purpose: "preview" | "interests"): Record<string, unknown> {
  const task =
    purpose === "preview"
      ? 'Recherche le profil public et quelques posts publics. Réponds uniquement par ce JSON : {"display_name":"","description":"","posts":[{"text":"","url":""}]}. Copie le nom public et la biographie publique. Chaque post doit reprendre une URL citée. Si la recherche est vide, renvoie des chaînes vides et posts: []. N\'invente rien.'
      : "À partir des seuls posts publics trouvés, propose des centres d'intérêt de cadeau : loisir, sport, livre, musique ou voyage. Chaque élément doit citer l'URL exacte du post. Ignore la politique, la religion, la santé et toute donnée sensible. Réponds en JSON : {\"interets\":[{\"label\":\"\",\"categorie\":\"loisir\",\"preuve_url\":\"\"}]}.";
  return {
    model,
    reasoning: { effort: "low" },
    max_turns: 2,
    max_output_tokens: purpose === "preview" ? 2500 : 900,
    stream: false,
    tools: [
      {
        type: "x_search",
        allowed_x_handles: [handle],
        enable_image_understanding: false,
        enable_video_understanding: false,
      },
    ],
    input: [
      {
        role: "system",
        content:
          "Tu consultes uniquement le contenu public X du compte indiqué. N'utilise pas la recherche web. N'invente pas de profil, de post ou de centre d'intérêt.",
      },
      { role: "user", content: `Compte X : @${handle}. ${task}` },
    ],
  };
}

function citedPosts(text: string, evidenceUrls: string[], handle: string): CitedPost[] {
  const allowed = new Set(evidenceUrls.filter((url) => isPublicXUrl(url, handle)));
  const posts = readPosts(parseJson(text));
  const cited: CitedPost[] = [];
  const seen = new Set<string>();
  for (const url of allowed) {
    if (seen.has(url)) continue;
    seen.add(url);
    const quote = posts.find((post) => typeof post?.url === "string" && citationUrl(post.url) === url);
    const snippet = typeof quote?.text === "string" ? quote.text.replace(/\s+/g, " ").trim().slice(0, 180) : "";
    cited.push(snippet ? { url, text: snippet } : { url });
    if (cited.length === 5) break;
  }
  return cited;
}

function profileFields(text: string): { display_name?: string; description?: string } {
  const parsed = parseJson(text);
  if (!parsed || typeof parsed !== "object") return {};
  const record = parsed as Record<string, unknown>;
  const display_name = cleanField(record.display_name, 80);
  const description = cleanField(record.description, 180);
  return {
    ...(display_name && !isSensitiveText(display_name) ? { display_name } : {}),
    ...(description && !isSensitiveText(description) ? { description } : {}),
  };
}

function readPosts(value: unknown): { url: string; text?: string }[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as Record<string, unknown>).posts)) return [];
  return (value as Record<string, unknown>).posts as { url: string; text?: string }[];
}

function cleanField(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : undefined;
}

function isPublicXUrl(value: string, handle: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "x.com" && host !== "twitter.com" && host !== "mobile.twitter.com") return false;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() === handle.toLowerCase()) return true;
    return parts[0] === "i" && (parts[1] === "status" || parts[1] === "user") && parts[2] !== undefined;
  } catch {
    return false;
  }
}

function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

function readTimeout(): number {
  const raw = process.env.SOCIAL_TIMEOUT_MS?.trim();
  const parsed = raw ? Number(raw) : 30_000;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30_000;
}

function assertServer(): void {
  if ("window" in globalThis && globalThis.window !== undefined) {
    throw new SocialError("api_error", "La lecture des profils s'exécute uniquement côté serveur.");
  }
}
