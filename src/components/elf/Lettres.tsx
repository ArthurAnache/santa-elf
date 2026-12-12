"use client";
// Letter-by-letter reveal for a title, on first display (member D). Screen readers get the plain
// text once; the letters are decorative copies. Words never break inside. The whole reveal stays
// within 600 ms (--dur-3): the delay between letters shrinks for long titles.
// Reduced motion: the letters are simply shown (globals.css).

const MAX_STEP_MS = 22;
const SPREAD_MS = 380; // last letter starts by then; each letter then takes --dur-1 (200 ms)

export function Lettres({ text, from = 0, total }: { text: string; from?: number; total?: number }) {
  const count = total ?? text.length;
  const step = Math.min(MAX_STEP_MS, SPREAD_MS / Math.max(1, count));
  let k = from;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span className="lettres" aria-hidden="true">
        {text.split(/(\s+)/).map((word, w) =>
          /^\s+$/.test(word) ? (
            <span key={w}>{(k += word.length, word)}</span>
          ) : (
            <span key={w} className="lettres-mot">
              {[...word].map((ch, i) => (
                <span key={i} className="lettre" style={{ animationDelay: `${Math.round((k++) * step)}ms` }}>
                  {ch}
                </span>
              ))}
            </span>
          ),
        )}
      </span>
    </>
  );
}
