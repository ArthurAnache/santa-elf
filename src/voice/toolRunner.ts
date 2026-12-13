// Runs the elf's tool calls in the browser, against the team's API routes.
// Each call returns: `forModel`, what the model reads, and `effect`, what the UI shows.
// There is no validation tool here on purpose: only the UI button validates a cart.

import { PROFILE_SIM_ON, type ProfileSim, simulateProfileSearch } from "@/social-sim/simulate";
import type { Recipient, Recommendation, VoiceToolName } from "@/contracts";
import type { RecommendEvent } from "@/recommendation/types";
import { getUserPlace } from "@/geo/userPlace";
import { MOCK_REASONING, mockRecipient, mockRecommendation, mockSnowglobeUrl } from "./mocks";
import { ELF_LANG } from "./persona";
import { MAX_PRODUCTS_TRIED, type PricesResponse, type ProductsResponse, type Tried, isGood, pickBest, priceBriefForModel, priceEffectData, retainedOffer } from "./priceBrief";

export type UiEffect =
  | { type: "destinataire"; recipient: Recipient }
  /** Demo simulation of a profile search (src/social-sim): fictional, and shown as such. */
  | { type: "profil_simule"; data: ProfileSim }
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
/** The elf's estimated price of each idea it proposed, by gift name (lower case). */
const estimates = new Map<string, number>();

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

/** The server keeps one image per gift, so asking twice for the same gift costs one generation. */
const snowGlobe = (cadeau: string) => api<{ url: string }>("/api/images/snowglobe", { method: "POST", body: JSON.stringify({ cadeau }) });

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
    // nom_famille only feeds the on-screen simulation: it is not sent to the server.
    const { nom_famille, ...said } = a as Partial<Recipient> & { nom_famille?: string };
    // Demo simulation of a profile search: no network call. Its fictional interests join the
    // profile, and the screens and the elf say that they are simulated.
    const sim = PROFILE_SIM_ON && said.prenom ? simulateProfileSearch(said.prenom, nom_famille, said.centres_interet ?? [], ELF_LANG) : null;
    const profile = sim ? { ...said, centres_interet: [...(said.centres_interet ?? []), ...sim.interets_ajoutes] } : said;
    let mock = false;
    let r: Recipient;
    try {
      r = await api<Recipient>("/api/recipients", { method: "POST", body: JSON.stringify(profile) });
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e;
      r = mockRecipient(profile);
      mock = true;
    }
    recipients.set(r.id, r);
    emit({ type: "destinataire", recipient: r });
    if (sim) emit({ type: "profil_simule", data: sim });
    return {
      forModel: {
        recipient_id: r.id,
        prenom: r.prenom,
        ...(sim ? { recherche_profil_simulee: { simulation: true, rien_n_a_ete_cherche: true, interets_fictifs_ajoutes: sim.interets_ajoutes } } : {}),
      },
      mock,
    };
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
    for (const p of rec.propositions) estimates.set(p.cadeau.trim().toLowerCase(), p.prix_estime_eur);
    emit({ type: "recommandation", recommendation: rec });
    // The three globes are drawn while the elf presents the ideas (about 6 s and 0.02 $ each), so the
    // one the user picks shows at once instead of leaving the voice silent. A failure here is ignored:
    // generer_boule_a_neige asks again.
    if (!mock) for (const p of rec.propositions) void snowGlobe(p.cadeau).catch(() => undefined);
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
    // Keeps the demonstration's stand-in offer at the idea's order of magnitude.
    const estimate = estimates.get(cadeau.toLowerCase());
    if (estimate !== undefined && estimate > 0) q.set("estime_eur", String(estimate));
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
      ({ url } = await snowGlobe(cadeau));
    } catch (e) {
      // Route missing (mocks) or generation failed: member D's drawing, which the screens label
      // "Demo image" / "image de démonstration". The story goes on either way.
      if (!(e instanceof NotBuilt)) console.warn("generer_boule_a_neige:", (e as Error).message);
      url = mockSnowglobeUrl(cadeau);
      mock = true;
    }
    emit({ type: "boule_a_neige", url, cadeau });
    return { forModel: { affichee: true, image: mock ? "dessin de démonstration" : "image imaginée, pas une photo du produit" }, mock };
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
