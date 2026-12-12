// Lutin Vocal du Pôle : interface (Membre D)
const API = window.LUTIN_API_BASE || "";
const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const eur = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const dateFr = (iso, opts = { day: "numeric", month: "short" }) => new Date(iso).toLocaleDateString("fr-FR", opts);
const dateHeureFr = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function call(path, opts = {}) {
  const r = await fetch(API + path, { headers: { "content-type": "application/json", ...(opts.headers || {}) }, ...opts });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur || r.status);
  return r.json();
}

const state = { recipient: null, reco: null, choix: null, quotes: [], cart: null };

// ---------- Neige (canvas) ----------
(function snow() {
  if (reduced) return;
  const c = $("#snow"), ctx = c.getContext("2d");
  let W, H, flakes;
  const resize = () => {
    W = c.width = innerWidth * devicePixelRatio; H = c.height = innerHeight * devicePixelRatio;
    flakes = Array.from({ length: Math.round(innerWidth / 9) }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: (Math.random() * 1.8 + .4) * devicePixelRatio,
      v: Math.random() * .5 + .25, d: Math.random() * Math.PI * 2,
    }));
  };
  resize(); addEventListener("resize", resize);
  (function frame(t) {
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.v * devicePixelRatio; f.x += Math.sin(t / 2000 + f.d) * .3 * devicePixelRatio;
      if (f.y > H) { f.y = -5; f.x = Math.random() * W; }
      ctx.globalAlpha = .35 + f.r / 6;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fillStyle = "#f4f8ff"; ctx.fill();
    }
    requestAnimationFrame(frame);
  })(0);
})();

// ---------- Modes (simulé / relais) ----------
call("/api/health").then((h) => {
  const labels = { voix: "Voix (A)", reco: "Recommandation (B)", catalogue: "Catalogue (C)" };
  $("#modes").innerHTML = Object.entries(h.mode).map(([k, v]) =>
    `<span class="pill ${v === "relais" ? "live" : "sim"}">${labels[k]} · ${v}</span>`).join("") +
    `<span class="pill">🔐 ${h.secrets_presents.length ? h.secrets_presents.length + " clé(s) via 1Password" : "aucune clé chargée"}</span>`;
}).catch(() => {});

