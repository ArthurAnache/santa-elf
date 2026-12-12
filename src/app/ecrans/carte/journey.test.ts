import { describe, expect, it } from "vitest";
import { MOCK_CART_RECORD } from "@/mocks";
import { journey, journeyOf } from "./journey";

const { offre } = MOCK_CART_RECORD;
const cart = (statut: "brouillon" | "en_attente_validation" | "valide") => ({ ...MOCK_CART_RECORD.cart, statut });

describe("journey", () => {
  it("puts the sled at the step of the cart status", () => {
    expect(journey(offre, null).current).toBe(0);
    expect(journey(offre, cart("brouillon")).current).toBe(0);
    expect(journey(offre, cart("en_attente_validation")).current).toBe(1);
    expect(journey(offre, cart("valide")).current).toBe(2);
  });

  it("never reaches the arrival: the app neither orders nor tracks the parcel", () => {
    const j = journey(offre, cart("valide"));
    expect(j.current).toBeLessThan(j.steps.length - 1);
  });

  it("shows only the two dates the offer gives", () => {
    const j = journey(offre, MOCK_CART_RECORD.cart);
    expect(j.steps.map((s) => s.date)).toEqual([undefined, undefined, offre.date_limite_commande, MOCK_CART_RECORD.cart.date_arrivee_estimee]);
    expect(j.arrival).toBe(MOCK_CART_RECORD.cart.date_arrivee_estimee);
  });
});

describe("journeyOf", () => {
  it("has no journey before an offer exists", () => {
    expect(journeyOf({ cart: null, prices: null })).toBeNull();
  });

  it("uses the cart's offer once a cart exists", () => {
    expect(journeyOf({ cart: MOCK_CART_RECORD, prices: null })?.offre).toBe(offre);
  });
});
