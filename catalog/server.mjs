// Lutin Vocal du Pôle : part C (catalog, prices, carts). No dependencies: node catalog/server.mjs
// Port 5175 (CATALOG_PORT). The bench (port 5173) relays /api/prices*, /api/carts*, /api/catalog* here
// and does the UI-only nonce check before relaying /validate.
// Rules: authorized sources only (eBay Browse API, demo partner feed), no scraping, every price has a
// source and a check date, history = our own log of checks, secrets only from env and never logged.
import http from "node:http";
import { randomUUID } from "node:crypto";
import * as src from "./sources.mjs";
import * as store from "./store.mjs";

const PORT = Number(process.env.CATALOG_PORT || 5175);
const HOST = process.env.CATALOG_HOST || "127.0.0.1"; // local only: validation must come through the bench
const DAY = 864e5;

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((ok, ko) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 1e5) req.destroy(); });
    req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { ko(e); } });
    req.on("error", ko);
  });
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
const round2 = (x) => Math.round(x * 100) / 100;

// Deadline "2026-12-24" means "by the end of that day".
function deadlineMs(iso) {
  if (!iso) return undefined;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T23:59:59Z" : iso);
  return Number.isFinite(t) ? t : undefined;
}

// Adds total, arrival date and flags, then ranks:
// - with a budget: only in-budget items; if none fits, the cheapest ones (flagged over_budget);
// - items that arrive in time before late ones; then relevance (_score), then cheapest total.
function enrich(items, { maxPrice, deadline }) {
  const dl = deadlineMs(deadline);
  let out = items.map((it, rank) => {
    const total = round2(it.prix_usd + it.frais_livraison_usd);
    const arrival = new Date(Date.parse(it.date_releve_iso) + it.delai_jours * DAY);
    return {
      ...it,
      _score: it._score ?? items.length - rank,
      total_usd: total,
      date_arrivee_estimee: arrival.toISOString(),
      over_budget: maxPrice !== undefined ? total > maxPrice : false,
      too_late: dl !== undefined ? arrival.getTime() > dl : false,
    };
  });
  if (maxPrice !== undefined) {
    const fits = out.filter((it) => !it.over_budget);
    if (fits.length) out = fits;
    else out = out.sort((a, b) => a.total_usd - b.total_usd).map((it) => ({ ...it, _score: 0 }));
  }
  return out
    .sort((a, b) => a.too_late - b.too_late || b._score - a._score || a.total_usd - b.total_usd)
    .map(({ _score, ...it }) => it);
}

function readFilters(sp) {
  return {
    maxPrice: num(sp.get("max_price_usd")),
    deadline: sp.get("deadline_iso") || undefined,
    limit: Math.min(10, Math.max(1, num(sp.get("limit")) ?? 5)),
  };
}

