// Lutin Vocal du Pôle : serveur d'intégration (Membre D).
// - Sert l'interface (public/).
// - Implémente TOUS les endpoints du contrat en mode simulé, pour que l'interface
//   avance sans attendre A, B et C. Dès qu'un membre est prêt, mettez son URL dans
//   UPSTREAM_VOIX / UPSTREAM_RECO / UPSTREAM_CATALOGUE : la route est relayée.
// - Les clés (OPENAI_API_KEY, XAI_API_KEY, identifiants marchands) arrivent
//   uniquement par les variables d'environnement injectées par `op run`.
// Aucune dépendance : node server.mjs
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { randomUUID, randomBytes } from "node:crypto";

const PORT = Number(process.env.PORT || 5173);
const PUBLIC = join(import.meta.dirname, "public");
const VOICE_PUBLIC = join(import.meta.dirname, "voice", "public");
const UP = {
  voix: process.env.UPSTREAM_VOIX,          // Membre A
  reco: process.env.UPSTREAM_RECO,          // Membre B
  catalogue: process.env.UPSTREAM_CATALOGUE // Membre C
};
const SECRET_NAMES = ["OPENAI_API_KEY", "XAI_API_KEY", "MERCHANT_API_KEY"];

// ---------- état en mémoire (mode simulé) ----------
const recipients = new Map();
const recos = new Map();
const carts = new Map();
const uiNonces = new Map(); // cart_id -> nonce, délivré seulement à l'interface

// ---------- utilitaires ----------
const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((ok, ko) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { ko(e); } });
  });
const daysFromNow = (d) => new Date(Date.now() + d * 864e5).toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function relay(base, req, res, body) {
  const r = await fetch(base + req.url, {
    method: req.method,
    headers: { "content-type": "application/json", ...(req.headers["x-lutin-origine"] ? { "x-lutin-origine": req.headers["x-lutin-origine"] } : {}) },
    body: req.method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" });
  if (r.body) for await (const chunk of r.body) res.write(chunk);
  res.end();
}

// ---------- données simulées ----------
function mockPropositions(rc) {
  const b = rc.budget_max_usd;
  const i = rc.centres_interet;
  const pick = (k, dflt) => i[k] || dflt;
  return [
    { cadeau: `Coffret découverte ${pick(0, "thé")}`, categorie: pick(0, "gourmandise"),
      prix_estime_usd: Math.round(b * 0.55), raison: `${rc.prenom} parle souvent de ${pick(0, "thé")}.`,
      confiance: "elevee", a_verifier: "Allergies éventuelles" },
    { cadeau: `Carnet illustré ${pick(1, "voyage")}`, categorie: "papeterie",
      prix_estime_usd: Math.round(b * 0.35), raison: `Un clin d'œil à son goût pour ${pick(1, "les voyages")}.`,
      confiance: "moyenne", a_verifier: "Format préféré" },
    { cadeau: `Atelier ${pick(2, "céramique")} pour deux`, categorie: "expérience",
      prix_estime_usd: Math.round(b * 0.9), raison: "Une expérience à partager plutôt qu'un objet.",
      confiance: "faible", a_verifier: "Disponibilité des dates" },
  ];
}
const MOCK_SELLERS = [
  ["Atelier Boréal", "api_officielle"], ["Maison Flocon", "flux_partenaire"], ["Le Grand Traîneau", "api_officielle"],
];
function mockQuotes(produit_id, base) {
  return MOCK_SELLERS.map(([vendeur, source], k) => ({
    produit_id, vendeur, source, source_nom: `${vendeur} (SIMULÉ)`,
    prix_usd: +(base * (0.92 + k * 0.07)).toFixed(2),
    frais_livraison_usd: [0, 4.9, 2.5][k], delai_jours: [5, 2, 3][k],
    date_releve_iso: new Date(Date.now() - k * 36e5).toISOString(),
  }));
}
function mockHistory(produit_id, base) {
  let p = base * 1.15;
  return Array.from({ length: 30 }, (_, d) => {
    p = Math.max(base * 0.85, p + (Math.sin(d * 1.7 + produit_id.length) * 0.03 - 0.006) * base);
    const [vendeur, source] = MOCK_SELLERS[d % 3];
    return { date_releve_iso: daysFromNow(d - 29), prix_usd: +p.toFixed(2), source, source_nom: `${vendeur} (SIMULÉ)` };
  });
}

// ---------- boule à neige ----------
async function snowglobe(prompt) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { url: "/snowglobe-fallback.svg", simule: true };
  const r = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
      prompt: `A delicate glass snow globe on a dark blue velvet background, warm golden light, inside it: ${prompt}. Soft falling snow, cinematic, no text.`,
      size: "1024x1024",
    }),
  });
  const data = await r.json();
  if (!r.ok) {
    console.error("Image OpenAI refusée :", r.status, data?.error?.message);
    return { url: "/snowglobe-fallback.svg", simule: true };
  }
  const img = data.data?.[0];
  return { url: img.url || `data:image/png;base64,${img.b64_json}`, simule: false };
}

