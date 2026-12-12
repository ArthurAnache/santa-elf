// Compare quotes (shipping included), check Christmas delivery, pick the best ones.

import type { PriceQuote } from "@/contracts";
import type { ProductHit } from "./adapters/types";
import { type IsoDate, diffDays, todayParis } from "@/lib/dates";
import { addEur, formatEur, toCents, toEur } from "@/lib/money";
import { type DeliveryCheck, checkDelivery } from "./delivery";

export type QuoteAnalysis = PriceQuote &
  DeliveryCheck & {
    total_eur: number; // price + shipping, exact cents
    dans_budget: boolean;
  };

export type Choice = {
  moins_cher_a_temps: QuoteAnalysis | null;
  meilleur_compromis: QuoteAnalysis | null;
  raison_compromis: string | null;
};

// Value of one day earlier arrival, used only to break near-ties in the compromise.
export const EUR_PER_DAY_EARLIER = 1.5;

export function analyzeQuotes(
  quotes: PriceQuote[],
  target: IsoDate,
  budgetMaxEur?: number,
  today: IsoDate = todayParis(),
): QuoteAnalysis[] {
  return quotes
    .map((q) => {
      const total = addEur(q.prix_eur, q.frais_livraison_eur);
      return {
        ...q,
        ...checkDelivery(q.delai_jours, target, today),
        total_eur: total,
        dans_budget: budgetMaxEur === undefined || toCents(total) <= toCents(budgetMaxEur),
      };
    })
    .sort(rankOffers);
}

/**
 * Display order: offers within the budget first, then offers that arrive in time, then the
 * cheapest total, then the shortest delay. Out-of-budget and late offers stay in the list,
 * flagged ("hors budget", "trop tard"), so the user sees why they are not proposed.
 */
export function rankOffers(a: QuoteAnalysis, b: QuoteAnalysis): number {
  return (
    Number(b.dans_budget) - Number(a.dans_budget) ||
    Number(b.a_temps) - Number(a.a_temps) ||
    toCents(a.total_eur) - toCents(b.total_eur) ||
    a.delai_jours - b.delai_jours
  );
}

// How many out-of-budget products to show when nothing fits.
export const OVER_BUDGET_FALLBACK_COUNT = 3;

/**
 * Nothing fits the budget: show the cheapest products anyway, marked hors_budget.
 * Uses the indicative price (shipping not known before the quote). A product without an
 * indicative price is unknown, not cheap: it comes last.
 */
export function overBudgetFallback(hits: ProductHit[]): ProductHit[] {
  const price = (h: ProductHit) => (h.prix_indicatif_eur === undefined ? Infinity : toCents(h.prix_indicatif_eur));
  return [...hits]
    .sort((a, b) => price(a) - price(b))
    .slice(0, OVER_BUDGET_FALLBACK_COUNT)
    .map((h) => ({ ...h, hors_budget: true }));
}

export function choose(analyzed: QuoteAnalysis[]): Choice {
  const ok = analyzed.filter((q) => q.a_temps && q.dans_budget);
  if (ok.length === 0) return { moins_cher_a_temps: null, meilleur_compromis: null, raison_compromis: null };
  const cheapest = ok[0]; // ok offers share the same flags, so rankOffers left them sorted by total
  const score = (q: QuoteAnalysis) =>
    toCents(q.total_eur) + Math.round(EUR_PER_DAY_EARLIER * 100) * diffDays(cheapest.date_arrivee_estimee, q.date_arrivee_estimee);
  const best = [...ok].sort((a, b) => score(a) - score(b))[0];
  const raison =
    best === cheapest
      ? "Le moins cher arrive aussi à temps : c'est le meilleur choix."
      : `${best.vendeur} coûte ${formatEur(toEur(toCents(best.total_eur) - toCents(cheapest.total_eur)))} de plus mais arrive ${diffDays(
          best.date_arrivee_estimee,
          cheapest.date_arrivee_estimee,
        )} jour(s) plus tôt.`;
  return { moins_cher_a_temps: cheapest, meilleur_compromis: best, raison_compromis: raison };
}

export type RetainedOffer = QuoteAnalysis & { hors_budget: boolean; trop_tard: boolean };

/**
 * The one offer the elf talks about: the best compromise when one fits budget and date, else the
 * top-ranked offer (rankOffers), even if it is late or over budget, so the elf can say why.
 * null only when there is no offer. The order deadline comes from delivery.ts through analyzeQuotes.
 */
export function retainedOffer(analyzed: QuoteAnalysis[], choice: Choice = choose(analyzed)): RetainedOffer | null {
  const o = choice.meilleur_compromis ?? [...analyzed].sort(rankOffers)[0];
  return o ? { ...o, hors_budget: !o.dans_budget, trop_tard: !o.a_temps } : null;
}
