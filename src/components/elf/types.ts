// UI-side names for the data held by the session (src/session/story.ts), and display helpers.

export type { CartRecord as CartData } from "@/cart/service";
export type { HistoryPoint as PointHistorique } from "@/catalog/history";
// QuoteAnalysis carries url_offre and lieu_vendeur (SourcedQuote in src/catalog/adapters/types.ts).
export type { QuoteAnalysis as Offre } from "@/catalog/optimize";
// PriceView carries the search hits (resultats) and the offer the server retained (offre_retenue).
export type { PriceView as PrixData, ShownProduct as ProduitVu } from "@/session/story";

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
