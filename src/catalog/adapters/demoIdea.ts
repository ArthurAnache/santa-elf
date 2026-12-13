// Third demonstration source: a FICTIONAL item made for a gift idea that the other demonstration
// sources do not have, so the demo can show a comparison and a cart for any idea of the elf.
// It never answers a search: searchProducts asks it (standIn) only when the request found nothing,
// see src/catalog/prices.ts. Everything here is invented and says so in source_nom (rule 6).
//
// Assumptions, stated here because the code depends on them:
// - The title is the request itself. The price is invented around the elf's estimate for the idea
//   when the caller gives it, else from the budget (70 to 90 % of it, shipping included), else
//   between 24 and 60 EUR (see standInPriceCents). The same request always gives the same prices.
// - Two fictional shops: one fast, one cheaper and slower, so "cheapest on time" and "best
//   compromise" have something to choose from. Delays are business days.
// - The product id carries the title and the prices' base, so quotes() needs no memory: it still
//   answers after a server restart.

import type { PriceQuote } from "@/contracts";
import { toCents, toEur } from "@/lib/money";
import { DEMO_SOURCE_NOM } from "./demo";
import { type ProductHit, type SourceAdapter, ownedBy } from "./types";

const ID = "demo-idee";
export const DEMO_IDEA_SOURCE_NOM = `${DEMO_SOURCE_NOM} · article créé pour l'idée`;
const FAST = { vendeur: "Boutique Démo Étoile", portCents: 490, delai: 3 };
const SLOW = { vendeur: "Boutique Démo Nord", portCents: 690, delai: 7 };
const MAX_TITLE = 80;

const cleanTitle = (query: string) => query.trim().replace(/\s+/g, " ").slice(0, MAX_TITLE);

/** A number in [0, 1) from the title: the same idea always gets the same price. */
function fraction(text: string): number {
  let h = 2166136261;
  for (const ch of text.toLowerCase()) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return (h >>> 0) / 2 ** 32;
}

/**
 * Price of the fast shop, in cents, ending in .90.
 * - With the elf's estimate for the idea: within 8 % of it, so the offer has the idea's order of
 *   magnitude (a 35 EUR headlamp is not sold 99 EUR because the budget is 120).
 * - Else, or when that would not fit the budget with shipping: 70 to 90 % of the budget, shipping included.
 * - Else: a total between 24 and 60 EUR.
 */
export function standInPriceCents(titre: string, maxEur?: number, estimeEur?: number): number {
  const f = fraction(titre);
  const ending90 = (cents: number) => Math.max(190, Math.floor(cents / 100) * 100 - 10);
  if (estimeEur !== undefined && estimeEur > 0) {
    const price = ending90(Math.round(toCents(estimeEur) * (0.92 + 0.16 * f)) + 100);
    if (maxEur === undefined || price + FAST.portCents <= toCents(maxEur)) return price;
  }
  const totalCents = maxEur !== undefined ? Math.round(toCents(maxEur) * (0.7 + 0.2 * f)) : Math.round(2400 + 3600 * f);
  return ending90(totalCents - FAST.portCents);
}

const encode = (titre: string, prixCents: number) => Buffer.from(JSON.stringify([titre, prixCents])).toString("base64url");

function decode(nativeId: string): { titre: string; prixCents: number } | null {
  try {
    const [titre, prixCents] = JSON.parse(Buffer.from(nativeId, "base64url").toString("utf8")) as [unknown, unknown];
    if (typeof titre !== "string" || !titre || titre.length > MAX_TITLE) return null;
    if (typeof prixCents !== "number" || !Number.isInteger(prixCents) || prixCents <= 0) return null;
    return { titre, prixCents };
  } catch {
    return null;
  }
}

export const demoIdeaAdapter: SourceAdapter = {
  id: ID,
  nom: DEMO_IDEA_SOURCE_NOM,
  source: "flux_partenaire",
  fictional: true,
  enabled: () => process.env.CATALOG_DEMO !== "0",

  // Never part of a search: a real or listed item always comes first.
  async search() {
    return [];
  },

  standIn(query, maxEur, estimeEur) {
    const titre = cleanTitle(query);
    if (titre.length < 2) return null;
    const prixCents = standInPriceCents(titre, maxEur, estimeEur);
    return {
      produit_id: `${ID}:${encode(titre, prixCents)}`,
      titre,
      prix_indicatif_eur: toEur(prixCents),
      illustration: "🎁",
      source_nom: DEMO_IDEA_SOURCE_NOM,
    } satisfies ProductHit;
  },

  async quotes(produitId) {
    const own = ownedBy(produitId, ID);
    const item = own ? decode(own) : null;
    if (!item) return [];
    const now = new Date().toISOString();
    // The slow shop is 8 % cheaper, and never under 1 EUR.
    const slowCents = Math.max(100, Math.round(item.prixCents * 0.92));
    return [
      { shop: FAST, cents: item.prixCents },
      { shop: SLOW, cents: slowCents },
    ].map(
      ({ shop, cents }): PriceQuote => ({
        produit_id: produitId,
        vendeur: shop.vendeur,
        prix_eur: toEur(cents),
        frais_livraison_eur: toEur(shop.portCents),
        delai_jours: shop.delai,
        date_releve_iso: now,
        source: "flux_partenaire",
        source_nom: DEMO_IDEA_SOURCE_NOM,
        // No url_offre: these shops do not exist, and we never invent a link.
      }),
    );
  },
};
