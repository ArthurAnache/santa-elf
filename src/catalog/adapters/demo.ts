// Demonstration source: invented products and prices, for the demo when no real
// source key is available. Every quote says so in source_nom, so the UI shows it.
// Never present these values as real prices.

import type { PriceQuote } from "@/contracts";
import { matchesAll, searchWords } from "../query";
import { type ProductHit, type SourceAdapter, ownedBy } from "./types";

const ID = "demo";
export const DEMO_SOURCE_NOM = "Démonstration (données fictives)";

type DemoProduct = {
  id: string;
  illustration: string; // emoji for this fictional item, not a photo
  titre: string;
  mots: string[];
  offres: { vendeur: string; prix: number; port: number; delai: number }[];
};

const PRODUCTS: DemoProduct[] = [
  { id: "telescope", illustration: "🔭", titre: "Télescope d'initiation 70 mm", mots: ["telescope", "astronomie", "etoiles", "espace"],
    offres: [{ vendeur: "Boutique Démo Étoile", prix: 89.9, port: 4.99, delai: 3 }, { vendeur: "Boutique Démo Nord", prix: 84.5, port: 9.9, delai: 6 }] },
  { id: "kit-aquarelle", illustration: "🎨", titre: "Coffret aquarelle 36 couleurs", mots: ["aquarelle", "peinture", "dessin", "art"],
    offres: [{ vendeur: "Boutique Démo Atelier", prix: 34.9, port: 3.5, delai: 2 }, { vendeur: "Boutique Démo Nord", prix: 31.0, port: 5.9, delai: 8 }] },
  { id: "casque-audio", illustration: "🎧", titre: "Casque audio sans fil", mots: ["casque", "musique", "audio"],
    offres: [{ vendeur: "Boutique Démo Son", prix: 79.0, port: 0, delai: 4 }, { vendeur: "Boutique Démo Étoile", prix: 74.99, port: 6.99, delai: 9 }] },
  { id: "jeu-societe", illustration: "🎲", titre: "Jeu de société coopératif", mots: ["jeu", "societe", "famille", "plateau"],
    offres: [{ vendeur: "Boutique Démo Ludo", prix: 29.9, port: 4.9, delai: 3 }, { vendeur: "Boutique Démo Nord", prix: 27.5, port: 4.9, delai: 5 }] },
  { id: "livre-cuisine", illustration: "📖", titre: "Livre de cuisine du monde", mots: ["cuisine", "livre", "recettes"],
    offres: [{ vendeur: "Boutique Démo Lettres", prix: 24.9, port: 0, delai: 2 }] },
  { id: "plaid", illustration: "🧶", titre: "Plaid en laine tricotée", mots: ["plaid", "maison", "cocooning", "laine"],
    offres: [{ vendeur: "Boutique Démo Maison", prix: 45.0, port: 5.0, delai: 5 }, { vendeur: "Boutique Démo Nord", prix: 39.9, port: 7.9, delai: 12 }] },
  { id: "drone-mini", illustration: "🚁", titre: "Mini drone avec caméra", mots: ["drone", "camera", "tech", "gadget"],
    offres: [{ vendeur: "Boutique Démo Tech", prix: 59.9, port: 4.9, delai: 4 }] },
  { id: "kit-jardin", illustration: "🪴", titre: "Kit potager d'intérieur", mots: ["jardin", "plantes", "potager", "jardinage"],
    offres: [{ vendeur: "Boutique Démo Vert", prix: 39.0, port: 6.5, delai: 3 }] },
  // Common gift ideas missing from the DummyJSON feed (see demoFeed.ts). Keywords in French and
  // English; query.ts also maps French <-> English words.
  { id: "bougie", illustration: "🕯️", titre: "Bougie parfumée à la cannelle", mots: ["bougie", "candle", "parfumee", "scented", "maison", "home"],
    offres: [{ vendeur: "Boutique Démo Maison", prix: 19.9, port: 4.5, delai: 3 }, { vendeur: "Boutique Démo Nord", prix: 17.5, port: 5.9, delai: 7 }] },
  { id: "chocolat", illustration: "🍫", titre: "Coffret de chocolats artisanaux", mots: ["chocolat", "chocolate", "gourmandise", "coffret", "box"],
    offres: [{ vendeur: "Boutique Démo Gourmet", prix: 29.0, port: 5.9, delai: 2 }, { vendeur: "Boutique Démo Nord", prix: 26.5, port: 6.9, delai: 6 }] },
  { id: "lego", illustration: "🧱", titre: "Boîte de briques de construction LEGO® Creator", mots: ["lego", "briques", "bricks", "construction", "jouet", "toy"],
    offres: [{ vendeur: "Boutique Démo Ludo", prix: 49.99, port: 0, delai: 3 }, { vendeur: "Boutique Démo Étoile", prix: 46.9, port: 5.99, delai: 8 }] },
  { id: "peluche", illustration: "🧸", titre: "Peluche ours polaire", mots: ["peluche", "plush", "teddy", "ours", "bear", "jouet", "toy", "enfant", "kids"],
    offres: [{ vendeur: "Boutique Démo Ludo", prix: 24.9, port: 3.9, delai: 2 }] },
  { id: "puzzle", illustration: "🧩", titre: "Puzzle 1000 pièces paysage d'hiver", mots: ["puzzle", "jigsaw", "jeu", "game", "famille", "family"],
    offres: [{ vendeur: "Boutique Démo Ludo", prix: 21.9, port: 4.9, delai: 3 }, { vendeur: "Boutique Démo Lettres", prix: 19.9, port: 4.9, delai: 9 }] },
  { id: "roman", illustration: "📚", titre: "Roman illustré de Noël", mots: ["livre", "book", "roman", "novel", "lecture", "reading"],
    offres: [{ vendeur: "Boutique Démo Lettres", prix: 18.5, port: 0, delai: 2 }] },
  { id: "the", illustration: "🍵", titre: "Coffret de thés du monde", mots: ["the", "tea", "infusion", "coffret", "box", "gourmandise"],
    offres: [{ vendeur: "Boutique Démo Gourmet", prix: 27.9, port: 4.9, delai: 3 }] },
  { id: "cafe", illustration: "☕", titre: "Coffret café en grains", mots: ["cafe", "coffee", "grains", "beans", "coffret"],
    offres: [{ vendeur: "Boutique Démo Gourmet", prix: 32.0, port: 4.9, delai: 4 }] },
  { id: "tasse", illustration: "🫖", titre: "Tasse en céramique faite main", mots: ["tasse", "mug", "ceramique", "ceramic", "cafe", "the"],
    offres: [{ vendeur: "Boutique Démo Atelier", prix: 16.0, port: 4.5, delai: 4 }] },
  { id: "echarpe", illustration: "🧣", titre: "Écharpe en laine mérinos", mots: ["echarpe", "scarf", "laine", "wool", "hiver", "winter"],
    offres: [{ vendeur: "Boutique Démo Maison", prix: 39.0, port: 4.9, delai: 4 }, { vendeur: "Boutique Démo Nord", prix: 35.0, port: 6.9, delai: 10 }] },
  { id: "carnet", illustration: "📓", titre: "Carnet de voyage en cuir", mots: ["carnet", "notebook", "journal", "voyage", "travel", "cuir", "leather"],
    offres: [{ vendeur: "Boutique Démo Lettres", prix: 22.0, port: 3.5, delai: 3 }] },
  { id: "portefeuille", illustration: "👛", titre: "Portefeuille en cuir", mots: ["portefeuille", "wallet", "cuir", "leather", "homme", "men"],
    offres: [{ vendeur: "Boutique Démo Maison", prix: 35.0, port: 4.9, delai: 4 }] },
];

export const demoAdapter: SourceAdapter = {
  id: ID,
  nom: DEMO_SOURCE_NOM,
  source: "flux_partenaire",
  fictional: true,
  enabled: () => process.env.CATALOG_DEMO !== "0",

  async search(query, maxEur) {
    // Every word must match; searchProducts retries with fewer words when nothing does.
    const words = searchWords(query);
    return PRODUCTS.filter((p) => matchesAll(`${p.titre} ${p.mots.join(" ")}`, words))
      .filter((p) => !maxEur || Math.min(...p.offres.map((o) => o.prix)) <= maxEur)
      .map(
        (p): ProductHit => ({
          produit_id: `${ID}:${p.id}`,
          titre: p.titre,
          prix_indicatif_eur: Math.min(...p.offres.map((o) => o.prix)),
          illustration: p.illustration,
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
        // No url_offre: these shops do not exist, and we never invent a link.
      }),
    );
  },
};
