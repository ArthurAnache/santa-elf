// Mock transport for the cart screen: answers POST /api/carts/:id/validate for the mock cart,
// with the same state machine as the server (src/cart/machine.ts). The screen still goes through
// validateCart(): only the network is replaced, never the path the button takes.

import type { CartRecord } from "@/cart/service";
import { CartTransitionError, nextStatus } from "@/cart/machine";
import { MOCK_CART_RECORD } from "./cart";

export function createMockCartFetch(initial: CartRecord = MOCK_CART_RECORD, delayMs = 700): typeof fetch {
  let record = structuredClone(initial);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    await new Promise((r) => setTimeout(r, delayMs));
    const url = String(input);
    const match = url.match(/^\/api\/carts\/([^/]+)\/validate$/);
    if (!match || init?.method !== "POST") return json({ erreur: "Route non simulée" }, 404);
    if (decodeURIComponent(match[1]) !== record.cart.id) return json({ erreur: "Panier introuvable" }, 404);
    const body = JSON.parse(String(init.body ?? "{}"));
    if (body.confirme !== true || body.origine !== "bouton_interface") return json({ erreur: "Confirmation manquante" }, 400);
    try {
      const statut = nextStatus(record.cart.statut, "valider");
      record = {
        ...record,
        cart: { ...record.cart, statut },
        historique: [...record.historique, { statut, date_iso: new Date().toISOString() }],
      };
      return json(record);
    } catch (e) {
      if (e instanceof CartTransitionError) return json({ erreur: e.message }, 409);
      throw e;
    }
  }) as typeof fetch;
}
