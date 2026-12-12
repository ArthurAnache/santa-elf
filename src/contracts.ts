// contracts.ts: shared source of truth for the whole team.
// Change it only after the team agrees: every module depends on it.

export type Recipient = {
  id: string;
  prenom: string;
  budget_max_eur: number;
  date_limite_livraison: string; // ISO 8601
  centres_interet: string[];
  a_eviter: string[];
  deja_offert: string[];
  souvenir_partage?: string; // only if the person wrote it themselves
};

export type Proposition = {
  cadeau: string;
  categorie: string;
  prix_estime_eur: number;
  raison: string; // direct link with the profile
  confiance: "elevee" | "moyenne" | "faible";
  a_verifier: string;
};

export type Recommendation = {
  recipient_id: string;
  propositions: Proposition[]; // exactly 3
  informations_manquantes: string[];
};

export type PriceQuote = {
  produit_id: string;
  vendeur: string;
  prix_eur: number;
  frais_livraison_eur: number;
  delai_jours: number;
  date_releve_iso: string;
  source: "api_officielle" | "flux_partenaire";
  source_nom: string; // merchant or programme name, shown on screen
};

export type Cart = {
  id: string;
  recipient_id: string;
  produit_id: string;
  total_eur: number;
  date_arrivee_estimee: string;
  statut: "brouillon" | "en_attente_validation" | "valide";
};

// Endpoints
//   POST /api/recipients
//   POST /api/recommendations, then GET /api/recommendations/:id/stream (SSE)
//   GET  /api/prices?produit_id=&recipient_id=
//   POST /api/images/snowglobe (returns a URL)
//   POST /api/carts
//   POST /api/carts/:id/validate (called only by the UI button)
//   GET  /api/realtime/session (ephemeral token for voice)

// Tools exposed to the voice elf. None of them validates a purchase.
export const VOICE_TOOL_NAMES = [
  "ajouter_destinataire",
  "recommander_cadeaux",
  "comparer_prix",
  "generer_boule_a_neige",
  "preparer_panier", // moves the cart to en_attente_validation
] as const;
export type VoiceToolName = (typeof VOICE_TOOL_NAMES)[number];
