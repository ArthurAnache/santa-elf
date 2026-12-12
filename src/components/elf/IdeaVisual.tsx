"use client";
// Visual of a gift idea (member D). Shows the merchant's photo when an authorised source gives one
// (ProductHit.image_url from GET /api/products: eBay, Awin or the labelled demo feeds), with its source
// and the time it was read. Otherwise, or if the photo fails to load, the category artwork.
//
// Rules applied here:
// - No web search for images and nothing downloaded to our server: the browser shows the URL the
//   source returned, as is (CLAUDE.md rule 1). No referrer is sent to the merchant's host.
// - A photo is shown only for a close match: the first product of a search that kept every word of the
//   idea (requete_elargie false) and fits no fallback (hors_budget false). A broadened search could
//   return another product, and its photo would mislead (rule 6).
// - Assumption: ProductHit carries no reading date, so the reading date is the time this search
//   answered (as for the Awin feed, where it is the download time).

import Image, { type StaticImageData } from "next/image";
import { useEffect, useState } from "react";
import recoArt from "@/assets/images/reco-art.webp";
import recoAstronomie from "@/assets/images/reco-astronomie.webp";
import recoDefault from "@/assets/images/reco-default.webp";
import recoJeux from "@/assets/images/reco-jeux.webp";
import type { ProductHit } from "@/catalog/adapters/types";
import { releve } from "./types";

export type Photo = { url: string; titre: string; source_nom: string; date_releve_iso: string };
export type SearchAnswer = { produits: ProductHit[]; requete_elargie?: boolean };

// Category artwork: decorative, the owner's own creations (INTEGRATION.md).
const ARTWORK: [RegExp, StaticImageData][] = [
  [/astro|[ée]toile|t[ée]lescope|ciel|espace/i, recoAstronomie],
  [/art|dessin|peinture|aquarelle|cr[ée]ati/i, recoArt],
  [/jeu|jeux|soci[ée]t[ée]|puzzle|ludique/i, recoJeux],
];
export const artworkFor = (categorie: string, cadeau: string) =>
  ARTWORK.find(([re]) => re.test(categorie) || re.test(cadeau))?.[1] ?? recoDefault;

/** The photo to show for a search answer, or null. Pure, so it is tested (IdeaVisual.test.ts). */
export function photoFrom(a: SearchAnswer | null, readAtIso: string): Photo | null {
  const hit = a && !a.requete_elargie ? a.produits[0] : undefined;
  if (!hit?.image_url || hit.hors_budget || !/^https:\/\//i.test(hit.image_url)) return null;
  return { url: hit.image_url, titre: hit.titre, source_nom: hit.source_nom, date_releve_iso: readAtIso };
}

// One search per idea per page load: the three cards do not ask twice for the same gift.
const cache = new Map<string, Promise<Photo | null>>();

function findPhoto(cadeau: string): Promise<Photo | null> {
  let p = cache.get(cadeau);
  if (!p) {
    p = fetch(`/api/products?${new URLSearchParams({ q: cadeau })}`)
      .then((r) => (r.ok ? (r.json() as Promise<SearchAnswer>) : null))
      .then((a) => photoFrom(a, new Date().toISOString()))
      .catch(() => null);
    cache.set(cadeau, p);
  }
  return p;
}

export function IdeaVisual({ cadeau, categorie, eager }: { cadeau: string; categorie: string; eager: boolean }) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setPhoto(null);
    setFailed(false);
    findPhoto(cadeau).then((p) => alive && setPhoto(p));
    return () => {
      alive = false;
    };
  }, [cadeau]);

  if (photo && !failed) {
    return (
      <figure className="idee-visuel idee-photo">
        <div className="idee-cadre">
          {/* Merchant URL as given by the source: next/image would need every merchant host allow-listed. */}
          <img src={photo.url} alt={`Photo du produit : ${photo.titre}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        </div>
        <figcaption className="idee-source">
          Photo : {photo.source_nom} · relevée le {releve(photo.date_releve_iso)}
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="idee-visuel">
      <div className="idee-cadre">
        <Image src={artworkFor(categorie, cadeau)} alt="" fill loading={eager ? "eager" : "lazy"} sizes="(max-width: 640px) 90vw, 280px" />
      </div>
      <figcaption className="idee-source">Illustration d'ambiance, pas une photo du produit</figcaption>
    </figure>
  );
}
