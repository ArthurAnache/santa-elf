import { randomUUID } from "node:crypto";
import type { Cart, PriceQuote } from "@/contracts";
import { targetArrivalDate } from "@/catalog/delivery";
import { analyzeQuotes, type QuoteAnalysis } from "@/catalog/optimize";
import { fetchQuotes } from "@/catalog/prices";
import { getRecipient } from "@/recipients/store";
import { singleton } from "@/lib/singleton";
import { type CartEvent, nextStatus } from "./machine";

export type CartRecord = {
  cart: Cart;
  offre: QuoteAnalysis; // the quote the cart was built from: source and reading date stay visible
  historique: { statut: Cart["statut"]; date_iso: string }[];
};

const carts = () => singleton("carts", () => new Map<string, CartRecord>());

export class CartError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function createCart(input: { recipient_id: string; produit_id: string; vendeur?: string; source_nom?: string }) {
  const recipient = getRecipient(input.recipient_id);
  if (!recipient) throw new CartError("Destinataire inconnu", 404);
  const { quotes } = await fetchQuotes(input.produit_id);
  const analyzed = analyzeQuotes(quotes, targetArrivalDate(recipient.date_limite_livraison), recipient.budget_max_eur);
  const match = (q: PriceQuote) =>
    (!input.vendeur || q.vendeur === input.vendeur) && (!input.source_nom || q.source_nom === input.source_nom);
  // Default: cheapest quote that arrives in time and fits the budget.
  const offre = analyzed.find((q) => match(q) && q.a_temps && q.dans_budget) ?? analyzed.find(match);
  if (!offre) throw new CartError("Aucune offre disponible pour ce produit", 404);
  const cart: Cart = {
    id: randomUUID(),
    recipient_id: recipient.id,
    produit_id: input.produit_id,
    total_eur: offre.total_eur,
    date_arrivee_estimee: offre.date_arrivee_estimee,
    statut: "brouillon",
  };
  const record: CartRecord = { cart, offre, historique: [{ statut: "brouillon", date_iso: new Date().toISOString() }] };
  carts().set(cart.id, record);
  return record;
}

export function getCart(id: string): CartRecord {
  const r = carts().get(id);
  if (!r) throw new CartError("Panier inconnu", 404);
  return r;
}

export function applyEvent(id: string, event: CartEvent): CartRecord {
  const r = getCart(id);
  try {
    r.cart = { ...r.cart, statut: nextStatus(r.cart.statut, event) };
  } catch (e) {
    throw new CartError((e as Error).message, 409);
  }
  r.historique.push({ statut: r.cart.statut, date_iso: new Date().toISOString() });
  return r;
}
