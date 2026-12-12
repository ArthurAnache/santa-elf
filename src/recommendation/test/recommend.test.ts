import assert from "node:assert/strict";
import test from "node:test";
import { semanticallySameGift } from "../constraints.ts";
import { createGrokModel, extractOutputText } from "../grok.ts";
import { createMemoryCache, formatSse, recommend, recommendEvents, RecommendationError } from "../index.ts";
import type { GrokCompleteRequest, Proposition, Recipient, RecommendationModel } from "../types.ts";

const NOW = new Date("2026-12-12T12:00:00Z");

function recipient(overrides: Partial<Recipient> = {}): Recipient {
  return {
    id: "rec-camille",
    prenom: "Camille",
    budget_max_eur: 40,
    date_limite_livraison: "2026-12-24",
    centres_interet: ["lecture", "thé"],
    a_eviter: [],
    deja_offert: [],
    ...overrides,
  };
}

function proposition(
  cadeau: string,
  prix: number,
  overrides: Partial<Proposition> = {},
): Proposition {
  return {
    cadeau,
    categorie: "Divers",
    prix_estime_eur: prix,
    raison: `${cadeau} correspond au profil.`,
    confiance: "elevee",
    a_verifier: "Disponibilité à confirmer.",
    ...overrides,
  };
}

function generated(
  id: string,
  propositions: Proposition[],
  recipientId = id,
): unknown {
  return {
    recipient_id: recipientId,
    informations_manquantes: [],
    propositions,
  };
}

const ACCEPT = { accepte: true, rejets: [] };

function scripted(
  onCall: (request: GrokCompleteRequest, index: number) => unknown,
): RecommendationModel & { calls: GrokCompleteRequest[] } {
  const calls: GrokCompleteRequest[] = [];
  return {
    calls,
    async complete(request) {
      calls.push(request);
      const value = onCall(request, calls.length);
      if (value instanceof Error) throw value;
      return value;
    },
  };
}

function safeGifts(id: string) {
  return generated(id, [
    proposition("Atlas des oiseaux", 18),
    proposition("Lampe de lecture", 22),
    proposition("Jeu de quilles", 15),
  ]);
}

test("semantic comparison catches synonyms, plurals and contained gifts", () => {
  assert.equal(semanticallySameGift("Foulard en cachemire", "écharpe"), true);
  assert.equal(semanticallySameGift("Casque audio sans fil", "écouteurs bluetooth"), true);
  assert.equal(semanticallySameGift("Coffret de thés d'hiver", "thé"), true);
  assert.equal(semanticallySameGift("Livre de cuisine illustré", "livre"), true);
  assert.equal(semanticallySameGift("Théâtre de marionnettes", "thé"), false);
});

test("rejects an over-budget gift and retries within the real budget", async () => {
  const person = recipient({ budget_max_eur: 30 });
  const client = scripted((request, index) => {
    if (request.purpose === "verification") return ACCEPT;
    if (index === 1) {
      return generated(person.id, [
        proposition("Manteau", 80),
        proposition("Carnet", 10),
        proposition("Bougie neutre", 12),
      ]);
    }
    return generated(person.id, [
      proposition("Carnet relié", 20),
      proposition("Affiche", 15),
      proposition("Jeu de cartes", 10),
    ]);
  });
  const result = await recommend(person, { client, cache: null, now: NOW });
  assert.equal(result.propositions.length, 3);
  assert.ok(result.propositions.every((item) => item.prix_estime_eur <= 30));
  assert.equal(client.calls.filter((call) => call.purpose === "generation").length, 2);
});

test("verification rejects semantic exclusions and previously offered gifts", async () => {
  const person = recipient({
    a_eviter: ["écharpe"],
    deja_offert: ["écouteurs bluetooth"],
  });
  const client = scripted((request, index) => {
    if (request.purpose === "verification") return ACCEPT;
    const generation = client.calls.filter((call) => call.purpose === "generation").length;
    if (generation === 1) {
      return generated(person.id, [
        proposition("Foulard en cachemire", 20),
        proposition("Casque audio sans fil", 25),
        proposition("Atlas des oiseaux", 18),
      ]);
    }
    assert.match(request.input, /trop proche|déjà offert/);
    assert.ok(index > 1);
    return safeGifts(person.id);
  });
  const result = await recommend(person, { client, cache: null, now: NOW });
  assert.deepEqual(
    result.propositions.map((item) => item.cadeau),
    ["Atlas des oiseaux", "Lampe de lecture", "Jeu de quilles"],
  );
  assert.equal(client.calls.filter((call) => call.purpose === "verification").length, 1);
});

