"use client";
// Snow globe reveal. While the image is generated, a poetic line changes every 2.2 s.

import { useEffect, useState } from "react";

const PHRASES = [
  "On secoue doucement la boule…",
  "Les flocons cherchent leur place…",
  "Un lutin peint les derniers reflets…",
  "Le verre se souvient de l'hiver…",
  "Encore un souffle de magie…",
];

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
              <img src={url} alt={`Boule à neige contenant : ${cadeau ?? "le cadeau"}`} />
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
              <h2>{cadeau}</h2>
              <p className="sous-titre">Une image imaginée pour vous, pas une photo du produit.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
