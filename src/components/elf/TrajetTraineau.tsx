"use client";
// Journey map (member D): the steps of the gift are stops on a snowy route, and the sleigh carries
// the user from card to card.
// - When a new step becomes available, the sleigh flies to its stop and the page scrolls to its card.
// - Clicking a stop (a real button) takes the user back to that card; the sleigh follows.
// - When the user scrolls, the sleigh follows the card being read.
// Motion: the sleigh moves along the SVG path with transform only, --dur-3 (600 ms) per stop, at most
// three stops' worth; a sparkle trail follows it while it moves. Reduced motion: it jumps, no trail,
// and the page scrolls without animation.
// Data flow stays in VoiceElf.tsx: this component only reads which steps exist and which are done.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cssMs, prefersReducedMotion } from "@/ui/motion";

export type Etape = { label: string; ancre: string; disponible: boolean; faite: boolean };

// Stops in the 1000 x 120 frame of the map.
const STOPS = [
  { x: 70, y: 82 },
  { x: 285, y: 44 },
  { x: 500, y: 84 },
  { x: 715, y: 46 },
  { x: 930, y: 80 },
];
const TRAIL = [10, 20, 30, 40, 50, 60]; // px behind the sleigh along the route
// Rest of the route around the stops, so the sleigh comes from the North Pole and ends at the door.
const START = { x: 10, y: 98 };
const END = { x: 990, y: 92 };

