"use client";
// "Où le trouver": under one gift idea, real product pages found by Grok web search
// (POST /api/where-to-buy). These are not offers from an authorized source: the note says who
// found them, when, and that the price must be checked on the merchant's page. The comparison
// table and the cart never use them.

import { useEffect, useState } from "react";
import { Visuel } from "./PriceCard";
import type { TrouvaillesData } from "./types";
import { hostOf } from "./types";
import { findsNote, isShowableLink, priceReadLabel } from "./findsWording";

type Etat =
  | { statut: "chargement" }
  | { statut: "ok"; data: TrouvaillesData }
  | { statut: "indisponible"; message: string };

const INDISPONIBLE = "Recherche web indisponible pour l'instant.";

export function WhereToFind({ cadeau, maxEur }: { cadeau: string; maxEur?: number }) {
  const [etat, setEtat] = useState<Etat>({ statut: "chargement" });
  // Image URLs that failed to load: their tile falls back to the neutral one.
  const [echecs, setEchecs] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const ctrl = new AbortController();
    setEtat({ statut: "chargement" });
    // Only the idea and the budget are sent: nothing about the recipient (rule 7).
    fetch("/api/where-to-buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadeau, ...(maxEur && maxEur > 0 ? { max_eur: maxEur } : {}) }),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (TrouvaillesData & { erreur?: string }) | null;
        if (!r.ok || !json || !Array.isArray(json.trouvailles)) {
          setEtat({ statut: "indisponible", message: json?.erreur ? `${json.erreur}.` : INDISPONIBLE });
          return;
        }
        setEtat({ statut: "ok", data: json });
      })
      .catch((e: unknown) => {
        if ((e as { name?: string })?.name !== "AbortError") setEtat({ statut: "indisponible", message: INDISPONIBLE });
      });
    return () => ctrl.abort();
  }, [cadeau, maxEur]);

  const pages = etat.statut === "ok" ? etat.data.trouvailles.filter((t) => isShowableLink(t.url)) : [];

  return (
    <div className="ou-trouver" aria-busy={etat.statut === "chargement"}>
      <span className="etiquette">Où le trouver</span>
      {etat.statut === "chargement" && (
        <>
          <p className="note">Le lutin cherche de vraies pages sur le web…</p>
          <div className="chargement" />
        </>
      )}
      {etat.statut === "indisponible" && <p className="note">{etat.message} Aucun lien n'est inventé.</p>}
      {etat.statut === "ok" && pages.length === 0 && <p className="note">Aucune page trouvée par la recherche web pour cette idée.</p>}
      {etat.statut === "ok" && pages.length > 0 && (
        <>
          <ul>
            {pages.map((t) => (
              <li key={t.url} className={t.image_url && !echecs.has(t.image_url) ? "avec-image" : undefined}>
                {/* The search rarely gives an image. Without one there is no tile at all: an image
                    from another site could show a different item. */}
                {t.image_url && !echecs.has(t.image_url) && (
                  <Visuel
                    p={{ produit_id: t.url, titre: t.nom, source_nom: t.source_nom, image_url: t.image_url }}
                    petit
                    echec={false}
                    onEchec={(url) => setEchecs((s) => new Set(s).add(url))}
                  />
                )}
                <span className="infos">
                  <a className="lien-offre" href={t.url} target="_blank" rel="noopener noreferrer">
                    {t.nom} <span aria-hidden="true">↗</span>
                    <span className="lien-hote">{t.marchand} · {hostOf(t.url)}</span>
                    <span className="sr-only"> (nouvel onglet)</span>
                  </a>
                  <span className="prix-lu">
                    {priceReadLabel(t)} {t.hors_budget && <span className="tag ko">hors budget</span>}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="note">{findsNote(etat.data)}</p>
        </>
      )}
    </div>
  );
}
