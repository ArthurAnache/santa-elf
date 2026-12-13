// Lightweight snow layer on a canvas.
//
// - One fixed canvas, no pointer events, hidden from screen readers.
// - Three depth layers, each drawn with a single fill() per frame.
// - Frame rate capped (30 fps by default), canvas pixel ratio capped at 1.5.
// - Pauses while the tab is hidden (visibilitychange).
// - prefers-reduced-motion: in "auto" mode, one still frame with fewer flakes, no animation loop.
// - Color comes from the --snow-color CSS variable (tokens.css).
// - Flakes near a mouse cursor fall faster and drift away from it (not on touch, not when reduced).
// - The flake count is capped by device capability (deviceFlakeCap).

export type SnowMode = "auto" | "on" | "off";
// auto: animated, unless the user prefers reduced motion (still frame)
// on:   always animated
// off:  disabled

export type SnowOptions = {
  target?: HTMLElement;
  mode?: SnowMode;
  density?: number;
  maxFlakes?: number;
  fps?: number;
  zIndex?: number;
};

export type SnowController = {
  canvas: HTMLCanvasElement;
  start(): void;
  stop(): void;
  setMode(next: SnowMode): void;
  readonly mode: SnowMode;
  readonly running: boolean;
  destroy(): void;
};

type Flake = { x: number; y: number; r: number; speed: number; drift: number; phase: number; freq: number; layer: number };

const LAYERS = [
  // far -> near
  { share: 0.5, radius: [0.6, 1.2], speed: [10, 18], alpha: 0.35 },
  { share: 0.32, radius: [1.1, 1.9], speed: [18, 30], alpha: 0.6 },
  { share: 0.18, radius: [1.8, 2.8], speed: [30, 46], alpha: 0.85 },
] as const;

/** Device facts used to cap the flake count; read from navigator in the browser. */
export type DeviceHints = { cores?: number; memoryGb?: number; coarsePointer?: boolean };

/**
 * Most flakes this device should draw. Low-end (≤ 4 cores or ≤ 4 GB) and phones get fewer;
 * unknown values count as mid-range.
 */
export function deviceFlakeCap({ cores = 8, memoryGb = 8, coarsePointer = false }: DeviceHints): number {
  let cap = cores <= 4 || memoryGb <= 4 ? 90 : cores <= 8 ? 160 : 220;
  if (coarsePointer) cap = Math.min(cap, 80);
  return cap;
}

export function readDeviceHints(): DeviceHints {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
  };
}

/** Radius around the cursor where flakes speed up, in CSS pixels. */
const CURSOR_RADIUS = 160;
/** Extra fall speed at the cursor itself (× the flake's speed) and sideways push (px/s). */
const CURSOR_BOOST = 2.2;
const CURSOR_PUSH = 60;
/** The cursor stops counting after this long without moving. */
const CURSOR_IDLE_MS = 1500;

/** CSS pixels per flake at density 1. */
const AREA_PER_FLAKE = 12000;
const REDUCED_SHARE = 0.3;
const MAX_DPR = 1.5;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createSnow(options: SnowOptions = {}): SnowController {
  const { target = document.body, density = 1, maxFlakes = deviceFlakeCap(readDeviceHints()), fps = 30, zIndex = 0 } = options;
  let mode: SnowMode = options.mode ?? "auto";

  const canvas = document.createElement("canvas");
  canvas.className = "snow-layer";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: String(zIndex),
  });
  target.prepend(canvas);

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let flakes: Flake[] = [];
  let width = 0;
  let height = 0;
  let rafId = 0;
  let lastTime = 0;
  let lastDraw = 0;
  let destroyed = false;
  const cursor = { x: 0, y: 0, at: -Infinity };
  const frameInterval = 1000 / Math.max(1, fps);
  const color = getComputedStyle(document.documentElement).getPropertyValue("--snow-color").trim() || "#f4f8ff";

  const isReduced = () => mode === "auto" && reducedQuery.matches;
  const isAnimated = () => mode === "on" || (mode === "auto" && !reducedQuery.matches);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    let count = Math.min(maxFlakes, Math.round(((width * height) / AREA_PER_FLAKE) * density));
    if (isReduced()) count = Math.round(count * REDUCED_SHARE);
    flakes = [];
    LAYERS.forEach((layer, index) => {
      const n = Math.round(count * layer.share);
      for (let i = 0; i < n; i++) {
        flakes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: rand(layer.radius[0], layer.radius[1]),
          speed: rand(layer.speed[0], layer.speed[1]),
          drift: rand(6, 18) * (index + 1) * 0.5,
          phase: Math.random() * Math.PI * 2,
          freq: rand(0.3, 0.8),
          layer: index,
        });
      }
    });
  }

  function update(dt: number, now: number) {
    const near = now - cursor.at < CURSOR_IDLE_MS;
    const r2 = CURSOR_RADIUS * CURSOR_RADIUS;
    for (const f of flakes) {
      f.phase += f.freq * dt;
      let boost = 0;
      let dx = 0;
      if (near) {
        dx = f.x - cursor.x;
        const dy = f.y - cursor.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) boost = 1 - Math.sqrt(d2) / CURSOR_RADIUS;
      }
      f.y += f.speed * dt * (1 + boost * CURSOR_BOOST);
      f.x += Math.sin(f.phase) * f.drift * dt + Math.sign(dx) * boost * CURSOR_PUSH * dt;
      if (f.y - f.r > height) {
        f.y = -f.r;
        f.x = Math.random() * width;
      }
      if (f.x < -f.r) f.x = width + f.r;
      else if (f.x > width + f.r) f.x = -f.r;
    }
  }

  function draw() {
    const c = ctx!;
    c.clearRect(0, 0, width, height);
    c.fillStyle = color;
    for (let layer = 0; layer < LAYERS.length; layer++) {
      c.globalAlpha = LAYERS[layer].alpha;
      c.beginPath();
      for (const f of flakes) {
        if (f.layer !== layer) continue;
        c.moveTo(f.x + f.r, f.y);
        c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    if (now - lastDraw < frameInterval) return;
    // Capped dt: no jump after a slow frame.
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    lastDraw = now;
    update(dt, now);
    draw();
  }

  function stopLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function start() {
    if (destroyed) return;
    stopLoop();
    if (mode === "off") {
      canvas.style.display = "none";
      return;
    }
    canvas.style.display = "";
    if (!isAnimated()) {
      draw(); // still frame
      return;
    }
    if (document.hidden) return; // resumes on visibilitychange
    lastTime = lastDraw = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function onVisibility() {
    if (document.hidden) stopLoop();
    else start();
  }

  function onMotionChange() {
    seed();
    start();
  }

  let resizeQueued = false;
  function onResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      resize();
      if (!rafId) start();
    });
  }

  function onPointer(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.at = performance.now();
  }

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pointermove", onPointer, { passive: true });
  reducedQuery.addEventListener("change", onMotionChange);
  window.addEventListener("resize", onResize, { passive: true });

  resize();
  start();

  return {
    canvas,
    start,
    stop: stopLoop,
    setMode(next) {
      mode = next;
      seed();
      start();
    },
    get mode() {
      return mode;
    },
    get running() {
      return rafId !== 0;
    },
    destroy() {
      destroyed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onMotionChange);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      canvas.remove();
    },
  };
}