// ---------- Conversation ----------
function bubble(who, text) {
  const li = document.createElement("li");
  li.className = who;
  li.innerHTML = `<span class="who">${who === "lutin" ? "Le lutin (IA)" : "Vous"}</span>${esc(text)}`;
  $("#bubbles").append(li); li.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
}
let speakOn = false;
function lutinSays(text) {
  bubble("lutin", text);
  if (speakOn && "speechSynthesis" in window) {
    const u = new SpeechSynthesisUtterance(text); u.lang = "fr-FR"; u.rate = 1.02;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
}
// Règle : le lutin dit dès le début qu'il est une IA.
lutinSays("Bonjour ! Je suis le Lutin du Pôle, une intelligence artificielle. Dites-moi pour qui vous cherchez un cadeau. Je propose, je compare, je prépare le panier, mais c'est toujours vous qui validez.");

// Commandes reconnues localement (en attendant la session temps réel du Membre A).
// Aucune ne valide un achat : « valider » renvoie toujours vers le bouton.
function handleUtterance(text) {
  bubble("moi", text);
  const t = text.toLowerCase();
  if (/valide|paye|achète|commande/.test(t))
    return lutinSays("Je ne peux pas valider un achat à la voix. Le bouton « Valider » est là pour ça, juste sous le panier.");
  const f = $("#recipient");
  const prenom = text.match(/pour\s+([A-ZÀ-Ý][\wà-ÿ-]+)/); if (prenom) f.prenom.value = prenom[1];
  const budget = t.match(/(\d+)\s*(€|euros?)/); if (budget) f.budget_max_usd.value = budget[1];
  const aime = t.match(/(?:adore|aime)\s+(?:le |la |les |l')?(.+)$/); if (aime) f.centres_interet.value = aime[1].replace(/ et /g, ", ");
  if (prenom || budget || aime) { lutinSays("C'est noté. Je réfléchis à voix haute…"); f.requestSubmit(); }
  else lutinSays("Dites-moi par exemple : « un cadeau pour Léa, 50 euros, elle adore le thé ».");
}
$("#talk").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#say").value.trim(); if (v) { $("#say").value = ""; handleUtterance(v); } });

// Micro : session du Membre A si disponible, sinon reconnaissance du navigateur.
$("#mic").addEventListener("click", async () => {
  const btn = $("#mic");
  speakOn = true;
  try {
    const s = await call("/api/realtime/session");
    if (!s.simule) {
      if (!window.LutinVoix) await import("/voice/voix.js").catch(() => {});
      if (window.LutinVoix?.start) {
        if (btn.getAttribute("aria-pressed") === "true") { window.LutinVoix.stop?.(); btn.setAttribute("aria-pressed", "false"); return; }
        btn.setAttribute("aria-pressed", "true");
        speakOn = false; // Grok Voice parle lui-même : pas de synthèse du navigateur en double
        return window.LutinVoix.start(s, {
          onUser: (t) => bubble("moi", t),
          onLutin: (t) => bubble("lutin", t),
          onTool: onVoiceTool,
          onState: (st) => { if (st === "closed" || st === "error") btn.setAttribute("aria-pressed", "false"); },
        });
      }
    }
  } catch {}
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return lutinSays("Ce navigateur ne reconnaît pas la voix. Écrivez-moi plutôt, ou ouvrez Chrome.");
  const rec = new SR(); rec.lang = "fr-FR"; rec.interimResults = false;
  btn.setAttribute("aria-pressed", "true");
  rec.onresult = (e) => handleUtterance(e.results[0][0].transcript);
  rec.onend = () => btn.setAttribute("aria-pressed", "false");
  rec.start();
});

// Résultats des outils vocaux (Membre A) → mise à jour de l'interface.
// Aucun outil vocal ne valide : la validation reste sur le bouton.
async function onVoiceTool(name, args, result) {
  if (!result || result.erreur) return;
  if (name === "ajouter_destinataire") {
    state.recipient = result;
    f.prenom.value = result.prenom ?? f.prenom.value;
    if (result.budget_max_usd) f.budget_max_usd.value = result.budget_max_usd;
    if (result.centres_interet) f.centres_interet.value = result.centres_interet.join(", ");
    if (result.a_eviter) f.a_eviter.value = result.a_eviter.join(", ");
    $("#destLabel").textContent = `Chez ${result.prenom}`;
  } else if (name === "recommander_cadeaux" && result.propositions) {
    state.reco = result; $("#thinking").textContent = "Raisonnement lu à voix haute par le lutin."; renderProps(result);
  } else if (name === "comparer_prix") {
    const quotes = Array.isArray(result) ? result : result.quotes;
    if (quotes?.length && state.recipient) {
      state.produit_id = quotes[0].produit_id;
      state.choix ??= { cadeau: result.title || args.keywords || quotes[0].produit_id, prix_estime_usd: quotes[0].prix_usd };
      renderQuotes(quotes);
      call(`/api/prices/history?produit_id=${encodeURIComponent(state.produit_id)}`).then(renderChart).catch(() => {});
    }
  } else if (name === "generer_boule_a_neige" && result.url) {
    const glass = $(".globe-glass"), img = new Image(); img.src = result.url; img.alt = "Boule à neige";
    await img.decode().catch(() => {}); glass.innerHTML = ""; glass.append(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("shown")));
  } else if (name === "preparer_panier" && result.id) {
    state.cart = result; state.choix ??= { cadeau: result.produit_id };
    renderCart(); flySleigh();
  }
}

// ---------- Destinataire → recommandations en flux ----------
const f = $("#recipient");
f.date_limite_livraison.value = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
f.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = {
    prenom: f.prenom.value.trim(), budget_max_usd: Number(f.budget_max_usd.value),
    date_limite_livraison: new Date(f.date_limite_livraison.value).toISOString(),
    centres_interet: list(f.centres_interet.value), a_eviter: list(f.a_eviter.value), deja_offert: [],
  };
  if (f.souvenir_partage.value.trim()) data.souvenir_partage = f.souvenir_partage.value.trim();
  state.recipient = await call("/api/recipients", { method: "POST", body: JSON.stringify(data) });
  $("#destLabel").textContent = `Chez ${state.recipient.prenom}`;
  const { id } = await call("/api/recommendations", { method: "POST", body: JSON.stringify({ recipient_id: state.recipient.id }) });
  streamThinking(id);
});

