import { describe, expect, it } from "vitest";
import { productVisual } from "./productVisual";

const base = { produit_id: "x:1", titre: "Télescope", source_nom: "Source A" };

describe("productVisual", () => {
  it("shows the image the source publishes, and names the source", () => {
    expect(productVisual({ ...base, image_url: "https://img.example/t.webp" })).toEqual({
      type: "image", url: "https://img.example/t.webp", legende: "Image publiée par Source A",
    });
  });
  it("does not show an image that is not https", () => {
    expect(productVisual({ ...base, image_url: "http://img.example/t.webp" }).type).toBe("aucun");
    expect(productVisual({ ...base, image_url: "data:image/png;base64,AAAA" }).type).toBe("aucun");
  });
  it("labels a demo illustration as not a photo", () => {
    const v = productVisual({ ...base, illustration: "🔭" });
    expect(v).toEqual({ type: "illustration", emoji: "🔭", legende: "Illustration · produit fictif, pas une photo" });
  });
  it("prefers the source's image over an illustration", () => {
    expect(productVisual({ ...base, image_url: "https://img.example/t.webp", illustration: "🔭" }).type).toBe("image");
  });
  it("says so when the source publishes no image", () => {
    expect(productVisual(base)).toEqual({ type: "aucun", legende: "Pas d'image publiée par la source" });
  });
  it("uses a different caption when the image failed to load", () => {
    const v = productVisual({ ...base, image_url: "https://img.example/t.webp" }, true);
    expect(v).toEqual({ type: "aucun", legende: "Image indisponible pour l'instant" });
  });
  it("never falls back to an illustration for a failed image of a real source", () => {
    expect(productVisual({ ...base, image_url: "https://img.example/t.webp", illustration: "" }, true).type).toBe("aucun");
  });
  it("has a caption even when the source name is missing", () => {
    const v = productVisual({ produit_id: "x:2", titre: "T", image_url: "https://img.example/t.webp" });
    expect(v.legende).toBe("Image publiée par la source");
  });
});
