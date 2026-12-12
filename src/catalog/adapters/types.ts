import type { PriceQuote } from "@/contracts";
import type { LieuVendeur } from "@/geo/types";

/**
 * A price quote as the catalogue carries it: the contract's PriceQuote plus, when the source
 * publishes it, where the seller ships from. Not in contracts.ts yet. lieu_vendeur is ABSENT
 * (not null) when the source publishes no location: never invented (rule 6).
 */
export type CatalogQuote = PriceQuote & { lieu_vendeur?: LieuVendeur };

/** A product found by a search, before any price comparison. */
export type ProductHit = {
  produit_id: string; // "ean:<gtin>" when the GTIN is known, else "<adapter>:<native id>"
  titre: string;
  image_url?: string;
  prix_indicatif_eur?: number;
  source_nom: string;
  /** Set by searchProducts when nothing fits the budget and the cheapest hits are shown anyway. */
  hors_budget?: boolean;
};

/**
 * One adapter per authorized source (official API or partner feed).
 * A source with no authorized channel gets no adapter: we never scrape.
 */
export interface SourceAdapter {
  id: string;
  nom: string;
  source: PriceQuote["source"];
  enabled(): boolean;
  search(query: string, maxEur?: number): Promise<ProductHit[]>;
  /** Quotes for a product id. Returns [] when the product is not sold by this source. */
  quotes(produitId: string): Promise<CatalogQuote[]>;
}

export function eanOf(produitId: string): string | null {
  return produitId.startsWith("ean:") ? produitId.slice(4) : null;
}

export function ownedBy(produitId: string, adapterId: string): string | null {
  const prefix = `${adapterId}:`;
  return produitId.startsWith(prefix) ? produitId.slice(prefix.length) : null;
}

export function productIdFor(adapterId: string, nativeId: string, ean?: string | null): string {
  const clean = ean?.replace(/\D/g, "");
  return clean && clean.length >= 8 ? `ean:${clean}` : `${adapterId}:${nativeId}`;
}
