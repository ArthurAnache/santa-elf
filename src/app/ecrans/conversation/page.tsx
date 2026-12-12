"use client";
// Conversation screen: live transcript, voice state, Grok reasoning filling in.
// Replays src/mocks/conversation.ts; the real screen will feed the same types from useRealtimeElf.
// The speaking elf follows an audio level: here a synthetic one (mockLevel), in production the level of
// the elf's audio stream (needs an analyser in member A's hook).

import { useEffect, useRef, useState } from "react";
import { MOCK_REASONING_CHUNKS, MOCK_TURNS } from "@/mocks";
import { Button, GlassCard } from "@/ui/components";
import { Elf } from "@/ui/Elf";
import { useReducedMotion } from "@/ui/useReducedMotion";
import { TransitionLink } from "@/ui/transitions";
import { ELF_STATE_LABEL } from "@/ui/voice-state";
import type { ElfState, TranscriptLine } from "@/voice/useRealtimeElf";

const WORD_MS = 120;
const CHUNK_MS = 650;
/** Synthetic speech envelope, 0..1: syllables (fast) inside phrases (slow). */
const mockLevel = (t: number) => Math.max(0, Math.min(1, 0.45 + 0.4 * Math.sin(t * 13) * Math.abs(Math.sin(t * 2.3)) + 0.12 * Math.sin(t * 31)));

const CLOSING: TranscriptLine = { id: "l-fin", role: "lutin", final: true, texte: "J'ai trois idées pour Léa. Je te les montre ?" };

export default function ConversationScreen() {
  const reduced = useReducedMotion();
  const [state, setState] = useState<ElfState>("connexion");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [partial, setPartial] = useState<{ id: string; words: number } | null>(null);
  const [reasoning, setReasoning] = useState<string[]>([]);
  const elfRef = useRef<HTMLDivElement>(null);
  const transcriptRef = useRef<HTMLOListElement>(null);
  const reasoningRef = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    setState("connexion");
    setLines([]);
    setPartial(null);
    setReasoning([]);
    setDone(false);

    let t = 0;
    const speak = (line: TranscriptLine) => {
      at(t, () => setLines((ls) => [...ls, line]));
      if (!reduced && line.role === "lutin") {
        // Words appear as the elf says them, like a live transcript.
        const words = line.texte.split(" ").length;
        for (let w = 1; w <= words; w++) at(t + w * WORD_MS, () => setPartial({ id: line.id, words: w }));
        at(t + (words + 1) * WORD_MS, () => setPartial(null));
      }
    };
    for (const turn of MOCK_TURNS) {
      t += turn.afterMs;
      at(t, () => setState(turn.state));
      if (turn.line) speak(turn.line);
    }
    MOCK_REASONING_CHUNKS.forEach((chunk) => {
      t += CHUNK_MS;
      at(t, () => setReasoning((r) => [...r, chunk]));
    });
    t += 900;
    at(t, () => setState("parle"));
    speak(CLOSING);
    t += 2400;
    at(t, () => {
      setState("ecoute");
      setDone(true);
    });

    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [run, reduced]);

  // Speaking: write the audio level to --level at ~30 fps, outside React renders.
  useEffect(() => {
    const el = elfRef.current;
    if (!el || state !== "parle" || reduced) return;
    let raf = 0;
    let last = 0;
    let level = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      level += (mockLevel(now / 1000) - level) * 0.5;
      el.style.setProperty("--level", level.toFixed(3));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.style.setProperty("--level", "0");
    };
  }, [state, reduced]);

  // Both panels have a fixed height (no layout shift while they fill): keep the latest line in view.
  useEffect(() => {
    for (const el of [transcriptRef.current, reasoningRef.current]) if (el) el.scrollTop = el.scrollHeight;
  }, [lines, partial, reasoning]);

  const shown = (l: TranscriptLine) =>
    partial?.id === l.id ? l.texte.split(" ").slice(0, partial.words).join(" ") : l.texte;

  return (
    <main className="screen convo">
      <header className="screen__head">
        <span className="eyebrow">Conversation</span>
        <h1>On cherche ensemble</h1>
      </header>

      <div className="convo__grid">
        <aside className="convo__elf" aria-label="État du lutin">
          <div ref={elfRef} className="convo__elf-figure">
            <Elf pose={state} size={200} driven title={`Le lutin : ${ELF_STATE_LABEL[state]}`} />
          </div>
          <p className={`state-pill state-pill--${state}`} role="status">
            <span className="state-pill__dot" aria-hidden="true" />
            {ELF_STATE_LABEL[state]}
          </p>
          <Button variant="secondary" onClick={() => setRun((r) => r + 1)}>
            Rejouer la démo
          </Button>
        </aside>

        <section className="convo__transcript glass-card" aria-label="Transcription en direct">
          <h2 className="convo__title">Transcription</h2>
          <ol className="transcript" ref={transcriptRef} tabIndex={0} aria-label="Lignes de la conversation">
            {lines.map((l) => (
              <li key={l.id} className={`transcript__line transcript__line--${l.role}`}>
                <span className="transcript__who">{l.role === "lutin" ? "Lutin" : "Toi"}</span>
                <p>
                  {shown(l)}
                  {l.interrompu && <em className="transcript__cut"> (interrompu)</em>}
                </p>
              </li>
            ))}
            {state === "ecoute" && !done && (
              <li className="transcript__line transcript__line--utilisateur transcript__line--pending" aria-hidden="true">
                <span className="transcript__who">Toi</span>
                <p className="typing"><span /><span /><span /></p>
              </li>
            )}
          </ol>
        </section>

        <section className="convo__reasoning" aria-label="Raisonnement de Grok">
          <GlassCard
            title={
              <span className="row">
                Le raisonnement de Grok
                {state === "reflexion" && <span className="live-dot" aria-label="en cours" />}
              </span>
            }
            footer={
              done ? (
                <TransitionLink href="/ecrans/recommandations" className="btn btn--primary">
                  Voir les trois idées
                </TransitionLink>
              ) : (
                <span className="text-muted">Le raisonnement s'affiche pendant que le lutin réfléchit.</span>
              )
            }
          >
            {/* One line per streamed chunk; its words fade in one after the other. */}
            <div className="reasoning" aria-live="off" ref={reasoningRef} tabIndex={0} aria-label="Texte du raisonnement">
              {reasoning.length === 0 && <span className="text-muted">En attente…</span>}
              {reasoning.map((chunk, i) => (
                <p key={i} className="reasoning__line">
                  {chunk.split(" ").map((w, j) => (
                    <span key={j} className="reasoning__word" style={{ animationDelay: `${j * 35}ms` }}>
                      {w}{" "}
                    </span>
                  ))}
                </p>
              ))}
              {state === "reflexion" && <span className="reasoning__caret" aria-hidden="true" />}
            </div>
          </GlassCard>
        </section>
      </div>
    </main>
  );
}
