import type { PriceQuote } from "@/contracts";
import type { LieuVendeur } from "@/geo/types";

/** A product found by a search, before any price comparison. */
export type ProductHit = {
  produit_id: string; // "ean:<gtin>" when the GTIN is known, else "<adapter>:<native id>"
  titre: string;
  /** https URL of a product photo published by the source (see src/catalog/image.ts). */
  image_url?: string;
  /**
   * One emoji standing for a FICTIONAL demo item: not a photo. Only demo sources set it; a real
   * source never does (its product shows its own image_url, or nothing).
   */
  illustration?: string;
  prix_indicatif_eur?: number;
  source_nom: string;
  /** Set by searchProducts when nothing fits the budget and the cheapest hits are shown anyway. */
  hors_budget?: boolean;
};

/**
 * A quote as the catalogue carries it: the contract's PriceQuote plus two extra, optional fields
 * (not in contracts.ts yet), so PriceQuote consumers keep working.
 * - `url_offre`: the link to the offer on the merchant's site. Set only when the source gives a
 *   link. A source with no merchant page (the demonstration sources) leaves it out: we never
 *   build or guess a link.
 * - `lieu_vendeur`: where the seller ships from, when the source publishes it. ABSENT (not null)
 *   when the source publishes no location: never invented (rule 6).
 */
export type SourcedQuote = PriceQuote & { url_offre?: string; lieu_vendeur?: LieuVendeur };

/** The link as given by the source, kept only if it is a plain http(s) URL. */
export function offerUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * One adapter per authorized source (official API or partner feed).
 * A source with no authorized channel gets no adapter: we never scrape.
 */
export interface SourceAdapter {
  id: string;
  nom: string;
  source: PriceQuote["source"];
  enabled(): boolean;
  /** True when everything this source returns is fictional (the demonstration sources). */
  fictional?: boolean;
  search(query: string, maxEur?: number): Promise<ProductHit[]>;
  /**
   * Demonstration only: a fictional item named after the request, for when no source has it
   * (see searchProducts). A real source never has this method. `estimeEur` is the elf's estimated
   * price for the idea, when known: the invented price stays close to it.
   */
  standIn?(query: string, maxEur?: number, estimeEur?: number): ProductHit | null;
  /** Quotes for a product id. Returns [] when the product is not sold by this source. */
  quotes(produitId: string): Promise<SourcedQuote[]>;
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
