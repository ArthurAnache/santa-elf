// The journey drawn on the map screen, built from the live session: the real steps between an
// offer and its arrival, in order. It is not parcel tracking: no carrier is asked, and the app
// never orders. Only two dates exist and both come from the offer; the other steps show no date
// rather than an invented one (CLAUDE.md rule 6). The two dates do not follow each other:
// the arrival is estimated for an order placed today, and the last day to order is the latest
// one that still arrives before the recipient's date. Each is shown with those words.

import type { CartRecord } from "@/cart/service";
import type { QuoteAnalysis } from "@/catalog/optimize";
import type { Cart } from "@/contracts";
import { type Story, cartOfShownProduct, defaultOffer } from "@/session/story";

export type JourneyStep = {
  id: "panier" | "validation" | "commande" | "arrivee";
  label: string;
  lieu: string;
  /** YYYY-MM-DD, when the offer gives one. */
  date?: string;
  /** What the date is, shown with it (ex. "at the latest"). */
  dateNote?: string;
  /** Position on the map, in the 0..1000 x 0..560 SVG frame (member D's route). */
  x: number;
  y: number;
};

export type Journey = { steps: JourneyStep[]; /** Index of the step the sled has reached. */ current: number; offre: QuoteAnalysis; arrival: string };

// The sled stops at "your order": after the confirmation, the next step is the user's, on the
// merchant's site, and the app does not know whether it happened.
const REACHED: Record<Cart["statut"], number> = { brouillon: 0, en_attente_validation: 1, valide: 2 };

export function journey(offre: QuoteAnalysis, cart: CartRecord["cart"] | null): Journey {
  const arrival = cart?.date_arrivee_estimee ?? offre.date_arrivee_estimee;
  return {
    offre,
    arrival,
    current: cart ? REACHED[cart.statut] : 0,
    steps: [
      { id: "panier", label: "Cart prepared by the elf", lieu: "North Pole", x: 110, y: 120 },
      { id: "validation", label: "Your confirmation", lieu: "You", x: 330, y: 210 },
      { id: "commande", label: "Your order on the merchant's site", lieu: offre.vendeur, date: offre.date_limite_commande, dateNote: "at the latest, to arrive on time", x: 600, y: 170 },
      { id: "arrivee", label: "Estimated arrival", lieu: "Your home", date: arrival, dateNote: "if ordered today", x: 880, y: 420 },
    ],
  };
}

/** The journey of the story: the offer of the cart for the product shown, else the offer the price comparison retained. */
export function journeyOf(story: Pick<Story, "cart" | "prices">): Journey | null {
  const cart = cartOfShownProduct(story);
  if (cart) return journey(cart.offre, cart.cart);
  const offre = defaultOffer(story.prices);
  return offre ? journey(offre, null) : null;
}