test("rejects a verifier failure even when the wording is not an exact match", async () => {
  const person = recipient({ deja_offert: ["roman illustré"] });
  const client = scripted((request) => {
    if (request.purpose === "verification") {
      const checks = client.calls.filter((call) => call.purpose === "verification").length;
      if (checks === 1) {
        return {
          accepte: false,
          rejets: [{ index: 0, motif: "Le recueil reste un livre, déjà offert sous une autre forme." }],
        };
      }
      return ACCEPT;
    }
    const generation = client.calls.filter((call) => call.purpose === "generation").length;
    if (generation === 1) {
      return generated(person.id, [
        proposition("Recueil de contes", 16),
        proposition("Lampe de lecture", 22),
        proposition("Jeu de quilles", 15),
      ]);
    }
    return safeGifts(person.id);
  });
  const result = await recommend(person, { client, cache: null, now: NOW });
  assert.equal(result.propositions[0]?.cadeau, "Atlas des oiseaux");
  assert.match(client.calls[2]?.input ?? "", /déjà offert sous une autre forme/);
});

test("rejects invalid JSON, then accepts a later valid response", async () => {
  const person = recipient();
  const client = scripted((request) => {
    if (request.purpose === "verification") return ACCEPT;
    const generation = client.calls.filter((call) => call.purpose === "generation").length;
    return generation === 1 ? "pas du json {" : safeGifts(person.id);
  });
  const result = await recommend(person, { client, cache: null, now: NOW });
  assert.equal(result.recipient_id, person.id);
  await assert.rejects(
    () =>
      recommend(person, {
        cache: null,
        now: NOW,
        maxAttempts: 2,
        client: {
          async complete() {
            return "toujours invalide";
          },
        },
      }),
    (error: unknown) => error instanceof RecommendationError && error.code === "invalid_response",
  );
});

test("rejects negative prices, duplicate gifts and the wrong recipient id", async () => {
  const person = recipient();
  const cases: unknown[] = [
    generated(person.id, [
      proposition("Carnet", -2),
      proposition("Affiche", 10),
      proposition("Jeu", 12),
    ]),
    generated(person.id, [
      proposition("Carnet", 10),
      proposition("Carnet", 12),
      proposition("Jeu", 14),
    ]),
    generated(person.id, [
      proposition("Carnet", 10),
      proposition("Affiche", 12),
      proposition("Jeu", 14),
    ], "quelqu-un-d-autre"),
  ];
  for (const invalid of cases) {
    const client = scripted((request) => {
      if (request.purpose === "verification") return ACCEPT;
      const generation = client.calls.filter((call) => call.purpose === "generation").length;
      return generation === 1 ? invalid : safeGifts(person.id);
    });
    const result = await recommend(person, { client, cache: null, now: NOW });
    assert.equal(result.propositions.length, 3);
    assert.ok(result.propositions.every((item) => item.prix_estime_eur >= 0));
    assert.equal(result.recipient_id, person.id);
    assert.equal(new Set(result.propositions.map((item) => item.cadeau)).size, 3);
  }
});