/** Smooth curve through the points (Catmull-Rom converted to cubic Béziers). */
function smoothPath(pts: { x: number; y: number }[]) {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x},${p2.y}`;
  }
  return d;
}
const ROUTE = smoothPath([START, ...STOPS, END]);

type Pose = { x: number; y: number; a: number; len: number };

export function TrajetTraineau({ etapes }: { etapes: Etape[] }) {
  const path = useRef<SVGPathElement>(null);
  const stopLen = useRef<number[]>([]);
  const [ici, setIci] = useState(0); // stop where the sleigh is (or is going)
  const [pose, setPose] = useState<Pose>({ x: STOPS[0].x, y: STOPS[0].y, a: 0, len: 0 });
  const [trail, setTrail] = useState<{ x: number; y: number }[]>([]);
  const lenNow = useRef(0);
  const scrolling = useRef(0); // time until which scroll events come from us
  const navRef = useRef<HTMLElement>(null);
  const derniere = useMemo(() => etapes.reduce((m, e, i) => (e.disponible ? i : m), -1), [etapes]);

  // Length along the route of each stop (closest sample), computed once.
  useEffect(() => {
    const p = path.current;
    if (!p) return;
    const total = p.getTotalLength();
    stopLen.current = STOPS.map((s) => {
      let best = 0;
      let bestD = Infinity;
      for (let l = 0; l <= total; l += 2) {
        const q = p.getPointAtLength(l);
        const d = (q.x - s.x) ** 2 + (q.y - s.y) ** 2;
        if (d < bestD) [best, bestD] = [l, d];
      }
      return best;
    });
    const l0 = stopLen.current[0];
    lenNow.current = l0;
    setPose(poseAt(p, l0));
  }, []);

  // Fly the sleigh to the current stop.
  useEffect(() => {
    const p = path.current;
    const to = stopLen.current[ici];
    if (!p || to === undefined) return;
    const from = lenNow.current;
    if (prefersReducedMotion() || from === to) {
      lenNow.current = to;
      setPose(poseAt(p, to));
      setTrail([]);
      return;
    }
    const hops = Math.min(3, Math.max(1, Math.abs(ici - closestStop(stopLen.current, from))));
    const duration = cssMs("--dur-3", 600) * hops;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; // ease in-out: lifts off, lands softly
      lenNow.current = from + (to - from) * e;
      setPose(poseAt(p, lenNow.current));
      const dir = to < from ? 1 : -1;
      setTrail(k < 1 ? TRAIL.map((b) => p.getPointAtLength(Math.max(0, lenNow.current + dir * b))) : []);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ici]);

  const aller = useCallback(
    (i: number, defiler: boolean) => {
      setIci(i);
      if (!defiler) return;
      const card = document.getElementById(etapes[i].ancre);
      if (!card) return;
      // Target computed here rather than with scrollIntoView: the card lands just below the sticky map.
      const bar = navRef.current?.getBoundingClientRect();
      const offset = (bar ? bar.height : 0) + 22;
      const top = Math.max(0, card.getBoundingClientRect().top + window.scrollY - offset);
      scrolling.current = performance.now() + 1200;
      window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    },
    [etapes],
  );

  // A new step appeared: the sleigh takes the user there.
  const vue = useRef(-1);
  useEffect(() => {
    if (derniere > vue.current) {
      const premiere = vue.current === -1;
      vue.current = derniere;
      if (derniere >= 0) aller(derniere, !premiere || derniere > 0);
    }
  }, [derniere, aller]);

  // The user scrolls: the sleigh follows the card being read (the one crossing the upper third).
  useEffect(() => {
    const cards = etapes.map((e) => document.getElementById(e.ancre)).filter((c): c is HTMLElement => !!c);
    if (cards.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (performance.now() < scrolling.current) return;
        const seen = entries.filter((e) => e.isIntersecting).map((e) => etapes.findIndex((s) => s.ancre === e.target.id));
        if (seen.length > 0) setIci(Math.max(...seen));
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [etapes]);

  return (
    <nav className="trajet" aria-label="Étapes du trajet" ref={navRef}>
      <svg className="trajet-carte" viewBox="0 0 1000 120" aria-hidden="true">
        <path className="trajet-colline" d="M0,120 L0,104 C120,92 220,112 340,102 C470,90 560,114 690,104 C800,96 900,112 1000,100 L1000,120 Z" />
        {[150, 400, 610, 830].map((x, k) => (
          <path key={x} className="trajet-sapin" d={`M${x},${100 - (k % 2) * 4} l9,-22 l9,22 Z`} />
        ))}
        <path ref={path} className="trajet-route" d={ROUTE} />
        <path className="trajet-route-faite" d={ROUTE} style={{ strokeDasharray: `${pose.len} 4000` }} />
        {trail.map((t, k) => (
          <circle key={k} className="trajet-etincelle" cx={t.x} cy={t.y - 3 + (k % 2) * 6} r={3 - k * 0.38} opacity={0.95 - k * 0.14} />
        ))}
        <g transform={`translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${pose.a.toFixed(1)})`}>
          <g className="trajet-traineau" transform="translate(-24 -27)">
            <path d="M4,24 H42 Q48,24 48,18" fill="none" stroke="#f4f8ff" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M8,10 H38 L44,22 H12 Z" fill="#c0392b" />
            <path d="M8,10 H38" stroke="#f9d98f" strokeWidth="2.6" strokeLinecap="round" />
            <rect x="18" y="0" width="12" height="10" rx="2" fill="#1f4d3a" />
            <rect x="22.8" y="0" width="2.4" height="10" fill="#f5c25b" />
          </g>
        </g>
      </svg>
      <ol className="trajet-arrets">
        {etapes.map((e, i) => (
          <li key={e.label} style={{ left: `${STOPS[i].x / 10}%`, top: `${(STOPS[i].y / 120) * 100}%` }}>
            <button
              type="button"
              className={`trajet-arret ${e.faite ? "faite" : ""} ${i === ici ? "ici" : ""}`}
              disabled={!e.disponible}
              aria-current={i === ici ? "step" : undefined}
              onClick={() => aller(i, true)}
            >
              <span className="trajet-point" aria-hidden="true" />
              <span className="trajet-nom">
                {e.label}
                <span className="sr-only">{e.faite ? " (faite)" : e.disponible ? " (en cours)" : " (à venir)"}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Point of the route at a length, with the slope (kept gentle) so the sleigh follows the hills. */
function poseAt(p: SVGPathElement, len: number): Pose {
  const a = p.getPointAtLength(len);
  const b = p.getPointAtLength(Math.min(p.getTotalLength(), len + 1));
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return { x: a.x, y: a.y, a: Math.max(-28, Math.min(28, angle)), len };
}

function closestStop(lens: number[], len: number) {
  let best = 0;
  lens.forEach((l, i) => {
    if (Math.abs(l - len) < Math.abs(lens[best] - len)) best = i;
  });
  return best;
}
