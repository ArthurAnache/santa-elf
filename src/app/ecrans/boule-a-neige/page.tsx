"use client";
// Snow globe screen: poetic loading while the image is generated, then the reveal.
// Uses the mock generator; the real one is POST /api/images/snowglobe { cadeau } -> { url }.
// The gift can come from the recommendations screen (?cadeau=...). On reveal, snow falls inside the
// glass and settles at its base.

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import snowglobeFrame from "@/assets/images/snowglobe-frame-photo.webp";
import { MOCK_RECOMMENDATION, SNOWGLOBE_LOADING_LINES, mockGenerateSnowglobe } from "@/mocks";
import { Button } from "@/ui/components";
import { TransitionLink } from "@/ui/transitions";

// Deterministic flake layout for the loading globe (golden-angle scatter).
const FLAKES = Array.from({ length: 24 }, (_, i) => ({
  left: `${8 + ((i * 61.8) % 84)}%`,
  top: `${4 + ((i * 37) % 90)}%`,
  width: `${3 + (i % 4)}px`,
  ["--drift" as string]: `${((i % 5) - 2) * 6}px`,
  animationDuration: `${2.4 + (i % 6) * 0.35}s`,
  animationDelay: `${-(i * 0.23).toFixed(2)}s`,
}));

// Flakes for the reveal: they fall once and rest near the base of the glass.
const SETTLE = Array.from({ length: 28 }, (_, i) => ({
  left: `${10 + ((i * 61.8) % 80)}%`,
  width: `${3 + (i % 3)}px`,
  ["--rest" as string]: `${68 + ((i * 29) % 24)}`,
  animationDuration: `${1.3 + (i % 5) * 0.22}s`,
  animationDelay: `${(i % 7) * 0.06}s`,
}));

type Phase = { kind: "loading"; line: number } | { kind: "ready"; url: string };

export default function SnowglobeScreen() {
  const gifts = MOCK_RECOMMENDATION.propositions.map((p) => p.cadeau);
  const [cadeau, setCadeau] = useState(gifts[0]);
  const [phase, setPhase] = useState<Phase>({ kind: "loading", line: 0 });
  const [run, setRun] = useState(0);
  const lineTimer = useRef<number>(0);

  // Gift chosen on the recommendations screen.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("cadeau");
    if (asked && gifts.includes(asked)) setCadeau(asked);
    // gifts is a constant list from the mocks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    setPhase({ kind: "loading", line: 0 });
    lineTimer.current = window.setInterval(() => {
      setPhase((p) => (p.kind === "loading" ? { kind: "loading", line: (p.line + 1) % SNOWGLOBE_LOADING_LINES.length } : p));
    }, 1400);
    mockGenerateSnowglobe(cadeau).then(({ url }) => {
      if (!alive) return;
      clearInterval(lineTimer.current);
      setPhase({ kind: "ready", url });
    });
    return () => {
      alive = false;
      clearInterval(lineTimer.current);
    };
  }, [cadeau, run]);

  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Boule à neige</span>
        <h1>Le cadeau, sous la neige</h1>
        <p className="screen__lead">Choisis une idée : le lutin la dessine dans une boule à neige.</p>
      </header>

      <div className="row" role="radiogroup" aria-label="Cadeau à dessiner">
        {gifts.map((g) => (
          <Button key={g} variant={g === cadeau ? "primary" : "secondary"} role="radio" aria-checked={g === cadeau} onClick={() => setCadeau(g)}>
            {g}
          </Button>
        ))}
      </div>

      <section className="globe" aria-label="Révélation de la boule à neige">
        <div className={`globe__stage globe__stage--${phase.kind}`}>
          {phase.kind === "loading" ? (
            <div className="globe__loading" aria-busy="true">
              <div className="globe__glass" aria-hidden="true">
                <Image src={snowglobeFrame} alt="" fill sizes="(max-width: 480px) 70vw, 330px" className="globe__photo" />
                {FLAKES.map((f, i) => (
                  <span key={i} className="globe__flake" style={f} />
                ))}
              </div>
              <p className="globe__line" aria-live="polite" key={phase.line}>
                {SNOWGLOBE_LOADING_LINES[phase.line]}
              </p>
            </div>
          ) : (
            <figure className="globe__result">
              <div className="globe__result-art">
                {/* Data URL from the mock: next/image adds nothing here. */}
                <img src={phase.url} alt={`Boule à neige : ${cadeau}`} width={340} height={374} />
                <div className="globe__settle" aria-hidden="true">
                  {SETTLE.map((f, i) => (
                    <span key={i} className="globe__settle-flake" style={f} />
                  ))}
                </div>
              </div>
              <figcaption>
                <span className="badge">Image de démonstration</span>
              </figcaption>
            </figure>
          )}
        </div>
        <div className="row globe__actions">
          <Button variant="secondary" disabled={phase.kind === "loading"} onClick={() => setRun((r) => r + 1)}>
            Refaire neiger
          </Button>
          {phase.kind === "ready" && (
            <TransitionLink href="/ecrans/carte" className="btn btn--primary">
              Suivre le traîneau
            </TransitionLink>
          )}
        </div>
      </section>
    </main>
  );
}
