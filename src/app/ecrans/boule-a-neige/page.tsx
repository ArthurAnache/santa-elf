"use client";
// Snow globe screen: poetic loading while the image is generated, then the reveal.
// The gift comes from the voice, from the recommendations screen (?cadeau=...) or from the buttons
// here; each choice runs the same tools as the voice (snow globe, then price comparison).
// The image comes from POST /api/images/snowglobe { cadeau } -> { url } (Grok image). If generation
// fails, the tool answers with member D's drawing, and the screen labels it "Demo image".
// On reveal, snow falls inside the glass and settles at its base.

import Image from "next/image";
import { useEffect, useState } from "react";
import snowglobeFrame from "@/assets/images/snowglobe-frame-photo.webp";
import { SNOWGLOBE_LOADING_LINES } from "@/mocks";
import { useElfSession } from "@/session/ElfSession";
import { Button } from "@/ui/components";
import { TransitionLink } from "@/ui/transitions";
import { SCREEN, Waiting, useIdeaFromUrl } from "../wiring";

/** The loading phrases stay at least this long, so a globe that is ready at once is still revealed. */
const STAGE_MIN_MS = 4200;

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

// The last image revealed, kept across visits to this tab: a globe already seen shows at once,
// a new one always goes through the loading phrases, even when it was ready before the screen opened.
let revealed: string | null = null;

export default function SnowglobeScreen() {
  useIdeaFromUrl();
  const { story, isRunning, chooseIdea, actionError } = useElfSession();
  const gifts = story.recommendation?.propositions.map((p) => p.cadeau) ?? [];
  const generating = isRunning("generer_boule_a_neige");
  const comparing = isRunning("comparer_prix");
  const { url } = story.globe;
  // The gift being drawn: the one just picked here, until the story names it.
  const [picked, setPicked] = useState<string | null>(null);
  const cadeau = generating && picked ? picked : story.globe.cadeau;

  // What the stage shows. A new globe, and "Make it snow again", go through the loading phrases first.
  const [shown, setShown] = useState<string | null>(url === revealed ? url : null);
  const [run, setRun] = useState(0);
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (!url) return setShown(null);
    if (url === shown) return;
    const t = window.setTimeout(() => {
      revealed = url;
      setShown(url);
    }, STAGE_MIN_MS);
    return () => window.clearTimeout(t);
    // shown is read, not watched: this runs when the image or the replay count changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, run]);
  const loading = generating || !url || shown !== url;
  useEffect(() => {
    if (!loading) return;
    setLine(0);
    const t = window.setInterval(() => setLine((i) => (i + 1) % SNOWGLOBE_LOADING_LINES.length), 1400);
    return () => window.clearInterval(t);
  }, [loading]);

  if (!cadeau && !generating) {
    return (
      <Waiting eyebrow="Snow globe" title="The gift, under the snow" href={SCREEN.ideas} cta="See the ideas">
        Pick one of the three ideas: the elf draws it inside a snow globe.
      </Waiting>
    );
  }
  function pick(g: string) {
    setPicked(g);
    void chooseIdea(g);
  }
  // Member D's drawing (an SVG data URL) is the placeholder; the settling flakes match its glass.
  const placeholder = !!shown && shown.startsWith("data:image/svg+xml");

  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">Snow globe</span>
        <h1>The gift, under the snow</h1>
        <p className="screen__lead">Pick an idea: the elf draws it inside a snow globe.</p>
      </header>

      <div className="row" role="radiogroup" aria-label="Gift to draw">
        {(gifts.includes(cadeau ?? "") || !cadeau ? gifts : [cadeau, ...gifts]).map((g) => (
          <Button key={g} variant={g === cadeau ? "primary" : "secondary"} role="radio" aria-checked={g === cadeau} disabled={generating || comparing} onClick={() => pick(g)}>
            {g}
          </Button>
        ))}
      </div>

      <section className="globe" aria-label="Snow globe reveal">
        <div className={`globe__stage globe__stage--${loading ? "loading" : "ready"}`}>
          {loading || !shown ? (
            <div className="globe__loading" aria-busy="true">
              <div className="globe__glass" aria-hidden="true">
                <Image src={snowglobeFrame} alt="" fill sizes="(max-width: 480px) 70vw, 330px" className="globe__photo" />
                {FLAKES.map((f, i) => (
                  <span key={i} className="globe__flake" style={f} />
                ))}
              </div>
              <p className="globe__line" aria-live="polite" key={line}>
                {SNOWGLOBE_LOADING_LINES[line]}
              </p>
            </div>
          ) : (
            <figure className="globe__result">
              <div className="globe__result-art">
                {/* A data URL or a generated image: next/image adds nothing here. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shown} alt={`Snow globe: ${cadeau}`} width={340} height={374} />
                {placeholder && (
                  <div className="globe__settle" aria-hidden="true">
                    {SETTLE.map((f, i) => (
                      <span key={i} className="globe__settle-flake" style={f} />
                    ))}
                  </div>
                )}
              </div>
              <figcaption>
                <span className="badge">{placeholder ? "Demo image" : "Image imagined by the elf, not a photo of the product"}</span>
              </figcaption>
            </figure>
          )}
        </div>
        {actionError && <p className="confirm__error" role="alert">{actionError}</p>}
        <div className="row globe__actions">
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => {
              setShown(null);
              setRun((n) => n + 1);
            }}
          >
            Make it snow again
          </Button>
          {!loading && (
            <>
              <TransitionLink href={SCREEN.map} className="btn btn--primary">
                Follow the sleigh
              </TransitionLink>
              <TransitionLink href={SCREEN.prices} className="btn btn--secondary">
                {comparing ? "Comparing prices…" : "Compare prices"}
              </TransitionLink>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
