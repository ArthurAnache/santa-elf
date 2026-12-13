// Price service: asks every enabled source, stores the readings, and falls back to the
// last stored readings (with their original date) when a source is down.

import { enabledAdapters } from "./adapters";
import type { ProductHit, SourceAdapter, SourcedQuote } from "./adapters/types";
import { overBudgetFallback } from "./optimize";
import { relaxedQueries, searchWords } from "./query";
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
 * 4. Still nothing: the demonstration's stand-in, a fictional item named after the request
 *    (adapters/demoIdea.ts). When every enabled source is fictional it comes right after step 1:
 *    a fictional item with the asked name is closer to the request than a fictional item found
 *    with fewer words. A real source always goes through steps 2 and 3 first.
 * `estimeEur` (the elf's estimated price for the idea) only guides the stand-in's invented price.
 * `requete_utilisee` says which words found the products (null when nothing was found);
 * `mots_retires` lists the words the retry dropped, `requete_elargie` is true when it dropped any.
 */
export async function searchProducts(query: string, maxEur?: number, adapters = enabledAdapters(), estimeEur?: number) {
  const found = await searchWithRetry(query, maxEur, adapters, estimeEur);
  // Not in contracts.ts yet: tells the voice that the search was broadened.
  const used = new Set(found.requete_utilisee?.split(" ") ?? []);
  const mots_retires = found.requete_utilisee === null ? [] : searchWords(query).filter((w) => !used.has(w));
  return { ...found, requete_originale: query.trim(), mots_retires, requete_elargie: mots_retires.length > 0 };
}

function standInFor(query: string, maxEur: number | undefined, adapters: SourceAdapter[], estimeEur?: number): ProductHit | null {
  for (const a of adapters) {
    const hit = a.standIn?.(query, maxEur, estimeEur);
    if (hit) return hit;
  }
  return null;
}

async function searchWithRetry(query: string, maxEur: number | undefined, adapters: SourceAdapter[], estimeEur?: number) {
  const queries = relaxedQueries(query, MAX_QUERIES);
  if (queries.length === 0) queries.push(query.trim());
  const onlyFictional = adapters.length > 0 && adapters.every((a) => a.fictional);
  // The stand-in has the asked name, so no word was dropped: it reports the full query.
  const standIn = (sources: SourceStatus[]) => {
    const hit = standInFor(query, maxEur, adapters, estimeEur);
    return hit ? { produits: [hit], sources, requete_utilisee: queries[0] as string | null } : null;
  };
  let sources: SourceStatus[] | null = null;
  for (const [i, q] of queries.entries()) {
    const { hits, statuses } = await searchOnce(adapters, q, maxEur);
    sources ??= statuses; // a source that fails fails every attempt: report the first one
    if (hits.length > 0) return { produits: hits, sources, requete_utilisee: q as string | null };
    if (i === 0 && onlyFictional) {
      const made = standIn(sources);
      if (made) return made;
    }
  }
  if (maxEur !== undefined) {
    for (const q of queries) {
      const { hits } = await searchOnce(adapters, q);
      if (hits.length > 0) return { produits: overBudgetFallback(hits), sources: sources ?? [], requete_utilisee: q as string | null };
    }
  }
  return standIn(sources ?? []) ?? { produits: [] as ProductHit[], sources: sources ?? [], requete_utilisee: null as string | null };
}

export async function fetchQuotes(produitId: string) {
  const store = priceStore();
  const statuses: SourceStatus[] = [];
  const quotes: SourcedQuote[] = [];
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
