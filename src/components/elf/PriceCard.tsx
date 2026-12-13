"use client";
// Price comparison: product visual + search hits, animated 30-day chart + offers. Every offer
// shows its source and reading date. Generated history is drawn dashed and labelled "démonstration".

import { useState } from "react";
import { Lettres } from "./Lettres";
import { OfferLink } from "./OfferLink";
import { productVisual } from "./productVisual";
import type { PointHistorique, PrixData, ProduitVu } from "./types";
import { eur, jour, releve } from "./types";

const W = 640;
const H = 220;
const PAD = { l: 48, r: 16, t: 16, b: 28 };

function Chart({ h }: { h: PrixData["historique"] }) {
  const all = [...h.reel, ...(h.demonstration ?? [])];
  if (all.length === 0) return <p className="sous-titre">Pas encore d'historique : il se construit relevé après relevé.</p>;
  const dates = [...new Set(all.map((p) => p.date))].sort();
  const vals = all.map((p) => p.total_eur);
  const min = Math.min(...vals) * 0.96;
  const max = Math.max(...vals) * 1.04;
  const x = (d: string) => PAD.l + (dates.length === 1 ? 0.5 : dates.indexOf(d) / (dates.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - min) / (max - min || 1)) * (H - PAD.t - PAD.b);
  const line = (pts: PointHistorique[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.total_eur).toFixed(1)}`).join(" ");
  const ticks = [min, (min + max) / 2, max];
  const xTicks = [dates[0], dates[Math.floor(dates.length / 2)], dates.at(-1)!];

  return (
    <svg className="graphique" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Historique du prix total sur 30 jours">
      <defs>
        <linearGradient id="degrade-or" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f5c25b" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f5c25b" stopOpacity="0" />
        </linearGradient>
        <clipPath id="trace-ligne">
          <rect className="trace-clip" x={0} y={0} width={W} height={H} />
        </clipPath>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line className="grille" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          <text className="axe" x={PAD.l - 8} y={y(t) + 4} textAnchor="end">{Math.round(t)} €</text>
        </g>
      ))}
      {xTicks.map((d) => (
        <text key={d} className="axe" x={x(d)} y={H - 8} textAnchor="middle">{jour(d)}</text>
      ))}
      {h.demonstration && <path className="ligne-demo" d={line(h.demonstration)} />}
      {h.reel.length > 1 && (
        <>
          <path className="aire" d={`${line(h.reel)} L${x(h.reel.at(-1)!.date)},${H - PAD.b} L${x(h.reel[0].date)},${H - PAD.b} Z`} />
          <path className="ligne-reelle" d={line(h.reel)} clipPath="url(#trace-ligne)" />
        </>
      )}
      {h.reel.map((p) => (
        <circle key={p.date} className="point" cx={x(p.date)} cy={y(p.total_eur)} r={5}>
          <title>{`${eur(p.total_eur)} · ${p.source_nom} · relevé le ${releve(p.date_releve_iso)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

/**
 * The square visual of a product: the source's image, the demo illustration or a neutral tile.
 * Fixed size (CSS), so the card does not jump while an image loads. No referrer is sent to the
 * image host. When the image fails to load, onEchec lets the card show the neutral tile instead.
 */
export function Visuel({ p, petit, echec, onEchec }: { p: ProduitVu; petit?: boolean; echec: boolean; onEchec: (url: string) => void }) {
  const v = productVisual(p, echec);
  return (
    <span className={`visuel${petit ? " petit" : ""}`}>
      {v.type === "image" && (
        // eslint-disable-next-line @next/next/no-img-element -- remote hosts vary by source; no next/image config
        <img src={v.url} alt={p.titre} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => onEchec(v.url)} />
      )}
      {v.type === "illustration" && <span className="emoji" role="img" aria-label={`Illustration : ${p.titre}`}>{v.emoji}</span>}
      {v.type === "aucun" && <span className="vide" aria-hidden="true">sans image</span>}
    </span>
  );
}

export function PriceCard({ data, loading }: { data: PrixData | null; loading: boolean }) {
  // Image URLs that failed to load: their tile falls back to the neutral one.
  const [echecs, setEchecs] = useState<ReadonlySet<string>>(new Set());
  const onEchec = (url: string) => setEchecs((s) => new Set(s).add(url));
  const enEchec = (p: ProduitVu) => !!p.image_url && echecs.has(p.image_url);

  if (!data) {
    return (
      <section className="carte" aria-label="Prix" aria-busy={loading}>
        <span className="etiquette">Comparaison des prix</span>
        <h2>Le lutin fait le tour des boutiques autorisées…</h2>
        {[0, 1, 2].map((i) => <div key={i} className="chargement" />)}
      </section>
    );
  }
  const { choix } = data;
  // choose() returns objects from the same array, but JSON loses identity: match on keys.
  const same = (a: PrixData["offres"][number] | null, b: PrixData["offres"][number]) =>
    !!a && a.vendeur === b.vendeur && a.source_nom === b.source_nom;
  const offres = data.offres.map((o) => ({
    ...o,
    _cheap: same(choix.moins_cher_a_temps, o),
    _best: same(choix.meilleur_compromis, o),
  }));
  const pannes = data.sources.filter((s) => !s.ok);

  return (
    <section className="carte" aria-label="Prix">
      <span className="etiquette">Comparaison des prix · livraison comprise</span>
      <div className="produit-entete">
        <Visuel p={data.produit} echec={enEchec(data.produit)} onEchec={onEchec} />
        <div>
          <h2><Lettres key={data.produit.titre} text={data.produit.titre} /></h2>
          <p className="sous-titre">Arrivée visée : avant le {jour(data.date_arrivee_cible)}</p>
          <p className="legende-visuel">{productVisual(data.produit, enEchec(data.produit)).legende}</p>
        </div>
      </div>

      {data.resultats && data.resultats.length > 1 && (
        <div className="resultats">
          <span className="etiquette">Résultats de la recherche</span>
          <ul>
            {data.resultats.map((r) => {
              const retenu = r.produit_id === data.produit.produit_id;
              return (
                <li key={r.produit_id} className={retenu ? "retenu" : undefined}>
                  <Visuel p={r} petit echec={enEchec(r)} onEchec={onEchec} />
                  <span className="nom">{r.titre}</span>
                  <span className="source">{productVisual(r, enEchec(r)).legende}</span>
                  <span>
                    {retenu && <span className="tag or">comparé ci-dessous</span>}
                    {r.hors_budget && <span className="tag ko">hors budget</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Chart h={data.historique} />
      <div className="legende">
        {data.historique.reel.length > 0 && <span><i />Relevés réels</span>}
        {data.historique.demonstration && <span><i className="demo" />Démonstration</span>}
      </div>
      {data.historique.libelle_demonstration && <div className="alerte-demo">⚠ {data.historique.libelle_demonstration}</div>}

      {offres.length === 0 ? (
        <p className="sous-titre">Aucune offre trouvée dans les sources autorisées.</p>
      ) : (
        <table className="offres">
          <thead>
            <tr><th>Vendeur</th><th>Total</th><th>Arrivée</th><th /></tr>
          </thead>
          <tbody>
            {offres.map((o, i) => (
              <tr key={`${o.source_nom}|${o.vendeur}`} style={{ ["--i" as string]: i }}>
                <td>
                  {o.vendeur}
                  <span className="source">{o.source_nom} · relevé le {releve(o.date_releve_iso)}</span>
                  <OfferLink url={o.url_offre} vendeur={o.vendeur} />
                </td>
                <td className="total">
                  {eur(o.total_eur)}
                  <span className="source">dont port {eur(o.frais_livraison_eur)}</span>
                </td>
                <td>
                  {jour(o.date_arrivee_estimee)}
                  <span className="source">commander avant le {jour(o.date_limite_commande)}</span>
                </td>
                <td>
                  {o._cheap && <span className="tag or">moins cher à temps</span>}
                  {o._best && !o._cheap && <span className="tag or">meilleur compromis</span>}
                  {o.a_temps ? <span className="tag ok">à temps</span> : <span className="tag ko">trop tard</span>}
                  {!o.dans_budget && <span className="tag ko">hors budget</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {choix.raison_compromis && <p className="compromis">✦ {choix.raison_compromis}</p>}
      {pannes.length > 0 && (
        <p className="compromis">
          Source indisponible : {pannes.map((s) => `${s.source}${s.donnees_anciennes ? " (dernières données affichées)" : ""}`).join(", ")}
        </p>
      )}
    </section>
  );
}