test("reports a missing or invalid budget without inventing one", async () => {
  for (const budget of [-5, Number.NaN, undefined]) {
    const person = recipient({ budget_max_eur: budget as number, id: `budget-${String(budget)}` });
    let prompt = "";
    const client = scripted((request) => {
      if (request.purpose === "generation") prompt = request.input;
      if (request.purpose === "verification") return ACCEPT;
      return generated(person.id, [
        proposition("Atlas des oiseaux", 18),
        proposition("Lampe de lecture", 22),
        proposition("Jeu de quilles", 80),
      ]);
    });
    const result = await recommend(person, { client, cache: null, now: NOW });
    assert.match(prompt, /absent_ou_invalide/);
    assert.match(prompt, /N'invente aucun montant/);
    assert.equal(prompt.includes('"budget_max_eur":null'), true);
    assert.equal(prompt.includes("50"), false);
    assert.ok(result.informations_manquantes.some((item) => item.includes("Aucun plafond")));
    assert.equal(result.informations_manquantes.some((item) => /\d+\s*€/.test(item)), false);
    assert.ok(result.propositions.every((item) => item.confiance === "faible"));
    assert.equal(result.propositions[2]?.prix_estime_eur, 80);
  }
});

test("records missing interests and keeps explanations concise", async () => {
  const person = recipient({ centres_interet: [], souvenir_partage: undefined });
  const events = [];
  const client = scripted((request) => {
    if (request.purpose === "verification") return ACCEPT;
    return safeGifts(person.id);
  });
  for await (const event of recommendEvents(person, { client, cache: null, now: NOW })) {
    events.push(event);
  }
  const result = events.find((event) => event.type === "resultat");
  assert.ok(result && result.type === "resultat");
  assert.ok(
    result.recommendation.informations_manquantes.some((item) => item.includes("centres d'intérêt")),
  );
  assert.ok(result.recommendation.propositions.every((item) => item.confiance === "faible"));
  const explanations = events.filter((event) => event.type === "explication");
  assert.equal(explanations.length, 3);
  assert.ok(events.every((event) => !JSON.stringify(event).includes("reasoning")));
  assert.ok(
    explanations.every((event) => event.type === "explication" && event.raison.length <= 240),
  );
});

test("does not replace a failed API call with mock recommendations", async () => {
  const previousMock = process.env.RECOMMENDATION_MOCK;
  process.env.RECOMMENDATION_MOCK = "true";
  try {
    await assert.rejects(
      () =>
        recommend(recipient({ id: "api-fail" }), {
          mock: false,
          cache: null,
          now: NOW,
          maxAttempts: 1,
          apiKey: "op-secret-xyz",
          fetch: async () => {
            throw new Error("network down");
          },
        }),
      (error: unknown) => {
        assert.ok(error instanceof RecommendationError);
        assert.equal(error.code, "api_error");
        assert.equal(error.message.includes("op-secret-xyz"), false);
        assert.equal(error.message.includes("Coffret de thés"), false);
        return true;
      },
    );
  } finally {
    if (previousMock === undefined) delete process.env.RECOMMENDATION_MOCK;
    else process.env.RECOMMENDATION_MOCK = previousMock;
  }
});

test("explicit mock stays inside the budget and the exclusions", async () => {
  const previousKey = process.env.XAI_API_KEY;
  delete process.env.XAI_API_KEY;
  try {
    const person = recipient({
      id: "mock-camille",
      budget_max_eur: 45,
      a_eviter: ["parfum", "alcool", "thé"],
      deja_offert: ["écharpe en laine", "bougie parfumée"],
      centres_interet: ["lecture", "thé", "randonnée"],
    });
    const events = [];
    for await (const event of recommendEvents(person, { mock: true, cache: null, now: NOW })) {
      events.push(event);
    }
    const result = events.find((event) => event.type === "resultat");
    assert.ok(result && result.type === "resultat");
    assert.equal(result.recommendation.propositions.length, 3);
    for (const item of result.recommendation.propositions) {
      assert.ok(item.prix_estime_eur <= 45);
      assert.ok(item.prix_estime_eur >= 0);
      assert.match(item.a_verifier, /estim/i);
      assert.equal(semanticallySameGift(item.cadeau, "thé"), false);
      assert.equal(semanticallySameGift(item.cadeau, "écharpe"), false);
      assert.equal(semanticallySameGift(item.cadeau, "parfum"), false);
      assert.equal(semanticallySameGift(item.categorie, "alcool"), false);
    }
    assert.equal(events[0]?.type, "progress");
    assert.match(formatSse(events[0]), /^event: progress\ndata: .*\n\n$/s);
  } finally {
    if (previousKey === undefined) delete process.env.XAI_API_KEY;
    else process.env.XAI_API_KEY = previousKey;
  }
});

test("environment variables set the overall and per-call deadlines", async () => {
  const previousTotal = process.env.RECOMMENDATION_TIMEOUT_MS;
  const previousRequest = process.env.RECOMMENDATION_REQUEST_TIMEOUT_MS;
  process.env.RECOMMENDATION_TIMEOUT_MS = "5000";
  process.env.RECOMMENDATION_REQUEST_TIMEOUT_MS = "80";
  try {
    await assert.rejects(
      () =>
        recommend(recipient({ id: "env-timeout" }), {
          mock: false,
          cache: null,
          now: NOW,
          maxAttempts: 1,
          apiKey: "server-key",
          fetch: (_url, init) =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), {
                once: true,
              });
            }),
        }),
      (error: unknown) => error instanceof RecommendationError && error.code === "timeout",
    );
  } finally {
    if (previousTotal === undefined) delete process.env.RECOMMENDATION_TIMEOUT_MS;
    else process.env.RECOMMENDATION_TIMEOUT_MS = previousTotal;
    if (previousRequest === undefined) delete process.env.RECOMMENDATION_REQUEST_TIMEOUT_MS;
    else process.env.RECOMMENDATION_REQUEST_TIMEOUT_MS = previousRequest;
  }
});

test("reuses a cached profile and stops the deadline", async () => {
  const person = recipient({ id: "cache-me" });
  const cache = createMemoryCache();
  const client = scripted((request) => (request.purpose === "verification" ? ACCEPT : safeGifts(person.id)));
  await recommend(person, { client, cache, now: NOW });
  const events = [];
  for await (const event of recommendEvents(person, { client, cache, now: NOW })) events.push(event);
  assert.equal(client.calls.length, 2);
  assert.equal(events[0]?.type === "progress" && events[0].etape, "cache");

  await assert.rejects(
    () =>
      recommend(recipient({ id: "too-slow" }), {
        cache: null,
        now: NOW,
        timeoutMs: 80,
        client: {
          async complete(request) {
            await new Promise((resolve, reject) => {
              request.signal.addEventListener("abort", () => reject(request.signal.reason), {
                once: true,
              });
            });
          },
        },
      }),
    (error: unknown) => error instanceof RecommendationError && error.code === "timeout",
  );
});

