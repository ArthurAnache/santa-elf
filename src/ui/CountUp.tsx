"use client";
// A euro amount that counts up to its value once, on mount. Screen readers get the final value only.
// Width is reserved for the final text (tabular figures), so counting never shifts the layout.
// Under reduced motion the final value shows at once.

import { useEffect, useState } from "react";
import { formatEur } from "@/lib/money";
import { useReducedMotion } from "./useReducedMotion";

const DURATION_MS = 700;
const START_SHARE = 0.82;

export function CountUp({ value, className }: { value: number; className?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    let raf = 0;
    const from = value * START_SHARE;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      // Whole cents on every frame; the last frame is the exact value.
      setShown(t < 1 ? Math.round((from + (value - from) * eased) * 100) / 100 : value);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  const final = formatEur(value);
  return (
    <span className={`count-up ${className ?? ""}`} style={{ minWidth: `${final.length}ch` }}>
      <span aria-hidden="true">{formatEur(shown)}</span>
      <span className="visually-hidden">{final}</span>
    </span>
  );
}
