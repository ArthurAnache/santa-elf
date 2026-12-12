"use client";
// Cart screen on mocks: the panel calls validateCart() as in production; only the network
// is replaced by the mock transport, so no request leaves the browser.

import { useMemo, useState } from "react";
import { MOCK_CART_RECORD, MOCK_PRODUCT, createMockCartFetch } from "@/mocks";
import { CartPanel } from "@/ui/CartPanel";
import { Button } from "@/ui/components";

export default function CartScreen() {
  const [run, setRun] = useState(0);
  const mockFetch = useMemo(() => createMockCartFetch(MOCK_CART_RECORD), [run]);
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Panier</span>
        <h1>Prêt pour le traîneau</h1>
        <p className="screen__lead">Vérifie le panier. Rien n'est payé ici : « Valider » enregistre seulement ton accord.</p>
      </header>
      <p className="demo-banner" role="note">Panier de démonstration : prix fictifs, validation simulée.</p>
      <div className="cart-wrap">
        <CartPanel key={run} initial={MOCK_CART_RECORD} titre={MOCK_PRODUCT.titre} fetchImpl={mockFetch} />
        <Button variant="secondary" onClick={() => setRun((r) => r + 1)}>Recommencer la démo</Button>
      </div>
    </main>
  );
}
