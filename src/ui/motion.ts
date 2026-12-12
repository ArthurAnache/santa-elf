// Motion tokens read from CSS (globals.css :root), so JS-driven motion uses the same durations.
// Server render or a missing token falls back to the given value.

export function cssMs(token: "--dur-1" | "--dur-2" | "--dur-3", fallback: number): number {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return fallback;
  return raw.endsWith("ms") ? n : raw.endsWith("s") ? n * 1000 : fallback;
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
