// Runs the elf's tool calls in the browser, against the team's API routes.
// Each call returns: `forModel`, what the model reads, and `effect`, what the UI shows.
// There is no validation tool here on purpose: only the UI button validates a cart.

import type { Recipient, Recommendation, VoiceToolName } from "@/contracts";
import type { RecommendEvent } from "@/recommendation/types";
import { getUserPlace } from "@/geo/userPlace";
import { MOCK_REASONING, mockRecipient, mockRecommendation, mockSnowglobeUrl } from "./mocks";
import { MAX_PRODUCTS_TRIED, type PricesResponse, type ProductsResponse, type Tried, isGood, pickBest, priceBriefForModel, priceEffectData, retainedOffer } from "./priceBrief";

export type UiEffect =
  | { type: "destinataire"; recipient: Recipient }
  | { type: "raisonnement"; texte: string }
  | { type: "recommandation"; recommendation: Recommendation }
  | { type: "prix"; data: unknown }
  | { type: "boule_a_neige"; url: string; cadeau: string }
  | { type: "panier"; data: unknown }
  | { type: "outil"; nom: VoiceToolName; etat: "debut" | "fin" };

export type ToolResult = { forModel: unknown; mock: boolean };
type Emit = (e: UiEffect) => void;

const FORCE_MOCKS = process.env.NEXT_PUBLIC_VOICE_MOCKS === "1";
const recipients = new Map<string, Recipient>();

class NotBuilt extends Error {}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (FORCE_MOCKS) throw new NotBuilt(path);
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (res.status === 404 && res.headers.get("content-type")?.includes("text/html")) throw new NotBuilt(path); // route missing
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { erreur?: string }).erreur ?? `HTTP ${res.status}`);
  return json as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The engine stops by itself after 90 s (TOTAL_TIMEOUT_MS in src/recommendation); this is a safety net.
const RECOMMENDATION_STREAM_TIMEOUT_MS = 95_000;

/**
 * Member B's SSE stream. Each frame's data is the JSON of a RecommendEvent:
 * `progress` (text for the shopper, shown live), `explication` (one reason per gift, already in the
 * result, so not repeated here), `resultat` (the Recommendation), `erreur` (the engine's message).
 */
function readRecommendationStream(id: string, emit: Emit): Promise<Recommendation> {
  return new Promise((resolve, reject) => {
    const es = new EventSource(`/api/recommendations/${encodeURIComponent(id)}/stream`);
    const done = (finish: () => void) => {
      clearTimeout(timer);
      es.close(); // also stops EventSource's automatic reconnection
      finish();
    };
    const timer = setTimeout(() => done(() => reject(new Error("Recommandation trop longue"))), RECOMMENDATION_STREAM_TIMEOUT_MS);
    const read = <T extends RecommendEvent["type"]>(e: Event) => JSON.parse((e as MessageEvent).data) as Extract<RecommendEvent, { type: T }>;
    es.addEventListener("progress", (e) => emit({ type: "raisonnement", texte: `${read<"progress">(e).message} ` }));
    es.addEventListener("resultat", (e) => done(() => resolve(read<"resultat">(e).recommendation)));
    es.addEventListener("erreur", (e) => done(() => reject(new Error(read<"erreur">(e).message))));
    es.onerror = () => done(() => reject(new Error("Flux de recommandation interrompu")));
  });
}

type Args = Record<string, unknown>;

