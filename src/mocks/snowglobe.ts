// Mock for the snow globe image (contract with D: POST /api/images/snowglobe { cadeau } -> { url }).
// Returns an original SVG drawn here, after a delay that mimics generation.

const XML: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.slice(0, 32).replace(/[<>&"']/g, (c) => XML[c]);

export function mockSnowglobeSvg(cadeau: string): string {
  const flakes = Array.from({ length: 38 }, (_, i) => {
    // Deterministic scatter inside the glass.
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 18 + ((i * 53) % 120);
    const x = 200 + Math.cos(a) * r * 0.95;
    const y = 190 + Math.sin(a) * r * 0.8;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1 + (i % 3) * 0.8).toFixed(1)}" fill="#f4f8ff" opacity="${(0.5 + (i % 4) * 0.12).toFixed(2)}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440">
<defs>
<radialGradient id="g" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#2a4f80"/><stop offset="1" stop-color="#0b1d33"/></radialGradient>
<linearGradient id="b" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c0392b"/><stop offset="1" stop-color="#8e2a20"/></linearGradient>
<clipPath id="c"><circle cx="200" cy="190" r="150"/></clipPath>
</defs>
<circle cx="200" cy="190" r="150" fill="url(#g)"/>
<g clip-path="url(#c)">
<ellipse cx="200" cy="320" rx="190" ry="70" fill="#f4f8ff" opacity=".92"/>
<rect x="150" y="214" width="100" height="78" rx="6" fill="#1f4d3a"/>
<rect x="192" y="214" width="16" height="78" fill="#f5c25b"/>
<rect x="144" y="200" width="112" height="22" rx="5" fill="#276049"/>
<rect x="192" y="200" width="16" height="22" fill="#f5c25b"/>
<path d="M200 200c-18-26-44-20-36-4 6 10 26 6 36 4zm0 0c18-26 44-20 36-4-6 10-26 6-36 4z" fill="#f9d98f"/>
${flakes}
</g>
<ellipse cx="150" cy="110" rx="38" ry="14" transform="rotate(-35 150 110)" fill="#f4f8ff" opacity=".16"/>
<circle cx="200" cy="190" r="150" fill="none" stroke="#f4f8ff" stroke-opacity=".35" stroke-width="2"/>
<path d="M90 318h220l26 74H64z" fill="url(#b)"/>
<rect x="56" y="388" width="288" height="24" rx="8" fill="#8e2a20"/>
<text x="200" y="364" text-anchor="middle" font-family="Georgia, serif" font-size="17" fill="#f3ead8">${esc(cadeau)}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Same shape as the real route's answer: { url }. */
export function mockGenerateSnowglobe(cadeau: string, delayMs = 4200): Promise<{ url: string }> {
  return new Promise((resolve) => setTimeout(() => resolve({ url: mockSnowglobeSvg(cadeau) }), delayMs));
}

/** Poetic lines shown while the globe is being "generated". */
export const SNOWGLOBE_LOADING_LINES = [
  "The elf breathes on the glass…",
  "The snowflakes find their places…",
  "Tying the golden ribbon…",
  "The snow drifts gently down…",
];
