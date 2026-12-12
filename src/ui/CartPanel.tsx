"use client";
// Cart panel: total, estimated arrival, status, and the large "Valider" button with a
// confirmation step. Validation goes through validateCart() only: it never pays.

import { useRef, useState } from "react";
import type { Cart } from "@/contracts";
import type { CartRecord } from "@/cart/service";
import { formatEur } from "@/lib/money";
import { validateCart } from "./cart-api";
import { Button, SourceTag } from "./components";
import { formatDayLong } from "./format";

const STATUS_LABEL: Record<Cart["statut"], string> = {
  brouillon: "Brouillon",
  en_attente_validation: "En attente de ta validation",
  valide: "Validé",
};

const AT = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export function CartPanel({ initial, titre, fetchImpl }: { initial: CartRecord; titre: string; fetchImpl?: typeof fetch }) {
  const [record, setRecord] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { cart, offre } = record;

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      setRecord(await validateCart(cart.id, fetchImpl));
      dialog.current?.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "La validation a échoué.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="cart glass-card" aria-labelledby="cart-title">
      <div className="cart__head">
        <h2 id="cart-title" className="glass-card__title">{titre}</h2>
        <span className={`cart__status cart__status--${cart.statut}`}>{STATUS_LABEL[cart.statut]}</span>
      </div>

      <dl className="cart__facts">
        <div>
          <dt>Total, port compris</dt>
          <dd className="cart__total">{formatEur(cart.total_eur)}</dd>
        </div>
        <div>
          <dt>Arrivée estimée</dt>
          <dd>{formatDayLong(cart.date_arrivee_estimee)}</dd>
        </div>
        <div>
          <dt>Marchand</dt>
          <dd>{offre.vendeur}</dd>
        </div>
      </dl>
      <SourceTag sourceNom={offre.source_nom} dateReleveIso={offre.date_releve_iso} />

      <ol className="cart__history" aria-label="Historique du panier">
        {record.historique.map((h) => (
          <li key={`${h.statut}-${h.date_iso}`}>
            {STATUS_LABEL[h.statut]} · {AT.format(new Date(h.date_iso))}
          </li>
        ))}
      </ol>

      {cart.statut === "en_attente_validation" && (
        <Button variant="validate" block onClick={() => { setError(null); dialog.current?.showModal(); }}>
          Valider
        </Button>
      )}
      {cart.statut === "brouillon" && (
        <p className="text-muted">Le lutin prépare encore ce panier : il pourra être validé quand il sera prêt.</p>
      )}
      {cart.statut === "valide" && (
        <p className="cart__done" role="status">
          Panier validé. Il te reste à finaliser l'achat sur le site de {offre.vendeur} : aucun paiement n'a été fait ici.
        </p>
      )}

      <dialog ref={dialog} className="confirm glass-card" aria-labelledby="confirm-title" onClose={() => setError(null)}>
        <h2 id="confirm-title" className="glass-card__title">Confirmer ce panier ?</h2>
        <p className="glass-card__body">
          {titre} chez {offre.vendeur}, <strong>{formatEur(cart.total_eur)}</strong> port compris, arrivée estimée le{" "}
          {formatDayLong(cart.date_arrivee_estimee)}.
        </p>
        <p className="confirm__note">
          Aucun paiement n'est fait ici. Valider enregistre ton accord : tu termineras l'achat sur le site du marchand.
        </p>
        {error && <p className="confirm__error" role="alert">{error}</p>}
        <div className="row confirm__actions">
          <Button variant="secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            Annuler
          </Button>
          <Button variant="primary" onClick={confirm} disabled={pending} aria-busy={pending}>
            {pending ? "Validation…" : "Oui, je valide"}
          </Button>
        </div>
      </dialog>
    </section>
  );
}
