import { describe, expect, it } from "vitest";
import { addEur } from "@/lib/money";
import { demoAdapter } from "./adapters/demo";
import { DEMO_IDEA_SOURCE_NOM, demoIdeaAdapter, standInPriceCents } from "./adapters/demoIdea";
import type { ProductHit, SourceAdapter } from "./adapters/types";
import { searchProducts } from "./prices";

const realSource = (hits: (q: string) => ProductHit[]): SourceAdapter => ({
  id: "vrai",
  nom: "Source réelle",
  source: "api_officielle",
  enabled: () => true,
  search: async (q) => hits(q),
  quotes: async () => [],
});

describe("demo stand-in for an idea no source has", () => {
  it("is fictional, says so, and has no merchant link", async () => {
    const hit = demoIdeaAdapter.standIn!("Gants chauds pour le patinage", 37)!;
    expect(hit).toMatchObject({ titre: "Gants chauds pour le patinage", illustration: "🎁", source_nom: DEMO_IDEA_SOURCE_NOM });
    expect(DEMO_IDEA_SOURCE_NOM).toMatch(/^Démonstration \(données fictives\)/);
    const quotes = await demoIdeaAdapter.quotes(hit.produit_id);
    expect(quotes).toHaveLength(2);
    for (const q of quotes) {
      expect(q.source_nom).toBe(DEMO_IDEA_SOURCE_NOM);
      expect(q.url_offre).toBeUndefined();
      expect(q.frais_livraison_eur).toBeGreaterThan(0); // never shown as free
    }
    expect(quotes[0].prix_eur).toBe(hit.prix_indicatif_eur);
    expect(quotes[1].prix_eur).toBeLessThan(quotes[0].prix_eur); // cheaper...
    expect(quotes[1].delai_jours).toBeGreaterThan(quotes[0].delai_jours); // ...and slower
  });

  it("fits the budget, shipping included, down to a small one", async () => {
    for (const budget of [8, 20, 37, 120, 500]) {
      for (const titre of ["Bougie", "Lampe frontale rechargeable", "Carte du ciel tournante"]) {
        const [fast] = await demoIdeaAdapter.quotes(demoIdeaAdapter.standIn!(titre, budget)!.produit_id);
        expect(addEur(fast.prix_eur, fast.frais_livraison_eur)).toBeLessThanOrEqual(budget);
        expect(fast.prix_eur).toBeGreaterThan(0);
      }
    }
  });

  it("gives the same idea the same price, and a price without a budget", () => {
    expect(standInPriceCents("Bougie", 40)).toBe(standInPriceCents("bougie", 40));
    const free = standInPriceCents("Bougie");
    expect(free).toBeGreaterThanOrEqual(1800);
    expect(free).toBeLessThanOrEqual(5600);
  });

  it("stays close to the elf's estimate, unless that does not fit the budget", () => {
    for (const titre of ["Red-light headlamp", "Bougie", "Carte du ciel tournante"]) {
      const cents = standInPriceCents(titre, 120, 35);
      expect(cents).toBeGreaterThanOrEqual(3190);
      expect(cents).toBeLessThanOrEqual(3890);
      expect(cents % 100).toBe(90);
      // An estimate above the budget: the budget rule applies, and the offer fits.
      expect(standInPriceCents(titre, 30, 80) + 490).toBeLessThanOrEqual(3000);
    }
  });

  it("never answers a search, and ignores ids it did not make", async () => {
    expect(await demoIdeaAdapter.search("bougie")).toEqual([]);
    expect(await demoIdeaAdapter.quotes("demo-idee:not-json")).toEqual([]);
    expect(await demoIdeaAdapter.quotes("demo:telescope")).toEqual([]);
    expect(demoIdeaAdapter.standIn!(" ")).toBeNull();
  });
});

describe("searchProducts with the stand-in", () => {
  it("only demonstration sources: the idea itself, before a search with fewer words", async () => {
    // Without the stand-in, "grand plaid en laine rouge" is broadened to the demo plaid.
    const r = await searchProducts("grand plaid en laine rouge", undefined, [demoAdapter, demoIdeaAdapter]);
    expect(r.produits.map((p) => p.titre)).toEqual(["grand plaid en laine rouge"]);
    expect([r.requete_elargie, r.mots_retires]).toEqual([false, []]);
  });

  it("a listed item still comes first", async () => {
    const r = await searchProducts("plaid en laine", undefined, [demoAdapter, demoIdeaAdapter]);
    expect(r.produits[0].produit_id).toBe("demo:plaid");
  });

  it("a real source keeps its broadened search; the stand-in comes only when it finds nothing", async () => {
    const real = realSource((q) => (q === "lampe" ? [{ produit_id: "vrai:1", titre: "Lampe de bureau", source_nom: "Source réelle" }] : []));
    const broadened = await searchProducts("lampe frontale rechargeable", undefined, [real, demoIdeaAdapter]);
    expect(broadened.produits[0].produit_id).toBe("vrai:1");
    expect(broadened.requete_elargie).toBe(true);
    const nothing = await searchProducts("licorne volante", 30, [realSource(() => []), demoIdeaAdapter]);
    expect(nothing.produits[0]).toMatchObject({ titre: "licorne volante", source_nom: DEMO_IDEA_SOURCE_NOM });
  });

  it("without the stand-in, nothing found stays nothing found", async () => {
    const r = await searchProducts("licorne volante", undefined, [realSource(() => [])]);
    expect([r.produits, r.requete_utilisee]).toEqual([[], null]);
  });
});
