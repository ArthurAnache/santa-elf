import { afterEach, describe, expect, it } from "vitest";
import { demoAdapter } from "./adapters/demo";
import {
  DEMO_FEED_SHIPPING_EUR,
  DEMO_FEED_SOURCE_NOM,
  demoFeedAdapter,
  parseShippingInformation,
  setDemoFeedForTests,
} from "./adapters/demoFeed";
import { DEMO_SOURCE_NOM } from "./adapters/demo";
import { searchProducts } from "./prices";
import { equivalents, matchesAll, searchWords } from "./query";

describe("shippingInformation parser (business days, worst case)", () => {
  it.each([
    ["Ships overnight", 1],
    ["Ships in 1-2 business days", 2],
    ["Ships in 3-5 business days", 5],
    ["Ships in 1 week", 5],
    ["Ships in 2 weeks", 10],
    ["Ships in 1 month", 23],
    ["Ships in 4 days", 4],
  ])("%s -> %i", (raw, days) => {
    expect(parseShippingInformation(raw)).toBe(days);
  });
  it.each([[undefined], [""], ["Ships soon"], ["Ships in 0 days"]])("unreadable %s -> null", (raw) => {
    expect(parseShippingInformation(raw)).toBeNull();
  });
});

describe("bilingual match", () => {
  it("maps French and English gift words both ways, plurals included", () => {
    expect(equivalents("montres")).toEqual(expect.arrayContaining(["montre", "watch"]));
    expect(matchesAll("Rolex Submariner Watch", searchWords("montre"))).toBe(true);
    expect(matchesAll("Bougie parfumée à la cannelle", searchWords("candles"))).toBe(true);
    expect(matchesAll("Calvin Klein CK One fragrances", searchWords("parfum"))).toBe(true);
    expect(matchesAll("Black Sun Glasses sunglasses", searchWords("lunettes de soleil"))).toBe(false); // "soleil" is not mapped
    expect(matchesAll("Black Sun Glasses sunglasses", searchWords("lunettes"))).toBe(true);
  });
  it("keeps 'thé' (tea) and drops the English 'the'", () => {
    expect(matchesAll("Coffret de thés du monde", searchWords("tea"))).toBe(true);
    expect(matchesAll("The Great Gatsby", searchWords("thé"))).toBe(false);
  });
  it("does not map 'lunettes' to the material 'glass'", () => {
    expect(matchesAll("Glass Vase", searchWords("lunettes"))).toBe(false);
  });
  it("maps qualifiers too (gender, color, material)", () => {
    expect(matchesAll("Women's Wrist Watch womens-watches", searchWords("montre femme"))).toBe(true);
    expect(matchesAll("Watch Gold for Women", searchWords("montre dorée"))).toBe(true);
    expect(matchesAll("Portefeuille en cuir", searchWords("leather wallet"))).toBe(true);
  });
  it("still needs every word", () => {
    expect(matchesAll("Rolex Submariner Watch", searchWords("montre femme"))).toBe(false);
    expect(matchesAll("Rolex Submariner Watch", searchWords("montre dorée"))).toBe(false);
  });
});

describe("fixed demo source covers common gift words in both languages", () => {
  it.each(["bougie", "candle", "chocolat", "chocolate", "lego", "jouet", "toy", "livre", "book", "thé", "tea", "wallet"])(
    "%s finds something",
    async (q) => {
      expect((await demoAdapter.search(q)).length).toBeGreaterThan(0);
    },
  );
});

describe("DummyJSON demo feed source", () => {
  afterEach(() => setDemoFeedForTests(null));
  // Current time, so the injected feed is within the cache TTL and nothing is fetched.
  const fetchedAt = Date.now();
  const feed = [
    { id: 1, title: "Rolex Submariner Watch", category: "mens-watches", tags: ["watches"], brand: "Rolex", price: 120, shippingInformation: "Ships in 1 week" },
    { id: 2, title: "Brown Leather Belt Watch", category: "mens-watches", brand: "Fossil", price: 89.99, shippingInformation: "Ships in 3-5 business days" },
    { id: 3, title: "Mystery Watch", category: "mens-watches", price: 10, shippingInformation: "Ships whenever" },
  ];

  it("finds English products from a French query, within the budget", async () => {
    setDemoFeedForTests(feed, fetchedAt);
    const hits = await demoFeedAdapter.search("montre", 100);
    expect(hits.map((h) => h.produit_id)).toEqual(["demo-flux:2"]); // 1 over budget, 3 has no readable delay
    expect(hits[0].source_nom).toBe(DEMO_FEED_SOURCE_NOM);
  });

  it("labels every quote as fictional, with a published fee (not free) and the feed reading date", async () => {
    setDemoFeedForTests(feed, fetchedAt);
    const [q] = await demoFeedAdapter.quotes("demo-flux:2");
    expect(q.source_nom.startsWith(DEMO_SOURCE_NOM)).toBe(true);
    expect(q.vendeur).toContain("fictive");
    expect(q.prix_eur).toBe(89.99);
    expect(q.frais_livraison_eur).toBe(DEMO_FEED_SHIPPING_EUR);
    expect(q.frais_livraison_eur).toBeGreaterThan(0);
    expect(q.delai_jours).toBe(5);
    expect(q.date_releve_iso).toBe(new Date(fetchedAt).toISOString()); // feed download time
  });

  it("skips a product whose delay cannot be read, and ignores ids of other sources", async () => {
    setDemoFeedForTests(feed, fetchedAt);
    expect(await demoFeedAdapter.quotes("demo-flux:3")).toEqual([]);
    expect(await demoFeedAdapter.quotes("demo:2")).toEqual([]);
  });

  it("is hidden with CATALOG_DEMO=0, like the fixed demo source", () => {
    const prev = process.env.CATALOG_DEMO;
    process.env.CATALOG_DEMO = "0";
    try {
      expect(demoFeedAdapter.enabled()).toBe(false);
      expect(demoAdapter.enabled()).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.CATALOG_DEMO;
      else process.env.CATALOG_DEMO = prev;
    }
  });

  it("a French query reaches both demo sources", async () => {
    setDemoFeedForTests(
      [{ id: 9, title: "Leather Wallet", category: "mens-accessories", price: 30, shippingInformation: "Ships in 1 week" }],
      fetchedAt,
    );
    const r = await searchProducts("portefeuille", 50, [demoAdapter, demoFeedAdapter]);
    expect(r.produits.map((p) => p.produit_id).sort()).toEqual(["demo-flux:9", "demo:portefeuille"]);
  });
});
