import { describe, expect, it } from "vitest";
import { demoAdapter } from "./adapters/demo";
import { demoFeedAdapter, setDemoFeedForTests } from "./adapters/demoFeed";
import { type Item, itemToQuoteData, lieuFromItemLocation, locateSeller } from "./adapters/ebay";
import { analyzeQuotes, choose, retainedOffer } from "./optimize";
import { createGeocoder } from "@/geo/geocode";

// Trimmed getItem response (Browse API), only the fields the adapter reads.
const ITEM: Item = {
  itemId: "v1|1234567890|0",
  title: "Plaid en laine",
  price: { value: "39.90", currency: "EUR" },
  seller: { username: "laine_et_co" },
  shippingOptions: [{ shippingCost: { value: "4.90", currency: "EUR" }, maxEstimatedDeliveryDate: "2026-12-18T10:00:00.000Z" }],
  itemLocation: { city: "Lyon", postalCode: "690**", country: "FR" },
};
const NOW = new Date("2026-12-12T10:00:00.000Z");

const geocoderAnswering = (body: unknown, status = 200) =>
  createGeocoder({
    baseUrl: "https://geo.test",
    now: () => 0,
    sleep: async () => undefined,
    fetch: (async () => (status === 200 ? Response.json(body) : new Response("", { status }))) as unknown as typeof fetch,
  });

describe("eBay seller place", () => {
  it("maps itemLocation to a LieuVendeur exactly as published", () => {
    const q = itemToQuoteData(ITEM, "ebay:v1|1234567890|0", NOW)!;
    expect(q.lieu_vendeur).toEqual({
      libelle: "690**, Lyon, FR",
      pays: "FR",
      ville: "Lyon",
      code_postal: "690**",
      precision: "ville",
      source_nom: "eBay (API Browse)",
      date_releve_iso: NOW.toISOString(),
    });
    expect(q.lieu_vendeur!.point).toBeUndefined(); // located later, never guessed
    expect(q.delai_jours).toBe(5); // Mon 14 to Fri 18 Dec: from eBay's published date, not from any distance
  });

  it("no country published -> no lieu_vendeur at all", () => {
    const q = itemToQuoteData({ ...ITEM, itemLocation: { city: "Lyon" } }, "ebay:x", NOW)!;
    expect("lieu_vendeur" in q).toBe(false);
    expect(lieuFromItemLocation(undefined, NOW.toISOString())).toBeNull();
  });

  it("partial postal code only -> country precision", () => {
    expect(lieuFromItemLocation({ postalCode: "941**", country: "us" }, NOW.toISOString())?.precision).toBe("pays");
  });

  it("locateSeller adds the centre of the published city", async () => {
    const lieu = lieuFromItemLocation(ITEM.itemLocation, NOW.toISOString())!;
    const g = geocoderAnswering([{ lat: "45.7578", lon: "4.8320", name: "Lyon", addresstype: "city", address: { city: "Lyon", country_code: "fr" } }]);
    expect((await locateSeller(lieu, g)).point).toEqual({ lat: 45.758, lon: 4.832 });
  });

  it("locateSeller on failure keeps the place without a point (never a guess)", async () => {
    const lieu = lieuFromItemLocation(ITEM.itemLocation, NOW.toISOString())!;
    expect((await locateSeller(lieu, geocoderAnswering(null, 503))).point).toBeUndefined();
    expect((await locateSeller(lieu, geocoderAnswering([]))).point).toBeUndefined();
  });

  it("lieu_vendeur flows to offres, choix and offre_retenue", () => {
    const q = itemToQuoteData(ITEM, "ebay:x", NOW)!;
    const offres = analyzeQuotes([q], "2026-12-24", 100, "2026-12-12");
    expect(offres[0].lieu_vendeur?.ville).toBe("Lyon");
    expect(choose(offres).meilleur_compromis?.lieu_vendeur?.ville).toBe("Lyon");
    expect(retainedOffer(offres)?.lieu_vendeur?.ville).toBe("Lyon");
  });
});

describe("demo sources publish no seller place", () => {
  it("fixed demo offers carry NO lieu_vendeur", async () => {
    const quotes = await demoAdapter.quotes("demo:plaid");
    expect(quotes.length).toBeGreaterThan(0);
    for (const q of quotes) expect("lieu_vendeur" in q).toBe(false);
  });

  it("DummyJSON demo offers carry NO lieu_vendeur", async () => {
    setDemoFeedForTests([{ id: 1, title: "Watch", price: 50, shippingInformation: "Ships in 1 week" }]);
    try {
      const quotes = await demoFeedAdapter.quotes("demo-flux:1");
      expect(quotes).toHaveLength(1);
      expect("lieu_vendeur" in quotes[0]).toBe(false);
    } finally {
      setDemoFeedForTests(null);
    }
  });

  it("nor after analysis in /api/prices data", async () => {
    const quotes = await demoAdapter.quotes("demo:plaid"); // not fetchQuotes: it writes the price store
    const offres = analyzeQuotes(quotes, "2026-12-24", 100, "2026-12-12");
    for (const o of offres) expect("lieu_vendeur" in o).toBe(false);
  });
});
