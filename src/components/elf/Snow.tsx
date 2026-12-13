"use client";
// Falling snow on a canvas. Stops completely when the user prefers reduced motion, pauses while the
// tab is hidden, and draws no more flakes than the device can afford (deviceFlakeCap, src/ui/snow.ts).

import { useEffect, useRef } from "react";
import { deviceFlakeCap, readDeviceHints } from "@/ui/snow";

type Flake = { x: number; y: number; r: number; vy: number; vx: number; phase: number; alpha: number };

export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let flakes: Flake[] = [];
    let frame = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(Math.round((w * h) / 9000), deviceFlakeCap(readDeviceHints()));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 2.2,
        vy: 0.25 + Math.random() * 0.8,
        vx: -0.2 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.6,
      }));
    };

    const draw = (still: boolean) => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        if (!still) {
          f.phase += 0.01;
          f.y += f.vy;
          f.x += f.vx + Math.sin(f.phase) * 0.3;
          if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
          if (f.x > w + 5) f.x = -5;
          if (f.x < -5) f.x = w + 5;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 248, 255, ${f.alpha})`;
        ctx.fill();
      }
    };

    const loop = () => {
      draw(false);
      frame = document.hidden ? 0 : requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (media.matches) draw(true);
      else if (!document.hidden) loop();
    };

    resize();
    start();
    window.addEventListener("resize", resize);
    media.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      document.removeEventListener("visibilitychange", start);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      media.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={ref} className="snow-canvas" aria-hidden="true" />;
}
