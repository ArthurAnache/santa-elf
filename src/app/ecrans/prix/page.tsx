// Price comparison screen: animated history over a soft texture (--texture-chart), offers whose totals
// count up, each with source and reading date, and the choice.

import Link from "next/link";
import { formatEur } from "@/lib/money";
import { MOCK_CHOICE, MOCK_HISTORY, MOCK_OFFERS, MOCK_PRODUCT, MOCK_TARGET_DATE } from "@/mocks";
import { CountUp } from "@/ui/CountUp";
import { SourceTag } from "@/ui/components";
import { formatDay } from "@/ui/format";
import { PriceHistoryChart } from "@/ui/PriceHistoryChart";

export default function PricesScreen() {
  const best = MOCK_CHOICE.meilleur_compromis;
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Price comparison</span>
        <h1>{MOCK_PRODUCT.titre}</h1>
        <p className="screen__lead">Shipping included, arriving before {formatDay(MOCK_TARGET_DATE)}.</p>
      </header>

      <p className="demo-banner" role="note">
        Demo data: these prices are fictitious, not real readings.
      </p>

      <section className="glass-card price-card" aria-labelledby="hist-title">
        <h2 id="hist-title" className="glass-card__title">30-day history</h2>
        <PriceHistoryChart history={MOCK_HISTORY} />
      </section>

      <section className="stack" aria-labelledby="offers-title">
        <h2 id="offers-title">Today's offers</h2>
        <ul className="offers">
          {MOCK_OFFERS.map((o) => {
            const chosen = best && o.vendeur === best.vendeur && o.source_nom === best.source_nom;
            return (
              <li key={`${o.source_nom}-${o.vendeur}`} className={`glass-card offer ${chosen ? "offer--chosen" : ""}`}>
                <div className="offer__main">
                  <p className="offer__seller">
                    {o.vendeur}
                    {chosen && <span className="badge badge--high offer__pick">Best compromise</span>}
                  </p>
                  <p className="offer__total"><CountUp value={o.total_eur} /></p>
                  <p className="offer__detail">
                    {formatEur(o.prix_eur)} + {formatEur(o.frais_livraison_eur)} shipping · {o.delai_jours} business days
                  </p>
                </div>
                <div className="offer__side">
                  <p className={o.a_temps ? "offer__ok" : "offer__late"}>
                    {o.a_temps ? `Arrives ${formatDay(o.date_arrivee_estimee)}` : "Too late"}
                  </p>
                  {!o.dans_budget && <p className="offer__late">Over budget</p>}
                  <SourceTag sourceNom={o.source_nom} dateReleveIso={o.date_releve_iso} />
                </div>
              </li>
            );
          })}
        </ul>
        {MOCK_CHOICE.raison_compromis && <p className="text-muted">{MOCK_CHOICE.raison_compromis}</p>}
        <div className="row">
          <Link href="/ecrans/panier" className="btn btn--primary">Prepare the cart</Link>
        </div>
      </section>
    </main>
  );
}
