// The gift story shown on screen: what the voice tools have produced so far.
// Pure state and reducer, shared by every screen through ElfSession.tsx.
// Shapes are the server's own types (type-only imports), the same ones member D's mocks use
// (src/mocks): a screen swaps a mock for the matching field below without changing its props.
//
//   MOCK_RECIPIENT       -> story.recipient
//   MOCK_TURNS           -> voice.state, voice.lines (ElfSession)     MOCK_REASONING_CHUNKS -> story.reasoning
//   MOCK_RECOMMENDATION  -> story.recommendation
//   mockGenerateSnowglobe-> story.globe
//   MOCK_PRODUCT, MOCK_OFFERS, MOCK_CHOICE, MOCK_HISTORY, MOCK_TARGET_DATE -> story.prices
//   MOCK_CART_RECORD     -> story.cart                                createMockCartFetch -> cartFetch (ElfSession)

import type { ProfileSim } from "@/social-sim/simulate";
import type { ProductHit } from "@/catalog/adapters/types";
import type { CartRecord } from "@/cart/service";
import type { PriceHistory } from "@/catalog/history";
import type { Choice, QuoteAnalysis } from "@/catalog/optimize";
import type { SourceStatus } from "@/catalog/prices";
import type { Recipient, Recommendation, VoiceToolName } from "@/contracts";
import type { UiEffect } from "@/voice/toolRunner";

/** What comparer_prix shows: the GET /api/prices answer plus the product it is about. */
/**
 * A search hit as a screen shows it (ProductHit from /api/products, sent by the comparer_prix effect).
 * image_url: an https URL published by the source. illustration: one emoji, set only on fictional
 * demo items; it is not a photo and the screens say so.
 */
export type ShownProduct = Pick<ProductHit, "produit_id" | "titre"> & Partial<Pick<ProductHit, "source_nom" | "image_url" | "illustration" | "hors_budget">>;

export type PriceView = {
  produit: ShownProduct;
  /** Up to 6 hits of the same search, the retained product included. */
  resultats?: ShownProduct[];
  /** The offer the server retained (retainedOffer in src/catalog/optimize.ts). */
  offre_retenue?: QuoteAnalysis | null;
  date_arrivee_cible: string; // YYYY-MM-DD
  offres: QuoteAnalysis[];
  choix: Choice;
  historique: PriceHistory;
  /** One entry per source asked; a failed source stays listed with ok: false. */
  sources: SourceStatus[];
  /**
   * How the product was found. When the catalogue had nothing for the whole idea, it searches again
   * with fewer words (elargie): the product shown may then differ from the idea, and screens say so.
   */
  recherche?: { demande: string; elargie: boolean; mots_retires: string[] };
};

export type Story = {
  recipient: Recipient | null;
  /** Demo simulation of a profile search (fictional, shown as "Simulation"); null when it is off. */
  profileSim: ProfileSim | null;
  /** Progress sentences of the recommendation engine, appended as they arrive. */
  reasoning: string;
  recommendation: Recommendation | null;
  /** url is null while the image is being generated; cadeau is the idea the user chose. */
  globe: { url: string | null; cadeau: string | null };
  prices: PriceView | null;
  /** True once comparer_prix has ended: prices still null then means "no offer found", not "not asked". */
  pricesSearched: boolean;
  cart: CartRecord | null;
  /**
   * True when the last change came from a button on a screen (chooseIdea, prepareCart), false when
   * the voice or the rehearsal made it. Screens that follow the story move only in the second case.
   */
  fromScreen: boolean;
  /** Tools running now, for loading states. */
  running: VoiceToolName[];
};

export const EMPTY_STORY: Story = {
  recipient: null,
  profileSim: null,
  reasoning: "",
  recommendation: null,
  globe: { url: null, cadeau: null },
  prices: null,
  pricesSearched: false,
  cart: null,
  fromScreen: false,
  running: [],
};

export type StoryAction = (
  | UiEffect
  /** The answer of POST /api/carts/:id/validate, sent by the UI button only. */
  | { type: "panier_valide"; record: CartRecord }
  | { type: "recommencer" }
) & { /** Set by the session on effects of a screen action. */ fromScreen?: boolean };

export function applyEffect(story: Story, a: StoryAction): Story {
  const next = reduce(story, a);
  const fromScreen = a.fromScreen === true;
  return next.fromScreen === fromScreen ? next : { ...next, fromScreen };
}

function reduce(story: Story, a: StoryAction): Story {
  switch (a.type) {
    case "outil": {
      const running = a.etat === "debut" ? [...new Set([...story.running, a.nom])] : story.running.filter((n) => n !== a.nom);
      if (a.etat === "fin") return { ...story, running, pricesSearched: story.pricesSearched || a.nom === "comparer_prix" };
      // A tool that starts again clears what it is about to replace, so a stale result never
      // sits under a loading state.
      if (a.nom === "recommander_cadeaux") return { ...story, running, reasoning: "" };
      if (a.nom === "generer_boule_a_neige") return { ...story, running, globe: { ...story.globe, url: null } };
      if (a.nom === "comparer_prix") return { ...story, running, prices: null, pricesSearched: false };
      return { ...story, running };
    }
    case "destinataire":
      // Another recipient starts another story: ideas, prices and cart of the previous one go.
      return story.recipient && story.recipient.id !== a.recipient.id
        ? { ...EMPTY_STORY, running: story.running, recipient: a.recipient }
        : { ...story, recipient: a.recipient, profileSim: null };
    case "profil_simule":
      return { ...story, profileSim: a.data };
    case "raisonnement":
      return { ...story, reasoning: story.reasoning + a.texte };
    case "recommandation":
      return { ...story, recommendation: a.recommendation };
    case "boule_a_neige":
      return { ...story, globe: { url: a.url, cadeau: a.cadeau } };
    // toolRunner types these two as unknown: they are the JSON of /api/prices and /api/carts.
    case "prix":
      return { ...story, prices: a.data as PriceView };
    case "panier":
      return { ...story, cart: a.data as CartRecord };
    case "panier_valide":
      return { ...story, cart: a.record };
    case "recommencer":
      return EMPTY_STORY;
  }
}

export const isRunning = (story: Story, nom: VoiceToolName) => story.running.includes(nom);

/** The offer a cart is prepared from when the user does not pick one: best compromise, else the first listed. */
export function defaultOffer(prices: PriceView | null): QuoteAnalysis | null {
  return prices?.choix.meilleur_compromis ?? prices?.offres[0] ?? null;
}

/**
 * The cart, when it holds the product now on the prices screen (or when no prices are shown).
 * After the user looks at another idea, the cart of the previous one is not "the cart" of this one.
 */
export function cartOfShownProduct(story: Pick<Story, "cart" | "prices">): CartRecord | null {
  const { cart, prices } = story;
  return cart && (!prices || prices.produit.produit_id === cart.cart.produit_id) ? cart : null;
}

export const STEPS = ["profil", "idees", "boule", "prix", "panier"] as const;
export type StepId = (typeof STEPS)[number];

/** Which steps of the story are done. The cart step is done only once the user has validated it. */
export function stepsDone(story: Story): Record<StepId, boolean> {
  return {
    profil: !!story.recipient,
    idees: !!story.recommendation,
    boule: !!story.globe.url,
    prix: !!story.prices,
    panier: story.cart?.cart.statut === "valide",
  };
}
