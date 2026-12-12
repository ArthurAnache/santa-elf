// Mock price data for the demo telescope. Every quote carries the demo source name, so the
// screens show these as fictitious (CLAUDE.md rule 6). Offers mirror the demo adapter.

import type { PriceQuote } from "@/contracts";
import { DEMO_SOURCE_NOM } from "@/catalog/adapters/demo";
import { targetArrivalDate } from "@/catalog/delivery";
import { type PriceHistory, buildHistory } from "@/catalog/history";
import { type QuoteAnalysis, analyzeQuotes, choose } from "@/catalog/optimize";
import { MOCK_TODAY } from "./clock";
import { MOCK_RECIPIENT } from "./recipient";

export const MOCK_PRODUCT = { produit_id: "demo:telescope", titre: "Télescope d'initiation 70 mm" };

const quote = (vendeur: string, prix: number, port: number, delai: number, dateReleveIso: string): PriceQuote => ({
  produit_id: MOCK_PRODUCT.produit_id,
  vendeur,
  prix_eur: prix,
  frais_livraison_eur: port,
  delai_jours: delai,
  date_releve_iso: dateReleveIso,
  source: "flux_partenaire",
  source_nom: DEMO_SOURCE_NOM,
});

/** Today's quotes. */
export const MOCK_QUOTES: PriceQuote[] = [
  quote("Boutique Démo Étoile", 89.9, 4.99, 3, "2026-12-12T06:00:00.000Z"),
  quote("Boutique Démo Nord", 84.5, 9.9, 6, "2026-12-12T06:05:00.000Z"),
];

/** A few earlier readings. Fewer than 7 days, so buildHistory adds its labelled demo series. */
const EARLIER_READINGS: PriceQuote[] = [
  quote("Boutique Démo Étoile", 94.9, 4.99, 3, "2026-12-05T07:00:00.000Z"),
  quote("Boutique Démo Nord", 89.0, 9.9, 6, "2026-12-09T07:00:00.000Z"),
];

export const MOCK_TARGET_DATE = targetArrivalDate(MOCK_RECIPIENT.date_limite_livraison, MOCK_TODAY);

export const MOCK_OFFERS: QuoteAnalysis[] = analyzeQuotes(MOCK_QUOTES, MOCK_TARGET_DATE, MOCK_RECIPIENT.budget_max_eur, MOCK_TODAY);
export const MOCK_CHOICE = choose(MOCK_OFFERS);

export const MOCK_HISTORY: PriceHistory = buildHistory(MOCK_PRODUCT.produit_id, [...EARLIER_READINGS, ...MOCK_QUOTES], 30, MOCK_TODAY);
