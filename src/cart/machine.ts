// Cart state machine. Pure: no storage, easy to test.
//   brouillon -> en_attente_validation -> valide
// "valide" means the user agreed in the UI. It does not pay: the user finishes the
// purchase on the merchant's site. Only the UI "Valider" button reaches that state.

import type { Cart } from "@/contracts";

export type CartStatus = Cart["statut"];
export type CartEvent = "preparer" | "valider" | "modifier";

const TRANSITIONS: Record<CartStatus, Partial<Record<CartEvent, CartStatus>>> = {
  brouillon: { preparer: "en_attente_validation", modifier: "brouillon" },
  en_attente_validation: { valider: "valide", modifier: "brouillon" },
  valide: {},
};

export class CartTransitionError extends Error {}

export function nextStatus(current: CartStatus, event: CartEvent): CartStatus {
  const next = TRANSITIONS[current][event];
  if (!next) throw new CartTransitionError(`Transition "${event}" impossible depuis "${current}"`);
  return next;
}
