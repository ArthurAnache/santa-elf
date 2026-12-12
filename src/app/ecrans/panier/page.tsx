"use client";
// Cart screen: the cart the elf prepared in the live session. The panel calls validateCart(), the
// only client call that validates; cartFetch sends the same request and copies the confirmed cart
// into the session, so it stays confirmed when you come back to this tab.

import { useElfSession } from "@/session/ElfSession";
import { CartPanel } from "@/ui/CartPanel";
import { MerchantLink, SCREEN, Waiting, isDemoSource } from "../wiring";

export default function CartScreen() {
  const { story, isRunning, cartFetch } = useElfSession();
  const record = story.cart;
  if (!record) {
    return (
      <Waiting eyebrow="Cart" title="No cart yet" href={SCREEN.prices} cta="See the prices">
        {isRunning("preparer_panier") ? "The elf is loading the sleigh…" : "The elf prepares a cart from an offer. It never confirms it: only you can."}
      </Waiting>
    );
  }
  const titre = story.prices?.produit.produit_id === record.cart.produit_id ? story.prices.produit.titre : (story.globe.cadeau ?? "Your gift");
  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Cart</span>
        <h1>Ready for the sleigh</h1>
        <p className="screen__lead">Check the cart. Nothing is paid here: “Confirm” only records your agreement.</p>
      </header>
      {isDemoSource(record.offre.source_nom) && <p className="demo-banner" role="note">Demo cart: fictitious prices.</p>}
      <div className="cart-wrap">
        <CartPanel key={record.cart.id} initial={record} titre={titre} fetchImpl={cartFetch} />
        {/* You finish the purchase on the merchant's site: the link, when the source gives one. */}
        <MerchantLink url={record.offre.url_offre} vendeur={record.offre.vendeur} button={record.cart.statut === "valide"} />
      </div>
    </main>
  );
}
