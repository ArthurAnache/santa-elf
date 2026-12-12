"use client";
// Functional voice panel (module A). Member D owns the final look: keep the data flow,
// restyle freely. The "Valider" button is the ONLY path to POST /api/carts/:id/validate.

import { useState } from "react";
import type { Recommendation } from "@/contracts";
import type { UiEffect } from "@/voice/toolRunner";
import { type ElfState, useRealtimeElf } from "@/voice/useRealtimeElf";

const STATE_LABEL: Record<ElfState, string> = {
  inactif: "En veille",
  connexion: "Connexion au Pôle…",
  ecoute: "J'écoute",
  reflexion: "Je réfléchis",
  parle: "Je parle",
  erreur: "Oups",
};

type Offre = { vendeur: string; total_eur: number; date_arrivee_estimee: string; a_temps: boolean; source_nom: string; date_releve_iso: string };
type PrixData = { produit: { titre: string }; offres: Offre[] };
type CartData = { cart: { id: string; total_eur: number; date_arrivee_estimee: string; statut: string }; offre: Offre };

export function VoiceElf() {
  const [reasoning, setReasoning] = useState("");
  const [reco, setReco] = useState<Recommendation | null>(null);
  const [globe, setGlobe] = useState<{ url: string; cadeau: string } | null>(null);
  const [prix, setPrix] = useState<PrixData | null>(null);
  const [cart, setCart] = useState<CartData | null>(null);
  const [confirming, setConfirming] = useState(false);

  const onEffect = (e: UiEffect) => {
    if (e.type === "raisonnement") setReasoning((r) => r + e.texte);
    if (e.type === "recommandation") setReco(e.recommendation);
    if (e.type === "boule_a_neige") setGlobe({ url: e.url, cadeau: e.cadeau });
    if (e.type === "prix") setPrix(e.data as PrixData);
    if (e.type === "panier") setCart(e.data as CartData);
  };
  const { state, lines, error, mockTools, start, stop } = useRealtimeElf(onEffect);

  async function validate() {
    if (!cart) return;
    const res = await fetch(`/api/carts/${cart.cart.id}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirme: true, origine: "bouton_interface" }),
    });
    if (res.ok) setCart(await res.json());
    setConfirming(false);
  }

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: 24, display: "grid", gap: 16 }}>
      <h1 style={{ fontFamily: "Georgia, serif" }}>Le Lutin Vocal du Pôle</h1>
      <p style={{ opacity: 0.8 }}>Le lutin est une IA. Il ne paie jamais : seul le bouton « Valider » confirme un panier.</p>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {state === "inactif" || state === "erreur" ? (
          <button onClick={start}>Parler au lutin</button>
        ) : (
          <button onClick={stop}>Raccrocher</button>
        )}
        <span aria-live="polite" data-state={state}>● {STATE_LABEL[state]}</span>
      </div>
      {error && <p role="alert" style={{ color: "#c0392b" }}>{error}</p>}
      {mockTools.length > 0 && <p style={{ fontSize: 12, opacity: 0.7 }}>Outils simulés (maquette) : {mockTools.join(", ")}</p>}

      <section aria-label="Transcription">
        {lines.map((l) => (
          <p key={l.id} style={{ margin: "4px 0", opacity: l.final ? 1 : 0.6 }}>
            <strong>{l.role === "lutin" ? "Lutin" : "Vous"} :</strong> {l.texte}
            {l.interrompu && <em> (interrompu)</em>}
          </p>
        ))}
      </section>

      {reasoning && (
        <section aria-label="Raisonnement">
          <h2>Le lutin réfléchit</h2>
          <p style={{ fontStyle: "italic" }}>{reasoning}</p>
        </section>
      )}

      {reco && (
        <section aria-label="Idées">
          <h2>Trois idées</h2>
          <ul>{reco.propositions.map((p) => <li key={p.cadeau}><strong>{p.cadeau}</strong> (~{p.prix_estime_eur} €) : {p.raison}</li>)}</ul>
        </section>
      )}

      {globe && <img src={globe.url} alt={`Boule à neige : ${globe.cadeau}`} width={200} />}

      {prix && (
        <section aria-label="Prix">
          <h2>{prix.produit.titre}</h2>
          <ul>
            {prix.offres.map((o) => (
              <li key={`${o.source_nom}-${o.vendeur}`}>
                {o.total_eur.toFixed(2)} € chez {o.vendeur}, arrivée {o.date_arrivee_estimee} {o.a_temps ? "✓" : "(trop tard)"}
                <small> · source : {o.source_nom}, relevé le {new Date(o.date_releve_iso).toLocaleString("fr-FR")}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cart && (
        <section aria-label="Panier">
          <h2>Panier : {cart.cart.statut}</h2>
          <p>
            Total {cart.cart.total_eur.toFixed(2)} € · arrivée estimée {cart.cart.date_arrivee_estimee} · {cart.offre.source_nom},
            relevé le {new Date(cart.offre.date_releve_iso).toLocaleString("fr-FR")}
          </p>
          {cart.cart.statut === "en_attente_validation" &&
            (confirming ? (
              <div>
                <p>Confirmer ce panier ? Aucun paiement n'est fait ici : vous finirez l'achat chez le marchand.</p>
                <button onClick={validate}>Oui, je valide</button> <button onClick={() => setConfirming(false)}>Annuler</button>
              </div>
            ) : (
              <button style={{ fontSize: 22, padding: "12px 32px" }} onClick={() => setConfirming(true)}>Valider</button>
            ))}
        </section>
      )}
    </main>
  );
}
