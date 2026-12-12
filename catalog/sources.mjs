// Catalog sources for part C. Authorized channels only: no scraping.
// - eBay Browse API (official, EBAY_US), enabled when EBAY_CLIENT_ID and EBAY_CLIENT_SECRET exist.
// - Demo partner feed (DummyJSON public product API), fallback.
// Secrets are read from env only and are never logged.

const DAY = 864e5;
const now = () => new Date().toISOString();

// ---------- keyword helpers ----------
const STOP = new Set(("a an and the of for with to in on by gift gifts set kit box pour de du des la le les un une et " +
  "en au aux avec coffret cadeau p").split(" "));
export function keywords(q) {
  // Stop words are checked before accents are removed, so "thé" (tea) is kept and "the" is dropped.
  return String(q || "").toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .filter((w) => w.length > 1);
}
const stem = (w) => w.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1").replace(/([^s])s$/, "$1");

// ---------- eBay Browse API ----------
const EBAY_HOST = process.env.EBAY_ENV === "sandbox" ? "https://api.sandbox.ebay.com" : "https://api.ebay.com";
export const ebayEnabled = () => Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
let token = null; // { value, expires }

async function ebayToken() {
  if (token && token.expires > Date.now() + 60e3) return token.value;
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(`${EBAY_HOST}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
  });
  if (!r.ok) throw new Error(`eBay token refused (HTTP ${r.status})`); // never echo the body: it may reflect credentials
  const d = await r.json();
  token = { value: d.access_token, expires: Date.now() + d.expires_in * 1000 };
  return token.value;
}

async function ebayGet(path) {
  const zip = process.env.EBAY_DELIVERY_ZIP;
  const r = await fetch(EBAY_HOST + path, {
    headers: {
      authorization: `Bearer ${await ebayToken()}`,
      "x-ebay-c-marketplace-id": "EBAY_US",
      "x-ebay-c-enduserctx": "contextualLocation=" + encodeURIComponent(`country=US${zip ? `,zip=${zip}` : ""}`),
    },
  });
  if (r.status === 401) token = null;
  if (!r.ok) throw new Error(`eBay Browse API HTTP ${r.status}`);
  return r.json();
}

function ebayItem(it, checked) {
  if (it.price?.currency !== "USD") return null; // no silent currency conversion
  const ship = it.shippingOptions?.[0];
  const fee = ship?.shippingCost?.currency === "USD" ? Number(ship.shippingCost.value) : 0;
  const latest = ship?.maxEstimatedDeliveryDate || ship?.minEstimatedDeliveryDate;
  const delai = latest ? Math.max(1, Math.ceil((Date.parse(latest) - Date.now()) / DAY)) : Number(process.env.EBAY_DEFAULT_DELAI_JOURS || 7);
  return {
    produit_id: "ebay:" + it.itemId,
    title: it.title,
    image: it.image?.imageUrl || it.thumbnailImages?.[0]?.imageUrl || null,
    url: it.itemWebUrl || null,
    vendeur: it.seller?.username ? `eBay seller ${it.seller.username}` : "eBay seller",
    prix_usd: Number(it.price.value),
    frais_livraison_usd: fee,
    delai_jours: delai,
    delai_estimation: latest ? "eBay estimated delivery date" : "default estimate (eBay gave no delivery date)",
    frais_livraison_connus: Boolean(ship?.shippingCost),
    date_releve_iso: checked,
    source: "api_officielle",
    source_nom: "eBay Browse API (EBAY_US)",
  };
}

async function ebaySearch(q, { maxPrice, limit }) {
  const params = new URLSearchParams({ q, limit: String(Math.min(50, limit * 3)) });
  const filters = ["buyingOptions:{FIXED_PRICE}", "priceCurrency:USD", "deliveryCountry:US"];
  if (maxPrice) filters.push(`price:[..${maxPrice}]`);
  params.set("filter", filters.join(","));
  const d = await ebayGet(`/buy/browse/v1/item_summary/search?${params}`);
  const checked = now();
  const items = (d.itemSummaries || []).map((it) => ebayItem(it, checked)).filter(Boolean);
  return items.map((it, k) => ({ ...it, _score: items.length - k })); // eBay best-match order
}

async function ebayById(itemId) {
  const it = await ebayGet(`/buy/browse/v1/item/${encodeURIComponent(itemId)}`);
  return ebayItem(it, now());
}

// ---------- Demo partner feed (DummyJSON) ----------
const DEMO_URL = "https://dummyjson.com/products?limit=0";
const DEMO_TTL = 10 * 60e3;
const TRANSIT = Number(process.env.DEMO_TRANSIT_DAYS || 3);
let demo = null; // { products, checked, at }

async function demoFeed() {
  if (demo && Date.now() - demo.at < DEMO_TTL) return demo;
  const r = await fetch(DEMO_URL);
  if (!r.ok) throw new Error(`Demo partner feed HTTP ${r.status}`);
  const d = await r.json();
  demo = { products: d.products || [], checked: now(), at: Date.now() };
  return demo;
}

// "Ships in 3-5 business days" is dispatch time; add an estimated transit time.
function dispatchDays(s = "") {
  s = s.toLowerCase();
  if (s.includes("overnight")) return 1;
  if (s.includes("1-2 business")) return 3;
  if (s.includes("3-5 business")) return 7;
  if (s.includes("2 weeks")) return 14;
  if (s.includes("1 week")) return 7;
  if (s.includes("1 month")) return 30;
  return 7;
}

function demoItem(p, checked) {
  return {
    produit_id: "demo:" + p.id,
    title: p.title,
    image: p.thumbnail || p.images?.[0] || null,
    url: null,
    vendeur: p.brand || "Demo partner",
    prix_usd: Number(p.price),
    frais_livraison_usd: 0,
    delai_jours: dispatchDays(p.shippingInformation) + TRANSIT,
    delai_estimation: `feed says "${p.shippingInformation || "n/a"}" + ${TRANSIT} days transit (our estimate)`,
    frais_livraison_connus: false,
    date_releve_iso: checked,
    source: "flux_partenaire",
    source_nom: "Demo partner feed (DummyJSON)",
  };
}

function score(p, words) {
  const title = keywords(p.title).map(stem);
  const tags = [...keywords(p.category), ...(p.tags || []).flatMap(keywords), ...keywords(p.brand)].map(stem);
  const desc = keywords(p.description).map(stem);
  let s = 0;
  for (const w of words.map(stem)) {
    const ws = (title.includes(w) ? 3 : 0) + (tags.includes(w) ? 2 : 0) + (desc.includes(w) ? 1 : 0);
    if (!ws) return 0; // every word must match; the search retries with fewer words if nothing does
    s += ws;
  }
  return s;
}

async function demoSearch(q, { limit }) {
  const { products, checked } = await demoFeed();
  const words = keywords(q);
  if (!words.length) return [];
  const scored = products.map((p) => ({ p, s: score(p, words) })).filter((x) => x.s > 0);
  const best = Math.max(0, ...scored.map((x) => x.s));
  return scored
    .filter((x) => x.s >= 0.5 * best) // drop weak matches; the server narrows further after the budget filter
    .sort((a, b) => b.s - a.s)
    .slice(0, limit * 4) // headroom for budget filtering
    .map((x) => ({ ...demoItem(x.p, checked), _score: x.s }));
}

async function demoById(id) {
  const { products, checked } = await demoFeed();
  const p = products.find((x) => String(x.id) === String(id));
  return p ? demoItem(p, checked) : null;
}

// ---------- public API ----------
export const mode = () => (ebayEnabled() ? "ebay" : "demo");

// Words most likely to be modifiers (adjectives, colors, materials, sizes, numbers) are dropped first.
const MODIFIERS = new Set(("small large big mini little tiny new cute cool best cheap premium luxury vintage custom " +
  "personalized personalised handmade classic modern elegant mens womens kids black white red blue green yellow pink " +
  "purple orange brown grey gray gold silver wooden wood leather cotton wool glass metal petit petite grand grande " +
  "beau belle joli jolie noir noire blanc blanche rouge bleu vert verte bois cuir laine decouverte").split(" "));
const MOD_SUFFIX = /(ed|ful|ish|ic|al|ive|ous|able|ible|less|en|eux|euse|ique|ee|ais|aise|ien|ienne)$/;
function modifierScore(w) {
  if (/^\d+$/.test(w)) return 3;
  if (MODIFIERS.has(w)) return 2;
  if (w.length > 4 && MOD_SUFFIX.test(w)) return 1;
  return 0;
}
// Candidate queries with one word fewer, most modifier-like word dropped first.
// A candidate keeps at least one non-modifier word (a likely noun) if the query had one.
function relaxations(words) {
  const hasNoun = words.some((w) => modifierScore(w) === 0);
  return words
    .map((w, i) => ({ i, m: modifierScore(w) }))
    .sort((a, b) => b.m - a.m || a.i - b.i)
    .map(({ i }) => words.filter((_, k) => k !== i))
    .filter((c) => !hasNoun || c.some((w) => modifierScore(w) === 0));
}

// Returns { mode, items, query_used }. If nothing matches, retries with one word fewer at a time
// (modifiers first) before giving up. Falls back to the demo feed if eBay fails (mode says so).
export async function search(q, { maxPrice, limit = 5 } = {}) {
  let mode = ebayEnabled() ? "ebay" : "demo";
  const run = async (query) => {
    if (mode === "ebay") {
      try { return await ebaySearch(query, { maxPrice, limit }); }
      catch (e) { console.error("eBay search failed, using demo feed:", e.message); mode = "demo (eBay unavailable)"; }
    }
    return demoSearch(query, { limit });
  };
  let words = keywords(q);
  let items = await run(words.join(" ") || q);
  let used = words.join(" ");
  let budget = mode === "ebay" ? 4 : 30; // max extra searches (eBay calls cost quota)
  while (!items.length && words.length > 1 && budget > 0) {
    let next = null;
    for (const cand of relaxations(words)) {
      if (budget-- <= 0) break;
      const found = await run(cand.join(" "));
      if (found.length) { items = found; used = cand.join(" "); next = cand; break; }
      if (!next) next = cand; // keep dropping from the most modifier-like word
    }
    if (!items.length) words = next || [];
  }
  return { mode, items, query_used: used };
}

export async function byId(produit_id) {
  const [src, ...rest] = produit_id.split(":");
  const id = rest.join(":");
  if (src === "ebay") return ebayEnabled() ? ebayById(id) : null;
  if (src === "demo") return demoById(id);
  return null;
}
