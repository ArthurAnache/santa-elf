// Wording for a product page found by web search. Kept apart from the component so the rules
// are tested: an unread price is "non lu" (never 0), and the note always says who found the
// page, when, and that the price must be checked on the merchant's page.

import type { Trouvaille } from "./types";
import { eur, releve } from "./types";

export function priceReadLabel(t: Pick<Trouvaille, "prix_lu_eur">): string {
  const p = t.prix_lu_eur;
  return typeof p === "number" && Number.isFinite(p) && p > 0 ? `Prix lu : ${eur(p)}` : "Prix non lu sur la page";
}

export function findsNote(d: { source_nom: string; date_releve_iso: string }): string {
  return `Pages trouvées par ${d.source_nom} · lues le ${releve(d.date_releve_iso)} · prix et disponibilité à vérifier sur la page du marchand.`;
}

/** Only an https link is shown as a link: anything else is dropped by the component. */
export function isShowableLink(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
