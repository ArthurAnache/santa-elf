// Runs the elf's tool calls in the browser, against the team's API routes.
// Each call returns: `forModel`, what the model reads, and `effect`, what the UI shows.
// There is no validation tool here on purpose: only the UI button validates a cart.

import type { Recipient, Recommendation, VoiceToolName } from "@/contracts";
import { MOCK_REASONING, mockRecipient, mockRecommendation, mockSnowglobeUrl } from "./mocks";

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

/** Member B's SSE stream: `event: reasoning` (text chunks) then `event: result` (Recommendation JSON). */
function readRecommendationStream(id: string, emit: Emit): Promise<Recommendation> {
  return new Promise((resolve, reject) => {
    const es = new EventSource(`/api/recommendations/${encodeURIComponent(id)}/stream`);
    const timer = setTimeout(() => (es.close(), reject(new Error("Recommandation trop longue"))), 30_000);
    es.addEventListener("reasoning", (e) => emit({ type: "raisonnement", texte: (e as MessageEvent).data }));
    es.addEventListener("result", (e) => {
      clearTimeout(timer);
      es.close();
      resolve(JSON.parse((e as MessageEvent).data) as Recommendation);
    });
    es.onerror = () => (clearTimeout(timer), es.close(), reject(new Error("Flux de recommandation interrompu")));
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
    const q = new URLSearchParams({ q: String(a.cadeau) });
    if (r) q.set("max_eur", String(r.budget_max_eur));
    const { produits } = await api<{ produits: { produit_id: string; titre: string }[] }>(`/api/products?${q}`);
    if (produits.length === 0) return { forModel: { trouve: false, message: "Aucun produit trouvé dans les sources autorisées." }, mock: false };
    const produit = produits[0];
    const p = new URLSearchParams({ produit_id: produit.produit_id });
    if (r) p.set("recipient_id", r.id);
    type Offre = { vendeur: string; total_eur: number; date_arrivee_estimee: string; a_temps: boolean; dans_budget: boolean; source_nom: string; date_releve_iso: string };
    const data = await api<{ offres: Offre[]; choix: { moins_cher_a_temps: Offre | null; meilleur_compromis: Offre | null; raison_compromis: string | null } }>(`/api/prices?${p}`);
    emit({ type: "prix", data: { produit, ...data } });
    const brief = (o: Offre | null) =>
      o && { vendeur: o.vendeur, total_eur: o.total_eur, arrivee: o.date_arrivee_estimee, source: o.source_nom, releve_le: o.date_releve_iso.slice(0, 10) };
    return {
      forModel: {
        produit_id: produit.produit_id,
        titre: produit.titre,
        moins_cher_a_temps: brief(data.choix.moins_cher_a_temps),
        meilleur_compromis: brief(data.choix.meilleur_compromis),
        raison_compromis: data.choix.raison_compromis,
        nb_offres: data.offres.length,
      },
      mock: false,
    };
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
