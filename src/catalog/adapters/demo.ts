// Demonstration source: invented products and prices, for the demo when no real
// source key is available. Every quote says so in source_nom, so the UI shows it.
// Never present these values as real prices.

import type { PriceQuote } from "@/contracts";
import { type ProductHit, type SourceAdapter, ownedBy } from "./types";

const ID = "demo";
export const DEMO_SOURCE_NOM = "Démonstration (données fictives)";

type DemoProduct = {
  id: string;
  titre: string;
  mots: string[];
  offres: { vendeur: string; prix: number; port: number; delai: number }[];
};

const PRODUCTS: DemoProduct[] = [
  { id: "telescope", titre: "Télescope d'initiation 70 mm", mots: ["telescope", "astronomie", "etoiles", "espace"],
    offres: [{ vendeur: "Boutique Démo Étoile", prix: 89.9, port: 4.99, delai: 3 }, { vendeur: "Boutique Démo Nord", prix: 84.5, port: 9.9, delai: 6 }] },
  { id: "kit-aquarelle", titre: "Coffret aquarelle 36 couleurs", mots: ["aquarelle", "peinture", "dessin", "art"],
    offres: [{ vendeur: "Boutique Démo Atelier", prix: 34.9, port: 3.5, delai: 2 }, { vendeur: "Boutique Démo Nord", prix: 31.0, port: 5.9, delai: 8 }] },
  { id: "casque-audio", titre: "Casque audio sans fil", mots: ["casque", "musique", "audio"],
    offres: [{ vendeur: "Boutique Démo Son", prix: 79.0, port: 0, delai: 4 }, { vendeur: "Boutique Démo Étoile", prix: 74.99, port: 6.99, delai: 9 }] },
  { id: "jeu-societe", titre: "Jeu de société coopératif", mots: ["jeu", "societe", "famille", "plateau"],
    offres: [{ vendeur: "Boutique Démo Ludo", prix: 29.9, port: 4.9, delai: 3 }, { vendeur: "Boutique Démo Nord", prix: 27.5, port: 4.9, delai: 5 }] },
  { id: "livre-cuisine", titre: "Livre de cuisine du monde", mots: ["cuisine", "livre", "recettes"],
    offres: [{ vendeur: "Boutique Démo Lettres", prix: 24.9, port: 0, delai: 2 }] },
  { id: "plaid", titre: "Plaid en laine tricotée", mots: ["plaid", "maison", "cocooning", "laine"],
    offres: [{ vendeur: "Boutique Démo Maison", prix: 45.0, port: 5.0, delai: 5 }, { vendeur: "Boutique Démo Nord", prix: 39.9, port: 7.9, delai: 12 }] },
  { id: "drone-mini", titre: "Mini drone avec caméra", mots: ["drone", "camera", "tech", "gadget"],
    offres: [{ vendeur: "Boutique Démo Tech", prix: 59.9, port: 4.9, delai: 4 }] },
  { id: "kit-jardin", titre: "Kit potager d'intérieur", mots: ["jardin", "plantes", "potager", "jardinage"],
    offres: [{ vendeur: "Boutique Démo Vert", prix: 39.0, port: 6.5, delai: 3 }] },
];

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export const demoAdapter: SourceAdapter = {
  id: ID,
  nom: DEMO_SOURCE_NOM,
  source: "flux_partenaire",
  enabled: () => process.env.CATALOG_DEMO !== "0",

  async search(query, maxEur) {
    const words = normalize(query).split(/\s+/).filter((w) => w.length > 2);
    return PRODUCTS.filter((p) => {
      const hay = normalize(`${p.titre} ${p.mots.join(" ")}`);
      return words.some((w) => hay.includes(w));
    })
      .filter((p) => !maxEur || Math.min(...p.offres.map((o) => o.prix)) <= maxEur)
      .map(
        (p): ProductHit => ({
          produit_id: `${ID}:${p.id}`,
          titre: p.titre,
          prix_indicatif_eur: Math.min(...p.offres.map((o) => o.prix)),
          source_nom: DEMO_SOURCE_NOM,
        }),
      );
  },

  async quotes(produitId) {
    const own = ownedBy(produitId, ID);
    const p = PRODUCTS.find((x) => x.id === own);
    if (!p) return [];
    const now = new Date().toISOString();
    return p.offres.map(
      (o): PriceQuote => ({
        produit_id: produitId,
        vendeur: o.vendeur,
        prix_eur: o.prix,
        frais_livraison_eur: o.port,
        delai_jours: o.delai,
        date_releve_iso: now,
        source: "flux_partenaire",
        source_nom: DEMO_SOURCE_NOM,
      }),
    );
  },
};
