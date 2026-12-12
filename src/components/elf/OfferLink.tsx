"use client";
// Link to the offer on the merchant's site. Rendered only for an http(s) URL given by the source;
// otherwise it says plainly that there is no link (demonstration offers have none).

import { hostOf } from "./types";

export function OfferLink({ url, vendeur, big = false }: { url?: string; vendeur: string; big?: boolean }) {
  const ok = !!url && /^https?:\/\//i.test(url);
  if (!ok) return <span className="lien-absent">Pas de lien : offre sans page marchand</span>;
  return (
    <a className={big ? "bouton lien-offre-grand" : "lien-offre"} href={url} target="_blank" rel="noopener noreferrer">
      Voir l'offre chez {vendeur} <span aria-hidden="true">↗</span>
      <span className="lien-hote">{hostOf(url!)}</span>
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}
