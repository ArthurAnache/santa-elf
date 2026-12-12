"use client";
// Map screen: the sled glides toward the parcel along the delivery steps, over the --texture-map
// base layer, leaving a short trail of sparkles; the remaining route is an animated dash.
// "See the cart" first brings the sled to the parcel, then opens the cart (transition map-cart).
// Under reduced motion the sled is placed at its step with no glide, trail or dash movement.
// The steps come from the live session (journey.ts): the cart's real status and the two dates the
// offer gives. The map illustrates them; it does not track a parcel.

import { useEffect, useMemo, useRef, useState } from "react";
import { useElfSession } from "@/session/ElfSession";
import { cartOfShownProduct } from "@/session/story";
import { Button, SourceTag } from "@/ui/components";
import { formatDay, formatDayLong } from "@/ui/format";
import { TransitionLink } from "@/ui/transitions";
import { useReducedMotion } from "@/ui/useReducedMotion";
import { SCREEN, Waiting } from "../wiring";
import { type Journey, journeyOf } from "./journey";

const GLIDE_MS = 3200;
/** Sled to the parcel before the cart opens; with the 380 ms cart entrance, under 600 ms. */
const ARRIVE_MS = 200;
const TRAIL = [14, 28, 42, 56, 70, 84];
type Pt = { x: number; y: number };

