"use client";
// Snow globe reveal. While the image is generated, a poetic line changes every 2.2 s.

import { useEffect, useState } from "react";
import { Lettres } from "./Lettres";

const PHRASES = [
  "On secoue doucement la boule…",
  "Les flocons cherchent leur place…",
  "Un lutin peint les derniers reflets…",
  "Le verre se souvient de l'hiver…",
  "Encore un souffle de magie…",
];

// Gold glitter that falls once inside the glass after the image appears, and rests at the bottom.
// Each speck falls to its own resting depth (--repos, 0..1 of the glass): transform and opacity only.
const GLITTER = Array.from({ length: 26 }, (_, i) => ({
  left: `${14 + ((i * 61.8) % 72)}%`,
  size: 2 + (i % 3),
  repos: (0.72 + ((i * 29) % 20) / 100).toFixed(2),
  delay: `${200 + (i % 9) * 45}ms`,
  gold: i % 3 !== 0,
}));

export function SnowGlobe({ url, cadeau, loading }: { url: string | null; cadeau: string | null; loading: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setI((x) => (x + 1) % PHRASES.length), 2200);
    return () => clearInterval(t);
  }, [loading]);

  return (
    <section className="carte" aria-label="Boule à neige" aria-busy={loading}>
      <span className="etiquette">Boule à neige</span>
      <div className="boule-zone">
        <div className="boule">
          <div className="verre">
            {url && !loading ? (
              <>
                <img src={url} alt={`Boule à neige contenant : ${cadeau ?? "le cadeau"}`} />
                <span className="paillettes" aria-hidden="true">
                  {GLITTER.map((g, k) => (
                    <span
                      key={k}
                      className={g.gold ? "or" : ""}
                      style={{ left: g.left, width: g.size, height: g.size, animationDelay: g.delay, ["--repos" as string]: g.repos }}
                    />
                  ))}
                </span>
              </>
            ) : (
              <div className="flocons-boule" aria-hidden="true">
                {Array.from({ length: 18 }, (_, k) => (
                  <span
                    key={k}
                    style={{ left: `${(k * 53) % 190}px`, animationDelay: `${(k * 0.37) % 3}s`, ["--dx" as string]: `${((k * 17) % 40) - 20}px` }}
                  />
                ))}
              </div>
            )}
          </div>
          <div className="socle" />
        </div>
        <div>
          {loading ? (
            <p className="poetique" key={i}>{PHRASES[i]}</p>
          ) : (
            <>
              <h2>{cadeau && <Lettres key={cadeau} text={cadeau} />}</h2>
              <p className="sous-titre">Une image imaginée pour vous, pas une photo du produit.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
