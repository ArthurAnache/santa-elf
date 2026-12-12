// Recommendations screen: the three ideas of a Recommendation, with reason, estimated price,
// confidence and what to check. Each card shows a framed visual for its gift category (4:3).
// Entrance: the cards rise one after the other, the most confident one last.

import type { StaticImageData } from "next/image";
import Link from "next/link";
import recoArt from "@/assets/images/reco-art.webp";
import recoAstronomy from "@/assets/images/reco-astronomie.webp";
import recoDefault from "@/assets/images/reco-default.webp";
import recoGames from "@/assets/images/reco-jeux.webp";
import type { Proposition } from "@/contracts";
import { formatEur } from "@/lib/money";
import { MOCK_RECIPIENT, MOCK_RECOMMENDATION } from "@/mocks";
import { RecoCard } from "@/ui/RecoCard";
import { ConfidenceBadge } from "@/ui/components";
import { formatDay } from "@/ui/format";

// Decorative visuals by category. They set the mood; they do not show the product.
const CATEGORY_IMAGES: Record<string, StaticImageData> = { astronomy: recoAstronomy, art: recoArt, games: recoGames };
const CONFIDENCE_RANK: Record<Proposition["confiance"], number> = { faible: 0, moyenne: 1, elevee: 2 };
const STAGGER_MS = 130;

export default function RecommendationsScreen() {
  const r = MOCK_RECIPIENT;
  const reco = MOCK_RECOMMENDATION;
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
          {r.centres_interet.map((c) => <li key={c}>{c}</li>)}
          {r.a_eviter.map((c) => <li key={c} className="chips__avoid">no {c}</li>)}
        </ul>
      </header>

      <ol className="reco-grid">
        {reco.propositions.map((p, i) => (
          <RecoCard
            key={p.cadeau}
            image={CATEGORY_IMAGES[p.categorie] ?? recoDefault}
            eager={i === 0}
            enterDelayMs={order.indexOf(i) * STAGGER_MS}
            globeHref={`/ecrans/boule-a-neige?cadeau=${encodeURIComponent(p.cadeau)}`}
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
            <Link href="/ecrans/prix" className="btn btn--primary btn--block reco__compare">
              Compare prices
            </Link>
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
