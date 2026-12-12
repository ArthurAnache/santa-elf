// eBay Browse API (official API, marketplace EBAY_FR).
// Docs: https://developer.ebay.com/api-docs/buy/browse/overview.html
// Auth: OAuth client credentials (application token), scope api_scope.

import { type Geocoder, geocoder } from "@/geo/geocode";
import type { LieuVendeur } from "@/geo/types";
import { businessDaysBetween, todayParis } from "@/lib/dates";
import { parseEur } from "@/lib/money";
import { httpsImageUrl } from "../image";
import { type ProductHit, type SourceAdapter, type SourcedQuote, eanOf, offerUrl, ownedBy, productIdFor } from "./types";

const ID = "ebay";
const NOM = "eBay (API Browse)";

function baseUrl() {
  return process.env.EBAY_ENV === "sandbox" ? "https://api.sandbox.ebay.com" : "https://api.ebay.com";
}

let token: { value: string; expiresAt: number } | null = null;

async function appToken(): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  const id = process.env.EBAY_CLIENT_ID;
  const secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) throw new Error("eBay credentials missing");
  const res = await fetch(`${baseUrl()}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope",
    }),
  });
  if (!res.ok) throw new Error(`eBay token: HTTP ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return token.value;
}

async function ebayGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(`${baseUrl()}${path}`);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${await appToken()}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_FR",
      "Accept-Language": "fr-FR",
      // Delivery location: eBay computes shipping cost and maxEstimatedDeliveryDate for it.
      // Without it, many items come back without a delivery estimate and are skipped.
      // Country only: a postal code would come from the user, and we do not ask for addresses.
      "X-EBAY-C-ENDUSERCTX": `contextualLocation=${encodeURIComponent("country=FR")}`,
    },
  });
  if (!res.ok) throw new Error(`eBay ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

type Amount = { value: string; currency: string };
type ItemSummary = {
  itemId: string;
  title: string;
  price?: Amount;
  image?: { imageUrl: string };
  gtin?: string;
};
/**
 * Item location as published by the Browse API getItem call (Item.itemLocation, type Address):
 * city, stateOrProvince, postalCode (often partial for privacy, ex. "941**"), country (ISO 3166-1
 * alpha-2). https://developer.ebay.com/api-docs/buy/browse/resources/item/methods/getItem
 * addressLine1/2 are not used: we never place a seller at a street address.
 */
export type EbayItemLocation = { city?: string; stateOrProvince?: string; postalCode?: string; country?: string };

export type Item = ItemSummary & {
  seller?: { username: string };
  gtin?: string;
  itemWebUrl?: string; // the item's page on ebay.fr
  shippingOptions?: { shippingCost?: Amount; maxEstimatedDeliveryDate?: string }[];
  itemLocation?: EbayItemLocation;
};

function eur(a?: Amount): number | null {
  return a && a.currency === "EUR" ? parseEur(a.value) : null;
}

/** The seller's place exactly as eBay publishes it, without a point yet. null when eBay gives no country. */
export function lieuFromItemLocation(loc: EbayItemLocation | undefined, dateReleveIso: string): LieuVendeur | null {
  const pays = loc?.country?.trim().toUpperCase();
  if (!pays || !/^[A-Z]{2}$/.test(pays)) return null;
  const ville = loc?.city?.trim() || undefined;
  const code_postal = loc?.postalCode?.trim() || undefined;
  const fullPostal = code_postal && !code_postal.includes("*") ? code_postal : undefined;
  return {
    libelle: [code_postal, ville, pays].filter(Boolean).join(", "),
    pays,
    ville,
    code_postal,
    precision: ville ? "ville" : fullPostal ? "code_postal" : "pays",
    source_nom: NOM,
    date_releve_iso: dateReleveIso,
  };
}

// Locating a seller must not hold the price answer: after this, the offer keeps its place without a point.
const SELLER_GEOCODE_BUDGET_MS = 2500;

/** Adds the centre of the published place. On any failure: no point, never a guess. */
export async function locateSeller(lieu: LieuVendeur, g: Geocoder = geocoder()): Promise<LieuVendeur> {
  // A partial postal code ("941**") cannot be located as such: use the city, or the country.
  const code_postal = lieu.code_postal && !lieu.code_postal.includes("*") ? lieu.code_postal : undefined;
  const lookup = g.searchStructured({ ville: lieu.ville, code_postal, pays: lieu.pays });
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), SELLER_GEOCODE_BUDGET_MS).unref?.());
  try {
    const r = await Promise.race([lookup, timeout]);
    // A country-level match for a published city is too coarse to be shown as that city.
    if (!r || (lieu.precision !== "pays" && r.precision === "pays")) return lieu;
    return { ...lieu, point: r.point };
  } catch {
    return lieu;
  } finally {
    lookup.catch(() => undefined); // the late result still fills the cache
  }
}

/** Pure mapping of a getItem response to a quote (tested on a fixture). */
export function itemToQuoteData(item: Item, produitId: string, now = new Date()): SourcedQuote | null {
  const price = eur(item.price);
  // Keep the cheapest shipping option that publishes a delivery estimate.
  const options = (item.shippingOptions ?? [])
    // A missing or non-EUR shipping cost is unknown, not free: such options are skipped.
    .map((o) => ({ cost: eur(o.shippingCost), max: o.maxEstimatedDeliveryDate?.slice(0, 10) }))
    .filter((o): o is { cost: number; max: string } => o.cost !== null && !!o.max)
    .sort((a, b) => a.cost - b.cost);
  // No published delivery estimate: we cannot promise Christmas, so no quote.
  if (price === null || options.length === 0) return null;
  const today = todayParis(now);
  const date_releve_iso = now.toISOString();
  const lieu = lieuFromItemLocation(item.itemLocation, date_releve_iso);
  return {
    produit_id: produitId,
    vendeur: item.seller?.username ?? "vendeur eBay",
    prix_eur: price,
    frais_livraison_eur: options[0].cost,
    // Arrival comes from eBay's published estimate, never from the seller's distance.
    delai_jours: Math.max(1, businessDaysBetween(today, options[0].max)),
    date_releve_iso,
    source: "api_officielle",
    source_nom: NOM,
    ...(lieu ? { lieu_vendeur: lieu } : {}),
    // itemAffiliateWebUrl exists too, but needs an eBay Partner Network account, which we do not have.
    url_offre: offerUrl(item.itemWebUrl),
  };
}

async function itemToQuote(itemId: string, produitId: string): Promise<SourcedQuote | null> {
  const item = await ebayGet<Item>(`/buy/browse/v1/item/${encodeURIComponent(itemId)}`);
  const q = itemToQuoteData(item, produitId);
  if (q?.lieu_vendeur) q.lieu_vendeur = await locateSeller(q.lieu_vendeur);
  return q;
}

export const ebayAdapter: SourceAdapter = {
  id: ID,
  nom: NOM,
  source: "api_officielle",
  enabled: () => !!process.env.EBAY_CLIENT_ID && !!process.env.EBAY_CLIENT_SECRET,

  async search(query, maxEur) {
    const filter = ["buyingOptions:{FIXED_PRICE}", "conditions:{NEW}"];
    if (maxEur) filter.push(`price:[..${maxEur}]`, "priceCurrency:EUR");
    const json = await ebayGet<{ itemSummaries?: ItemSummary[] }>("/buy/browse/v1/item_summary/search", {
      q: query,
      limit: "10",
      filter: filter.join(","),
    });
    return (json.itemSummaries ?? []).map(
      (s): ProductHit => ({
        produit_id: productIdFor(ID, s.itemId, s.gtin),
        titre: s.title,
        image_url: httpsImageUrl(s.image?.imageUrl),
        prix_indicatif_eur: eur(s.price) ?? undefined,
        source_nom: NOM,
      }),
    );
  },

  async quotes(produitId) {
    const own = ownedBy(produitId, ID);
    if (own) {
      const q = await itemToQuote(own, produitId);
      return q ? [q] : [];
    }
    const ean = eanOf(produitId);
    if (!ean) return [];
    const json = await ebayGet<{ itemSummaries?: ItemSummary[] }>("/buy/browse/v1/item_summary/search", {
      gtin: ean,
      limit: "5",
      filter: "buyingOptions:{FIXED_PRICE},conditions:{NEW}",
    });
    const quotes = await Promise.all((json.itemSummaries ?? []).map((s) => itemToQuote(s.itemId, produitId)));
    return quotes.filter((q): q is SourcedQuote => q !== null);
  },
};
