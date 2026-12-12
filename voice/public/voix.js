// Lutin Vocal du Pôle : client vocal Grok Voice (Membre A).
// Plain ES module, no build step. The bench serves it at /voice/voix.js.
//
//   window.LutinVoix.start(session, { onUser, onLutin, onTool, onState, onUserPartial, onLutinPartial })
//   window.LutinVoix.stop()
//
// session = { token, expires_at, model } from GET /api/realtime/session.
// onState receives: "connecting" | "listening" | "user_speaking" | "thinking" | "speaking" | "closed" | "error".
// Rule: NO tool can validate a purchase. Validation is only the UI "Valider" button.

const RATE = 24000;            // PCM16 mono, input and output
const CHUNK = RATE / 10;       // send ~100 ms per input_audio_buffer.append
const API = window.LUTIN_API_BASE || "";

// ---------------------------------------------------------------------------
// Persona and tools
// ---------------------------------------------------------------------------
const GREETING =
  "Hi, I'm the North Pole Elf, an AI assistant, not a real person. Who are we finding a gift for this year?";

const INSTRUCTIONS = `# Role
You are the North Pole Elf, a warm and playful AI gift helper. You are an AI, not a human and not a real elf: if anyone asks, say so plainly. You speak English.

# Style
- This is a spoken conversation. Keep every answer to one to three short sentences.
- No lists, no markdown, no URLs. Say prices like "forty-two dollars".
- Ask one question at a time.

# What you do
1. Learn about the gift recipient: first name, maximum budget in US dollars, the date the gift must arrive by, interests, things to avoid, gifts already given. When you know at least the first name and the budget, call ajouter_destinataire.
2. Call recommander_cadeaux to get three gift ideas, then describe them briefly and ask which one the user likes.
3. When the user picks an idea, call comparer_prix with short search keywords for it. Say the best delivered total, the seller, and where the price comes from and when it was checked.
4. You can call generer_boule_a_neige to show a snow globe of the chosen gift.
5. When the user picks an offer, call preparer_panier. Then say the cart is ready, that nothing was paid, and that they must press the "Valider" button on screen themselves.

# Hard rules
- You can never buy, pay, confirm or validate a purchase. No tool can do it. If asked, say only the user can do it with the "Valider" button on screen.
- Never ask for, accept or repeat a card number, bank details, a password or a home address. If the user starts giving one, stop them kindly.
- Only use prices returned by your tools. Never invent prices, sellers or delivery dates.
- If a tool fails, say so in one sentence and offer to try again.`;

