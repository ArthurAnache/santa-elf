import { describe, expect, it } from "vitest";
import { artworkFor, photoFrom } from "./IdeaVisual";

const hit = { produit_id: "dummyjson:1", titre: "Brown Leather Belt Watch", source_nom: "Démonstration (données fictives) · flux DummyJSON", image_url: "https://cdn.dummyjson.com/w.webp" };
const AT = "2026-12-13T10:00:00.000Z";

describe("photoFrom", () => {
  it("keeps the source name and the reading time with the photo", () => {
    expect(photoFrom({ produits: [hit], requete_elargie: false }, AT)).toEqual({ url: hit.image_url, titre: hit.titre, source_nom: hit.source_nom, date_releve_iso: AT });
  });
  it("shows no photo when the search dropped words (another product)", () => {
    expect(photoFrom({ produits: [hit], requete_elargie: true }, AT)).toBeNull();
  });
  it("shows no photo for an over-budget fallback, a missing image or a non-https URL", () => {
    expect(photoFrom({ produits: [{ ...hit, hors_budget: true }] }, AT)).toBeNull();
    expect(photoFrom({ produits: [{ ...hit, image_url: undefined }] }, AT)).toBeNull();
    expect(photoFrom({ produits: [{ ...hit, image_url: "http://x.test/a.jpg" }] }, AT)).toBeNull();
    expect(photoFrom({ produits: [] }, AT)).toBeNull();
    expect(photoFrom(null, AT)).toBeNull();
  });
});

describe("artworkFor", () => {
  it("picks the artwork from the category or the gift name, with a default", () => {
    expect(artworkFor("astronomie", "x")).not.toBe(artworkFor("autre", "Gourde"));
    expect(artworkFor("loisirs", "Télescope 70 mm")).toBe(artworkFor("astronomie", "x"));
    expect(artworkFor("jeux", "x")).not.toBe(artworkFor("art", "x"));
  });
});
