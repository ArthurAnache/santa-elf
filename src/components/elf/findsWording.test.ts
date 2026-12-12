import { describe, expect, it } from "vitest";
import { findsNote, isShowableLink, priceReadLabel } from "./findsWording";

describe("where to find: wording", () => {
  it("shows a read price as read, not as verified", () => {
    expect(priceReadLabel({ prix_lu_eur: 22.5 })).toMatch(/^Prix lu : 22,50/);
  });
  it("never shows an unread price as zero", () => {
    expect(priceReadLabel({ prix_lu_eur: null })).toBe("Prix non lu sur la page");
    expect(priceReadLabel({ prix_lu_eur: 0 })).toBe("Prix non lu sur la page");
    expect(priceReadLabel({ prix_lu_eur: Number.NaN })).toBe("Prix non lu sur la page");
  });
  it("names the source, the reading date and the need to check", () => {
    const note = findsNote({ source_nom: "Recherche web Grok (xAI)", date_releve_iso: "2026-12-12T23:24:00.000Z" });
    expect(note).toContain("Recherche web Grok (xAI)");
    expect(note).toContain("lues le");
    expect(note).toContain("à vérifier sur la page du marchand");
  });
  it("shows only https links", () => {
    expect(isShowableLink("https://www.exemple.fr/p/1")).toBe(true);
    expect(isShowableLink("http://www.exemple.fr/p/1")).toBe(false);
    expect(isShowableLink("javascript:alert(1)")).toBe(false);
    expect(isShowableLink("pas une adresse")).toBe(false);
  });
});