function streamThinking(id) {
  const box = $("#thinking"); box.textContent = ""; $("#props").innerHTML = ""; $("#missing").textContent = "";
  const caret = document.createElement("span"); caret.className = "caret"; box.append(caret);
  const es = new EventSource(`${API}/api/recommendations/${id}/stream`);
  es.addEventListener("pensee", (e) => caret.before(JSON.parse(e.data)));
  es.addEventListener("resultat", (e) => {
    es.close(); caret.remove();
    state.reco = JSON.parse(e.data);
    renderProps(state.reco);
    lutinSays(`J'ai trois idées pour ${state.recipient.prenom}. Choisissez celle qui vous parle.`);
  });
  es.onerror = () => { es.close(); caret.remove(); };
}

function renderProps(reco) {
  const confLabel = { elevee: "Confiance élevée", moyenne: "Confiance moyenne", faible: "Confiance faible" };
  $("#props").innerHTML = reco.propositions.map((p, i) => `
    <article class="prop" style="animation-delay:${i * 120}ms">
      <span class="tag">${esc(p.categorie)}</span>
      <h3>${esc(p.cadeau)}</h3>
      <span class="price">≈ ${eur(p.prix_estime_usd)}</span>
      <p>${esc(p.raison)}</p>
      <span class="conf ${p.confiance}">${confLabel[p.confiance]}</span>
      <span class="muted small">À vérifier : ${esc(p.a_verifier)}</span>
      <button class="gold" data-i="${i}">Choisir ce cadeau</button>
    </article>`).join("");
  if (reco.informations_manquantes.length)
    $("#missing").textContent = `Pour affiner : ${reco.informations_manquantes.join(" · ")}`;
  $("#props").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => choose(Number(b.dataset.i))));
}

// ---------- Choix → boule à neige + prix ----------
async function choose(i) {
  state.choix = state.reco.propositions[i];
  document.querySelectorAll(".prop").forEach((el, k) => el.classList.toggle("chosen", k === i));
  const produit_id = "p-" + state.choix.cadeau.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-");
  state.produit_id = produit_id;
  lutinSays(`Bon choix. Je compare les prix pour « ${state.choix.cadeau} » et je prépare la boule à neige.`);
  revealGlobe(state.choix.cadeau);
  const q = `produit_id=${encodeURIComponent(produit_id)}&recipient_id=${state.recipient.id}&prix_base=${state.choix.prix_estime_usd}&max_price_usd=${state.recipient.budget_max_usd}&deadline_iso=${encodeURIComponent(state.recipient.date_limite_livraison)}`;
  const [quotes, hist] = await Promise.all([call(`/api/prices?${q}`), call(`/api/prices/history?${q}`).catch(() => [])]);
  state.quotes = quotes;
  renderQuotes(quotes);
  renderChart(hist);
}

const POEMS = ["Le lutin souffle sur le verre…", "Les flocons cherchent leur place…", "Un peu de lumière dorée…", "Presque prêt…"];
async function revealGlobe(cadeau) {
  const glass = $(".globe-glass");
  glass.innerHTML = `<p class="poem" id="poem">${POEMS[0]}</p>`;
  let k = 0;
  const timer = setInterval(() => { const p = $("#poem"); if (p) p.textContent = POEMS[++k % POEMS.length]; }, 1800);
  try {
    const { url, simule } = await call("/api/images/snowglobe", { method: "POST", body: JSON.stringify({ cadeau }) });
    const img = new Image(); img.alt = `Boule à neige : ${cadeau}`; img.src = url;
    await img.decode().catch(() => {});
    clearInterval(timer); glass.innerHTML = ""; glass.append(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("shown")));
    $(".globe").querySelector(".globe-note")?.remove();
    $(".globe").insertAdjacentHTML("beforeend", `<div class="globe-base"></div><p class="globe-note">${simule ? "Illustration de secours (clé OpenAI absente)" : "Image générée par OpenAI"}</p>`);
  } catch { clearInterval(timer); glass.innerHTML = `<p class="poem">La neige n'a pas pris cette fois.</p>`; }
}

