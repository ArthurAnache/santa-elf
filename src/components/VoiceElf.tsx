"use client";
// Page shell: elf panel on the left, the story of the gift on the right.
// Data flow (module A) stays in useRealtimeElf + toolRunner; this file only renders it.

import { useEffect, useState } from "react";
import type { Recipient, Recommendation } from "@/contracts";
import { type UiEffect, runTool } from "@/voice/toolRunner";
import { useRealtimeElf } from "@/voice/useRealtimeElf";
import { Ambiance } from "./elf/Ambiance";
import { CartCard } from "./elf/CartCard";
import { IdeasCard, ReasoningCard, RecipientCard } from "./elf/Cards";
import { ElfPanel } from "./elf/ElfPanel";
import { Lettres } from "./elf/Lettres";
import { PriceCard } from "./elf/PriceCard";
import { Snow } from "./elf/Snow";
import { SnowGlobe } from "./elf/SnowGlobe";
import type { CartData, PrixData } from "./elf/types";

const STEPS = ["Profil", "Idées", "Boule à neige", "Prix", "Panier"] as const;

export function VoiceElf() {
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [reasoning, setReasoning] = useState("");
  const [reco, setReco] = useState<Recommendation | null>(null);
  const [globe, setGlobe] = useState<{ url: string | null; cadeau: string | null }>({ url: null, cadeau: null });
  const [prix, setPrix] = useState<PrixData | null>(null);
  const [cart, setCart] = useState<CartData | null>(null);
  const [running, setRunning] = useState<Set<string>>(new Set());

  const onEffect = (e: UiEffect) => {
    switch (e.type) {
      case "outil":
        setRunning((s) => {
          const n = new Set(s);
          if (e.etat === "debut") n.add(e.nom);
          else n.delete(e.nom);
          return n;
        });
        if (e.etat === "debut" && e.nom === "recommander_cadeaux") setReasoning("");
        if (e.etat === "debut" && e.nom === "comparer_prix") setPrix(null);
        if (e.etat === "debut" && e.nom === "generer_boule_a_neige") setGlobe((g) => ({ ...g, url: null }));
        break;
      case "destinataire": setRecipient(e.recipient); break;
      case "raisonnement": setReasoning((r) => r + e.texte); break;
      case "recommandation": setReco(e.recommendation); break;
      case "boule_a_neige": setGlobe({ url: e.url, cadeau: e.cadeau }); break;
      case "prix": setPrix(e.data as PrixData); break;
      case "panier": setCart(e.data as CartData); break;
    }
  };
  const elf = useRealtimeElf(onEffect);

  // Rehearsal mode (?apercu): plays the tool sequence without the microphone,
  // against the same routes. A fallback for the demo if the mic or voice fails.
  const [apercu, setApercu] = useState(false);
  useEffect(() => setApercu(new URLSearchParams(window.location.search).has("apercu")), []);
  async function rejouer() {
    const out = await runTool("ajouter_destinataire", JSON.stringify({ prenom: "Léa", budget_max_eur: 120, date_limite_livraison: "2026-12-22", centres_interet: ["astronomie", "randonnée"], a_eviter: ["parfum"] }), onEffect);
    const id = (out.forModel as { recipient_id: string }).recipient_id;
    await runTool("recommander_cadeaux", JSON.stringify({ recipient_id: id }), onEffect);
    await runTool("generer_boule_a_neige", JSON.stringify({ cadeau: "Télescope d'initiation 70 mm" }), onEffect);
    const p = await runTool("comparer_prix", JSON.stringify({ recipient_id: id, cadeau: "télescope" }), onEffect);
    // Same shape the model reads (priceBriefForModel): the retained offer carries produit_id and vendeur.
    const offre = (p.forModel as { offre?: { produit_id: string; vendeur: string } }).offre;
    if (offre) await runTool("preparer_panier", JSON.stringify({ recipient_id: id, produit_id: offre.produit_id, vendeur: offre.vendeur }), onEffect);
  }

  const is = (t: string) => running.has(t);
  const done = [!!recipient, !!reco, !!globe.url, !!prix, cart?.cart.statut === "valide"];
  const active = done.indexOf(false);
  const nothingYet = !recipient && !reco && !globe.url && !prix && !cart && running.size === 0;

  return (
    <>
      <Ambiance />
      <Snow />
      <div className="page">
        <header className="header">
          <div>
            <h1>
              <Lettres text="Le Lutin " total={22} />
              <em><Lettres text="Vocal" from={9} total={22} /></em>
              <Lettres text=" du Pôle" from={14} total={22} />
            </h1>
            <p>Dites-lui pour qui est le cadeau. Il réfléchit à voix haute, compare les prix chez des sources autorisées et prépare le panier. Seul vous validez.</p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {apercu && <button className="bouton secondaire" onClick={rejouer}>Rejouer sans micro</button>}
            <span className="badge-ia"><b>IA</b> Assistant vocal · aucun paiement automatique</span>
          </div>
        </header>

        <div className="layout">
          <ElfPanel state={elf.state} lines={elf.lines} error={elf.error} mockTools={elf.mockTools} onStart={elf.start} onStop={elf.stop} />

          <div className="colonne">
            <nav className="etapes" aria-label="Étapes">
              {STEPS.map((s, i) => (
                <span key={s} className={`etape ${done[i] ? "faite" : i === active ? "active" : ""}`} style={{ ["--i" as string]: i }}>{s}</span>
              ))}
            </nav>

            {nothingYet && (
              <section className="carte accueil">
                <h2><Lettres text="Un cadeau, quatre questions." /></h2>
                <p>Le prénom, le budget, la date limite et ce que la personne aime. Le lutin s'occupe du reste, et vous gardez le dernier mot.</p>
              </section>
            )}
            {recipient && <RecipientCard r={recipient} />}
            {(reasoning || is("recommander_cadeaux")) && <ReasoningCard text={reasoning} live={is("recommander_cadeaux")} />}
            {(reco || is("recommander_cadeaux")) && <IdeasCard reco={reco} chosen={globe.cadeau ?? undefined} loading={is("recommander_cadeaux")} />}
            {(globe.url || is("generer_boule_a_neige")) && <SnowGlobe url={globe.url} cadeau={globe.cadeau} loading={is("generer_boule_a_neige")} />}
            {(prix || is("comparer_prix")) && <PriceCard data={prix} loading={is("comparer_prix")} />}
            {cart && <CartCard data={cart} prenom={recipient?.prenom ?? "chez vous"} onValidated={setCart} />}
          </div>
        </div>
      </div>
    </>
  );
}
