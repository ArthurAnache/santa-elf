// Price comparison screen: animated history, offers with source and reading date, and the choice.

import Image from "next/image";
import Link from "next/link";
import priceHeaderBokeh from "@/assets/images/price-header-bokeh.webp";
import { formatEur } from "@/lib/money";
import { MOCK_CHOICE, MOCK_HISTORY, MOCK_OFFERS, MOCK_PRODUCT, MOCK_TARGET_DATE } from "@/mocks";
import { SourceTag } from "@/ui/components";
import { formatDay } from "@/ui/format";
import { PriceHistoryChart } from "@/ui/PriceHistoryChart";

export default function PricesScreen() {
  const best = MOCK_CHOICE.meilleur_compromis;
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Comparaison de prix</span>
        <h1>{MOCK_PRODUCT.titre}</h1>
        <p className="screen__lead">Frais de port compris, pour une arrivée avant le {formatDay(MOCK_TARGET_DATE)}.</p>
      </header>

      <p className="demo-banner" role="note">
        Données de démonstration : ces prix sont fictifs, ce ne sont pas des relevés réels.
      </p>

      <section className="glass-card price-card" aria-labelledby="hist-title">
        <div className="price-card__header">
          <Image src={priceHeaderBokeh} alt="" fill sizes="(max-width: 1080px) 100vw, 1040px" />
        </div>
        <h2 id="hist-title" className="glass-card__title">Historique sur 30 jours</h2>
        <PriceHistoryChart history={MOCK_HISTORY} />
      </section>

      <section className="stack" aria-labelledby="offers-title">
        <h2 id="offers-title">Offres du jour</h2>
        <ul className="offers">
          {MOCK_OFFERS.map((o) => {
            const chosen = best && o.vendeur === best.vendeur && o.source_nom === best.source_nom;
            return (
              <li key={`${o.source_nom}-${o.vendeur}`} className={`glass-card offer ${chosen ? "offer--chosen" : ""}`}>
                <div className="offer__main">
                  <p className="offer__seller">
                    {o.vendeur}
                    {chosen && <span className="badge badge--high offer__pick">Meilleur compromis</span>}
                  </p>
                  <p className="offer__total">{formatEur(o.total_eur)}</p>
                  <p className="offer__detail">
                    {formatEur(o.prix_eur)} + {formatEur(o.frais_livraison_eur)} de port · {o.delai_jours} jours ouvrés
                  </p>
                </div>
                <div className="offer__side">
                  <p className={o.a_temps ? "offer__ok" : "offer__late"}>
                    {o.a_temps ? `Arrive le ${formatDay(o.date_arrivee_estimee)}` : "Trop tard"}
                  </p>
                  {!o.dans_budget && <p className="offer__late">Hors budget</p>}
                  <SourceTag sourceNom={o.source_nom} dateReleveIso={o.date_releve_iso} />
                </div>
              </li>
            );
          })}
        </ul>
        {MOCK_CHOICE.raison_compromis && <p className="text-muted">{MOCK_CHOICE.raison_compromis}</p>}
        <div className="row">
          <Link href="/ecrans/panier" className="btn btn--primary">Préparer le panier</Link>
        </div>
      </section>
    </main>
  );
}
