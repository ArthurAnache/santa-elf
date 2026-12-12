"use client";
// Cart: a sleigh glides along the map as the cart moves from draft to validated.
// The "Valider" button is the ONLY place that calls POST /api/carts/:id/validate,
// and only after the confirmation dialog.

import { useEffect, useRef, useState } from "react";
import type { CartData } from "./types";
import { cssMs, prefersReducedMotion } from "@/ui/motion";
import { OfferLink } from "./OfferLink";
import { eur, jour, releve } from "./types";

const PROGRESS: Record<CartData["cart"]["statut"], number> = { brouillon: 0.15, en_attente_validation: 0.62, valide: 1 };
const PATH = "M60,150 C180,40 320,190 470,90 S640,60 700,120";
// Sparkles behind the moving sleigh: how far back along the route each one sits (share of the route).
const TRAIL = [0.012, 0.024, 0.036, 0.048, 0.06, 0.072];
// Glitter thrown when the cart has just been validated (after the confirmation dialog only).
const GLITTER = Array.from({ length: 16 }, (_, i) => ({ angle: `${i * 22.5}deg`, dist: `${46 + (i % 4) * 12}px`, gold: i % 3 !== 2 }));

function SleighMap({ progress, prenom }: { progress: number; prenom: string }) {
  const path = useRef<SVGPathElement>(null);
  const [pos, setPos] = useState({ x: 60, y: 150, a: 0 });
  const [trail, setTrail] = useState<{ x: number; y: number }[]>([]);
  const current = useRef(0);

  useEffect(() => {
    const p = path.current;
    if (!p) return;
    const len = p.getTotalLength();
    const at = (t: number) => {
      const a = p.getPointAtLength(t * len);
      const b = p.getPointAtLength(Math.min(len, t * len + 1));
      return { x: a.x, y: a.y, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    };
    if (prefersReducedMotion()) {
      current.current = progress;
      setPos(at(progress));
      return;
    }
    const from = current.current;
    const start = performance.now();
    const duration = cssMs("--dur-3", 600);
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      current.current = from + (progress - from) * e;
      setPos(at(current.current));
      setTrail(k < 1 ? TRAIL.map((back) => at(Math.max(0, current.current - back))) : []);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  return (
    <svg className="carte-traineau" viewBox="0 0 760 200" role="img" aria-label={`Trajet du colis vers ${prenom}`}>
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} cx={(i * 97) % 760} cy={(i * 41) % 120} r={i % 3 === 0 ? 1.4 : 0.8} fill="#f4f8ff" opacity={0.5} />
      ))}
      <path ref={path} className="chemin" d={PATH} />
      <text className="lieu" x={40} y={180}>Pôle Nord</text>
      <text className="lieu" x={690} y={160} textAnchor="middle">{prenom}</text>
      {/* house */}
      <g transform="translate(686,104)">
        <path d="M0,16 L14,4 L28,16 L28,34 L0,34 Z" fill="#1f4d3a" stroke="#f4f8ff" strokeOpacity=".4" />
        <rect x="11" y="22" width="7" height="12" fill="#f5c25b" />
      </g>
      {/* gift tag on the destination (decorative) */}
      <g className="etiquette-cadeau" transform="translate(722,88) rotate(14)" aria-hidden="true">
        <path d="M0,0 C-6,-10 -2,-16 6,-14" fill="none" stroke="#f5c25b" strokeWidth="1.4" />
        <path d="M2,0 H26 L32,7 L26,14 H2 Z" fill="#f3ead8" stroke="#c0392b" strokeWidth="1.2" />
        <circle cx="6" cy="7" r="1.8" fill="#c0392b" />
        <path d="M14,4 V10 M11,7 H17" stroke="#1f4d3a" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      {/* sparkles behind the sleigh while it moves */}
      {trail.map((t, k) => (
        <circle key={k} className="traine" cx={t.x} cy={t.y - 4 + (k % 2) * 8} r={2.6 - k * 0.32} fillOpacity={0.9 - k * 0.13} style={{ animationDelay: `${k * 60}ms` }} />
      ))}
      {/* sleigh + parcel */}
      <g transform={`translate(${pos.x},${pos.y}) rotate(${pos.a})`}>
        <g transform="translate(-22,-22)">
          <rect x="12" y="0" width="14" height="12" rx="2" fill="#c0392b" />
          <rect x="18" y="0" width="2" height="12" fill="#f5c25b" />
          <path d="M2,14 H36 Q40,14 40,18 Q40,22 36,22 H8 Q2,22 2,16 Z" fill="#f5c25b" />
          <path d="M0,26 H38 Q44,26 44,20" fill="none" stroke="#f4f8ff" strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

export function CartCard({ data, prenom, onValidated }: { data: CartData; prenom: string; onValidated: (d: CartData) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // True only right after a successful validation from the dialog: the glitter and check play then,
  // never for a cart that was already validated when it appeared.
  const [vientDeValider, setVientDeValider] = useState(false);
  const { cart, offre } = data;

  async function validate() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/carts/${cart.id}/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirme: true, origine: "bouton_interface" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erreur ?? `HTTP ${res.status}`);
      onValidated(json as CartData);
      setVientDeValider(true);
      dialog.current?.close();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="carte" aria-label="Panier">
      <span className="etiquette">Panier · {cart.statut === "valide" ? "validé" : cart.statut === "en_attente_validation" ? "en attente de votre validation" : "brouillon"}</span>
      <SleighMap progress={PROGRESS[cart.statut]} prenom={prenom} />
      <div className="panier-resume">
        <div className="total-ruban">
          <span>Total</span>
          <b>{eur(cart.total_eur)}</b>
          <svg className="ruban" viewBox="0 0 36 18" width="36" height="18" aria-hidden="true">
            <path d="M18,9 C10,0 2,2 4,8 C6,14 14,12 18,9 Z M18,9 C26,0 34,2 32,8 C30,14 22,12 18,9 Z" fill="#c0392b" />
            <path d="M16,9 L12,18 M20,9 L24,18" stroke="#c0392b" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="18" cy="9" r="2.6" fill="#f5c25b" />
          </svg>
        </div>
        <div><span>Arrivée estimée</span><b>{jour(cart.date_arrivee_estimee)}</b></div>
        <div><span>Vendeur</span><b>{offre.vendeur}</b></div>
      </div>
      <p className="sous-titre">Source : {offre.source_nom} · relevé le {releve(offre.date_releve_iso)}</p>
      {cart.statut !== "valide" && <p className="lien-ligne"><OfferLink url={offre.url_offre} vendeur={offre.vendeur} /></p>}

      {cart.statut === "en_attente_validation" && (
        <button className="bouton valider" onClick={() => dialog.current?.showModal()}>Valider</button>
      )}
      {cart.statut === "valide" && (
        <div className={`valide-ok ${vientDeValider ? "celebre" : ""}`}>
          {vientDeValider && (
            <span className="eclat eclat-valide" aria-hidden="true">
              {GLITTER.map((g, i) => (
                <span key={i} className={g.gold ? "or" : ""} style={{ ["--angle" as string]: g.angle, ["--dist" as string]: g.dist, animationDelay: `${(i % 4) * 30}ms` }} />
              ))}
            </span>
          )}
          <svg className="coche" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <circle cx="12" cy="12" r="11" />
            <path d="M6.5 12.5l3.6 3.6 7.4-8" />
          </svg>
          Panier validé. Aucun paiement n'a été fait : terminez l'achat chez {offre.vendeur}.
          <div className="lien-ligne"><OfferLink url={offre.url_offre} vendeur={offre.vendeur} big /></div>
        </div>
      )}

      <dialog ref={dialog} className="dialogue" aria-labelledby="confirm-titre">
        <h2 id="confirm-titre">Valider ce panier ?</h2>
        <p>
          {eur(cart.total_eur)} chez {offre.vendeur}, arrivée estimée le {jour(cart.date_arrivee_estimee)}.
          <br />
          Rien n'est payé ici : vous finirez l'achat sur le site du marchand.
        </p>
        {err && <p className="erreur">{err}</p>}
        <div className="actions">
          <button className="bouton danger" onClick={() => dialog.current?.close()}>Annuler</button>
          <button className="bouton" onClick={validate} disabled={busy}>{busy ? "Un instant…" : "Oui, je valide"}</button>
        </div>
      </dialog>
    </section>
  );
}
