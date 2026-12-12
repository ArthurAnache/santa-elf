// The ONLY client call that validates a cart (CLAUDE.md rule 2). It records the user's
// agreement after the confirmation dialog; it never pays. The user finishes the purchase
// on the merchant's site. No other code path, voice tool included, may call this route.

import type { CartRecord } from "@/cart/service";

export const VALIDATE_BODY = { confirme: true, origine: "bouton_interface" } as const;

export class CartValidationError extends Error {}

export async function validateCart(cartId: string, fetchImpl: typeof fetch = fetch): Promise<CartRecord> {
  const res = await fetchImpl(`/api/carts/${encodeURIComponent(cartId)}/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(VALIDATE_BODY),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data && typeof data.erreur === "string" ? data.erreur : "La validation a échoué. Réessaie dans un instant.";
    throw new CartValidationError(message);
  }
  return data as CartRecord;
}