/** Smooth curve through the points (Catmull-Rom converted to cubic Béziers). */
function smoothPath(p: Pt[]): string {
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`;
  }
  return d;
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export default function MapScreen() {
  const { story, isRunning } = useElfSession();
  const trip = journeyOf(story);
  if (!trip) {
    return (
      <Waiting eyebrow="The journey" title="The sleigh is still at the North Pole" href={SCREEN.prices} cta="See the prices">
        {isRunning("comparer_prix") ? "The elf is comparing prices: the journey follows." : "Once an offer is chosen, its journey is drawn here."}
      </Waiting>
    );
  }
  return <JourneyMap trip={trip} hasCart={!!cartOfShownProduct(story)} />;
}

function JourneyMap({ trip, hasCart }: { trip: Journey; hasCart: boolean }) {
  const { prepareCart } = useElfSession();
  const route = trip.steps;
  const reduced = useReducedMotion();
  const pathRef = useRef<SVGPathElement>(null);
  const [sled, setSled] = useState<{ x: number; y: number; angle: number; traveled: number } | null>(null);
  const [total, setTotal] = useState(1);
  const [run, setRun] = useState(0);
  const placeRef = useRef<((l: number) => void) | null>(null);
  const traveledRef = useRef(0);
  const [gliding, setGliding] = useState(false);
  const d = useMemo(() => smoothPath(route), [route]);
  const current = trip.current;
  const arrival = route.at(-1)!;

  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    setTotal(len);
    // Length along the path of the current step: closest sample to its point.
    const target = route[current];
    let best = 0;
    let bestDist = Infinity;
    for (let s = 0; s <= 400; s++) {
      const l = (s / 400) * len;
      const p = path.getPointAtLength(l);
      const dist = Math.hypot(p.x - target.x, p.y - target.y);
      if (dist < bestDist) [best, bestDist] = [l, dist];
    }
    const place = (l: number) => {
      const p = path.getPointAtLength(l);
      const q = path.getPointAtLength(Math.min(len, l + 1));
      traveledRef.current = l;
      setSled({ x: p.x, y: p.y, angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI, traveled: l });
    };
    placeRef.current = place;
    if (reduced) {
      place(best);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    setGliding(true);
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / GLIDE_MS);
      place(best * ease(t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setGliding(false);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setGliding(false);
    };
  }, [reduced, run, current, route]);

  /** Glide the sled to the parcel (end of the route). Resolves when it arrives. */
  function arriveAtParcel(): Promise<void> {
    const path = pathRef.current;
    const place = placeRef.current;
    if (!path || !place) return Promise.resolve();
    const from = traveledRef.current;
    const to = path.getTotalLength();
    setGliding(true);
    return new Promise((resolve) => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / ARRIVE_MS);
        place(from + (to - from) * ease(t));
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  const pointAt = (l: number) => pathRef.current?.getPointAtLength(Math.max(0, l));
  const moving = !reduced && gliding && sled !== null;

  return (
    <main className="screen">
      <header className="screen__head">
        <span className="eyebrow">The journey</span>
        <h1>The sleigh's road</h1>
        <p className="screen__lead">
          Estimated arrival: <strong>{formatDayLong(trip.arrival)}</strong> if you order today. Last day to order and
          still arrive on time: {formatDay(trip.offre.date_limite_commande)}.
        </p>
      </header>

      <div className="map">
        <figure className="map__figure glass-card">
          <svg viewBox="0 0 1000 560" className="map__svg" role="img" aria-label={`Journey map: step ${current + 1} of ${route.length}, ${route[current].label}`}>
            <path ref={pathRef} d={d} className="map__route" />
            <path d={d} className="map__route-done" style={{ strokeDasharray: total, strokeDashoffset: total - (sled?.traveled ?? 0) }} />

            {route.map((s, i) => (
              <g key={s.id} className={`map__stop map__stop--${i < current ? "done" : i === current ? "current" : "next"}`}>
                <circle cx={s.x} cy={s.y} r={i === current ? 11 : 8} />
                <text x={s.x} y={s.y + 34} textAnchor="middle">{s.lieu}</text>
              </g>
            ))}

            {/* Parcel at the arrival point */}
            <g className="map__parcel" transform={`translate(${arrival.x + 18} ${arrival.y - 34})`}>
              <rect width="36" height="30" rx="4" fill="#c0392b" />
              <rect x="15" width="6" height="30" fill="#f5c25b" />
              <rect y="9" width="36" height="6" fill="#f5c25b" />
            </g>

            {/* Sparkle trail behind the sled */}
            {moving && (
              <g className="map__trail" aria-hidden="true">
                {TRAIL.map((back, k) => {
                  const pt = sled.traveled - back > 0 ? pointAt(sled.traveled - back) : undefined;
                  return pt ? (
                    <circle key={back} cx={pt.x} cy={pt.y - 6 + (k % 2) * 10} r={3.2 - k * 0.4} className="map__spark" fillOpacity={0.9 - k * 0.13} style={{ animationDelay: `${k * 90}ms` }} />
                  ) : null;
                })}
              </g>
            )}

            {sled && (
              <g transform={`translate(${sled.x} ${sled.y}) rotate(${sled.angle})`} className="map__sled">
                <g transform="scale(1.3) translate(-30 -26)">
                  <path d="M6 22h40c6 0 10-6 10-12" fill="none" stroke="#f5c25b" strokeWidth="3" strokeLinecap="round" />
                  <path d="M10 8h30l6 14H14z" fill="#c0392b" />
                  <path d="M10 8h30" stroke="#f9d98f" strokeWidth="3" strokeLinecap="round" />
                  <rect x="20" y="0" width="12" height="9" rx="2" fill="#1f4d3a" />
                  <rect x="25" y="0" width="2.5" height="9" fill="#f5c25b" />
                </g>
              </g>
            )}
          </svg>
          <figcaption className="text-muted map__caption">Illustrative map: places are not to scale, and it is not parcel tracking.</figcaption>
        </figure>

        <aside className="glass-card map__steps" aria-label="Journey steps">
          <ol className="steps">
            {route.map((s, i) => {
              const status = i < current ? "done" : i === current ? "current" : "next";
              return (
                <li key={s.id} className={`steps__item steps__item--${status}`} aria-current={status === "current" ? "step" : undefined}>
                  <span className="steps__mark" aria-hidden="true" />
                  <div>
                    <p className="steps__label">{s.label}</p>
                    <p className="steps__meta">
                      {s.lieu}
                      {s.date && ` · ${formatDay(s.date)}${s.dateNote ? ` ${s.dateNote}` : ""}`}
                      <span className="visually-hidden">
                        {status === "done" ? " (done)" : status === "current" ? " (in progress)" : " (coming up)"}
                      </span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="steps__note">
            Dates from the merchant's published delivery time. The elf prepares; you confirm, and you order on the merchant's site.
          </p>
          <SourceTag sourceNom={trip.offre.source_nom} dateReleveIso={trip.offre.date_releve_iso} />
          {/* Without a cart yet, the click prepares one from the retained offer (never a validation). */}
          <TransitionLink href="/ecrans/panier" className="btn btn--primary btn--block" before={arriveAtParcel} onClick={() => { if (!hasCart) void prepareCart(); }}>
            See the cart
          </TransitionLink>
          {!reduced && (
            <Button variant="secondary" onClick={() => setRun((r) => r + 1)}>
              Replay the journey
            </Button>
          )}
        </aside>
      </div>
    </main>
  );
}
