// What the elf is told about a price comparison (comparer_prix). Pure functions, tested in voice.test.ts.
// Route fields used here are extra fields agreed with member C on 2026-12-12 (not in contracts.ts):
//   GET /api/products -> requete_originale, requete_utilisee, mots_retires, requete_elargie, produits[].hors_budget
//   GET /api/prices   -> offre_retenue (QuoteAnalysis & { hors_budget, trop_tard }), date_arrivee_cible
// Until C ships offre_retenue / mots_retires, they are derived from fields that already exist
// (choix.meilleur_compromis, offres[0], dans_budget, a_temps; requete_utilisee vs the query sent).

import { distanceKm } from "@/geo/distance";
import type { LieuUtilisateur, LieuVendeur } from "@/geo/types";

export type Offre = {
  produit_id: string;
  vendeur: string;
  total_eur: number;
  source_nom: string;
  date_releve_iso: string;
  date_arrivee_estimee: string; // YYYY-MM-DD
  date_limite_commande: string; // YYYY-MM-DD, last day to order to arrive by date_arrivee_cible
  jours_de_marge: number; // business days left before date_limite_commande; negative = too late
  dans_budget: boolean;
  a_temps: boolean;
  /** Where the seller ships from, as published by the source. Absent when the source publishes none (demo). */
  lieu_vendeur?: LieuVendeur;
  url_offre?: string; // link to the offer on the merchant's site, when the source gives one
};
export type OffreRetenue = Offre & { hors_budget: boolean; trop_tard: boolean };

/** A search hit (ProductHit from /api/products); the UI reads the image fields, the model never does. */
export type Produit = {
  produit_id: string;
  titre: string;
  source_nom: string;
  hors_budget?: boolean;
  image_url?: string; // https URL published by the source
  illustration?: string; // one emoji, fictional demo items only
};
export type ProductsResponse = {
  produits: Produit[];
  requete_utilisee: string | null;
  requete_originale?: string;
  mots_retires?: string[];
  requete_elargie?: boolean;
};
export type PricesResponse = {
  offres: Offre[];
  choix: { meilleur_compromis: Offre | null };
  date_arrivee_cible?: string;
  offre_retenue?: OffreRetenue | null;
};

/** At most this many products are priced before settling for a late or over-budget offer. */
export const MAX_PRODUCTS_TRIED = 3;

/** The offer the elf talks about: C's offre_retenue, or the same rule applied to older responses. */
export function retainedOffer(p: PricesResponse): OffreRetenue | null {
  if (p.offre_retenue !== undefined) return p.offre_retenue;
  const o = p.choix.meilleur_compromis ?? p.offres[0];
  return o ? { ...o, hors_budget: !o.dans_budget, trop_tard: !o.a_temps } : null;
}

export const isGood = (o: OffreRetenue | null): o is OffreRetenue => !!o && !o.hors_budget && !o.trop_tard;

/** Lower is better: in budget and on time first, then on time, then in budget, then the cheapest total. */
function rank(o: OffreRetenue): number {
  return (o.hors_budget ? 2 : 0) + (o.trop_tard ? 4 : 0);
}

export type Tried = { produit: Produit; prix: PricesResponse; offre: OffreRetenue | null };

