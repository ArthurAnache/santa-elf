// Mock journey for the map screen. Not in contracts.ts: a UI-only view of the cart's
// delivery, built from the mock cart so the arrival date matches everywhere.
// Intermediate dates are illustrative; only the arrival date comes from the offer.

import { addBusinessDays } from "@/lib/dates";
import { MOCK_CART_RECORD } from "./cart";
import { MOCK_TODAY } from "./clock";

export type RouteStep = {
  id: string;
  label: string;
  lieu: string;
  date: string; // YYYY-MM-DD
  /** Position on the map, in the 0..1000 x 0..560 SVG frame. */
  x: number;
  y: number;
};

const arrival = MOCK_CART_RECORD.cart.date_arrivee_estimee;

export const MOCK_ROUTE: RouteStep[] = [
  { id: "commande", label: "Commande chez le marchand", lieu: MOCK_CART_RECORD.offre.vendeur, date: MOCK_TODAY, x: 110, y: 120 },
  { id: "preparation", label: "Préparation du colis", lieu: "Entrepôt du marchand", date: addBusinessDays(MOCK_TODAY, 1), x: 330, y: 210 },
  { id: "transit", label: "En route", lieu: "Centre de tri", date: addBusinessDays(MOCK_TODAY, 2), x: 600, y: 170 },
  { id: "arrivee", label: "Arrivée estimée", lieu: "Chez toi", date: arrival, x: 880, y: 420 },
];

/** Index of the step the sled has reached in the mock (0-based). */
export const MOCK_ROUTE_CURRENT = 2;
