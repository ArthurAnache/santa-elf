import { describe, expect, it, vi } from "vitest";
import { SnowGlobeError, createSnowGlobes, mimeOf, snowGlobePrompt } from "./snowglobe";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const answer = (bytes = JPEG) => new Response(JSON.stringify({ data: [{ b64_json: bytes.toString("base64") }] }), { status: 200 });

function service(fetchImpl: typeof fetch, apiKey: string | undefined = "test-key") {
  let n = 0;
  return createSnowGlobes({ fetch: fetchImpl, apiKey: () => apiKey, model: () => "image-model", newId: () => `id-${++n}` });
}

describe("snow globe prompt", () => {
  it("names the gift and forbids text, wrapping and people", () => {
    const p = snowGlobePrompt("  Télescope   d'initiation ");
    expect(p).toContain("Télescope d'initiation.");
    expect(p).toMatch(/No gift box, no wrapping paper/);
    expect(p).toMatch(/no text/);
    expect(p).toMatch(/no people/);
  });
});

describe("snow globe images", () => {
  it("sends only the gift to the xAI image API and keeps the bytes", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => answer());
    const s = service(fetchImpl as unknown as typeof fetch);
    const id = await s.generate("Jeu de société");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.x.ai/v1/images/generations");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const body = JSON.parse(init!.body as string);
    expect(Object.keys(body).sort()).toEqual(["aspect_ratio", "model", "n", "prompt", "response_format"]);
    expect(body).toMatchObject({ model: "image-model", n: 1, response_format: "b64_json", prompt: snowGlobePrompt("Jeu de société") });
    expect(s.get(id)).toEqual({ bytes: new Uint8Array(JPEG), mime: "image/jpeg" });
    expect(s.get("unknown")).toBeUndefined();
  });

  it("draws the same gift once, whatever its case and spaces", async () => {
    const fetchImpl = vi.fn(async () => answer());
    const s = service(fetchImpl as unknown as typeof fetch);
    const [a, b] = await Promise.all([s.generate("Plaid en laine"), s.generate(" plaid  en LAINE ")]);
    expect(a).toBe(b);
    expect(await s.generate("Bougie")).not.toBe(a);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failure: the next request tries again", async () => {
    const fetchImpl = vi.fn(async () => answer());
    fetchImpl.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    const s = service(fetchImpl as unknown as typeof fetch);
    await expect(s.generate("Bougie")).rejects.toMatchObject({ status: 502 });
    await expect(s.generate("Bougie")).resolves.toBe("id-1");
  });

  it("reports a missing key, an empty answer and a timeout as their own errors", async () => {
    const never = vi.fn(async () => answer());
    await expect(service(never as unknown as typeof fetch, "").generate("Bougie")).rejects.toMatchObject({ status: 503 });
    expect(never).not.toHaveBeenCalled();
    const empty = service((async () => new Response(JSON.stringify({ data: [{ url: "https://x" }] }))) as unknown as typeof fetch);
    await expect(empty.generate("Bougie")).rejects.toBeInstanceOf(SnowGlobeError);
    const slow = service((async () => { throw Object.assign(new Error("late"), { name: "TimeoutError" }); }) as unknown as typeof fetch);
    await expect(slow.generate("Bougie")).rejects.toMatchObject({ status: 504 });
  });

  it("forgets the oldest image beyond 40, and draws its gift again", async () => {
    const fetchImpl = vi.fn(async () => answer());
    const s = service(fetchImpl as unknown as typeof fetch);
    const first = await s.generate("cadeau 0");
    for (let i = 1; i <= 40; i++) await s.generate(`cadeau ${i}`);
    expect(s.get(first)).toBeUndefined();
    await Promise.resolve(); // let the forgotten gift leave the index
    expect(await s.generate("cadeau 0")).toBe("id-42");
  });

  it("reads the image type from its first bytes", () => {
    expect(mimeOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(mimeOf(new Uint8Array(Buffer.from("RIFF0000WEBP")))).toBe("image/webp");
    expect(mimeOf(new Uint8Array(JPEG))).toBe("image/jpeg");
  });
});