// Règle : chaque prix affiche sa source et sa date de relevé.
function renderQuotes(quotes) {
  const total = (q) => q.prix_usd + q.frais_livraison_usd;
  const limite = new Date(state.recipient.date_limite_livraison);
  const best = quotes.filter((q) => Date.now() + q.delai_jours * 864e5 <= limite).sort((a, b) => total(a) - total(b))[0];
  $("#quotes tbody").innerHTML = quotes.map((q) => `
    <tr class="${q === best ? "best" : ""}">
      <td>${esc(q.vendeur)}</td><td>${eur(q.prix_usd)}</td><td>${q.frais_livraison_usd ? eur(q.frais_livraison_usd) : "Offerte"}</td>
      <td>${q.delai_jours} j</td>
      <td>${esc(q.source_nom)}<span class="src">${q.source === "api_officielle" ? "API officielle" : "Flux partenaire"}</span></td>
      <td>${dateHeureFr(q.date_releve_iso)}</td>
      <td><button class="ghost" data-v="${esc(q.vendeur)}">Préparer</button></td>
    </tr>`).join("");
  $("#quotes tbody").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => prepareCart(quotes.find((q) => q.vendeur === b.dataset.v))));
  if (best) lutinSays(`Le meilleur total livré à temps : ${eur(total(best))} chez ${best.vendeur}.`);
}

// ---------- Graphique d'historique (une série, survol avec source + date) ----------
function renderChart(points) {
  const el = $("#chart");
  if (!points.length) { el.innerHTML = `<p class="muted">Historique indisponible.</p>`; return; }
  const W = el.clientWidth, H = el.clientHeight, m = { l: 44, r: 12, t: 12, b: 24 };
  const xs = points.map((p) => +new Date(p.date_releve_iso)), ys = points.map((p) => p.prix_usd);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const yMin = Math.floor(Math.min(...ys) * .95), yMax = Math.ceil(Math.max(...ys) * 1.05);
  const X = (v) => m.l + (v - x0) / (x1 - x0 || 1) * (W - m.l - m.r);
  const Y = (v) => H - m.b - (v - yMin) / (yMax - yMin || 1) * (H - m.t - m.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(p.prix_usd).toFixed(1)}`).join("");
  const ticks = [0, .5, 1].map((k) => yMin + k * (yMax - yMin));
  const lo = ys.indexOf(Math.min(...ys)), last = ys.length - 1;
  const simule = points.some((p) => /SIMUL/i.test(p.source_nom));
  el.innerHTML = `
    ${simule ? `<span class="sim-badge">Données simulées</span>` : ""}
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5c25b" stop-opacity=".22"/><stop offset="1" stop-color="#f5c25b" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map((v) => `<line class="grid-l" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)} €</text>`).join("")}
      <text class="axis" x="${m.l}" y="${H - 6}">${dateFr(points[0].date_releve_iso)}</text>
      <text class="axis" x="${W - m.r}" y="${H - 6}" text-anchor="end">${dateFr(points[last].date_releve_iso)}</text>
      <path class="area" d="${d}L${X(x1)},${H - m.b}L${X(x0)},${H - m.b}Z"/>
      <path class="line" id="pline" d="${d}"/>
      <circle class="dot" r="4" cx="${X(xs[lo])}" cy="${Y(ys[lo])}"/><text class="flag" x="${X(xs[lo])}" y="${Y(ys[lo]) + 18}" text-anchor="middle">plus bas</text>
      <circle class="dot" r="4" cx="${X(xs[last])}" cy="${Y(ys[last])}"/>
      <g id="hover" style="display:none"><line class="cross" y1="${m.t}" y2="${H - m.b}"/><circle class="dot" r="5"/></g>
      <rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent" id="hit"/>
    </svg>
    <div class="tip" style="display:none"></div>`;
  const line = $("#pline");
  if (!reduced) {
    const len = line.getTotalLength();
    line.style.strokeDasharray = len; line.style.strokeDashoffset = len;
    line.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 1400, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" });
  }
  const hover = el.querySelector("#hover"), tip = el.querySelector(".tip");
  const hit = el.querySelector("#hit");
  hit.addEventListener("pointermove", (ev) => {
    const r = el.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width);
    let i = 0; for (let k = 1; k < xs.length; k++) if (Math.abs(X(xs[k]) - px) < Math.abs(X(xs[i]) - px)) i = k;
    const p = points[i], cx = X(xs[i]), cy = Y(p.prix_usd);
    hover.style.display = ""; hover.querySelector("line").setAttribute("x1", cx); hover.querySelector("line").setAttribute("x2", cx);
    hover.querySelector("circle").setAttribute("cx", cx); hover.querySelector("circle").setAttribute("cy", cy);
    tip.style.display = ""; tip.style.left = `${cx * r.width / W}px`; tip.style.top = `${cy * r.height / H}px`;
    tip.innerHTML = `<b>${eur(p.prix_usd)}</b><br>${esc(p.source_nom)} · ${p.source === "api_officielle" ? "API officielle" : "Flux partenaire"}<br>Relevé le ${dateHeureFr(p.date_releve_iso)}`;
  });
  hit.addEventListener("pointerleave", () => { hover.style.display = "none"; tip.style.display = "none"; });
  $("#histTable").innerHTML = `<tr><th>Relevé le</th><th>Prix</th><th>Source</th></tr>` +
    points.map((p) => `<tr><td>${dateHeureFr(p.date_releve_iso)}</td><td>${eur(p.prix_usd)}</td><td>${esc(p.source_nom)}</td></tr>`).join("");
}

// ---------- Panier + traîneau ----------
async function prepareCart(q) {
  state.cart = await call("/api/carts", { method: "POST", body: JSON.stringify({
    recipient_id: state.recipient.id, produit_id: state.produit_id,
    total_usd: q.prix_usd + q.frais_livraison_usd, delai_jours: q.delai_jours, vendeur: q.vendeur,
    budget_max_usd: state.recipient.budget_max_usd, deadline_iso: state.recipient.date_limite_livraison,
  }) });
  state.cart.vendeur = q.vendeur;
  renderCart();
  flySleigh();
  lutinSays(`Le panier est prêt : ${eur(state.cart.total_usd)}. Je n'ai rien payé. Si tout vous va, appuyez sur « Valider ».`);
}

