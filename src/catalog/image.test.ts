import { afterEach, describe, expect, it, vi } from "vitest";
import { demoAdapter } from "./adapters/demo";
import { demoFeedAdapter, setDemoFeedForTests } from "./adapters/demoFeed";
import { httpsImageUrl } from "./image";

describe("image rule", () => {
  it("keeps https URLs only", () => {
    expect(httpsImageUrl("https://cdn.example.com/a.webp")).toBe("https://cdn.example.com/a.webp");
    expect(httpsImageUrl("http://cdn.example.com/a.jpg")).toBeUndefined();
    expect(httpsImageUrl("/images/a.jpg")).toBeUndefined();
    expect(httpsImageUrl("data:image/png;base64,AAAA")).toBeUndefined();
    expect(httpsImageUrl("")).toBeUndefined();
    expect(httpsImageUrl(undefined)).toBeUndefined();
  });
});

describe("demo items: an illustration, never a photo", () => {
  it.each(["telescope", "bougie", "chocolat", "lego", "plaid", "portefeuille"])("%s", async (q) => {
    const hits = await demoAdapter.search(q);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      expect(h.illustration).toMatch(/\p{Extended_Pictographic}/u);
      expect(h.image_url).toBeUndefined();
    }
  });
});

describe("DummyJSON feed items carry an https image", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setDemoFeedForTests(null);
  });

  it("live path: https kept, http dropped", async () => {
    setDemoFeedForTests([
      { id: 1, title: "Watch A", price: 50, shippingInformation: "Ships in 1 week", thumbnail: "https://cdn.dummyjson.com/a.webp" },
      { id: 2, title: "Watch B", price: 50, shippingInformation: "Ships in 1 week", thumbnail: "http://cdn.dummyjson.com/b.webp" },
    ]);
    const hits = await demoFeedAdapter.search("watch");
    expect(hits.find((h) => h.produit_id === "demo-flux:1")?.image_url).toBe("https://cdn.dummyjson.com/a.webp");
    expect(hits.find((h) => h.produit_id === "demo-flux:2")?.image_url).toBeUndefined();
    for (const h of hits) expect(h.illustration).toBeUndefined();
  });

  it("snapshot path (live feed down): images come from the offline copy", async () => {
    setDemoFeedForTests(null);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const hits = await demoFeedAdapter.search("watch");
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h.image_url).toMatch(/^https:\/\//);
  });
});
