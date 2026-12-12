// @ts-check
/**
 * Couche de neige en canvas, légère.
 *
 * - Un seul canvas fixe, sans interaction (pointer-events: none), masqué aux lecteurs d'écran.
 * - Trois plans de profondeur, dessinés en un seul `fill()` par plan et par image.
 * - Cadence plafonnée (30 i/s par défaut), densité du canvas plafonnée à 1,5.
 * - Pause automatique quand l'onglet est masqué (visibilitychange).
 * - prefers-reduced-motion : en mode "auto", une image fixe de quelques flocons, sans boucle d'animation.
 * - Couleur lue depuis la variable CSS --snow-color (tokens.css).
 */

/**
 * @typedef {"auto" | "on" | "off"} SnowMode
 *  auto : animée, sauf si l'utilisateur préfère réduire les animations (image fixe)
 *  on   : toujours animée
 *  off  : désactivée
 *
 * @typedef {{
 *   target?: HTMLElement,
 *   mode?: SnowMode,
 *   density?: number,
 *   maxFlakes?: number,
 *   fps?: number,
 *   zIndex?: number,
 * }} SnowOptions
 *
 * @typedef {{ x: number, y: number, r: number, speed: number, drift: number, phase: number, freq: number, layer: number }} Flake
 */

const LAYERS = [
  // plan lointain → proche
  { share: 0.5, radius: [0.6, 1.2], speed: [10, 18], alpha: 0.35 },
  { share: 0.32, radius: [1.1, 1.9], speed: [18, 30], alpha: 0.6 },
  { share: 0.18, radius: [1.8, 2.8], speed: [30, 46], alpha: 0.85 },
];

/** Nombre de pixels CSS par flocon pour density = 1. */
const AREA_PER_FLAKE = 12000;
const REDUCED_SHARE = 0.3;
const MAX_DPR = 1.5;

/** @param {number} a @param {number} b */
const rand = (a, b) => a + Math.random() * (b - a);

/**
 * @param {SnowOptions} [options]
 */
export function createSnow(options = {}) {
  const {
    target = document.body,
    density = 1,
    maxFlakes = 160,
    fps = 30,
    zIndex = 0,
  } = options;
  let mode = options.mode ?? "auto";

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

  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  /** @type {Flake[]} */
  let flakes = [];
  let width = 0;
  let height = 0;
  let rafId = 0;
  let lastTime = 0;
  let lastDraw = 0;
  let destroyed = false;
  const frameInterval = 1000 / Math.max(1, fps);
  const color =
    getComputedStyle(document.documentElement).getPropertyValue("--snow-color").trim() || "#f4f8ff";

  const isReduced = () => mode === "auto" && reducedQuery.matches;
  const isAnimated = () => mode === "on" || (mode === "auto" && !reducedQuery.matches);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  /** @param {number} dt secondes */
  function update(dt) {
    for (const f of flakes) {
      f.phase += f.freq * dt;
      f.y += f.speed * dt;
      f.x += Math.sin(f.phase) * f.drift * dt;
      if (f.y - f.r > height) {
        f.y = -f.r;
        f.x = Math.random() * width;
      }
      if (f.x < -f.r) f.x = width + f.r;
      else if (f.x > width + f.r) f.x = -f.r;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = color;
    for (let layer = 0; layer < LAYERS.length; layer++) {
      ctx.globalAlpha = LAYERS[layer].alpha;
      ctx.beginPath();
      for (const f of flakes) {
        if (f.layer !== layer) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** @param {number} now */
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (now - lastDraw < frameInterval) return;
    // dt plafonné : pas de saut après un ralentissement.
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    lastDraw = now;
    update(dt);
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
      draw(); // image fixe
      return;
    }
    if (document.hidden) return; // reprendra à visibilitychange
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

  document.addEventListener("visibilitychange", onVisibility);
  reducedQuery.addEventListener("change", onMotionChange);
  window.addEventListener("resize", onResize, { passive: true });

  resize();
  start();

  return {
    canvas,
    start,
    stop: stopLoop,
    /** @param {SnowMode} next */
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
      canvas.remove();
    },
  };
}
