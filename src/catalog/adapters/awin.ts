// Awin product feed (partner programme feed). The download URL holds the feed key:
// keep it in 1Password (AWIN_FEED_URL). Merchants in the feed are the ones whose
// programme accepted us; their feed terms apply (display, freshness, deep links).
// Columns used: aw_product_id, aw_deep_link, product_name, merchant_name, search_price,
// delivery_cost, delivery_time, ean, merchant_image_url, currency, in_stock.
// No seller location: the standard Awin feed has no "ships from" column, so Awin offers carry no
// lieu_vendeur (never guessed from the merchant name).

import { parseCsv } from "@/lib/csv";
import { parseEur } from "@/lib/money";
import { httpsImageUrl } from "../image";
import { matchesAll, searchWords } from "../query";
import { type ProductHit, type SourceAdapter, type SourcedQuote, eanOf, offerUrl, ownedBy, productIdFor } from "./types";

const ID = "awin";
const FEED_TTL_MS = 6 * 3600_000;

type Row = Record<string, string>;
let cache: { rows: Row[]; fetchedAt: number } | null = null;

async function feed(): Promise<Row[]> {
  if (cache && Date.now() - cache.fetchedAt < FEED_TTL_MS) return cache.rows;
  const url = process.env.AWIN_FEED_URL;
  if (!url) throw new Error("AWIN_FEED_URL missing");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Awin feed: HTTP ${res.status}`);
  const rows = parseCsv(await res.text()).filter(
    (r) => (r.currency ?? "EUR") === "EUR" && r.in_stock !== "0",
  );
  cache = { rows, fetchedAt: Date.now() };
  return rows;
}

/** "2-3 jours ouvrés" -> 3, "48h" -> 2, "Livraison sous 5 jours" -> 5. null if unreadable. */
export function parseDeliveryDays(raw: string | undefined): number | null {
  if (!raw) return null;
  const hours = raw.match(/(\d+)\s*h/i);
  if (hours) return Math.max(1, Math.ceil(Number(hours[1]) / 24));
  const nums = raw.match(/\d+/g);
  if (!nums) return null;
  return Math.max(...nums.map(Number)); // worst case of a range
}

function idOf(r: Row) {
  return productIdFor(ID, r.aw_product_id, r.ean);
}

function toQuote(r: Row, produitId: string, fetchedAt: number): SourcedQuote | null {
  const price = parseEur(r.search_price);
  const days = parseDeliveryDays(r.delivery_time);
  const shipping = parseEur(r.delivery_cost);
  // A row without a readable delay cannot be checked against Christmas, and an empty
  // delivery_cost is unknown, not free: skip both rather than guess.
  if (price === null || days === null || shipping === null) return null;
  return {
    produit_id: produitId,
    vendeur: r.merchant_name || "marchand partenaire",
    prix_eur: price,
    frais_livraison_eur: shipping,
    delai_jours: days,
    // The reading date is the feed download date, not the request date.
    date_releve_iso: new Date(fetchedAt).toISOString(),
    source: "flux_partenaire",
    source_nom: `Awin – ${r.merchant_name || "partenaire"}`,
    // aw_deep_link is Awin's own link to the product page; programme terms ask publishers to use it.
    url_offre: offerUrl(r.aw_deep_link),
  };
}

export const awinAdapter: SourceAdapter = {
  id: ID,
  nom: "Awin (flux partenaires)",
  source: "flux_partenaire",
  enabled: () => !!process.env.AWIN_FEED_URL,

  async search(query, maxEur) {
    const words = searchWords(query);
    const rows = await feed();
    return rows
      .filter((r) => matchesAll(r.product_name ?? "", words))
      .filter((r) => !maxEur || (parseEur(r.search_price) ?? Infinity) <= maxEur)
      .slice(0, 10)
      .map(
        (r): ProductHit => ({
          produit_id: idOf(r),
          titre: r.product_name,
          image_url: httpsImageUrl(r.merchant_image_url),
          prix_indicatif_eur: parseEur(r.search_price) ?? undefined,
          source_nom: `Awin – ${r.merchant_name}`,
        }),
      );
  },

  async quotes(produitId) {
    const rows = await feed();
    const fetchedAt = cache!.fetchedAt;
    const own = ownedBy(produitId, ID);
    const ean = eanOf(produitId);
    const matches = rows.filter((r) =>
      own ? r.aw_product_id === own : ean ? r.ean?.replace(/\D/g, "") === ean : false,
    );
    return matches.map((r) => toQuote(r, produitId, fetchedAt)).filter((q): q is SourcedQuote => q !== null);
  },
};
