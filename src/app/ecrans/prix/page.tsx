"use client";
// Price comparison screen: animated history over a soft texture (--texture-chart), offers whose totals
// count up, each with source and reading date, and the choice.
// Reads the price comparison of the live session (GET /api/prices through the comparer_prix tool).
// Each offer also links to its page on the merchant's site when the source gives one.

import type { QuoteAnalysis } from "@/catalog/optimize";
import { formatEur } from "@/lib/money";
import { useElfSession } from "@/session/ElfSession";
import { cartOfShownProduct } from "@/session/story";
import { CountUp } from "@/ui/CountUp";
import { Button, SourceTag } from "@/ui/components";
import { formatDay } from "@/ui/format";
import { PriceHistoryChart } from "@/ui/PriceHistoryChart";
import { TransitionLink, useTransitionNavigate } from "@/ui/transitions";
import { ProductPicture } from "../extras";
import { MerchantLink, SCREEN, Waiting, isDemoSource, useIdeaFromUrl } from "../wiring";

// JSON loses object identity: an offer is recognised by what names it.
const same = (a: QuoteAnalysis | null, b: QuoteAnalysis) => !!a && a.vendeur === b.vendeur && a.source_nom === b.source_nom && a.produit_id === b.produit_id;

export default function PricesScreen() {
  useIdeaFromUrl();
  const { story, isRunning, prepareCart, actionError } = useElfSession();
  const navigate = useTransitionNavigate();
  const { prices, pricesSearched } = story;
  const cart = cartOfShownProduct(story);
  const preparing = isRunning("preparer_panier");

  if (!prices && (isRunning("comparer_prix") || isRunning("generer_boule_a_neige"))) {
    return (
      <Waiting eyebrow="Price comparison" title={story.globe.cadeau ?? "Looking for offers"}>
        The elf is going round the authorised sources…
      </Waiting>
    );
  }
  if (!prices && pricesSearched) {
    // A search that found nothing is said plainly: it is not "prices not asked yet".
    return (
      <Waiting eyebrow="Price comparison" title="No offer found" href={SCREEN.ideas} cta="Try another idea">
        No authorised source sells {story.globe.cadeau ? `“${story.globe.cadeau}”` : "this gift"} right now. The elf only reads official
        merchant APIs and partner feeds: it never scrapes a shop.
      </Waiting>
    );
  }
  if (!prices) {
    return (
      <Waiting eyebrow="Price comparison" title="No price compared yet" href={SCREEN.ideas} cta="See the ideas">
        Pick one of the three ideas: the elf compares its prices, shipping included.
      </Waiting>
    );
  }

  const best = prices.choix.meilleur_compromis;
  const demo = prices.offres.some((o) => isDemoSource(o.source_nom));
  const down = prices.sources.filter((s) => !s.ok);
  const points = prices.historique.reel.length + (prices.historique.demonstration?.length ?? 0);
  async function toCart() {
    await prepareCart();
    void navigate(SCREEN.cart);
  }

  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Price comparison</span>
        <h1>{prices.produit.titre}</h1>
        <p className="screen__lead">Shipping included, arriving before {formatDay(prices.date_arrivee_cible)}.</p>
        <ProductPicture produit={prices.produit} />
      </header>

      {prices.recherche?.elargie && (
        <p className="demo-banner" role="note">
          Nothing found for “{prices.recherche.demande}” as asked: this is the closest product in the authorised sources
          {prices.recherche.mots_retires.length > 0 && ` (search without: ${prices.recherche.mots_retires.join(", ")})`}. Check that it is the gift you want.
        </p>
      )}
      {demo && (
        <p className="demo-banner" role="note">
          Demo data: these prices are fictitious, not real readings.
        </p>
      )}
      {down.length > 0 && (
        <p className="demo-banner" role="note">
          Source unavailable: {down.map((s) => `${s.source}${s.donnees_anciennes ? " (last readings shown)" : ""}`).join(", ")}.
        </p>
      )}

      <section className="glass-card price-card" aria-labelledby="hist-title">
        <h2 id="hist-title" className="glass-card__title">30-day history</h2>
        {points > 0 ? <PriceHistoryChart history={prices.historique} /> : <p className="text-muted">No history yet: it builds up reading after reading.</p>}
      </section>

      <section className="stack" aria-labelledby="offers-title">
        <h2 id="offers-title">Today's offers</h2>
        {prices.offres.length === 0 && <p className="text-muted">No offer found in the authorised sources.</p>}
        <ul className="offers">
          {prices.offres.map((o) => {
            const chosen = same(best, o);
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
                  {/* Only when the source publishes where the item ships from (the demo sources do not). */}
                  {o.lieu_vendeur && <p className="offer__detail">Ships from {o.lieu_vendeur.libelle} (published by {o.lieu_vendeur.source_nom})</p>}
                  <p className="offer__detail"><MerchantLink url={o.url_offre} vendeur={o.vendeur} /></p>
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
        {prices.choix.raison_compromis && <p className="text-muted">{prices.choix.raison_compromis}</p>}
        {actionError && <p className="confirm__error" role="alert">{actionError}</p>}
        <div className="row">
          {cart ? (
            <TransitionLink href={SCREEN.cart} className="btn btn--primary">See the cart</TransitionLink>
          ) : (
            prices.offres.length > 0 && (
              <Button variant="primary" disabled={preparing} aria-busy={preparing} onClick={() => void toCart()}>
                {preparing ? "Preparing…" : "Prepare the cart"}
              </Button>
            )
          )}
        </div>
      </section>
    </main>
  );
}
