"use client";
// Page shell: elf panel on the left, the story of the gift on the right.
// Data flow (module A) stays in useRealtimeElf + toolRunner, held by the session (src/session);
// this file only renders it.

import { useEffect, useMemo, useState } from "react";
import { useElfSession } from "@/session/ElfSession";
import { STEPS, stepsDone } from "@/session/story";
import { Ambiance } from "./elf/Ambiance";
import { CartCard } from "./elf/CartCard";
import { IdeasCard, ReasoningCard, RecipientCard } from "./elf/Cards";
import { ElfPanel } from "./elf/ElfPanel";
import { Lettres } from "./elf/Lettres";
import { MapCard } from "./elf/MapCard";
import { PriceCard } from "./elf/PriceCard";
import { Snow } from "./elf/Snow";
import { SnowGlobe } from "./elf/SnowGlobe";
import { type Etape, TrajetTraineau } from "./elf/TrajetTraineau";

type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = { profil: "Profil", idees: "Idées", boule: "Boule à neige", prix: "Prix", panier: "Panier" };
// Anchor of the card for each step: the sleigh map scrolls to it.
const ANCRE: Record<Step, string> = { profil: "etape-profil", idees: "etape-idees", boule: "etape-boule", prix: "etape-prix", panier: "etape-panier" };

export function VoiceElf() {
  const { voice: elf, story, isRunning: is, replay } = useElfSession();
  const { recipient, reasoning, recommendation: reco, globe, prices: prix, cart } = story;

  // Rehearsal mode (?apercu): a button plays the tool sequence without the microphone,
  // against the same routes. A fallback for the demo if the mic or voice fails.
  const [apercu, setApercu] = useState(false);
  useEffect(() => setApercu(new URLSearchParams(window.location.search).has("apercu")), []);

  const done = stepsDone(story);
  const shown: Record<Step, boolean> = {
    profil: !!recipient,
    idees: !!(reasoning || reco || is("recommander_cadeaux")),
    boule: !!(globe.url || is("generer_boule_a_neige")),
    prix: !!(prix || is("comparer_prix")),
    panier: !!cart,
  };
  // Rebuilt only when a step appears or is done, not on every streamed word.
  const cle = STEPS.map((s) => `${shown[s]}${done[s]}`).join();
  const etapes: Etape[] = useMemo(
    () => STEPS.map((s) => ({ label: STEP_LABEL[s], ancre: ANCRE[s], disponible: shown[s], faite: done[s] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cle sums up shown and done
    [cle],
  );
  const nothingYet = !recipient && !reco && !globe.url && !prix && !cart && story.running.length === 0;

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
            {apercu && <button className="bouton secondaire" onClick={() => void replay()}>Rejouer sans micro</button>}
            <span className="badge-ia"><b>IA</b> Assistant vocal · aucun paiement automatique</span>
          </div>
        </header>

        <div className="layout">
          <ElfPanel state={elf.state} lines={elf.lines} error={elf.error} mockTools={elf.mockTools} onStart={elf.start} onStop={elf.stop} />

          <div className="colonne">
            <TrajetTraineau etapes={etapes} />

            {nothingYet && (
              <section className="carte accueil">
                <h2><Lettres text="Un cadeau, quatre questions." /></h2>
                <p>Le prénom, le budget, la date limite et ce que la personne aime. Le lutin s'occupe du reste, et vous gardez le dernier mot.</p>
              </section>
            )}
            {recipient && (
              <div id={ANCRE.profil} className="ancre">
                <RecipientCard r={recipient} />
                {story.profileSim && story.profileSim.interets_ajoutes.length > 0 && (
                  <p className="legende-visuel" role="note">
                    Simulation : aucun réseau social n'a été consulté. Centres d'intérêt fictifs ajoutés pour la démonstration : {story.profileSim.interets_ajoutes.join(", ")}.
                  </p>
                )}
              </div>
            )}
            {shown.idees && (
              <div id={ANCRE.idees} className="ancre">
                {(reasoning || is("recommander_cadeaux")) && <ReasoningCard text={reasoning} live={is("recommander_cadeaux")} />}
                {(reco || is("recommander_cadeaux")) && <IdeasCard reco={reco} chosen={globe.cadeau ?? undefined} loading={is("recommander_cadeaux")} budgetMaxEur={recipient?.budget_max_eur} />}
              </div>
            )}
            {shown.boule && <div id={ANCRE.boule} className="ancre"><SnowGlobe url={globe.url} cadeau={globe.cadeau} loading={is("generer_boule_a_neige")} /></div>}
            {shown.prix && (
              <div id={ANCRE.prix} className="ancre">
                <PriceCard data={prix} loading={is("comparer_prix")} />
                <MapCard data={prix} loading={is("comparer_prix")} />
              </div>
            )}
            {cart && <div id={ANCRE.panier} className="ancre"><CartCard data={cart} prenom={recipient?.prenom ?? "chez vous"} /></div>}
          </div>
        </div>
      </div>
    </>
  );
}
