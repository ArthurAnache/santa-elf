"use client";
// Members A and C's additions (murilo/map-images-links), shown on member D's screens with her styles.
// The rules stay where they were written: the fetch in useWhereToBuy, the https and price rules in
// findsWording, the choice of visual in productVisual. Only the English wording is here.

import type { ProfileSim } from "@/social-sim/simulate";
import { useState } from "react";
import { isShowableLink, priceRead } from "@/components/elf/findsWording";
import { productVisual } from "@/components/elf/productVisual";
import { hostOf } from "@/components/elf/types";
import { useWhereToBuy } from "@/components/elf/useWhereToBuy";
import { formatEur } from "@/lib/money";
import type { ShownProduct } from "@/session/story";
import { SourceTag } from "@/ui/components";

/**
 * "Where to find it", under one idea: real product pages found by Grok web search. They are not
 * offers from an authorised source: the block names who found them and when, the price is "read,
 * to check", and neither the comparison nor the cart uses them (CLAUDE.md rule 1, the exception).
 */
export function WhereToFindIt({ cadeau, maxEur }: { cadeau: string; maxEur?: number }) {
  const etat = useWhereToBuy(cadeau, maxEur);
  const pages = etat.statut === "ok" ? etat.data.trouvailles.filter((t) => isShowableLink(t.url)) : [];
  return (
    <div className="reco__check where" aria-busy={etat.statut === "chargement"}>
      <span className="reco__check-label">Where to find it</span>
      {etat.statut === "chargement" && <p className="text-muted">The elf is looking for real pages on the web…</p>}
      {etat.statut === "indisponible" && <p className="text-muted">Web search unavailable right now. No link is invented.</p>}
      {etat.statut === "ok" && pages.length === 0 && <p className="text-muted">The web search found no page for this idea.</p>}
      {etat.statut === "ok" && pages.length > 0 && (
        <>
          <ul className="where__list">
            {pages.map((t) => {
              const prix = priceRead(t);
              return (
                <li key={t.url}>
                  <a className="offer-link" href={t.url} target="_blank" rel="noopener noreferrer">
                    {t.nom} <span aria-hidden="true">↗</span>
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                  <span className="where__meta">
                    {t.marchand} · {hostOf(t.url)} · {prix === null ? "price not read on the page" : `price read: ${formatEur(prix)}`}
                    {t.hors_budget && " · over budget"}
                  </span>
                </li>
              );
            })}
          </ul>
          <SourceTag sourceNom={etat.data.source_nom} dateReleveIso={etat.data.date_releve_iso} />
          <p className="where__meta">Found by web search, not by a merchant feed: check price and availability on the page.</p>
        </>
      )}
    </div>
  );
}

/**
 * The picture of the product on the prices screen: the image its source publishes, or the emoji of
 * a fictional demo item, said to be an illustration. Nothing is shown when the source publishes none.
 */
export function ProductPicture({ produit }: { produit: ShownProduct }) {
  const [echec, setEchec] = useState(false);
  const v = productVisual(produit, echec);
  if (v.type === "aucun") return null;
  return (
    <figure className="product-picture">
      {v.type === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote hosts vary by source; no next/image config
        <img src={v.url} alt={produit.titre} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setEchec(true)} />
      ) : (
        <span className="product-picture__emoji" role="img" aria-label={`Illustration: ${produit.titre}`}>{v.emoji}</span>
      )}
      <figcaption className="text-muted">
        {v.type === "image" ? `Image published by ${produit.source_nom ?? "the source"}` : "Illustration: fictional product, not a photo"}
      </figcaption>
    </figure>
  );
}

/**
 * The demo simulation of a profile search (src/social-sim). Nothing was searched: the block says
 * so first, and the interests it added to the profile are shown as fictional.
 */
export function ProfileSimCard({ sim }: { sim: ProfileSim }) {
  return (
    <div className="reco__check sim" role="note" aria-label="Profile search: simulation">
      <span className="reco__check-label">Profile search · simulation</span>
      <p className="sim__note">
        <strong>No social network was searched.</strong> This shows what a search of public profiles could add for {sim.personne}, if it were built and allowed.
      </p>
      <ol className="sim__steps">
        {sim.etapes.map((e, i) => (
          <li key={i} style={{ animationDelay: `${i * 700}ms` }}>
            <b>{e.reseau}</b> <span>{e.texte}</span> <em>(simulated)</em>
          </li>
        ))}
      </ol>
      {sim.interets_ajoutes.length > 0 && (
        <p className="sim__added" style={{ animationDelay: `${sim.etapes.length * 700}ms` }}>
          Fictional interests added to the profile: <b>{sim.interets_ajoutes.join(", ")}</b>
        </p>
      )}
    </div>
  );
}
