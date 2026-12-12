// Price readings, each one with its date and source. Appended, never edited:
// the price history is built from these successive readings.
// Storage: one JSON file in data/ (enough for a hackathon, not for production).

import fs from "node:fs";
import path from "node:path";
import type { SourcedQuote } from "./adapters/types";
import { singleton } from "@/lib/singleton";

const FILE = process.env.PRICE_STORE_FILE ?? path.join(process.cwd(), "data", "price-readings.json");

class PriceStore {
  private readings: SourcedQuote[] = [];

  constructor() {
    try {
      this.readings = JSON.parse(fs.readFileSync(FILE, "utf8")) as SourcedQuote[];
    } catch {
      this.readings = [];
    }
  }

  record(quotes: SourcedQuote[]) {
    if (quotes.length === 0) return;
    this.readings.push(...quotes);
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(this.readings));
    } catch (e) {
      console.warn("[prices] could not persist readings:", e);
    }
  }

  all(produitId: string): SourcedQuote[] {
    return this.readings.filter((q) => q.produit_id === produitId);
  }

  /** Most recent reading for each (source_nom, vendeur) of a product. */
  latest(produitId: string, sourceNomPrefix?: string): SourcedQuote[] {
    const byKey = new Map<string, SourcedQuote>();
    for (const q of this.all(produitId)) {
      if (sourceNomPrefix && !q.source_nom.startsWith(sourceNomPrefix)) continue;
      const key = `${q.source_nom}|${q.vendeur}`;
      const prev = byKey.get(key);
      if (!prev || prev.date_releve_iso < q.date_releve_iso) byKey.set(key, q);
    }
    return [...byKey.values()];
  }
}

export const priceStore = () => singleton("priceStore", () => new PriceStore());
