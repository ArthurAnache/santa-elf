"use client";
// Conversation screen: live transcript, voice state, Grok reasoning filling in.
// Reads the live session: voice state and transcript from useRealtimeElf, reasoning from the
// recommendation stream. "Replay the demo" plays the same tools without the microphone.
// The speaking elf follows an audio level: a synthetic one (mockLevel) while the elf speaks, because
// member A's hook has no analyser on the elf's audio stream yet.

import { useEffect, useMemo, useRef } from "react";
import { useElfSession } from "@/session/ElfSession";
import { Button, GlassCard } from "@/ui/components";
import { Elf } from "@/ui/Elf";
import { useReducedMotion } from "@/ui/useReducedMotion";
import { TransitionLink } from "@/ui/transitions";
import { ELF_STATE_LABEL } from "@/ui/voice-state";
import { ProfileSimCard } from "../extras";

/** Synthetic speech envelope, 0..1: syllables (fast) inside phrases (slow). */
const mockLevel = (t: number) => Math.max(0, Math.min(1, 0.45 + 0.4 * Math.sin(t * 13) * Math.abs(Math.sin(t * 2.3)) + 0.12 * Math.sin(t * 31)));

export default function ConversationScreen() {
  const reduced = useReducedMotion();
  const { voice, story, isRunning, replay } = useElfSession();
  const state = voice.state;
  const lines = voice.lines;
  const live = state !== "inactif" && state !== "erreur";
  const thinking = isRunning("recommander_cadeaux");
  // The stream sends one sentence at a time: one line per sentence, as the screen was designed.
  const reasoning = useMemo(() => story.reasoning.split(/(?<=[.!?…])\s+/).filter((s) => s.trim() !== ""), [story.reasoning]);
  const done = !!story.recommendation && !thinking;
  const elfRef = useRef<HTMLDivElement>(null);
  const transcriptRef = useRef<HTMLOListElement>(null);
  const reasoningRef = useRef<HTMLDivElement>(null);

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
  }, [lines, reasoning]);

  return (
    <main className="screen convo">
      <header className="screen__head">
        <span className="eyebrow">Conversation</span>
        <h1>Let's look together</h1>
      </header>

      <div className="convo__grid">
        <aside className="convo__elf" aria-label="Elf status">
          <div ref={elfRef} className="convo__elf-figure">
            <Elf pose={live ? state : "repos"} size={200} driven title={`The elf: ${ELF_STATE_LABEL[state]}`} />
          </div>
          <p className={`state-pill state-pill--${state}`} role="status">
            <span className="state-pill__dot" aria-hidden="true" />
            {ELF_STATE_LABEL[state]}
          </p>
          {live ? (
            <Button variant="secondary" onClick={voice.stop}>Hang up</Button>
          ) : (
            <Button variant="primary" onClick={voice.start}>Talk to me</Button>
          )}
          <Button variant="secondary" onClick={() => void replay()}>
            Replay the demo
          </Button>
          {voice.error && <p className="confirm__error" role="alert">{voice.error}</p>}
          {voice.mockTools.length > 0 && <p className="demo-banner" role="note">Placeholder used for: {voice.mockTools.join(", ")}</p>}
        </aside>

        <section className="convo__transcript glass-card" aria-label="Live transcript">
          <h2 className="convo__title">Transcript</h2>
          <ol className="transcript" ref={transcriptRef} tabIndex={0} aria-label="Conversation lines">
            {lines.length === 0 && (
              <li className="text-muted">The conversation appears here. The elf first says that it is an AI.</li>
            )}
            {lines.map((l) => (
              <li key={l.id} className={`transcript__line transcript__line--${l.role}`}>
                <span className="transcript__who">{l.role === "lutin" ? "Elf" : "You"}</span>
                <p>
                  {l.texte}
                  {l.interrompu && <em className="transcript__cut"> (interrupted)</em>}
                </p>
              </li>
            ))}
            {state === "ecoute" && (
              <li className="transcript__line transcript__line--utilisateur transcript__line--pending" aria-hidden="true">
                <span className="transcript__who">You</span>
                <p className="typing"><span /><span /><span /></p>
              </li>
            )}
          </ol>
        </section>

        <section className="convo__reasoning" aria-label="Grok's reasoning">
          {story.profileSim && <ProfileSimCard sim={story.profileSim} />}
          <GlassCard
            title={
              <span className="row">
                Grok's reasoning
                {thinking && <span className="live-dot" aria-label="in progress" />}
              </span>
            }
            footer={
              done ? (
                <TransitionLink href="/ecrans/recommandations" className="btn btn--primary">
                  See the three ideas
                </TransitionLink>
              ) : (
                <span className="text-muted">The reasoning appears while the elf is thinking.</span>
              )
            }
          >
            {/* One line per streamed sentence; its words fade in one after the other. */}
            <div className="reasoning" aria-live="off" ref={reasoningRef} tabIndex={0} aria-label="Reasoning text">
              {reasoning.length === 0 && <span className="text-muted">Waiting…</span>}
              {reasoning.map((chunk, i) => (
                <p key={i} className="reasoning__line">
                  {chunk.split(" ").map((word, j) => (
                    <span key={j} className="reasoning__word" style={{ animationDelay: `${j * 35}ms` }}>
                      {word}{" "}
                    </span>
                  ))}
                </p>
              ))}
              {thinking && <span className="reasoning__caret" aria-hidden="true" />}
            </div>
          </GlassCard>
        </section>
      </div>
    </main>
  );
}
