// Mock cart, built from the chosen mock offer so total and arrival match the price screen.

import type { CartRecord } from "@/cart/service";
import { MOCK_CHOICE, MOCK_OFFERS } from "./prices";
import { MOCK_RECIPIENT } from "./recipient";

const offre = MOCK_CHOICE.meilleur_compromis ?? MOCK_OFFERS[0];

export const MOCK_CART_RECORD: CartRecord = {
  cart: {
    id: "mock-cart-1",
    recipient_id: MOCK_RECIPIENT.id,
    produit_id: offre.produit_id,
    total_eur: offre.total_eur,
    date_arrivee_estimee: offre.date_arrivee_estimee,
    statut: "en_attente_validation",
  },
  offre,
  historique: [
    { statut: "brouillon", date_iso: "2026-12-12T09:10:00.000Z" },
    { statut: "en_attente_validation", date_iso: "2026-12-12T09:11:00.000Z" },
  ],
};
