import { describe, expect, it } from "vitest";
import type { PriceQuote } from "@/contracts";
import { demoAdapter } from "./adapters/demo";
import type { ProductHit, SourceAdapter } from "./adapters/types";
import { analyzeQuotes, overBudgetFallback } from "./optimize";
import { searchProducts } from "./prices";
import { matchesAll, relaxedQueries, searchWords } from "./query";

const hit = (id: string, prix?: number): ProductHit => ({
  produit_id: `fake:${id}`,
  titre: id,
  prix_indicatif_eur: prix,
  source_nom: "Fake",
});

/** A source that knows a few titles and records the queries it receives. */
function fakeSource(products: { titre: string; prix: number }[], calls: string[] = []): SourceAdapter {
  return {
    id: "fake",
    nom: "Fake",
    source: "flux_partenaire",
    enabled: () => true,
    async search(query, maxEur) {
      calls.push(`${query}|${maxEur ?? ""}`);
      const words = searchWords(query);
      return products
        .filter((p) => matchesAll(p.titre, words))
        .filter((p) => maxEur === undefined || p.prix <= maxEur)
        .map((p) => hit(p.titre, p.prix));
    },
    async quotes() {
      return [];
    },
  };
}

describe("search words", () => {
  it("drops stop words, keeps 'thé' (tea) apart from the English 'the'", () => {
    expect(searchWords("Coffret de thé pour the family")).toEqual(["coffret", "the", "family"]);
    expect(searchWords("Plaid en laine tricotée")).toEqual(["plaid", "laine", "tricotee"]);
  });
  it("needs every word, plural-insensitive", () => {
    expect(matchesAll("Jeu de société coopératif", searchWords("jeux societe"))).toBe(true);
    expect(matchesAll("Red Onions", searchWords("red wooden chess"))).toBe(false);
    expect(matchesAll("anything", [])).toBe(false);
  });
});

describe("fewer-words retry", () => {
  it("drops modifiers first and keeps a likely noun", () => {
    expect(relaxedQueries("petit plaid en laine rouge")).toEqual([
      "petit plaid laine rouge",
      "petit plaid laine",
      "plaid laine",
      "plaid",
    ]);
  });
  it("never ends on a modifier alone", () => {
    expect(relaxedQueries("red wooden chess").at(-1)).toBe("chess");
  });
  it("caps the number of queries", () => {
    expect(relaxedQueries("one two three four five six seven", 4)).toHaveLength(4);
  });
  it("retries with fewer words when nothing matches, and says which words worked", async () => {
    const calls: string[] = [];
    const src = fakeSource([{ titre: "Plaid en laine", prix: 45 }], calls);
    const r = await searchProducts("plaid en laine tricotée bleu", 60, [src]);
    expect(r.produits.map((p) => p.titre)).toEqual(["Plaid en laine"]);
    expect(r.requete_utilisee).toBe("plaid laine");
    expect(calls.length).toBeLessThanOrEqual(4);
  });
  it("reports nothing found as null, not as an empty query", async () => {
    const r = await searchProducts("licorne", undefined, [fakeSource([])]);
    expect(r.produits).toEqual([]);
    expect(r.requete_utilisee).toBeNull();
  });
});

describe("budget-first search", () => {
  const src = () =>
    fakeSource([
      { titre: "Montre cuir", prix: 89.99 },
      { titre: "Montre or", prix: 799.99 },
      { titre: "Montre sport", prix: 129.99 },
      { titre: "Montre luxe", prix: 1499.99 },
    ]);
  it("returns only in-budget products when some fit", async () => {
    const r = await searchProducts("montre", 100, [src()]);
    expect(r.produits.map((p) => p.titre)).toEqual(["Montre cuir"]);
    expect(r.produits[0].hors_budget).toBeUndefined();
  });
  it("budget equal to the price fits", async () => {
    const r = await searchProducts("montre", 89.99, [src()]);
    expect(r.produits.map((p) => p.titre)).toEqual(["Montre cuir"]);
  });
  it("when nothing fits, returns the cheapest ones marked hors_budget", async () => {
    const r = await searchProducts("montre", 60, [src()]);
    expect(r.produits.map((p) => [p.titre, p.hors_budget])).toEqual([
      ["Montre cuir", true],
      ["Montre sport", true],
      ["Montre or", true],
    ]);
  });
  it("puts a product with no indicative price last: unknown is not cheap", () => {
    expect(overBudgetFallback([hit("a"), hit("b", 70)]).map((h) => h.titre)).toEqual(["b", "a"]);
  });
  it("reports a failing source and still answers with the others", async () => {
    const broken: SourceAdapter = { ...fakeSource([]), nom: "Broken", search: () => Promise.reject(new Error("HTTP 500")) };
    const r = await searchProducts("montre", 100, [broken, src()]);
    expect(r.produits).toHaveLength(1);
    expect(r.sources.find((s) => s.source === "Broken")?.ok).toBe(false);
  });
});

describe("offer ranking", () => {
  const q = (vendeur: string, prix: number, delai: number): PriceQuote => ({
    produit_id: "demo:x",
    vendeur,
    prix_eur: prix,
    frais_livraison_eur: 0,
    delai_jours: delai,
    date_releve_iso: "2026-12-12T10:00:00.000Z",
    source: "flux_partenaire",
    source_nom: "test",
  });
  it("puts in-budget first, then in time, then cheapest", () => {
    const ranked = analyzeQuotes(
      [q("Cher", 120, 2), q("TardPasCher", 40, 15), q("ATemps", 60, 3), q("ATempsMoinsCher", 55, 4)],
      "2026-12-24",
      100,
      "2026-12-12",
    );
    expect(ranked.map((r) => r.vendeur)).toEqual(["ATempsMoinsCher", "ATemps", "TardPasCher", "Cher"]);
  });
});

describe("demo source search quality", () => {
  it("needs every word (no match on one shared word)", async () => {
    expect(await demoAdapter.search("casque de vélo")).toEqual([]);
    expect((await demoAdapter.search("casque audio")).map((h) => h.produit_id)).toEqual(["demo:casque-audio"]);
  });
  it("finds a product through the retry", async () => {
    const r = await searchProducts("grand plaid en laine rouge", undefined, [demoAdapter]);
    expect(r.produits.map((h) => h.produit_id)).toEqual(["demo:plaid"]);
  });
});
