// 30-day price history. Real points come from stored readings (cheapest total per day).
// When there are too few real days, we add a generated series, labelled
// "démonstration", so the chart never shows invented values as real ones.

import type { PriceQuote } from "@/contracts";
import { addDays, todayParis } from "@/lib/dates";
import { addEur, toCents, toEur } from "@/lib/money";

export type HistoryPoint = {
  date: string; // YYYY-MM-DD
  total_eur: number; // price + shipping, cheapest of the day
  vendeur: string;
  source_nom: string;
  date_releve_iso: string;
};

export type PriceHistory = {
  produit_id: string;
  jours: number;
  reel: HistoryPoint[];
  demonstration: HistoryPoint[] | null;
  libelle_demonstration: string | null;
};

const MIN_REAL_DAYS = 7;
export const DEMO_HISTORY_LABEL = "Historique de démonstration : généré, ce ne sont pas des relevés réels";

export function buildHistory(produitId: string, readings: PriceQuote[], jours = 30, today = todayParis()): PriceHistory {
  const from = addDays(today, -jours + 1);
  const byDay = new Map<string, HistoryPoint>();
  for (const q of readings) {
    const day = q.date_releve_iso.slice(0, 10);
    if (day < from || day > today) continue;
    const total = addEur(q.prix_eur, q.frais_livraison_eur);
    const prev = byDay.get(day);
    if (!prev || total < prev.total_eur) {
      byDay.set(day, { date: day, total_eur: total, vendeur: q.vendeur, source_nom: q.source_nom, date_releve_iso: q.date_releve_iso });
    }
  }
  const reel = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (reel.length >= MIN_REAL_DAYS) {
    return { produit_id: produitId, jours, reel, demonstration: null, libelle_demonstration: null };
  }
  const anchor = reel.at(-1)?.total_eur ?? null;
  return {
    produit_id: produitId,
    jours,
    reel,
    demonstration: anchor === null ? null : demoSeries(produitId, anchor, jours, today),
    libelle_demonstration: anchor === null ? null : DEMO_HISTORY_LABEL,
  };
}

/** Deterministic series (same product -> same curve) that ends at today's real price. */
function demoSeries(produitId: string, endEur: number, jours: number, today: string): HistoryPoint[] {
  let seed = [...produitId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const endCents = toCents(endEur);
  const points: HistoryPoint[] = [];
  for (let i = jours - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    // Slightly higher prices a month ago, small noise, a promo dip around day 10.
    const trend = 1 + 0.08 * (i / jours);
    const promo = i >= 8 && i <= 11 ? 0.9 : 1;
    const noise = 1 + (rand() - 0.5) * 0.04;
    const cents = i === 0 ? endCents : Math.round(endCents * trend * promo * noise);
    points.push({ date, total_eur: toEur(cents), vendeur: "—", source_nom: "Démonstration", date_releve_iso: `${date}T12:00:00.000Z` });
  }
  return points;
}
