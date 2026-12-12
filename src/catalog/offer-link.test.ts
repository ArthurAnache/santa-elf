// The link to the offer on the merchant's site: given by the source, never invented.
import { afterEach, describe, expect, it, vi } from "vitest";
import { type OffreRetenue, type PricesResponse, type ProductsResponse, priceBriefForModel } from "@/voice/priceBrief";
import { awinAdapter } from "./adapters/awin";
import { demoAdapter } from "./adapters/demo";
import { type SourcedQuote, offerUrl } from "./adapters/types";
import { analyzeQuotes } from "./optimize";

const FEED = [
  "aw_product_id,aw_deep_link,product_name,merchant_name,search_price,delivery_cost,delivery_time,ean,currency,in_stock",
  '1,https://www.awin1.com/pclick.php?p=1&a=2&m=3,Télescope 70 mm,Boutique Test,89.90,4.99,2-3 jours,,EUR,1',
  "2,javascript:alert(1),Télescope 90 mm,Boutique Test,99.90,4.99,2 jours,,EUR,1",
  "3,,Télescope 60 mm,Boutique Test,59.90,4.99,2 jours,,EUR,1",
].join("\n");

afterEach(() => vi.unstubAllGlobals());

describe("offerUrl", () => {
  it("keeps http(s) links only", () => {
    expect(offerUrl("https://www.ebay.fr/itm/123")).toBe("https://www.ebay.fr/itm/123");
    expect(offerUrl("javascript:alert(1)")).toBeUndefined();
    expect(offerUrl("data:text/html,x")).toBeUndefined();
    expect(offerUrl("not a url")).toBeUndefined();
    expect(offerUrl("")).toBeUndefined();
    expect(offerUrl(undefined)).toBeUndefined();
  });
});

describe("offer link from the sources", () => {
  it("Awin: uses aw_deep_link, drops unsafe or missing links, keeps the offer", async () => {
    process.env.AWIN_FEED_URL = "https://feed.test/awin.csv";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(FEED)));
    const [ok] = await awinAdapter.quotes("awin:1");
    expect(ok.url_offre).toBe("https://www.awin1.com/pclick.php?p=1&a=2&m=3");
    const [unsafe] = await awinAdapter.quotes("awin:2");
    expect(unsafe.prix_eur).toBe(99.9);
    expect(unsafe.url_offre).toBeUndefined();
    const [missing] = await awinAdapter.quotes("awin:3");
    expect(missing.url_offre).toBeUndefined();
  });

  it("demonstration offers have no link", async () => {
    const quotes: SourcedQuote[] = await demoAdapter.quotes("demo:telescope");
    expect(quotes.length).toBeGreaterThan(0);
    expect(quotes.every((q) => q.url_offre === undefined)).toBe(true);
  });

  it("the link survives the price analysis", () => {
    const q: SourcedQuote = {
      produit_id: "awin:1", vendeur: "Boutique Test", prix_eur: 10, frais_livraison_eur: 1, delai_jours: 2,
      date_releve_iso: "2026-12-12T10:00:00.000Z", source: "flux_partenaire", source_nom: "Awin – Boutique Test",
      url_offre: "https://example.com/p/1",
    };
    expect(analyzeQuotes([q], "2026-12-24", 50, "2026-12-12")[0].url_offre).toBe("https://example.com/p/1");
  });
});

describe("what the elf is told", () => {
  const offre = (url?: string): OffreRetenue => ({
    produit_id: "awin:1", vendeur: "Boutique Test", total_eur: 11, source_nom: "Awin – Boutique Test",
    date_releve_iso: "2026-12-12T10:00:00.000Z", date_arrivee_estimee: "2026-12-15", date_limite_commande: "2026-12-21",
    jours_de_marge: 5, dans_budget: true, a_temps: true, hors_budget: false, trop_tard: false, url_offre: url,
  });
  const products: ProductsResponse = { produits: [{ produit_id: "awin:1", titre: "Télescope", source_nom: "Awin" }], requete_utilisee: "telescope" };
  const brief = (url?: string) => {
    const o = offre(url);
    const prix: PricesResponse = { offres: [o], choix: { meilleur_compromis: o }, offre_retenue: o };
    const out = priceBriefForModel("telescope", products, [{ produit: products.produits[0], prix, offre: o }]);
    if (!("offre" in out)) throw new Error("expected an offer");
    return out;
  };

  it("says whether the link is on screen, and never passes the URL to the model", () => {
    const withLink = brief("https://example.com/p/1");
    expect(withLink.offre.lien_marchand_a_l_ecran).toBe(true);
    expect(JSON.stringify(withLink)).not.toContain("example.com");
    expect(brief().offre.lien_marchand_a_l_ecran).toBe(false);
  });
});
