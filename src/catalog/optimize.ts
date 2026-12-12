// Compare quotes (shipping included), check Christmas delivery, pick the best ones.

import type { PriceQuote } from "@/contracts";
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
    .sort((a, b) => toCents(a.total_eur) - toCents(b.total_eur) || a.delai_jours - b.delai_jours);
}

export function choose(analyzed: QuoteAnalysis[]): Choice {
  const ok = analyzed.filter((q) => q.a_temps && q.dans_budget);
  if (ok.length === 0) return { moins_cher_a_temps: null, meilleur_compromis: null, raison_compromis: null };
  const cheapest = ok[0]; // already sorted by total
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
