// UI-side names for the data held by the session (src/session/story.ts), and display helpers.

export type { CartRecord as CartData } from "@/cart/service";
export type { HistoryPoint as PointHistorique } from "@/catalog/history";
export type { QuoteAnalysis as Offre } from "@/catalog/optimize";
export type { PriceView as PrixData } from "@/session/story";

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
