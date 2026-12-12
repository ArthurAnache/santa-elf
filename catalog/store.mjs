// Persistence for part C: price-check log (append-only JSONL) and carts (JSON).
// The price history is ONLY what we actually checked. Nothing is invented.
import { appendFile, mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";

const DATA = process.env.CATALOG_DATA_DIR || join(import.meta.dirname, "data");
const LOG = join(DATA, "price-log.jsonl");
const CARTS = join(DATA, "carts.json");

await mkdir(DATA, { recursive: true });

let log = [];
try {
  log = (await readFile(LOG, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
} catch (e) { if (e.code !== "ENOENT") throw e; }

// One line per check: produit_id, vendeur, prix_usd, frais_livraison_usd, delai_jours, source, source_nom, date_releve_iso.
// A quote with the same product, seller and check date is the same check (cached feed): logged once.
export async function logQuotes(quotes) {
  const seen = new Set(log.map((r) => `${r.produit_id}|${r.vendeur}|${r.date_releve_iso}`));
  quotes = quotes.filter((q) => !seen.has(`${q.produit_id}|${q.vendeur}|${q.date_releve_iso}`));
  if (!quotes.length) return;
  const rows = quotes.map((q) => ({
    produit_id: q.produit_id, vendeur: q.vendeur, prix_usd: q.prix_usd,
    frais_livraison_usd: q.frais_livraison_usd, delai_jours: q.delai_jours,
    source: q.source, source_nom: q.source_nom, date_releve_iso: q.date_releve_iso,
    ...(q.simule ? { simule: true } : {}),
  }));
  log.push(...rows);
  await appendFile(LOG, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

export function history(produit_id) {
  return log
    .filter((r) => r.produit_id === produit_id)
    .sort((a, b) => a.date_releve_iso.localeCompare(b.date_releve_iso))
    .map((r) => ({
      date_releve_iso: r.date_releve_iso, prix_usd: r.prix_usd, source: r.source,
      source_nom: r.simule ? `${r.source_nom} (SIMULATED)` : r.source_nom,
    }));
}

export function latestQuote(produit_id, vendeur) {
  for (let i = log.length - 1; i >= 0; i--) {
    const r = log[i];
    if (r.produit_id === produit_id && (!vendeur || r.vendeur === vendeur)) return r;
  }
  return null;
}

export const logSize = () => log.length;

// ---------- carts ----------
let carts = {};
try { carts = JSON.parse(await readFile(CARTS, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }

export const getCart = (id) => carts[id];
export async function saveCart(cart) {
  carts[cart.id] = cart;
  const tmp = CARTS + ".tmp";
  await writeFile(tmp, JSON.stringify(carts, null, 2));
  await rename(tmp, CARTS);
  return cart;
}
