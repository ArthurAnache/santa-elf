// Recommendations screen: the three ideas of a Recommendation, with reason, estimated price,
// confidence and what to check.

import Image from "next/image";
import Link from "next/link";
import cardHoStripes from "@/assets/images/reco-card-ho-stripes.webp";
import cardHolidayTree from "@/assets/images/reco-card-holiday-tree.webp";
import cardSantaHat from "@/assets/images/reco-card-santa-hat.webp";
import { formatEur } from "@/lib/money";
import { MOCK_RECIPIENT, MOCK_RECOMMENDATION } from "@/mocks";
import { ConfidenceBadge } from "@/ui/components";
import { formatDay } from "@/ui/format";

// Decorative headers, one per card position. They illustrate the mood, not the product.
const CARD_IMAGES = [cardHolidayTree, cardHoStripes, cardSantaHat];

export default function RecommendationsScreen() {
  const r = MOCK_RECIPIENT;
  const reco = MOCK_RECOMMENDATION;
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Trois idées</span>
        <h1>Pour {r.prenom}</h1>
        <ul className="chips" aria-label="Ce que tu m'as dit">
          <li>Budget {formatEur(r.budget_max_eur)}</li>
          <li>Avant le {formatDay(r.date_limite_livraison)}</li>
          {r.centres_interet.map((c) => <li key={c}>{c}</li>)}
          {r.a_eviter.map((c) => <li key={c} className="chips__avoid">sans {c}</li>)}
        </ul>
      </header>

      <ol className="reco-grid">
        {reco.propositions.map((p, i) => (
          <li key={p.cadeau} className="glass-card glass-card--interactive reco ui-rise" style={{ animationDelay: `${i * 90}ms` }}>
            <div className="reco__media">
              <Image src={CARD_IMAGES[i % CARD_IMAGES.length]} alt="" fill sizes="(max-width: 640px) 90vw, 340px" />
            </div>
            <div className="reco__top">
              <span className="eyebrow">{p.categorie}</span>
              <ConfidenceBadge level={p.confiance} />
            </div>
            <h2 className="reco__title">{p.cadeau}</h2>
            <p className="reco__reason">{p.raison}</p>
            <p className="reco__price">
              <span className="reco__amount">≈ {formatEur(p.prix_estime_eur)}</span>
              <span className="reco__price-note">estimation du lutin, avant comparaison des prix</span>
            </p>
            <div className="reco__check">
              <span className="reco__check-label">À vérifier</span>
              <p>{p.a_verifier}</p>
            </div>
            <Link href="/ecrans/prix" className="btn btn--secondary btn--block">
              Comparer les prix
            </Link>
          </li>
        ))}
      </ol>

      {reco.informations_manquantes.length > 0 && (
        <p className="reco-missing">
          Il me manque : {reco.informations_manquantes.join(", ")}. Dis-le-moi pour affiner.
        </p>
      )}
    </main>
  );
}