const TOOLS = [
  {
    type: "function",
    name: "ajouter_destinataire",
    description: "Save the gift recipient's profile. Call when you know at least the first name and the budget.",
    parameters: {
      type: "object",
      properties: {
        prenom: { type: "string", description: "Recipient first name" },
        budget_max_usd: { type: "number", description: "Maximum budget in US dollars" },
        date_limite_livraison: { type: "string", description: "Latest delivery date, ISO 8601 (YYYY-MM-DD). Omit if unknown." },
        centres_interet: { type: "array", items: { type: "string" }, description: "Interests and hobbies" },
        a_eviter: { type: "array", items: { type: "string" }, description: "Things to avoid" },
        deja_offert: { type: "array", items: { type: "string" }, description: "Gifts already given" },
        souvenir_partage: { type: "string", description: "A shared memory, only if the user said it themselves" },
      },
      required: ["prenom", "budget_max_usd"],
    },
  },
  {
    type: "function",
    name: "recommander_cadeaux",
    description: "Get exactly three gift ideas for the saved recipient. Takes a few seconds.",
    parameters: {
      type: "object",
      properties: { recipient_id: { type: "string", description: "Recipient id; omit to use the current recipient" } },
    },
  },
  {
    type: "function",
    name: "comparer_prix",
    description: "Search authorized catalogs and compare offers (price, shipping, delivery time, source, check date) for a gift.",
    parameters: {
      type: "object",
      properties: { keywords: { type: "string", description: "Short product search keywords in English, e.g. 'wooden chess set'" } },
      required: ["keywords"],
    },
  },
  {
    type: "function",
    name: "generer_boule_a_neige",
    description: "Show an illustrated snow globe with the gift inside on the user's screen.",
    parameters: {
      type: "object",
      properties: { cadeau: { type: "string", description: "Short description of the gift" } },
      required: ["cadeau"],
    },
  },
  {
    type: "function",
    name: "preparer_panier",
    description:
      "Prepare a cart for one offer from the last price comparison. Does NOT pay or validate: the user must press the Valider button.",
    parameters: {
      type: "object",
      properties: {
        vendeur: { type: "string", description: "Seller name of the chosen offer; omit for the best offer" },
        produit_id: { type: "string", description: "produit_id of the chosen offer, if known" },
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Bench API (same origin). Validation endpoints are blocked here on purpose.
// ---------------------------------------------------------------------------
async function api(path, opts = {}) {
  if (/\/validate\b|\/api\/ui\//.test(path)) throw new Error("La validation se fait uniquement avec le bouton « Valider ».");
  const r = await fetch(API + path, { ...opts, headers: { "content-type": "application/json", ...(opts.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.erreur || `HTTP ${r.status}`);
  return body;
}
const post = (path, data) => api(path, { method: "POST", body: JSON.stringify(data) });

// Reads the recommendation SSE stream until the "resultat" event.
async function readRecommendation(id, onThought, timeoutMs = 90_000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${API}/api/recommendations/${encodeURIComponent(id)}/stream`, { signal: ctrl.signal });
    if (!r.ok || !r.body) throw new Error(`flux de recommandation HTTP ${r.status}`);
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value.replace(/\r\n/g, "\n");
      let sep;
      while ((sep = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        let event = "message", data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data += (data ? "\n" : "") + line.slice(5).replace(/^ /, "");
        }
        if (event === "pensee") { try { onThought?.(JSON.parse(data)); } catch {} }
        if (event === "resultat") { reader.cancel().catch(() => {}); return JSON.parse(data); }
      }
    }
    throw new Error("flux terminé sans résultat");
  } finally {
    clearTimeout(timer);
  }
}

const slug = (s) => "p-" + String(s).toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
const total = (q) => q.total_usd ?? +(q.prix_usd + (q.frais_livraison_usd || 0)).toFixed(2);

// ---------------------------------------------------------------------------
// Tool implementations. Each returns { ui, model }:
//   ui    -> passed to onTool (shape expected by onVoiceTool in public/app.js)
//   model -> compact JSON sent back to Grok
// ---------------------------------------------------------------------------
function makeTools(ctx) {
  return {
    async ajouter_destinataire(a) {
      const deadline = a.date_limite_livraison && !isNaN(Date.parse(a.date_limite_livraison))
        ? new Date(a.date_limite_livraison).toISOString()
        : new Date(Date.now() + 10 * 864e5).toISOString();
      const data = {
        prenom: String(a.prenom || "").trim(),
        budget_max_usd: Number(a.budget_max_usd) || 0,
        date_limite_livraison: deadline,
        centres_interet: a.centres_interet || [],
        a_eviter: a.a_eviter || [],
        deja_offert: a.deja_offert || [],
      };
      if (a.souvenir_partage) data.souvenir_partage = String(a.souvenir_partage);
      const rc = await post("/api/recipients", data);
      ctx.recipient = rc;
      return { ui: rc, model: { ok: true, recipient_id: rc.id, prenom: rc.prenom, budget_max_usd: rc.budget_max_usd, date_limite_livraison: rc.date_limite_livraison } };
    },

    async recommander_cadeaux(a) {
      const recipient_id = a.recipient_id || ctx.recipient?.id;
      if (!recipient_id) return { ui: { erreur: "no recipient" }, model: { ok: false, erreur: "No recipient yet: call ajouter_destinataire first." } };
      const { id } = await post("/api/recommendations", { recipient_id });
      const reco = await readRecommendation(id, ctx.onThought);
      ctx.reco = reco;
      return {
        ui: reco,
        model: {
          ok: true,
          propositions: reco.propositions.map((p) => ({ cadeau: p.cadeau, prix_estime_usd: p.prix_estime_usd, raison: p.raison, confiance: p.confiance })),
          informations_manquantes: reco.informations_manquantes,
        },
      };
    },

    async comparer_prix(a) {
      const q = String(a.keywords || "").trim();
      const rc = ctx.recipient;
      let result;
      try {
        const p = new URLSearchParams({ q, limit: "5" });
        if (rc?.budget_max_usd) p.set("max_price_usd", rc.budget_max_usd);
        if (rc?.date_limite_livraison) p.set("deadline_iso", rc.date_limite_livraison);
        result = await api(`/api/catalog/search?${p}`);
        if (!result?.quotes?.length) throw new Error("aucun résultat");
      } catch {
        // Fallback: price lookup by free slug (the catalog searches by keywords, the mock bench simulates).
        const p = new URLSearchParams({ produit_id: slug(q) });
        const est = ctx.reco?.propositions?.find((x) => x.cadeau.toLowerCase().includes(q.toLowerCase()))?.prix_estime_usd;
        if (est) p.set("prix_base", est);
        if (rc?.budget_max_usd) p.set("max_price_usd", rc.budget_max_usd);
        if (rc?.date_limite_livraison) p.set("deadline_iso", rc.date_limite_livraison);
        const quotes = await api(`/api/prices?${p}`);
        result = { query: q, title: quotes[0]?.title || q, quotes };
      }
      ctx.quotes = result.quotes;
      ctx.title = result.title;
      return {
        ui: result,
        model: {
          ok: true,
          title: result.title,
          offres: result.quotes.slice(0, 5).map((x) => ({
            produit_id: x.produit_id, vendeur: x.vendeur, total_usd: total(x), delai_jours: x.delai_jours,
            source: x.source_nom, verifie_le: x.date_releve_iso,
            hors_budget: x.over_budget || undefined, trop_tard: x.too_late || undefined,
          })),
        },
      };
    },

    async generer_boule_a_neige(a) {
      const r = await post("/api/images/snowglobe", { cadeau: String(a.cadeau || ctx.title || "a small wrapped gift") });
      // Never send the image (possibly a big data URL) back to the model.
      return { ui: r, model: { ok: true, affichee: true, illustration_de_secours: Boolean(r.simule) } };
    },

    async preparer_panier(a) {
      const rc = ctx.recipient;
      if (!rc) return { ui: { erreur: "no recipient" }, model: { ok: false, erreur: "No recipient yet." } };
      const quotes = ctx.quotes || [];
      if (!quotes.length) return { ui: { erreur: "no quotes" }, model: { ok: false, erreur: "No offers yet: call comparer_prix first." } };
      const norm = (s) => String(s || "").toLowerCase();
      const limite = Date.parse(rc.date_limite_livraison);
      const best = [...quotes].filter((x) => !x.over_budget && !x.too_late && (!limite || Date.now() + x.delai_jours * 864e5 <= limite))
        .sort((x, y) => total(x) - total(y))[0] || quotes[0];
      const q = (a.produit_id && quotes.find((x) => x.produit_id === a.produit_id))
        || (a.vendeur && quotes.find((x) => norm(x.vendeur).includes(norm(a.vendeur)) || norm(a.vendeur).includes(norm(x.vendeur))))
        || best;
      const cart = await post("/api/carts", {
        recipient_id: rc.id, produit_id: q.produit_id, total_usd: total(q), delai_jours: q.delai_jours, vendeur: q.vendeur,
      });
      const ui = { ...cart, vendeur: cart.vendeur || q.vendeur };
      return {
        ui,
        model: {
          ok: true, cart_id: cart.id, vendeur: ui.vendeur, total_usd: cart.total_usd, statut: cart.statut,
          date_arrivee_estimee: cart.date_arrivee_estimee,
          rappel: "Nothing was paid. Only the user can validate, with the Valider button on screen.",
        },
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Audio helpers
// ---------------------------------------------------------------------------
const WORKLET = `
class Cap extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor("lutin-capture", Cap);`;

function floatToB64Pcm16(f32) {
  const bytes = new Uint8Array(f32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < f32.length; i++) {
    const s = Math.max(-1, Math.min(1, f32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64Pcm16ToFloat(b64) {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 32768;
  }
  return out;
}
// Linear resampler, stateful across chunks (used only if the browser refuses a 24 kHz context).
function makeResampler(inRate, outRate) {
  if (inRate === outRate) return (x) => x;
  const step = inRate / outRate;
  let pos = 0, last = 0;
  return (x) => {
    const out = [];
    while (pos < x.length) {
      const i = Math.floor(pos), f = pos - i;
      const a = i === 0 ? last : x[i - 1], b = x[i];
      out.push(a + (b - a) * f);
      pos += step;
    }
    pos -= x.length;
    last = x[x.length - 1];
    return Float32Array.from(out);
  };
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
let current = null;

function start(session, cb = {}) {
  if (current) current.stop("restart");
  const s = new VoiceSession(session, cb);
  current = s;
  s.run(); // never rejects: failures go to onState("error")
  return Promise.resolve();
}
function stop() {
  current?.stop();
  current = null;
}

class VoiceSession {
  constructor(session, cb) {
    this.session = session || {};
    this.cb = cb;
    this.ended = false;
    this.ws = null;
    this.ready = false;            // session.updated received
    this.pendingAudio = [];        // Float32 chunks captured before the socket is ready
    this.acc = new Float32Array(0);
    this.playing = new Set();
    this.playHead = 0;
    this.itemPlay = new Map();     // item_id -> { start, response_id } for truncate
    this.dropped = new Set();      // response ids interrupted by barge-in
    this.activeResponse = null;
    this.userSpeaking = false;
    this.lutinText = new Map();    // response_id -> transcript so far
    this.lutinEmitted = new Set();
    this.calls = new Map();        // response_id -> Map(call_id -> {name, arguments})
    this.handledCalls = new Set();
    this.greetingPending = true;
    this.ctx = { onThought: cb.onThinking };
    this.tools = makeTools(this.ctx);
  }

  state(st) {
    if (this.ended && st !== "closed" && st !== "error") return;
    if (st === this.lastState) return;
    this.lastState = st;
    try { this.cb.onState?.(st); } catch (e) { console.error("[LutinVoix] onState", e); }
  }
  send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  async run() {
    try {
      if (!this.session.token) throw new Error("no ephemeral token in session");
      this.state("connecting");
      // Mic and socket in parallel (doc best practice); audio is buffered until ready.
      const micP = this.startMic();
      this.openSocket();
      await micP;
    } catch (e) {
      console.error("[LutinVoix]", e.message);
      if (e.name === "NotAllowedError") this.cb.onLutin?.("I can't hear you: microphone access was refused. You can type instead.");
      this.fail();
    }
  }

  async startMic() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (this.ended) return this.stream.getTracks().forEach((t) => t.stop());
    let ac;
    try {
      ac = new AudioContext({ sampleRate: RATE });
      this.src = ac.createMediaStreamSource(this.stream); // Firefox may refuse a rate mismatch
    } catch {
      ac?.close();
      ac = new AudioContext();
      this.src = ac.createMediaStreamSource(this.stream);
    }
    this.ac = ac;
    if (ac.state === "suspended") await ac.resume().catch(() => {});
    const resample = makeResampler(ac.sampleRate, RATE);
    const onFrame = (f32) => this.capture(resample(f32));
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await ac.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.node = new AudioWorkletNode(ac, "lutin-capture");
      this.node.port.onmessage = (e) => onFrame(e.data);
    } catch {
      this.node = ac.createScriptProcessor(4096, 1, 1);
      this.node.onaudioprocess = (e) => onFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
    }
    // Route through a muted gain so the graph runs without echoing the mic.
    this.mute = ac.createGain();
    this.mute.gain.value = 0;
    this.src.connect(this.node).connect(this.mute).connect(ac.destination);
    this.out = ac.createGain();
    this.out.connect(ac.destination);
  }

  capture(f32) {
    if (this.ended) return;
    const merged = new Float32Array(this.acc.length + f32.length);
    merged.set(this.acc); merged.set(f32, this.acc.length);
    let off = 0;
    while (merged.length - off >= CHUNK) {
      const chunk = merged.subarray(off, off + CHUNK);
      off += CHUNK;
      if (this.ready) this.send({ type: "input_audio_buffer.append", audio: floatToB64Pcm16(chunk) });
      else if (this.pendingAudio.length < 30) this.pendingAudio.push(chunk.slice()); // keep ≤ 3 s
    }
    this.acc = merged.slice(off);
  }

  openSocket() {
    const model = this.session.model || "grok-voice-latest";
    const ws = new WebSocket(`wss://api.x.ai/v1/realtime?model=${encodeURIComponent(model)}`, [`xai-client-secret.${this.session.token}`]);
    this.ws = ws;
    ws.onopen = () => {
      this.send({
        type: "session.update",
        session: {
          voice: "eve",
          instructions: INSTRUCTIONS,
          turn_detection: { type: "server_vad" },
          audio: {
            input: {
              format: { type: "audio/pcm", rate: RATE },
              transcription: { language_hint: "en", keyterms: ["Valider", "North Pole", "snow globe"] },
            },
            output: { format: { type: "audio/pcm", rate: RATE } },
          },
          tools: TOOLS,
        },
      });
    };
    ws.onmessage = (m) => {
      if (typeof m.data !== "string") return;
      let ev;
      try { ev = JSON.parse(m.data); } catch { return; }
      this.onEvent(ev).catch((e) => console.error("[LutinVoix] event", ev.type, e));
    };
    ws.onerror = () => { if (!this.ended) console.error("[LutinVoix] WebSocket error"); };
    ws.onclose = (e) => {
      if (this.ended) return;
      console.warn("[LutinVoix] socket closed", e.code, e.reason || "");
      if (e.code === 1000 || e.code === 1005) this.stop(); else this.fail();
    };
  }

  async onEvent(ev) {
    switch (ev.type) {
      case "session.updated":
        if (this.ready) return;
        this.ready = true;
        for (const c of this.pendingAudio) this.send({ type: "input_audio_buffer.append", audio: floatToB64Pcm16(c) });
        this.pendingAudio = [];
        // Rule: the elf says it is an AI in its very first sentence. force_message is spoken verbatim.
        this.send({
          type: "conversation.item.create",
          item: { type: "force_message", role: "assistant", interruptible: false, content: [{ type: "output_text", text: GREETING }] },
        });
        this.state("listening");
        return;

      case "input_audio_buffer.speech_started":
        this.userSpeaking = true;
        this.bargeIn();
        this.state("user_speaking");
        return;
      case "input_audio_buffer.speech_stopped":
        this.userSpeaking = false;
        this.state("thinking");
        return;

      case "conversation.item.input_audio_transcription.updated":
        this.cb.onUserPartial?.(ev.transcript || "");
        return;
      case "conversation.item.input_audio_transcription.completed":
        if (ev.transcript?.trim()) this.cb.onUser?.(ev.transcript.trim());
        return;

      case "response.created":
        this.activeResponse = ev.response?.id || "?";
        return;

      case "response.output_audio.delta":
      case "response.audio.delta":
        if (this.dropped.has(ev.response_id)) return;
        this.play(ev.delta, ev.item_id, ev.response_id);
        return;

      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
      case "response.output_text.delta":
      case "response.text.delta": {
        if (this.dropped.has(ev.response_id)) return;
        const t = (this.lutinText.get(ev.response_id) || "") + (ev.delta || "");
        this.lutinText.set(ev.response_id, t);
        this.cb.onLutinPartial?.(t);
        return;
      }
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done":
        this.emitLutin(ev.response_id, ev.transcript);
        return;

      case "response.function_call_arguments.done":
        this.queueCall(ev.response_id, ev.call_id, ev.name, ev.arguments);
        return;

      case "response.done":
        return this.onResponseDone(ev.response || {});

      case "error":
        // Most errors are recoverable; the session stays open.
        console.warn("[LutinVoix] server error:", ev.error?.code, ev.error?.message);
        return;
    }
  }

  emitLutin(rid, finalText) {
    if (this.lutinEmitted.has(rid)) return;
    const t = (finalText || this.lutinText.get(rid) || "").trim();
    if (!t) return;
    this.lutinEmitted.add(rid);
    this.lutinText.delete(rid);
    this.greetingPending = false;
    this.cb.onLutin?.(t);
  }

  queueCall(rid, call_id, name, args) {
    if (!call_id || this.handledCalls.has(call_id)) return;
    if (!this.calls.has(rid)) this.calls.set(rid, new Map());
    this.calls.get(rid).set(call_id, { name, arguments: args });
  }

  async onResponseDone(resp) {
    const rid = resp.id;
    if (this.activeResponse === rid || !rid) this.activeResponse = null;
    // Transcript text for this turn if no *.done arrived (e.g. interrupted).
    if (this.greetingPending && !this.lutinText.get(rid)) { this.greetingPending = false; this.cb.onLutin?.(GREETING); }
    else this.emitLutin(rid);
    // Function calls can be in response.output too; union by call_id.
    for (const it of resp.output || []) if (it.type === "function_call") this.queueCall(rid, it.call_id, it.name, it.arguments);
    const calls = this.calls.get(rid);
    this.calls.delete(rid);
    if (!calls?.size) {
      if (!this.playing.size && !this.userSpeaking) this.state("listening");
      return;
    }
    this.state("thinking");
    // Parallel tool calls: resolve ALL, send every output, then one response.create.
    await Promise.all([...calls].map(([call_id, c]) => this.runTool(call_id, c.name, c.arguments)));
    if (this.ended) return;
    // Doc guidance: wait for the current turn's audio to finish before response.create.
    await this.waitForPlayback();
    if (this.ended || this.activeResponse || this.userSpeaking) return; // VAD already started a new turn
    this.send({ type: "response.create" });
  }

  async runTool(call_id, name, rawArgs) {
    this.handledCalls.add(call_id);
    let args = {};
    try { args = rawArgs ? JSON.parse(rawArgs) : {}; } catch {}
    let out;
    const impl = this.tools[name];
    if (!impl) {
      out = { ui: { erreur: "unknown tool" }, model: { ok: false, erreur: `Unknown tool ${name}` } };
    } else {
      try { out = await impl(args); }
      catch (e) {
        console.warn("[LutinVoix] tool", name, "failed:", e.message);
        out = { ui: { erreur: e.message }, model: { ok: false, erreur: e.message } };
      }
    }
    try { await this.cb.onTool?.(name, args, out.ui); } catch (e) { console.error("[LutinVoix] onTool", e); }
    this.send({ type: "conversation.item.create", item: { type: "function_call_output", call_id, output: JSON.stringify(out.model) } });
  }

  // ---- playback ----
  play(b64, item_id, response_id) {
    if (!this.ac || !b64) return;
    const f32 = b64Pcm16ToFloat(b64);
    if (!f32.length) return;
    const buf = this.ac.createBuffer(1, f32.length, RATE);
    buf.copyToChannel(f32, 0);
    const node = this.ac.createBufferSource();
    node.buffer = buf;
    node.connect(this.out);
    const now = this.ac.currentTime;
    const at = Math.max(now + 0.02, this.playHead);
    node.start(at);
    this.playHead = at + buf.duration;
    if (item_id && !this.itemPlay.has(item_id)) this.itemPlay.set(item_id, { start: at, response_id });
    this.lastItem = item_id;
    this.playing.add(node);
    node.onended = () => {
      this.playing.delete(node);
      if (!this.playing.size) {
        this.drained?.();
        if (!this.userSpeaking && !this.activeResponse && this.lastState === "speaking") this.state("listening");
      }
    };
    this.state("speaking");
  }

  // Barge-in: stop playback immediately and drop the rest of the interrupted response.
  bargeIn() {
    if (!this.playing.size) return;
    const item = this.lastItem && this.itemPlay.get(this.lastItem);
    if (item) {
      this.dropped.add(item.response_id);
      const ms = Math.max(0, Math.round((this.ac.currentTime - item.start) * 1000));
      this.send({ type: "conversation.item.truncate", item_id: this.lastItem, content_index: 0, audio_end_ms: ms });
      this.emitLutin(item.response_id); // show what was said before the interruption
    }
    for (const n of this.playing) { try { n.onended = null; n.stop(); } catch {} }
    this.playing.clear();
    this.playHead = 0;
    this.drained?.();
  }

  waitForPlayback(maxMs = 20_000) {
    if (!this.playing.size) return Promise.resolve();
    return new Promise((ok) => {
      const t = setTimeout(done, maxMs);
      const prev = this.drained;
      function done() { clearTimeout(t); ok(); }
      this.drained = () => { this.drained = prev; prev?.(); done(); };
    });
  }

  // ---- teardown ----
  cleanup() {
    this.ended = true;
    try { for (const n of this.playing) n.stop(); } catch {}
    this.playing.clear();
    this.drained?.();
    try { this.node?.disconnect(); this.src?.disconnect(); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ac?.close().catch(() => {});
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) { try { this.ws.close(1000); } catch {} }
    if (current === this) current = null;
  }
  stop() {
    if (this.ended) return;
    this.cleanup();
    this.state("closed");
  }
  fail() {
    if (this.ended) return;
    this.cleanup();
    this.state("error");
  }
}

window.LutinVoix = { start, stop, _tools: TOOLS, _instructions: INSTRUCTIONS, _makeTools: makeTools };
export { start, stop };
