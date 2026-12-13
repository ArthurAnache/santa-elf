"use client";
// Festive background of the page (member D), under the snow and the cards:
// - a slow aurora (two pre-blurred gradients that drift: transform only),
// - twinkling stars (opacity only),
// - a soft bokeh layer that follows the pointer a little (fine pointer only),
// - sparkles behind the cursor (fine pointer only, capped by device, drawn only while some are alive).
// Everything sits below the cards (z-index 0), so no effect can hide a price, a source, a date or Valider.
// Reduced motion: no pointer effects, and the CSS stops every loop (globals.css, "Ambiance").
// Hidden tab: <html data-onglet-cache> pauses the CSS loops; the sparkle loop stops by itself.

import { useEffect, useRef } from "react";
import { deviceFlakeCap, readDeviceHints } from "@/ui/snow";
import { prefersReducedMotion } from "@/ui/motion";

// Deterministic star field (no hydration mismatch).
const STARS = Array.from({ length: 46 }, (_, i) => ({
  left: `${(i * 61.8) % 100}%`,
  top: `${(i * 37.3) % 62}%`,
  size: 1 + (i % 3) * 0.7,
  delay: `${-((i * 0.53) % 4).toFixed(2)}s`,
  period: `${3 + (i % 5) * 0.8}s`,
}));
const BOKEH = [
  { left: "12%", top: "18%", size: 180, tint: "or" },
  { left: "78%", top: "12%", size: 240, tint: "neige" },
  { left: "64%", top: "58%", size: 160, tint: "or" },
  { left: "24%", top: "70%", size: 220, tint: "baie" },
  { left: "88%", top: "80%", size: 140, tint: "sapin" },
];

type Spark = { x: number; y: number; vx: number; vy: number; life: number; r: number };
const SPARK_LIFE_MS = 600; // --dur-3

export function Ambiance() {
  const bokeh = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const onVisibility = () => {
      if (document.hidden) root.setAttribute("data-onglet-cache", "");
      else root.removeAttribute("data-onglet-cache");
    };
    document.addEventListener("visibilitychange", onVisibility);

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine || prefersReducedMotion()) {
      return () => document.removeEventListener("visibilitychange", onVisibility);
    }

    // Sparkles: a quarter of the snow cap for this device (22 to 55).
    const max = Math.round(deviceFlakeCap(readDeviceHints()) / 4);
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    let sparks: Spark[] = [];
    let raf = 0;
    let last = 0;
    let px = 0;
    let py = 0;
    let bokehFrame = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = window.innerWidth * dpr;
      c.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (now: number) => {
      const dt = Math.min(48, now - (last || now));
      last = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      sparks = sparks.filter((s) => (s.life -= dt) > 0);
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const k = s.life / SPARK_LIFE_MS;
        ctx.globalAlpha = k;
        ctx.fillStyle = k > 0.5 ? "#fff6dc" : "#f5c25b";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.5 + k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = sparks.length > 0 && !document.hidden ? requestAnimationFrame(draw) : 0;
      if (!raf) last = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const moved = Math.hypot(e.clientX - px, e.clientY - py);
      px = e.clientX;
      py = e.clientY;
      if (moved > 6 && sparks.length < max) {
        sparks.push({
          x: e.clientX + (Math.random() - 0.5) * 6,
          y: e.clientY + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.04,
          vy: 0.02 + Math.random() * 0.03,
          life: SPARK_LIFE_MS,
          r: 1 + Math.random() * 1.6,
        });
        if (!raf) raf = requestAnimationFrame(draw);
      }
      // Bokeh drifts up to 14 px against the pointer, once per frame.
      if (!bokehFrame) {
        bokehFrame = requestAnimationFrame(() => {
          bokehFrame = 0;
          const dx = (px / window.innerWidth - 0.5) * -28;
          const dy = (py / window.innerHeight - 0.5) * -28;
          bokeh.current?.style.setProperty("transform", `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`);
        });
      }
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(bokehFrame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="ambiance" aria-hidden="true">
      <div className="aurore">
        <span className="aurore-voile aurore-voile--1" />
        <span className="aurore-voile aurore-voile--2" />
      </div>
      <div className="etoiles">
        {STARS.map((s, i) => (
          <span key={i} style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay, animationDuration: s.period }} />
        ))}
      </div>
      <div className="bokeh" ref={bokeh}>
        {BOKEH.map((b, i) => (
          <span key={i} className={`bokeh-${b.tint}`} style={{ left: b.left, top: b.top, width: b.size, height: b.size }} />
        ))}
      </div>
      <canvas ref={canvas} className="etincelles-curseur" />
    </div>
  );
}
