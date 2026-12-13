"use client";

import type { Recipient, Recommendation } from "@/contracts";
import { IdeaVisual } from "./IdeaVisual";
import { Lettres } from "./Lettres";
import { eur, jour } from "./types";
import { WhereToFind } from "./WhereToFind";

export function RecipientCard({ r }: { r: Recipient }) {
  return (
    <section className="carte" aria-label="Destinataire">
      <span className="etiquette">Pour qui</span>
      <div className="profil">
        <span className="prenom">{r.prenom}</span>
        <span className="meta">Budget {eur(r.budget_max_eur)} · avant le {jour(r.date_limite_livraison)}</span>
      </div>
      <div className="puces">
        {r.centres_interet.map((c, i) => <span key={c} className="puce" style={{ ["--i" as string]: i }}>{c}</span>)}
        {r.a_eviter.map((c, i) => <span key={c} className="puce eviter" style={{ ["--i" as string]: r.centres_interet.length + i }}>sans {c}</span>)}
      </div>
    </section>
  );
}

export function ReasoningCard({ text, live }: { text: string; live: boolean }) {
  return (
    <section className="carte" aria-label="Raisonnement">
      <span className="etiquette">Le lutin réfléchit à voix haute</span>
      <p className="raisonnement">
        {text}
        {live && <span className="curseur" aria-hidden="true" />}
      </p>
    </section>
  );
}

const RANK = { faible: 0, moyenne: 1, elevee: 2 } as const;

export function IdeasCard({ reco, chosen, loading, budgetMaxEur }: {
  reco: Recommendation | null;
  chosen?: string;
  loading: boolean;
  /** The recipient's budget, when known: lets the web search look under it. */
  budgetMaxEur?: number;
}) {
  return (
    <section className="carte" aria-label="Idées">
      <span className="etiquette">Trois idées</span>
      <h2><Lettres text="Ce qui pourrait faire briller les yeux" /></h2>
      <p className="sous-titre">Chaque idée est reliée à ce que vous avez dit, rien de plus.</p>
      {loading && !reco && [0, 1, 2].map((i) => <div key={i} className="chargement" style={{ width: `${90 - i * 15}%` }} />)}
      {reco && (
        <>
          <div className="idees">
            {reco.propositions.map((p, i) => (
              <article
                key={p.cadeau}
                className={`idee ${chosen && p.cadeau === chosen ? "choisie" : ""} ${i === favori(reco) ? "favorite" : ""}`} style={{ animationDelay: `calc(${i} * var(--stagger) * 2)` }}>
                <span className="guirlande" aria-hidden="true" />
                <IdeaVisual cadeau={p.cadeau} categorie={p.categorie} eager={i === 0} />
                <span className={`confiance ${p.confiance}`}>confiance {p.confiance}</span>
                <h3>{p.cadeau}</h3>
                <span className="prix">≈ {eur(p.prix_estime_eur)}</span>
                <p>{p.raison}</p>
                <p><b>À vérifier :</b> {p.a_verifier}</p>
                <WhereToFind cadeau={p.cadeau} maxEur={budgetMaxEur} />
              </article>
            ))}
          </div>
          {reco.informations_manquantes.length > 0 && (
            <p className="manque">Il me manque : {reco.informations_manquantes.join(", ")}.</p>
          )}
        </>
      )}
    </section>
  );
}

/** Index of the most confident idea (the first one on a tie): it gets the gold glow. */
function favori(reco: Recommendation): number {
  let best = 0;
  reco.propositions.forEach((p, i) => {
    if (RANK[p.confiance] > RANK[reco.propositions[best].confiance]) best = i;
  });
  return best;
}
