import { describe, expect, it, vi } from "vitest";
import { VALIDATE_BODY, validateCart } from "./cart-api";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

describe("validateCart", () => {
  it("calls only POST /api/carts/:id/validate with the button body", async () => {
    const fetchImpl = vi.fn(async () => ok({ cart: { statut: "valide" } }));
    await validateCart("abc 1", fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/carts/abc%201/validate");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ confirme: true, origine: "bouton_interface" });
    expect(VALIDATE_BODY).toEqual({ confirme: true, origine: "bouton_interface" });
  });

  it("surfaces the server message on error", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ erreur: "Panier introuvable" }), { status: 404 }));
    await expect(validateCart("x", fetchImpl as unknown as typeof fetch)).rejects.toThrow("Panier introuvable");
  });
});
