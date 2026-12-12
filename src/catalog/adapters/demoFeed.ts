// Second demonstration source: the public DummyJSON product feed (https://dummyjson.com/products),
// about 190 English-language products (watches, perfume, bags, sunglasses, phones, kitchen…).
// It is a public test API, fetched as a feed: no scraping. Everything in it is FICTIONAL, so every
// quote carries the demo label (CLAUDE.md rule 6), like the "demo" source.
//
// Assumptions, stated here because the code depends on them:
// - Prices are fictional. The feed has no currency; we read its numbers as fictional EUR.
// - Delay: the feed's shippingInformation ("Ships in 3-5 business days", "Ships in 2 weeks",
//   "Ships overnight"…) is read as the delivery delay in business days, worst case of a range.
//   Text we cannot read means no published delay: the offer is skipped.
// - Shipping cost: the feed publishes none. "Unknown is not free", and skipping would empty the
//   source, so this fictional source publishes its own fictional flat fee (DEMO_FEED_SHIPPING_EUR),
//   exactly like the fixed demo source invents its "port" values. It is never shown as free.
// - Reading date: the feed download time (cached for FEED_TTL_MS), not the request time.

import type { PriceQuote } from "@/contracts";
import { parseEur } from "@/lib/money";
import { matchesAll, searchWords } from "../query";
import { DEMO_SOURCE_NOM } from "./demo";
import { type ProductHit, type SourceAdapter, ownedBy } from "./types";

const ID = "demo-flux";
const FEED_URL = "https://dummyjson.com/products?limit=0";
const FEED_TTL_MS = 3600_000;
export const DEMO_FEED_SOURCE_NOM = `${DEMO_SOURCE_NOM} · flux DummyJSON`;
/** Fictional flat shipping fee of this fictional source (the feed publishes none). */
export const DEMO_FEED_SHIPPING_EUR = 4.99;

type FeedProduct = {
  id: number;
  title: string;
  category?: string;
  tags?: string[];
  brand?: string;
  price: number;
  thumbnail?: string;
  shippingInformation?: string;
  availabilityStatus?: string;
};

let cache: { products: FeedProduct[]; fetchedAt: number } | null = null;

async function feed(): Promise<{ products: FeedProduct[]; fetchedAt: number }> {
  if (cache && Date.now() - cache.fetchedAt < FEED_TTL_MS) return cache;
  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`DummyJSON feed: HTTP ${res.status}`);
  const json = (await res.json()) as { products?: FeedProduct[] };
  cache = { products: (json.products ?? []).filter((p) => p.availabilityStatus !== "Out of Stock"), fetchedAt: Date.now() };
  return cache;
}

/** Test hook: replace the cached feed. */
export function setDemoFeedForTests(products: FeedProduct[] | null, fetchedAt = Date.now()) {
  cache = products ? { products, fetchedAt } : null;
}

// Business days per unit. A month counts as 23 business days: the longest month (worst case).
const UNIT_DAYS: Record<string, number> = { day: 1, week: 5, month: 23 };

/**
 * "Ships in 3-5 business days" -> 5, "Ships in 2 weeks" -> 10, "Ships in 1 month" -> 23,
 * "Ships overnight" -> 1. Plain "days" are counted as business days too: N calendar days never
 * hold more than N business days, so this is the worst case. null when unreadable.
 */
export function parseShippingInformation(raw: string | undefined): number | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (/\bovernight\b/.test(s)) return 1;
  const m = s.match(/(\d+)(?:\s*(?:-|to)\s*(\d+))?\s*(?:business\s+)?(day|week|month)s?\b/);
  if (!m) return null;
  const n = Number(m[2] ?? m[1]); // worst case of a range
  return n > 0 ? n * UNIT_DAYS[m[3]] : null;
}

function haystack(p: FeedProduct) {
  return [p.title, p.category?.replace(/-/g, " "), ...(p.tags ?? []), p.brand].filter(Boolean).join(" ");
}

function toQuote(p: FeedProduct, produitId: string, fetchedAt: number): PriceQuote | null {
  const price = parseEur(p.price);
  const days = parseShippingInformation(p.shippingInformation);
  if (price === null || days === null) return null; // no published delay: we cannot promise Christmas
  return {
    produit_id: produitId,
    vendeur: p.brand ? `${p.brand} (boutique fictive)` : "Boutique fictive",
    prix_eur: price,
    frais_livraison_eur: DEMO_FEED_SHIPPING_EUR,
    delai_jours: days,
    date_releve_iso: new Date(fetchedAt).toISOString(),
    source: "flux_partenaire",
    source_nom: DEMO_FEED_SOURCE_NOM,
  };
}

export const demoFeedAdapter: SourceAdapter = {
  id: ID,
  nom: DEMO_FEED_SOURCE_NOM,
  source: "flux_partenaire",
  // Same switch as the fixed demo source: CATALOG_DEMO=0 hides every demonstration source.
  enabled: () => process.env.CATALOG_DEMO !== "0",

  async search(query, maxEur) {
    const words = searchWords(query);
    const { products } = await feed();
    return products
      .filter((p) => matchesAll(haystack(p), words))
      .filter((p) => !maxEur || p.price <= maxEur)
      .filter((p) => parseShippingInformation(p.shippingInformation) !== null)
      .slice(0, 10)
      .map(
        (p): ProductHit => ({
          produit_id: `${ID}:${p.id}`,
          titre: p.title,
          image_url: p.thumbnail,
          prix_indicatif_eur: parseEur(p.price) ?? undefined,
          source_nom: DEMO_FEED_SOURCE_NOM,
        }),
      );
  },

  async quotes(produitId) {
    const own = ownedBy(produitId, ID);
    if (!own) return [];
    const { products, fetchedAt } = await feed();
    const p = products.find((x) => String(x.id) === own);
    const q = p && toQuote(p, produitId, fetchedAt);
    return q ? [q] : [];
  },
};
