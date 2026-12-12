import { describe, expect, it, vi } from "vitest";
import { createWebSearch, parseAnswer } from "./service";
import { WEB_SEARCH_SOURCE_NOM, WebSearchError } from "./types";

const answer = (trouvailles: unknown[], citations: string[] = ["https://www.fnac.com/a/1", "https://www.boulanger.com/x"]) => ({
  citations,
  output: [
    { type: "web_search_call" },
    { type: "message", content: [{ type: "output_text", text: JSON.stringify({ trouvailles }), annotations: [{ url: "https://www.darty.com/p" }] }] },
  ],
});
const item = (over: Record<string, unknown> = {}) => ({
  nom: "Casque Sony WH-1000XM5",
  marchand: "Fnac",
  url: "https://www.fnac.com/a/1",
  prix_lu_eur: 299.99,
  image_url: "https://static.fnac-static.com/x.jpg",
  ...over,
});
const DATE = "2026-12-12T14:30:00.000Z";

describe("parseAnswer (server rules)", () => {
  it("keeps a cited https product, labelled with source and search time", () => {
    const [t] = parseAnswer(answer([item()]), undefined, DATE);
    expect(t).toEqual({
      nom: "Casque Sony WH-1000XM5",
      marchand: "Fnac",
      url: "https://www.fnac.com/a/1",
      prix_lu_eur: 299.99,
      image_url: "https://static.fnac-static.com/x.jpg",
      source_nom: WEB_SEARCH_SOURCE_NOM,
      date_releve_iso: DATE,
    });
  });
  it("drops links whose host was not cited, non-https and unparsable links", () => {
    const r = parseAnswer(
      answer([item({ url: "https://invented-shop.fr/p" }), item({ url: "http://www.fnac.com/a/1" }), item({ url: "fnac" }), item({ url: "https://www.darty.com/p/2" })]),
      undefined,
      DATE,
    );
    expect(r.map((t) => t.url)).toEqual(["https://www.darty.com/p/2"]); // darty cited through annotations
  });
  it("price: positive finite or null (unknown, never 0); hors_budget above max_eur", () => {
    const r = parseAnswer(answer([item({ prix_lu_eur: 0 }), item({ prix_lu_eur: 120, url: "https://www.boulanger.com/y" })]), 100, DATE);
    expect(r[0].prix_lu_eur).toBeNull();
    expect(r[0].hors_budget).toBeUndefined();
    expect(r[1]).toMatchObject({ prix_lu_eur: 120, hors_budget: true });
    expect(parseAnswer(answer([item({ prix_lu_eur: 100 })]), 100, DATE)[0].hors_budget).toBeUndefined(); // equal = in budget
    expect(parseAnswer(answer([item({ prix_lu_eur: "12" })]), undefined, DATE)[0].prix_lu_eur).toBeNull();
  });
  it("image: https only", () => {
    expect(parseAnswer(answer([item({ image_url: "http://x/y.jpg" })]), undefined, DATE)[0].image_url).toBeUndefined();
    expect(parseAnswer(answer([item({ image_url: null })]), undefined, DATE)[0]).not.toHaveProperty("image_url");
  });
  it("at most 2 results; unreadable text gives none", () => {
    expect(parseAnswer(answer([item(), item(), item()]), undefined, DATE)).toHaveLength(2);
    expect(parseAnswer({ output: [{ type: "message", content: [{ text: "pas du JSON" }] }] }, undefined, DATE)).toEqual([]);
  });
});

describe("WebSearch service", () => {
  const ok = () => Response.json(answer([item()]));
  const make = (fetchFn: (...a: unknown[]) => Promise<Response>, key: string | null = "test-key") => {
    let t = Date.parse(DATE);
    const ws = createWebSearch({ fetch: fetchFn as unknown as typeof fetch, now: () => t, apiKey: () => key ?? undefined, model: () => "grok-test" });
    return { ws, advance: (ms: number) => (t += ms) };
  };

  it("sends only the gift idea and budget, with the web_search tool and a bearer key", async () => {
    const f = vi.fn(async () => ok());
    const { ws } = make(f);
    const r = await ws.find("Casque audio", 150);
    expect(r).toMatchObject({ cadeau: "Casque audio", source_nom: WEB_SEARCH_SOURCE_NOM, date_releve_iso: DATE });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.x.ai/v1/responses");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("grok-test");
    expect(body.tools[0]).toEqual({ type: "web_search", user_location: { type: "approximate", country: "FR" } });
    expect(body.input[1].content).toBe("Idée de cadeau : Casque audio. Budget maximum : 150 €.");
  });

  it("no key -> 503, no call, no invented result", async () => {
    const f = vi.fn(async () => ok());
    const { ws } = make(f, null);
    await expect(ws.find("Casque audio")).rejects.toMatchObject({ status: 503, message: "Recherche web indisponible" });
    expect(f).not.toHaveBeenCalled();
  });

  it("timeout -> 504, HTTP error -> 502, and failures are not cached", async () => {
    const timeout = make(async () => {
      throw Object.assign(new Error("aborted"), { name: "TimeoutError" });
    });
    await expect(timeout.ws.find("x cadeau")).rejects.toMatchObject({ status: 504 });
    let calls = 0;
    const http = make(async () => (++calls === 1 ? new Response("", { status: 500 }) : ok()));
    const err = await http.ws.find("Casque audio").catch((e) => e);
    expect(err).toBeInstanceOf(WebSearchError);
    expect(err.status).toBe(502);
    expect((await http.ws.find("Casque audio")).trouvailles).toHaveLength(1); // retried, not cached
  });

  it("shares the in-flight call and caches successes for 30 min", async () => {
    const f = vi.fn(async () => ok());
    const { ws, advance } = make(f);
    await Promise.all([ws.find("Casque audio", 150), ws.find("  casque   AUDIO ", 150)]);
    expect(f).toHaveBeenCalledTimes(1);
    await ws.find("casque audio", 150);
    expect(f).toHaveBeenCalledTimes(1);
    await ws.find("casque audio", 200); // other budget, other key
    expect(f).toHaveBeenCalledTimes(2);
    advance(31 * 60_000);
    await ws.find("casque audio", 150);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("an empty result is a normal answer", async () => {
    const { ws } = make(async () => Response.json(answer([])));
    expect((await ws.find("licorne")).trouvailles).toEqual([]);
  });
});
