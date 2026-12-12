// Which visual the price card shows for a product, and the caption that says what it is.
// Three cases that must never be confused (rule 6: never present invented data as real):
//  - "image": the https image the source publishes for this product;
//  - "illustration": an emoji standing for a fictional demo item, labelled as not a photo;
//  - "aucun": nothing published, or the image did not load.
// The https rule itself lives in src/catalog/image.ts (written once, reused here).

import { httpsImageUrl } from "@/catalog/image";
import type { ProduitVu } from "./types";

export type VisuelProduit =
  | { type: "image"; url: string; legende: string }
  | { type: "illustration"; emoji: string; legende: string }
  | { type: "aucun"; legende: string };

/** @param echec true when the browser could not load the product's image. */
export function productVisual(p: ProduitVu, echec = false): VisuelProduit {
  const url = httpsImageUrl(p.image_url);
  if (url && echec) return { type: "aucun", legende: "Image indisponible pour l'instant" };
  // The source's own image wins over an illustration.
  if (url) return { type: "image", url, legende: `Image publiée par ${p.source_nom ?? "la source"}` };
  const emoji = p.illustration?.trim();
  if (emoji) return { type: "illustration", emoji, legende: "Illustration · produit fictif, pas une photo" };
  return { type: "aucun", legende: "Pas d'image publiée par la source" };
}
