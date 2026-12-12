// Price service: asks every enabled source, stores the readings, and falls back to the
// last stored readings (with their original date) when a source is down.

import type { PriceQuote } from "@/contracts";
import { enabledAdapters } from "./adapters";
import type { ProductHit, SourceAdapter } from "./adapters/types";
import { overBudgetFallback } from "./optimize";
import { relaxedQueries } from "./query";
import { priceStore } from "./store";

const SOURCE_TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}: timeout ${ms} ms`)), ms)),
  ]);
}

export type SourceStatus = { source: string; ok: boolean; erreur?: string; donnees_anciennes?: boolean };

async function searchOnce(adapters: SourceAdapter[], query: string, maxEur?: number) {
  const statuses: SourceStatus[] = [];
  const hits: ProductHit[] = [];
  await Promise.all(
    adapters.map(async (a) => {
      try {
        hits.push(...(await withTimeout(a.search(query, maxEur), SOURCE_TIMEOUT_MS, a.nom)));
        statuses.push({ source: a.nom, ok: true });
      } catch (e) {
        statuses.push({ source: a.nom, ok: false, erreur: String((e as Error).message) });
      }
    }),
  );
  // Same product in several sources (same EAN): keep one hit.
  const unique = [...new Map(hits.map((h) => [h.produit_id, h])).values()];
  return { hits: unique, statuses };
}

// Each retry costs one call per source (eBay quota): original query + at most 3 shorter ones.
const MAX_QUERIES = 4;

/**
 * Products for a gift idea, from every enabled source.
 * 1. The full query, within the budget.
 * 2. Nothing found: the same query with one word fewer at a time (see relaxedQueries).
 * 3. Still nothing within the budget: the cheapest hits of the full query, marked hors_budget.
 * `requete_utilisee` says which words found the products (null when nothing was found).
 */
export async function searchProducts(query: string, maxEur?: number, adapters = enabledAdapters()) {
  const queries = relaxedQueries(query, MAX_QUERIES);
  if (queries.length === 0) queries.push(query.trim());
  let sources: SourceStatus[] | null = null;
  for (const q of queries) {
    const { hits, statuses } = await searchOnce(adapters, q, maxEur);
    sources ??= statuses; // a source that fails fails every attempt: report the first one
    if (hits.length > 0) return { produits: hits, sources, requete_utilisee: q };
  }
  if (maxEur !== undefined) {
    for (const q of queries) {
      const { hits } = await searchOnce(adapters, q);
      if (hits.length > 0) return { produits: overBudgetFallback(hits), sources: sources ?? [], requete_utilisee: q };
    }
  }
  return { produits: [] as ProductHit[], sources: sources ?? [], requete_utilisee: null };
}

export async function fetchQuotes(produitId: string) {
  const store = priceStore();
  const statuses: SourceStatus[] = [];
  const quotes: PriceQuote[] = [];
  await Promise.all(
    enabledAdapters().map(async (a) => {
      try {
        const fresh = await withTimeout(a.quotes(produitId), SOURCE_TIMEOUT_MS, a.nom);
        store.record(fresh);
        quotes.push(...fresh);
        statuses.push({ source: a.nom, ok: true });
      } catch (e) {
        // Source down: show the last known data, with its own reading date.
        const prefix = a.id === "awin" ? "Awin" : a.nom;
        const old = store.latest(produitId, prefix);
        quotes.push(...old);
        statuses.push({ source: a.nom, ok: false, erreur: String((e as Error).message), donnees_anciennes: old.length > 0 });
      }
    }),
  );
  return { quotes, sources: statuses };
}
