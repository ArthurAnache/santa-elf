import { describe, expect, it } from "vitest";
import { DEMO_SOURCE_NOM } from "@/catalog/adapters/demo";
import { MOCK_CART_RECORD, MOCK_HISTORY, MOCK_OFFERS, MOCK_RECOMMENDATION, MOCK_ROUTE, MOCK_TURNS } from "./index";

describe("mocks", () => {
  it("has exactly three propositions", () => {
    expect(MOCK_RECOMMENDATION.propositions).toHaveLength(3);
  });

  it("labels every price as demo data", () => {
    for (const o of MOCK_OFFERS) expect(o.source_nom).toBe(DEMO_SOURCE_NOM);
    expect(MOCK_HISTORY.libelle_demonstration).not.toBeNull();
  });

  it("keeps one value for total and arrival across cart, offer and route", () => {
    expect(MOCK_CART_RECORD.cart.total_eur).toBe(MOCK_CART_RECORD.offre.total_eur);
    expect(MOCK_ROUTE.at(-1)?.date).toBe(MOCK_CART_RECORD.cart.date_arrivee_estimee);
    expect(MOCK_CART_RECORD.offre.a_temps).toBe(true);
  });

  it("starts with the elf saying it is an AI", () => {
    const first = MOCK_TURNS.find((t) => t.line?.role === "lutin");
    expect(first?.line?.texte).toMatch(/an artificial intelligence/);
  });
});