const handlers: Record<VoiceToolName, (a: Args, emit: Emit) => Promise<ToolResult>> = {
  async ajouter_destinataire(a, emit) {
    let mock = false;
    let r: Recipient;
    try {
      r = await api<Recipient>("/api/recipients", { method: "POST", body: JSON.stringify(a) });
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e;
      r = mockRecipient(a as Partial<Recipient>);
      mock = true;
    }
    recipients.set(r.id, r);
    emit({ type: "destinataire", recipient: r });
    return { forModel: { recipient_id: r.id, prenom: r.prenom }, mock };
  },

  async recommander_cadeaux(a, emit) {
    const r = recipients.get(String(a.recipient_id));
    let mock = false;
    let rec: Recommendation;
    try {
      const res = await api<Recommendation | { id: string }>("/api/recommendations", {
        method: "POST",
        body: JSON.stringify(r ?? { recipient_id: a.recipient_id }),
      });
      rec = "propositions" in res ? res : await readRecommendationStream(res.id, emit);
    } catch (e) {
      if (!(e instanceof NotBuilt) || !r) throw e;
      for (const t of MOCK_REASONING) {
        emit({ type: "raisonnement", texte: t });
        await sleep(400);
      }
      rec = mockRecommendation(r);
      mock = true;
    }
    emit({ type: "recommandation", recommendation: rec });
    return {
      forModel: {
        propositions: rec.propositions.map((p) => ({ cadeau: p.cadeau, prix_estime_eur: p.prix_estime_eur, raison: p.raison })),
        informations_manquantes: rec.informations_manquantes,
      },
      mock,
    };
  },

  async comparer_prix(a, emit) {
    const r = recipients.get(String(a.recipient_id));
    const cadeau = String(a.cadeau ?? "").trim();
    const q = new URLSearchParams({ q: cadeau });
    if (r) q.set("max_eur", String(r.budget_max_eur));
    const products = await api<ProductsResponse>(`/api/products?${q}`);
    // Price up to MAX_PRODUCTS_TRIED products; stop at the first offer in budget and on time.
    const tried: Tried[] = [];
    for (const produit of products.produits.slice(0, MAX_PRODUCTS_TRIED)) {
      const p = new URLSearchParams({ produit_id: produit.produit_id });
      if (r) p.set("recipient_id", r.id);
      const prix = await api<PricesResponse>(`/api/prices?${p}`);
      const offre = retainedOffer(prix);
      tried.push({ produit, prix, offre });
      if (isGood(offre)) break;
    }
    const best = pickBest(tried);
    // recherche: the screen says when the product comes from a broadened search (the elf says it too).
    const recherche = { demande: cadeau, elargie: products.requete_elargie ?? false, mots_retires: products.mots_retires ?? [] };
    if (best) emit({ type: "prix", data: { ...priceEffectData(best, products), recherche } });
    return { forModel: priceBriefForModel(cadeau, products, tried, getUserPlace()), mock: false };
  },

  async generer_boule_a_neige(a, emit) {
    const cadeau = String(a.cadeau);
    let url: string;
    let mock = false;
    try {
      ({ url } = await api<{ url: string }>("/api/images/snowglobe", { method: "POST", body: JSON.stringify({ cadeau }) }));
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e;
      url = mockSnowglobeUrl(cadeau);
      mock = true;
    }
    emit({ type: "boule_a_neige", url, cadeau });
    return { forModel: { affichee: true }, mock };
  },

  async preparer_panier(a, emit) {
    type Rec = { cart: { id: string; total_eur: number; date_arrivee_estimee: string; statut: string } };
    const created = await api<Rec>("/api/carts", { method: "POST", body: JSON.stringify(a) });
    const ready = await api<Rec>(`/api/carts/${created.cart.id}/prepare`, { method: "POST" });
    emit({ type: "panier", data: ready });
    return {
      forModel: {
        statut: ready.cart.statut,
        total_eur: ready.cart.total_eur,
        arrivee: ready.cart.date_arrivee_estimee,
        rappel: "Le panier attend la validation de l'utilisateur via le bouton Valider à l'écran. Rien n'est payé.",
      },
      mock: false,
    };
  },
};

export async function runTool(name: string, rawArgs: string, emit: Emit): Promise<ToolResult> {
  const handler = handlers[name as VoiceToolName];
  if (!handler) return { forModel: { erreur: `Outil inconnu : ${name}` }, mock: false };
  const nom = name as VoiceToolName;
  emit({ type: "outil", nom, etat: "debut" }); // lets the UI show a loading state
  try {
    return await handler(JSON.parse(rawArgs || "{}") as Args, emit);
  } catch (e) {
    return { forModel: { erreur: (e as Error).message }, mock: false };
  } finally {
    emit({ type: "outil", nom, etat: "fin" });
  }
}
