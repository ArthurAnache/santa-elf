// Lutin Vocal du Pôle : service voix (Membre A).
// GET /api/realtime/session -> { token, expires_at, model }
// Mints a short-lived Grok Voice client secret from XAI_API_KEY (env only, injected by `op run`).
// The API key and the minted token are never logged.
// No dependencies: node voice/server.mjs   (port 5174, or VOICE_PORT)
import http from "node:http";

const PORT = Number(process.env.VOICE_PORT || 5174);
const MODEL = "grok-voice-latest";
const TTL_SECONDS = 300;

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

async function mintSession(res) {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) {
    return json(res, 503, {
      erreur: "XAI_API_KEY absente : lancez le service avec op run (voir voice/TESTING.md).",
      code: "missing_xai_api_key",
    });
  }
  let r;
  try {
    r = await fetch("https://api.x.ai/v1/realtime/client_secrets", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ expires_after: { seconds: TTL_SECONDS } }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.error("xAI client_secrets injoignable :", e.name);
    return json(res, 502, { erreur: "Service xAI injoignable.", code: "xai_unreachable" });
  }
  const text = await r.text();
  let data = {};
  try { data = JSON.parse(text); } catch {}
  if (!r.ok || !data.value) {
    // Log status and xAI's error text only (never headers or token; a success body is never logged).
    console.error("xAI client_secrets refusé :", r.status, String(data?.error?.message || data?.error || text).slice(0, 300));
    return json(res, 502, { erreur: `Jeton xAI refusé (HTTP ${r.status}).`, code: "xai_refused" });
  }
  return json(res, 200, { token: data.value, expires_at: data.expires_at, model: MODEL });
}

http.createServer(async (req, res) => {
  const p = new URL(req.url, "http://x").pathname;
  try {
    if (p === "/api/realtime/session" && (req.method === "GET" || req.method === "POST")) return await mintSession(res);
    if (p === "/api/voice/health") return json(res, 200, { ok: true, cle_xai_presente: Boolean(process.env.XAI_API_KEY) });
    json(res, 404, { erreur: "route inconnue" });
  } catch (e) {
    console.error("Erreur service voix :", e.name, e.message);
    json(res, 500, { erreur: "erreur serveur voix" });
  }
}).listen(PORT, () => {
  console.log(`🎙️  Service voix : http://localhost:${PORT}/api/realtime/session`);
  console.log(`   XAI_API_KEY ${process.env.XAI_API_KEY ? "présente" : "ABSENTE (le endpoint renverra 503)"}`);
});
