"use client";
// Recommendations screen: the three ideas of a Recommendation, with reason, estimated price,
// confidence and what to check. Each card shows a framed visual for its gift category (4:3).
// Entrance: the cards rise one after the other, the most confident one last.
// Reads the recipient and the recommendation of the live session. Each card's two links carry the
// idea (?cadeau=): the screen they open chooses it (snow globe, then price comparison).

import { artworkFor } from "@/components/elf/IdeaVisual";
import type { Proposition } from "@/contracts";
import { formatEur } from "@/lib/money";
import { useElfSession } from "@/session/ElfSession";
import { RecoCard } from "@/ui/RecoCard";
import { ConfidenceBadge } from "@/ui/components";
import { formatDay } from "@/ui/format";
import { TransitionLink } from "@/ui/transitions";
import { WhereToFindIt } from "../extras";
import { SCREEN, Waiting, withIdea } from "../wiring";

const CONFIDENCE_RANK: Record<Proposition["confiance"], number> = { faible: 0, moyenne: 1, elevee: 2 };
const STAGGER_MS = 130;

export default function RecommendationsScreen() {
  const { story, isRunning } = useElfSession();
  const r = story.recipient;
  const reco = story.recommendation;
  if (!r) {
    return (
      <Waiting eyebrow="Three ideas" title="Who is the gift for?" href={SCREEN.conversation} cta="Talk to the elf">
        Tell the elf a first name, a budget, a date and a few interests: its three ideas appear here.
      </Waiting>
    );
  }
  if (!reco) {
    return (
      <Waiting eyebrow="Three ideas" title={`For ${r.prenom}`} href={SCREEN.conversation} cta="Follow the reasoning">
        {isRunning("recommander_cadeaux") ? "The elf is thinking out loud…" : "The elf has not suggested anything yet."}
      </Waiting>
    );
  }
  // Entrance order: least confident first, strongest last (stable for equal confidence).
  const order = reco.propositions
    .map((p, i) => ({ i, rank: CONFIDENCE_RANK[p.confiance] }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((e) => e.i);
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Three ideas</span>
        <h1>For {r.prenom}</h1>
        <ul className="chips" aria-label="What you told me">
          <li>Budget {formatEur(r.budget_max_eur)}</li>
          <li>Before {formatDay(r.date_limite_livraison)}</li>
          {r.centres_interet.map((c) =>
            // Interests added by the demo simulation of a profile search are fictional: say so.
            story.profileSim?.interets_ajoutes.includes(c) ? <li key={c} className="chips__sim">{c} <small>· simulated</small></li> : <li key={c}>{c}</li>,
          )}
          {r.a_eviter.map((c) => <li key={c} className="chips__avoid">no {c}</li>)}
        </ul>
      </header>

      <ol className="reco-grid">
        {reco.propositions.map((p, i) => (
          <RecoCard
            key={p.cadeau}
            // Decorative visual by category: it sets the mood, it does not show the product.
            image={artworkFor(p.categorie, p.cadeau)}
            eager={i === 0}
            enterDelayMs={order.indexOf(i) * STAGGER_MS}
            globeHref={withIdea(SCREEN.globe, p.cadeau)}
          >
            <div className="reco__top">
              <span className="eyebrow">{p.categorie}</span>
              <ConfidenceBadge level={p.confiance} />
            </div>
            <h2 className="reco__title">{p.cadeau}</h2>
            <p className="reco__reason">{p.raison}</p>
            <p className="reco__price">
              <span className="reco__amount">≈ {formatEur(p.prix_estime_eur)}</span>
              <span className="reco__price-note">the elf's estimate, before comparing prices</span>
            </p>
            <div className="reco__check">
              <span className="reco__check-label">To check</span>
              <p>{p.a_verifier}</p>
            </div>
            <WhereToFindIt cadeau={p.cadeau} maxEur={r.budget_max_eur} />
            <TransitionLink href={withIdea(SCREEN.prices, p.cadeau)} className="btn btn--primary btn--block reco__compare">
              Compare prices
            </TransitionLink>
          </RecoCard>
        ))}
      </ol>

      {reco.informations_manquantes.length > 0 && (
        <p className="reco-missing">
          I'm still missing: {reco.informations_manquantes.join(", ")}. Tell me to refine the ideas.
        </p>
      )}
    </main>
  );
}
