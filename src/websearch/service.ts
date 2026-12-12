// Grok web search (xAI Responses API, web_search tool) for "Où le trouver".
// Assumptions: date_releve_iso = time of the search (the pages are read during that call); prices
// are what the model read on the page, in euros, else null. Rule 7: the request carries only the
// gift idea and the budget, never the recipient. The key comes from env only and is never logged.

import { httpsImageUrl } from "@/catalog/image";
import { singleton } from "@/lib/singleton";
import { type Trouvaille, WEB_SEARCH_SOURCE_NOM, WebSearchError, type WhereToBuy } from "./types";

const URL_RESPONSES = "https://api.x.ai/v1/responses";
const TIMEOUT_MS = 60_000; // measured: ~36 s and 5 searches per call
const CACHE_TTL_MS = 30 * 60_000;
const MAX_RESULTS = 2;

const SYSTEM = `Tu cherches des produits réels vendus en ligne en France.
- Fais au plus 3 recherches.
- Donne au plus 2 produits, chez des marchands différents si possible.
- url : l'adresse exacte de la page produit trouvée par la recherche. Ne devine jamais une adresse.
- prix_lu_eur : le prix affiché en euros sur cette page, sinon null.
- image_url : une adresse https d'image donnée par la recherche, sinon null.
- Ne cherche jamais d'information sur une personne.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["trouvailles"],
  properties: {
    trouvailles: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nom", "marchand", "url", "prix_lu_eur", "image_url"],
        properties: {
          nom: { type: "string" },
          marchand: { type: "string" },
          url: { type: "string" },
          prix_lu_eur: { type: ["number", "null"] },
          image_url: { type: ["string", "null"] },
        },
      },
    },
  },
};

type RawItem = { nom?: unknown; marchand?: unknown; url?: unknown; prix_lu_eur?: unknown; image_url?: unknown };
type XaiResponse = {
  citations?: unknown[];
  output?: { type?: string; content?: { text?: string; annotations?: { url?: string }[] }[] }[];
};

function hostOf(u: unknown): string | null {
  if (typeof u !== "string") return null;
  try {
    const x = new URL(u);
    return x.protocol === "https:" ? x.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Pure: turns the API answer into checked results (tested with fixtures). */
export function parseAnswer(json: XaiResponse, maxEur: number | undefined, dateIso: string): Trouvaille[] {
  const messages = (json.output ?? []).filter((o) => o.type === "message");
  const contents = messages.flatMap((m) => m.content ?? []);
  // Hostnames the search really cited: a link elsewhere may be invented, so it is dropped.
  const cited = new Set(
    [...(json.citations ?? []), ...contents.flatMap((c) => (c.annotations ?? []).map((a) => a.url))]
      .map(hostOf)
      .filter((h): h is string => h !== null),
  );
  let items: RawItem[] = [];
  for (const c of contents) {
    try {
      const parsed = JSON.parse(c.text ?? "") as { trouvailles?: RawItem[] };
      if (Array.isArray(parsed.trouvailles)) items = parsed.trouvailles;
    } catch {
      // not the JSON part
    }
  }
  const out: Trouvaille[] = [];
  for (const it of items) {
    const host = hostOf(it.url);
    if (!host || !cited.has(host) || typeof it.nom !== "string" || !it.nom.trim()) continue;
    const prix = typeof it.prix_lu_eur === "number" && Number.isFinite(it.prix_lu_eur) && it.prix_lu_eur > 0 ? it.prix_lu_eur : null;
    const image = httpsImageUrl(typeof it.image_url === "string" ? it.image_url : undefined);
    out.push({
      nom: it.nom.trim(),
      marchand: typeof it.marchand === "string" && it.marchand.trim() ? it.marchand.trim() : host,
      url: new URL(it.url as string).toString(),
      prix_lu_eur: prix,
      ...(maxEur !== undefined && prix !== null && prix > maxEur ? { hors_budget: true as const } : {}),
      ...(image ? { image_url: image } : {}),
      source_nom: WEB_SEARCH_SOURCE_NOM,
      date_releve_iso: dateIso,
    });
    if (out.length === MAX_RESULTS) break;
  }
  return out;
}

type Deps = { fetch: typeof fetch; now: () => number; apiKey: () => string | undefined; model: () => string };

export class WebSearch {
  private cache = new Map<string, { at: number; value: Promise<WhereToBuy> }>();
  constructor(private deps: Deps) {}

  /** Shares the in-flight call for identical requests; keeps successes 30 min; forgets failures. */
  find(cadeau: string, maxEur?: number): Promise<WhereToBuy> {
    const key = `${cadeau.trim().toLowerCase().replace(/\s+/g, " ")}|${maxEur ?? ""}`;
    const hit = this.cache.get(key);
    if (hit && this.deps.now() - hit.at < CACHE_TTL_MS) return hit.value;
    const value = this.call(cadeau.trim(), maxEur);
    this.cache.set(key, { at: this.deps.now(), value });
    value.catch(() => this.cache.delete(key));
    return value;
  }

  private async call(cadeau: string, maxEur?: number): Promise<WhereToBuy> {
    const key = this.deps.apiKey();
    if (!key) throw new WebSearchError("Recherche web indisponible", 503);
    const dateIso = new Date(this.deps.now()).toISOString();
    const user = maxEur !== undefined ? `Idée de cadeau : ${cadeau}. Budget maximum : ${maxEur} €.` : `Idée de cadeau : ${cadeau}.`;
    let res: Response;
    try {
      res = await this.deps.fetch(URL_RESPONSES, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.deps.model(),
          tools: [{ type: "web_search", user_location: { type: "approximate", country: "FR" } }],
          max_turns: 4,
          reasoning: { effort: "low" },
          max_output_tokens: 1500,
          input: [
            { role: "system", content: SYSTEM },
            { role: "user", content: user },
          ],
          text: { format: { type: "json_schema", name: "trouvailles", strict: true, schema: SCHEMA } },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === "TimeoutError" || name === "AbortError")
        throw new WebSearchError("La recherche web a pris trop de temps. Réessayez.", 504);
      throw new WebSearchError("La recherche web a échoué.", 502);
    }
    if (!res.ok) throw new WebSearchError("La recherche web a échoué.", 502);
    let json: XaiResponse;
    try {
      json = (await res.json()) as XaiResponse;
    } catch {
      throw new WebSearchError("La recherche web a échoué.", 502);
    }
    return { cadeau, trouvailles: parseAnswer(json, maxEur, dateIso), source_nom: WEB_SEARCH_SOURCE_NOM, date_releve_iso: dateIso };
  }
}

export function createWebSearch(deps: Partial<Deps> = {}): WebSearch {
  return new WebSearch({
    fetch: deps.fetch ?? ((...a) => fetch(...a)),
    now: deps.now ?? Date.now,
    apiKey: deps.apiKey ?? (() => process.env.XAI_API_KEY || undefined),
    model: deps.model ?? (() => process.env.GROK_MODEL || "grok-4.7"),
  });
}

export const webSearch = () => singleton("webSearch", () => createWebSearch());