function renderCart() {
  const c = state.cart;
  const etats = { brouillon: "Brouillon", en_attente_validation: "En attente de votre validation", valide: "Validé" };
  $("#cart").innerHTML = `
    <dl>
      <dt>Cadeau</dt><dd>${esc(state.choix.cadeau)}</dd>
      <dt>Pour</dt><dd>${esc(state.recipient.prenom)}</dd>
      <dt>Vendeur</dt><dd>${esc(c.vendeur || "")}</dd>
      <dt>Arrivée estimée</dt><dd>${dateFr(c.date_arrivee_estimee, { weekday: "long", day: "numeric", month: "long" })}</dd>
      <dt>Statut</dt><dd><span class="status ${c.statut}">${etats[c.statut]}</span></dd>
    </dl>
    <p class="total">${eur(c.total_usd)}</p>
    <button class="validate" id="validate" ${c.statut === "valide" ? "disabled" : ""}>${c.statut === "valide" ? "Validé ✓" : "Valider"}</button>`;
  $("#validate")?.addEventListener("click", openConfirm);
}

function flySleigh() {
  const route = $("#route"), sleigh = $("#sleigh"), len = route.getTotalLength();
  const place = (k) => {
    const p = route.getPointAtLength(k * len), q = route.getPointAtLength(Math.min(len, k * len + 1));
    const a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
    sleigh.setAttribute("transform", `translate(${p.x} ${p.y}) rotate(${a})`);
  };
  if (reduced) return place(1);
  const t0 = performance.now(), dur = 3200;
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    place(e); if (k < 1) requestAnimationFrame(step);
  })(t0);
}

// Validation : uniquement par ce bouton, avec confirmation.
function openConfirm() {
  $("#confirmText").textContent = `${state.choix.cadeau} pour ${state.recipient.prenom}, ${eur(state.cart.total_usd)} chez ${state.cart.vendeur}.`;
  $("#confirm").showModal();
}
$("#confirm").addEventListener("close", async () => {
  if ($("#confirm").returnValue !== "oui") return;
  const h = { "x-lutin-origine": "interface" };
  try {
    const { nonce } = await call(`/api/ui/carts/${state.cart.id}/nonce`, { headers: h });
    const v = await call(`/api/carts/${state.cart.id}/validate`, { method: "POST", headers: h, body: JSON.stringify({ nonce }) });
    state.cart = { ...state.cart, ...v };
    renderCart();
    lutinSays(`C'est validé par vous. Le traîneau est en route pour ${state.recipient.prenom} !`);
  } catch (e) { lutinSays(`La validation a échoué : ${e.message}`); }
});
