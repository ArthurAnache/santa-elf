import { afterEach, describe, expect, it, vi } from "vitest";
import type { PriceQuote } from "@/contracts";
import { DEMO_SOURCE_NOM, demoAdapter } from "./adapters/demo";
import {
  DEMO_FEED_OFFLINE_SOURCE_NOM,
  DEMO_FEED_SOURCE_NOM,
  demoFeedAdapter,
  offlineFeed,
  setDemoFeedForTests,
} from "./adapters/demoFeed";
import snapshot from "./adapters/demoFeed.snapshot.json";
import { latestOrderDate } from "./delivery";
import { analyzeQuotes, choose, retainedOffer } from "./optimize";
import { searchProducts } from "./prices";

describe("demo feed offline copy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    setDemoFeedForTests(null);
  });

  it("is small and holds only the fields we use", () => {
    const snap = snapshot as { date_releve_iso: string; products: Record<string, unknown>[] };
    expect(snap.products.length).toBeGreaterThan(100);
    expect(Number.isNaN(Date.parse(snap.date_releve_iso))).toBe(false);
    const allowed = ["id", "title", "category", "tags", "brand", "price", "thumbnail", "shippingInformation", "availabilityStatus"];
    for (const p of snap.products) expect(Object.keys(p).every((k) => allowed.includes(k))).toBe(true);
  });

  it("is used when the live fetch fails: offline label, snapshot reading date (not now)", async () => {
    setDemoFeedForTests(null);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("getaddrinfo ENOTFOUND dummyjson.com")));
    const hits = await demoFeedAdapter.search("montre", 150);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].source_nom).toBe(DEMO_FEED_OFFLINE_SOURCE_NOM);
    expect(hits[0].source_nom.startsWith(DEMO_SOURCE_NOM)).toBe(true); // still labelled fictional
    const [q] = await demoFeedAdapter.quotes(hits[0].produit_id);
    expect(q.source_nom).toBe(DEMO_FEED_OFFLINE_SOURCE_NOM);
    expect(q.date_releve_iso).toBe(new Date(offlineFeed().fetchedAt).toISOString());
    expect(q.date_releve_iso).toBe((snapshot as { date_releve_iso: string }).date_releve_iso);
  });

  it("is used when the live feed answers with an HTTP error", async () => {
    setDemoFeedForTests(null);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("down", { status: 503 })));
    const hits = await demoFeedAdapter.search("parfum");
    expect(hits[0]?.source_nom).toBe(DEMO_FEED_OFFLINE_SOURCE_NOM);
  });

  it("is used when the live feed is slower than the timeout", async () => {
    setDemoFeedForTests(null);
    // A fetch that never answers until aborted by its signal.
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
      ),
    );
    const started = Date.now();
    const hits = await demoFeedAdapter.search("watch");
    expect(Date.now() - started).toBeLessThan(5000);
    expect(hits[0]?.source_nom).toBe(DEMO_FEED_OFFLINE_SOURCE_NOM);
  }, 10_000);

  it("uses the live feed, with the live label, when it answers", async () => {
    setDemoFeedForTests(null);
    const products = [{ id: 7, title: "Live Watch", price: 50, shippingInformation: "Ships in 1 week" }];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ products })));
    const hits = await demoFeedAdapter.search("watch");
    expect(hits.map((h) => [h.produit_id, h.source_nom])).toEqual([["demo-flux:7", DEMO_FEED_SOURCE_NOM]]);
  });
});

describe("fields for the voice tool", () => {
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

  it("retained offer = best compromise, with the order deadline from delivery.ts", () => {
    const analyzed = analyzeQuotes([q("A", 40, 3), q("B", 30, 15)], "2026-12-24", 100, "2026-12-12");
    const o = retainedOffer(analyzed)!;
    expect(o.vendeur).toBe("A");
    expect(o.produit_id).toBe("demo:x");
    expect(o.date_limite_commande).toBe(latestOrderDate(3, "2026-12-24"));
    expect(o.date_limite_commande).toBe("2026-12-21");
    expect([o.hors_budget, o.trop_tard]).toEqual([false, false]);
    expect(o.jours_de_marge).toBeGreaterThan(0);
  });

  it("when nothing fits, still returns the top-ranked offer with its flags", () => {
    const late = analyzeQuotes([q("Lent", 40, 15)], "2026-12-24", 100, "2026-12-12");
    expect(choose(late).meilleur_compromis).toBeNull();
    expect(retainedOffer(late)).toMatchObject({ vendeur: "Lent", hors_budget: false, trop_tard: true });
    const dear = analyzeQuotes([q("Cher", 140, 2), q("CherLent", 120, 15)], "2026-12-24", 100, "2026-12-12");
    expect(retainedOffer(dear)).toMatchObject({ vendeur: "Cher", hors_budget: true, trop_tard: false });
  });

  it("budget equal to the total is not hors_budget", () => {
    expect(retainedOffer(analyzeQuotes([q("Pile", 100, 2)], "2026-12-24", 100, "2026-12-12"))?.hors_budget).toBe(false);
  });

  it("is null when there is no offer", () => {
    expect(retainedOffer([])).toBeNull();
  });

  it("products: says when the search dropped words", async () => {
    const r = await searchProducts("grand plaid en laine rouge", undefined, [demoAdapter]);
    expect(r.requete_originale).toBe("grand plaid en laine rouge");
    expect(r.requete_utilisee).toBe("plaid laine");
    expect(r.mots_retires).toEqual(["grand", "rouge"]);
    expect(r.requete_elargie).toBe(true);
  });

  it("products: not broadened when the full query matched, and nothing dropped when nothing was found", async () => {
    const full = await searchProducts("Plaid en laine", undefined, [demoAdapter]);
    expect([full.requete_elargie, full.mots_retires]).toEqual([false, []]);
    const none = await searchProducts("licorne volante", undefined, [demoAdapter]);
    expect([none.requete_utilisee, none.requete_elargie, none.mots_retires]).toEqual([null, false, []]);
  });
});
