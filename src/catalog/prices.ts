// Price service: asks every enabled source, stores the readings, and falls back to the
// last stored readings (with their original date) when a source is down.

import type { PriceQuote } from "@/contracts";
import { enabledAdapters } from "./adapters";
import type { ProductHit } from "./adapters/types";
import { priceStore } from "./store";

const SOURCE_TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}: timeout ${ms} ms`)), ms)),
  ]);
}

export type SourceStatus = { source: string; ok: boolean; erreur?: string; donnees_anciennes?: boolean };

export async function searchProducts(query: string, maxEur?: number) {
  const statuses: SourceStatus[] = [];
  const hits: ProductHit[] = [];
  await Promise.all(
    enabledAdapters().map(async (a) => {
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
  return { produits: unique, sources: statuses };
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
