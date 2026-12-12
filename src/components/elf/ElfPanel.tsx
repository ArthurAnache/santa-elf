"use client";

import { useEffect, useRef } from "react";
import { Elf, type ElfPose } from "@/ui/Elf";
import type { ElfState, TranscriptLine } from "@/voice/useRealtimeElf";

const LABEL: Record<ElfState, string> = {
  inactif: "Le lutin se repose",
  connexion: "Connexion au Pôle…",
  ecoute: "Je vous écoute",
  reflexion: "Je réfléchis…",
  parle: "Je vous parle",
  erreur: "Le traîneau a calé",
};

// The character has a pose for the three live states; every other state shows it at rest
// (connexion adds a ring, inactif and erreur dim it: see .lutin-perso in globals.css).
const POSE: Record<ElfState, ElfPose> = {
  inactif: "repos",
  connexion: "repos",
  ecoute: "ecoute",
  reflexion: "reflexion",
  parle: "parle",
  erreur: "repos",
};

type Props = {
  state: ElfState;
  lines: TranscriptLine[];
  error: string | null;
  mockTools: string[];
  onStart: () => void;
  onStop: () => void;
};

export function ElfPanel({ state, lines, error, mockTools, onStart, onStop }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines]);
  const enLigne = state !== "inactif" && state !== "erreur";

  return (
    <aside className="carte lutin" aria-label="Le lutin">
      <div className="lutin-perso" data-etat={state}>
        <div className="anneau" aria-hidden="true" />
        <Elf pose={POSE[state]} size={176} title="Le lutin" />
      </div>
      <div>
        <div className="etat" aria-live="polite">{LABEL[state]}</div>
        <p className="aide">{enLigne ? "Parlez naturellement, vous pouvez me couper." : "Je suis une IA. Je ne paie jamais rien."}</p>
      </div>
      {enLigne ? (
        <button className="bouton secondaire" onClick={onStop}>Raccrocher</button>
      ) : (
        <button className="bouton" onClick={onStart}>Parler au lutin</button>
      )}
      {error && <p role="alert" className="erreur">{error}</p>}
      {mockTools.length > 0 && <div className="mock-note">Maquette pour : {mockTools.join(", ")}</div>}

      {lines.length > 0 && (
        <div className="transcription" ref={list} aria-label="Transcription" aria-live="polite">
          {lines.map((l) => (
            <div key={l.id} className={`bulle ${l.role === "lutin" ? "lutin-b" : "vous"} ${l.final ? "" : "provisoire"}`}>
              <span className="qui">{l.role === "lutin" ? "Lutin" : "Vous"}</span>
              {l.texte}
              {l.interrompu && <em> — interrompu</em>}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
