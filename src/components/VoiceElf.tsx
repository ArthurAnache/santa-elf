"use client";
// Page shell: elf panel on the left, the story of the gift on the right.
// Data flow (module A) stays in useRealtimeElf + toolRunner, held by the session (src/session);
// this file only renders it.

import { useEffect, useState } from "react";
import { useElfSession } from "@/session/ElfSession";
import { STEPS, stepsDone } from "@/session/story";
import { CartCard } from "./elf/CartCard";
import { IdeasCard, ReasoningCard, RecipientCard } from "./elf/Cards";
import { ElfPanel } from "./elf/ElfPanel";
import { MapCard } from "./elf/MapCard";
import { PriceCard } from "./elf/PriceCard";
import { Snow } from "./elf/Snow";
import { SnowGlobe } from "./elf/SnowGlobe";

const STEP_LABEL: Record<(typeof STEPS)[number], string> = { profil: "Profil", idees: "Idées", boule: "Boule à neige", prix: "Prix", panier: "Panier" };

export function VoiceElf() {
  const { voice: elf, story, isRunning: is, replay } = useElfSession();
  const { recipient, reasoning, recommendation: reco, globe, prices: prix, cart } = story;

  // Rehearsal mode (?apercu): a button plays the tool sequence without the microphone,
  // against the same routes. A fallback for the demo if the mic or voice fails.
  const [apercu, setApercu] = useState(false);
  useEffect(() => setApercu(new URLSearchParams(window.location.search).has("apercu")), []);

  const done = stepsDone(story);
  const active = STEPS.findIndex((s) => !done[s]);
  const nothingYet = !recipient && !reco && !globe.url && !prix && !cart && story.running.length === 0;

  return (
    <>
      <Snow />
      <div className="page">
        <header className="header">
          <div>
            <h1>Le Lutin <em>Vocal</em> du Pôle</h1>
            <p>Dites-lui pour qui est le cadeau. Il réfléchit à voix haute, compare les prix chez des sources autorisées et prépare le panier. Seul vous validez.</p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {apercu && <button className="bouton secondaire" onClick={() => void replay()}>Rejouer sans micro</button>}
            <span className="badge-ia"><b>IA</b> Assistant vocal · aucun paiement automatique</span>
          </div>
        </header>

        <div className="layout">
          <ElfPanel state={elf.state} lines={elf.lines} error={elf.error} mockTools={elf.mockTools} onStart={elf.start} onStop={elf.stop} />

          <div className="colonne">
            <nav className="etapes" aria-label="Étapes">
              {STEPS.map((s, i) => (
                <span key={s} className={`etape ${done[s] ? "faite" : i === active ? "active" : ""}`} style={{ ["--i" as string]: i }}>{STEP_LABEL[s]}</span>
              ))}
            </nav>

            {nothingYet && (
              <section className="carte accueil">
                <h2>Un cadeau, quatre questions.</h2>
                <p>Le prénom, le budget, la date limite et ce que la personne aime. Le lutin s'occupe du reste, et vous gardez le dernier mot.</p>
              </section>
            )}
            {recipient && <RecipientCard r={recipient} />}
            {(reasoning || is("recommander_cadeaux")) && <ReasoningCard text={reasoning} live={is("recommander_cadeaux")} />}
            {(reco || is("recommander_cadeaux")) && <IdeasCard reco={reco} chosen={globe.cadeau ?? undefined} loading={is("recommander_cadeaux")} budgetMaxEur={recipient?.budget_max_eur} />}
            {(globe.url || is("generer_boule_a_neige")) && <SnowGlobe url={globe.url} cadeau={globe.cadeau} loading={is("generer_boule_a_neige")} />}
            {(prix || is("comparer_prix")) && <PriceCard data={prix} loading={is("comparer_prix")} />}
            {(prix || is("comparer_prix")) && <MapCard data={prix} loading={is("comparer_prix")} />}
            {cart && <CartCard data={cart} prenom={recipient?.prenom ?? "chez vous"} />}
          </div>
        </div>
      </div>
    </>
  );
}
