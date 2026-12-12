// UI-side shapes of the data returned by /api/prices and /api/carts (module C).

import type { LieuVendeur } from "@/geo/types";

export type Offre = {
  vendeur: string;
  prix_eur: number;
  frais_livraison_eur: number;
  total_eur: number;
  date_arrivee_estimee: string;
  date_limite_commande: string;
  a_temps: boolean;
  dans_budget: boolean;
  source_nom: string;
  date_releve_iso: string;
  /** Where the seller ships from, as published by the source. Absent when the source publishes none (demo). */
  lieu_vendeur?: LieuVendeur;
  url_offre?: string; // link to the offer on the merchant's site; absent for demonstration offers
};

export type PointHistorique = { date: string; total_eur: number; source_nom: string; date_releve_iso: string };

/**
 * A search hit as the UI shows it (ProductHit from /api/products, sent by the comparer_prix effect).
 * image_url: an https URL published by the source. illustration: one emoji, set only on fictional
 * demo items; it is not a photo and the UI says so.
 */
export type ProduitVu = {
  produit_id: string;
  titre: string;
  source_nom?: string;
  image_url?: string;
  illustration?: string;
  hors_budget?: boolean;
};

export type PrixData = {
  produit: ProduitVu;
  /** Up to 6 hits of the same search, the retained product included. Absent on older responses. */
  resultats?: ProduitVu[];
  date_arrivee_cible: string;
  offres: Offre[];
  choix: { moins_cher_a_temps: Offre | null; meilleur_compromis: Offre | null; raison_compromis: string | null };
  /** The offer the server retained (retainedOffer in src/catalog/optimize.ts). Absent on older responses. */
  offre_retenue?: Offre | null;
  historique: { reel: PointHistorique[]; demonstration: PointHistorique[] | null; libelle_demonstration: string | null };
  sources: { source: string; ok: boolean; erreur?: string; donnees_anciennes?: boolean }[];
};

/**
 * A real product page found by Grok web search for one gift idea (POST /api/where-to-buy).
 * Not an offer from an authorized source: the price was read on a web page by the model and
 * must be checked on the merchant's page. prix_lu_eur is null when no price was read (unknown,
 * never shown as 0).
 */
export type Trouvaille = {
  nom: string;
  marchand: string;
  url: string;
  prix_lu_eur: number | null;
  hors_budget?: boolean;
  image_url?: string;
  source_nom: string;
  date_releve_iso: string;
};

export type TrouvaillesData = { cadeau: string; trouvailles: Trouvaille[]; source_nom: string; date_releve_iso: string };

export type CartData = {
  cart: { id: string; total_eur: number; date_arrivee_estimee: string; statut: "brouillon" | "en_attente_validation" | "valide" };
  offre: Offre;
};

export const eur = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
export const jour = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
export const releve = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Host shown next to an offer link, so the user sees where the link goes before clicking. */
export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