// ---------- routes ----------
async function api(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const body = req.method === "POST" ? await readBody(req) : undefined;

  if (p === "/api/health") {
    return json(res, 200, {
      mode: Object.fromEntries(Object.entries(UP).map(([k, v]) => [k, v ? "relais" : "simulé"])),
      secrets_presents: SECRET_NAMES.filter((n) => process.env[n]), // noms seulement, jamais les valeurs
    });
  }

  // Membre A : voix
  if (p === "/api/realtime/session") {
    if (UP.voix) return relay(UP.voix, req, res, body);
    return json(res, 200, { simule: true, message: "Voix simulée : reconnaissance vocale du navigateur." });
  }

  // Membre B : recommandation
  if (p.startsWith("/api/recipients") || p.startsWith("/api/recommendations")) {
    if (UP.reco) return relay(UP.reco, req, res, body);
    if (p === "/api/recipients" && req.method === "POST") {
      const rc = { id: randomUUID(), deja_offert: [], a_eviter: [], centres_interet: [], ...body };
      recipients.set(rc.id, rc);
      return json(res, 201, rc);
    }
    if (p === "/api/recommendations" && req.method === "POST") {
      const rc = recipients.get(body.recipient_id);
      if (!rc) return json(res, 404, { erreur: "destinataire inconnu" });
      const id = randomUUID();
      recos.set(id, { recipient_id: rc.id, propositions: mockPropositions(rc), informations_manquantes: ["Taille de vêtement", "Couleur préférée"] });
      return json(res, 202, { id });
    }
    const m = p.match(/^\/api\/recommendations\/([^/]+)\/stream$/);
    if (m) {
      const reco = recos.get(m[1]);
      if (!reco) return json(res, 404, { erreur: "recommandation inconnue" });
      const rc = recipients.get(reco.recipient_id);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const thoughts = [
        `Je relis ce que je sais de ${rc.prenom}…`,
        `Budget maximum : ${rc.budget_max_usd} €. Je garde une marge pour la livraison.`,
        `Centres d'intérêt : ${rc.centres_interet.join(", ") || "à découvrir"}.`,
        rc.a_eviter.length ? `J'écarte : ${rc.a_eviter.join(", ")}.` : "Rien à éviter n'a été signalé.",
        "Je cherche un cadeau qui raconte quelque chose, pas seulement un objet.",
        "Trois pistes se dessinent. Je vérifie qu'elles tiennent dans le budget…",
      ];
      for (const t of thoughts) {
        for (const word of t.split(" ")) { res.write(`event: pensee\ndata: ${JSON.stringify(word + " ")}\n\n`); await sleep(45); }
        res.write(`event: pensee\ndata: ${JSON.stringify("\n")}\n\n`);
        await sleep(150);
      }
      res.write(`event: resultat\ndata: ${JSON.stringify(reco)}\n\n`);
      return res.end();
    }
  }

  // Membre C : catalogue, prix, panier
  if (p.startsWith("/api/prices") || p.startsWith("/api/carts") || p.startsWith("/api/catalog")) {
    // La validation ne passe JAMAIS par la voix : nonce délivré uniquement à l'interface.
    const v = p.match(/^\/api\/carts\/([^/]+)\/validate$/);
    if (v) {
      if (req.headers["x-lutin-origine"] !== "interface" || body?.nonce !== uiNonces.get(v[1]))
        return json(res, 403, { erreur: "La validation se fait uniquement avec le bouton « Valider » de l'interface." });
      uiNonces.delete(v[1]);
    }
    if (UP.catalogue) return relay(UP.catalogue, req, res, body);
    if (p === "/api/prices") {
      const id = url.searchParams.get("produit_id") || "x";
      return json(res, 200, mockQuotes(id, Number(url.searchParams.get("prix_base") || 40)));
    }
    if (p === "/api/prices/history") {
      const id = url.searchParams.get("produit_id") || "x";
      return json(res, 200, mockHistory(id, Number(url.searchParams.get("prix_base") || 40)));
    }
    if (p === "/api/carts" && req.method === "POST") {
      const cart = {
        id: randomUUID(), recipient_id: body.recipient_id, produit_id: body.produit_id,
        total_usd: +(body.total_usd ?? 0).toFixed(2),
        date_arrivee_estimee: daysFromNow(body.delai_jours ?? 3), statut: "en_attente_validation",
      };
      carts.set(cart.id, cart);
      return json(res, 201, cart);
    }
    if (v) {
      const cart = carts.get(v[1]);
      if (!cart) return json(res, 404, { erreur: "panier inconnu" });
      cart.statut = "valide";
      return json(res, 200, cart);
    }
  }

  // Interface uniquement : nonce de validation (ne jamais exposer comme outil vocal)
  const n = p.match(/^\/api\/ui\/carts\/([^/]+)\/nonce$/);
  if (n && req.headers["x-lutin-origine"] === "interface") {
    const nonce = randomBytes(16).toString("hex");
    uiNonces.set(n[1], nonce);
    return json(res, 200, { nonce });
  }

  if (p === "/api/images/snowglobe" && req.method === "POST") {
    return json(res, 200, await snowglobe(String(body?.cadeau || "a small wrapped gift")));
  }

  json(res, 404, { erreur: "route inconnue" });
}

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith("/api/")) return await api(req, res);
    const u = req.url.split("?")[0];
    // /voice/* = client vocal du Membre A (voice/public)
    const root = u.startsWith("/voice/") ? VOICE_PUBLIC : PUBLIC;
    const path = normalize(join(root, u === "/" ? "index.html" : u.replace(/^\/voice\//, "/")));
    if (!path.startsWith(root)) return json(res, 403, {});
    const data = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(data);
  } catch (e) {
    if (e.code === "ENOENT") return json(res, 404, { erreur: "fichier introuvable" });
    console.error(e);
    json(res, 500, { erreur: "erreur serveur" });
  }
}).listen(PORT, () => {
  console.log(`🎄 Lutin Vocal du Pôle : http://localhost:${PORT}`);
  console.log(`   Modes : ${Object.entries(UP).map(([k, v]) => `${k}=${v ? "relais" : "simulé"}`).join(" · ")}`);
  console.log(`   Secrets présents : ${SECRET_NAMES.filter((n) => process.env[n]).join(", ") || "aucun (lancez avec ./run.sh)"}`);
});