/** Best of the products tried; null when none had an offer. */
export function pickBest(tried: Tried[]): (Tried & { offre: OffreRetenue }) | null {
  const withOffer = tried.filter((t): t is Tried & { offre: OffreRetenue } => t.offre !== null);
  if (withOffer.length === 0) return null;
  return [...withOffer].sort((a, b) => rank(a.offre) - rank(b.offre) || a.offre.total_eur - b.offre.total_eur)[0];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Words of the query the search had to drop; prefers C's mots_retires. */
export function droppedWords(sent: string, res: ProductsResponse): string[] {
  if (res.mots_retires) return res.mots_retires;
  if (!res.requete_utilisee) return [];
  const used = new Set(norm(res.requete_utilisee));
  return norm(sent).filter((w) => !used.has(w));
}

/**
 * Where the offer ships from, and the straight-line distance to the user's place when both points exist.
 * Absent fields stay absent: no location means no expedie_depuis, no point or no user place means no
 * distance_km (never 0 or null). The distance says nothing about delivery time.
 */
export function shippingFrom(o: Offre, lieuUtilisateur: LieuUtilisateur | null | undefined) {
  const lv = o.lieu_vendeur;
  if (!lv) return {};
  return {
    expedie_depuis: { libelle: lv.libelle, precision: lv.precision, source_nom: lv.source_nom },
    ...(lv.point && lieuUtilisateur ? { distance_km: distanceKm(lieuUtilisateur.point, lv.point) } : {}),
  };
}

const brief = (o: OffreRetenue, lieuUtilisateur?: LieuUtilisateur | null) => ({
  produit_id: o.produit_id,
  vendeur: o.vendeur,
  total_eur: o.total_eur,
  source: o.source_nom,
  releve_le: o.date_releve_iso.slice(0, 10),
  arrivee_estimee: o.date_arrivee_estimee,
  date_limite_commande: o.date_limite_commande,
  jours_de_marge: o.jours_de_marge,
  hors_budget: o.hors_budget,
  trop_tard: o.trop_tard,
  ...shippingFrom(o, lieuUtilisateur),
  // The elf never reads a URL aloud: it only says whether the link is shown on screen.
  lien_marchand_a_l_ecran: !!o.url_offre,
});

/** Compact tool output for the model. `lieuUtilisateur`: the place typed in the map card (getUserPlace()). */
export function priceBriefForModel(sent: string, products: ProductsResponse, tried: Tried[], lieuUtilisateur?: LieuUtilisateur | null) {
  const mots = droppedWords(sent, products);
  const recherche = {
    requete_originale: products.requete_originale ?? sent,
    requete_utilisee: products.requete_utilisee,
    requete_elargie: products.requete_elargie ?? mots.length > 0,
    mots_retires: mots,
  };
  const best = pickBest(tried);
  if (!best) {
    return {
      trouve: false,
      ...recherche,
      message:
        products.produits.length === 0
          ? "Aucun produit trouvé dans les sources autorisées."
          : "Des produits existent mais aucune offre avec prix, livraison et délai connus.",
    };
  }
  // When the retained offer has a problem, an offer from another product tried that has a different problem
  // (ex. retained: in budget but late; alternative: on time but over budget). The persona offers other
  // ways out otherwise (another idea, a different budget or date).
  const alt = isGood(best.offre) ? null : pickBest(tried.filter((t) => t !== best));
  const differs = !!alt && (alt.offre.hors_budget !== best.offre.hors_budget || alt.offre.trop_tard !== best.offre.trop_tard);
  return {
    trouve: true,
    ...recherche,
    titre: best.produit.titre,
    tous_hors_budget_catalogue: products.produits.length > 0 && products.produits.every((p) => p.hors_budget),
    date_arrivee_cible: best.prix.date_arrivee_cible ?? null,
    offre: brief(best.offre, lieuUtilisateur),
    alternative: alt && differs ? { titre: alt.produit.titre, ...brief(alt.offre, lieuUtilisateur) } : null,
    nb_offres: best.prix.offres.length,
  };
}

/** Max search hits shown next to the retained product (images in the UI). */
export const MAX_RESULTS_SHOWN = 6;

/**
 * Data of the UI "prix" effect: the retained product, its prices, and the search hits (full ProductHit
 * objects, retained product included) so the UI can show their pictures. None of this goes to the model.
 */
export function priceEffectData(best: Tried, products: ProductsResponse) {
  return { produit: best.produit, resultats: products.produits.slice(0, MAX_RESULTS_SHOWN), ...best.prix };
}