test("calls Grok with the documented model, a low reasoning effort and no tools", async () => {
  const previousModel = process.env.GROK_MODEL;
  delete process.env.GROK_MODEL;
  const payloads: Array<Record<string, unknown>> = [];
  const secret = "op-secret-xyz";
  try {
    await assert.rejects(
      () =>
        recommend(recipient({ id: "grok-request" }), {
          mock: false,
          cache: null,
          now: NOW,
          maxAttempts: 1,
          apiKey: secret,
          fetch: async (_url, init) => {
            payloads.push(JSON.parse(String(init?.body)));
            const headers = init?.headers as Record<string, string>;
            assert.equal(headers.Authorization, `Bearer ${secret}`);
            return new Response(JSON.stringify({ error: { message: "unavailable" } }), {
              status: 503,
              headers: { "content-type": "application/json" },
            });
          },
        }),
      (error: unknown) => error instanceof RecommendationError && error.code === "api_error",
    );
    const body = payloads[0];
    assert.ok(body);
    assert.equal(body.model, "grok-4.7");
    assert.deepEqual(body.reasoning, { effort: "low" });
    assert.equal(body.stream, true);
    assert.equal("tools" in body, false);
    assert.equal(JSON.stringify(body).includes("web_search"), false);
    assert.equal(JSON.stringify(body).includes(secret), false);
  } finally {
    if (previousModel === undefined) delete process.env.GROK_MODEL;
    else process.env.GROK_MODEL = previousModel;
  }
});

test("reads GROK_MODEL and ignores private reasoning text", async () => {
  const previousModel = process.env.GROK_MODEL;
  process.env.GROK_MODEL = "grok-4.3";
  const answer = JSON.stringify(safeGifts("grok-stream"));
  const sse = (text: string) =>
    [
      "event: response.reasoning_summary_text.delta",
      `data: ${JSON.stringify({ type: "response.reasoning_summary_text.delta", delta: "chaine secrete de pensee" })}`,
      "",
      "event: response.output_item.done",
      `data: ${JSON.stringify({ type: "response.output_item.done", item: { type: "reasoning", encrypted_content: "secret-bytes" } })}`,
      "",
      "event: response.completed",
      `data: ${JSON.stringify({
        type: "response.completed",
        response: {
          output_text: text,
          output: [
            { type: "reasoning", encrypted_content: "secret-bytes" },
            { type: "message", content: [{ type: "output_text", text }] },
          ],
        },
      })}`,
      "",
    ].join("\n");
  try {
    let model = "";
    const result = await recommend(recipient({ id: "grok-stream" }), {
      mock: false,
      cache: null,
      now: NOW,
      apiKey: "server-key",
      fetch: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string; prompt_cache_key: string };
        model = body.model;
        const text = body.prompt_cache_key.endsWith("verification")
          ? JSON.stringify(ACCEPT)
          : answer;
        return new Response(sse(text), {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      },
    });
    assert.equal(model, "grok-4.3");
    assert.equal(result.propositions[0]?.cadeau, "Atlas des oiseaux");
    assert.equal(JSON.stringify(result).includes("chaine secrete"), false);
    assert.equal(JSON.stringify(result).includes("secret-bytes"), false);
    assert.equal(extractOutputText({ output_text: answer }), answer);
  } finally {
    if (previousModel === undefined) delete process.env.GROK_MODEL;
    else process.env.GROK_MODEL = previousModel;
  }
});

test("refuses to call Grok from the browser or without a server-side key", async () => {
  const previousKey = process.env.XAI_API_KEY;
  delete process.env.XAI_API_KEY;
  const runtime = globalThis as { window?: unknown };
  try {
    await assert.rejects(
      () => recommend(recipient({ id: "no-key" }), { mock: false, cache: null, now: NOW }),
      (error: unknown) => error instanceof RecommendationError && error.code === "missing_api_key",
    );
    runtime.window = {};
    assert.throws(
      () => createGrokModel({ apiKey: "server-key" }),
      (error: unknown) => error instanceof RecommendationError && /serveur/.test(error.message),
    );
  } finally {
    delete runtime.window;
    if (previousKey === undefined) delete process.env.XAI_API_KEY;
    else process.env.XAI_API_KEY = previousKey;
  }
});
