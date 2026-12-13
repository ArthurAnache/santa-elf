"use client";

import { useEffect, useRef, useState } from "react";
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

// Sparks thrown around the elf when it finishes speaking (member D). Decorative: transform and
// opacity only, hidden under reduced motion (globals.css, "Elf").
const SPARKS = Array.from({ length: 12 }, (_, i) => ({ angle: `${i * 30 + (i % 2) * 12}deg`, dist: `${70 + (i % 3) * 14}px` }));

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

  // A new burst each time the elf stops speaking.
  const before = useRef(state);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (before.current === "parle" && state !== "parle") setBurst((b) => b + 1);
    before.current = state;
  }, [state]);

  return (
    <aside className="carte lutin" aria-label="Le lutin">
      <div className="lutin-perso" data-etat={state}>
        <div className="anneau" aria-hidden="true" />
        <span className="lutin-bouge">
          <Elf pose={POSE[state]} size={176} title="Le lutin" />
        </span>
        {burst > 0 && (
          <span key={burst} className="eclat" aria-hidden="true">
            {SPARKS.map((s, i) => (
              <span key={i} style={{ ["--angle" as string]: s.angle, ["--dist" as string]: s.dist, animationDelay: `${(i % 4) * 25}ms` }} />
            ))}
          </span>
        )}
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