// ---------- routes ----------
async function api(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const sp = url.searchParams;

  if (p === "/api/catalog/health") {
    return json(res, 200, { mode: src.mode(), ebay_configured: src.ebayEnabled(), price_log_points: store.logSize() });
  }

  // Search for the voice tool comparer_prix.
  if (p === "/api/catalog/search" && req.method === "GET") {
    const q = (sp.get("q") || "").trim();
    if (!q) return json(res, 400, { erreur: "q (keywords) is required" });
    const f = readFilters(sp);
    const { mode, items, query_used } = await src.search(q, { maxPrice: f.maxPrice, limit: f.limit });
    const quotes = enrich(items, f).slice(0, f.limit);
    await store.logQuotes(quotes);
    return json(res, 200, { query: q, query_used, title: quotes[0]?.title || q, mode, count: quotes.length, quotes });
  }

  // GET /api/prices?produit_id=&recipient_id=&prix_base=[&max_price_usd=&deadline_iso=] -> PriceQuote[]
  if (p === "/api/prices" && req.method === "GET") {
    const produit_id = sp.get("produit_id");
    if (!produit_id) return json(res, 400, { erreur: "produit_id is required" });
    const f = readFilters(sp);
    let quotes;
    if (/^(ebay|demo):/.test(produit_id)) {
      const it = await src.byId(produit_id);
      quotes = it ? [it] : [];
    } else {
      // Free id from the UI (e.g. "p-wooden-chess-set"): search by its words. Quotes keep the requested
      // produit_id so history and cart match; item_id is the real product id at the source.
      const q = produit_id.replace(/^p-/, "").replace(/[-_]+/g, " ");
      const { items } = await src.search(q, { maxPrice: f.maxPrice, limit: 3 });
      quotes = enrich(items, f).slice(0, 3).map((it) => ({ ...it, item_id: it.produit_id, produit_id }));
    }
    if (/^(ebay|demo):/.test(produit_id)) quotes = enrich(quotes, f);
    await store.logQuotes(quotes);
    return json(res, 200, quotes);
  }

  // GET /api/prices/history?produit_id= -> PricePoint[] (only checks we really made)
  if (p === "/api/prices/history" && req.method === "GET") {
    const produit_id = sp.get("produit_id");
    if (!produit_id) return json(res, 400, { erreur: "produit_id is required" });
    return json(res, 200, store.history(produit_id));
  }

  // POST /api/carts {recipient_id, produit_id, vendeur?, total_usd?, delai_jours?, budget_max_usd?, deadline_iso?} -> Cart
  if (p === "/api/carts" && req.method === "POST") {
    const b = await readBody(req);
    if (!b.recipient_id || !b.produit_id) return json(res, 400, { erreur: "recipient_id and produit_id are required" });
    // Prefer the last price we checked ourselves over a total sent by the client.
    const q = store.latestQuote(b.produit_id, b.vendeur) || store.latestQuote(b.produit_id);
    const fresh = q && Date.now() - Date.parse(q.date_releve_iso) < DAY;
    const total = fresh ? round2(q.prix_usd + q.frais_livraison_usd) : num(b.total_usd);
    if (total === undefined) return json(res, 422, { erreur: "no recent price check for this product: call /api/prices first" });
    const delai = fresh ? q.delai_jours : num(b.delai_jours) ?? 7;
    const arrival = new Date(Date.now() + delai * DAY);
    const dl = deadlineMs(b.deadline_iso);
    const budget = num(b.budget_max_usd);
    const cart = await store.saveCart({
      id: randomUUID(),
      recipient_id: String(b.recipient_id),
      produit_id: String(b.produit_id),
      total_usd: total,
      date_arrivee_estimee: arrival.toISOString(),
      statut: "en_attente_validation",
      vendeur: fresh ? q.vendeur : b.vendeur ?? null,
      source: fresh ? q.source : null,
      source_nom: fresh ? q.source_nom : "price sent by the client (not checked)",
      date_releve_iso: fresh ? q.date_releve_iso : null,
      over_budget: budget !== undefined ? total > budget : false,
      too_late: dl !== undefined ? arrival.getTime() > dl : false,
      cree_le: new Date().toISOString(),
    });
    return json(res, 201, cart);
  }

  // POST /api/carts/:id/validate {nonce}. The bench checks the UI-only nonce before relaying and forwards
  // x-lutin-origine; we also require that header and a nonce, and only listen on 127.0.0.1.
  const v = p.match(/^\/api\/carts\/([^/]+)\/validate$/);
  if (v && req.method === "POST") {
    const b = await readBody(req);
    if (req.headers["x-lutin-origine"] !== "interface" || typeof b.nonce !== "string" || b.nonce.length < 16)
      return json(res, 403, { erreur: "Validation only through the « Valider » button of the interface." });
    const cart = store.getCart(v[1]);
    if (!cart) return json(res, 404, { erreur: "unknown cart" });
    if (cart.statut === "valide") return json(res, 409, { erreur: "cart already validated", ...cart });
    cart.statut = "valide";
    cart.valide_le = new Date().toISOString();
    await store.saveCart(cart);
    return json(res, 200, { ...cart, note: "Validated by the user. No payment was made by the elf." });
  }

  const c = p.match(/^\/api\/carts\/([^/]+)$/);
  if (c && req.method === "GET") {
    const cart = store.getCart(c[1]);
    return cart ? json(res, 200, cart) : json(res, 404, { erreur: "unknown cart" });
  }

  json(res, 404, { erreur: "unknown route" });
}

http.createServer(async (req, res) => {
  try {
    await api(req, res);
  } catch (e) {
    console.error("catalog error:", e.message);
    if (!res.headersSent) json(res, e instanceof SyntaxError ? 400 : 502, { erreur: e instanceof SyntaxError ? "invalid JSON" : "catalog source unavailable" });
  }
}).listen(PORT, HOST, () => {
  console.log(`🎁 Catalog (C): http://${HOST}:${PORT}  mode=${src.mode()}  eBay keys present: ${src.ebayEnabled() ? "yes" : "no"}`);
});
