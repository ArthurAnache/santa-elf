import { describe, expect, it, vi } from "vitest";
import { GEOCODER_SOURCE_NOM, GeoNotFoundError, GeoServiceError, createGeocoder, locateUser, toGeoResult } from "./geocode";

const LYON = {
  lat: "45.7578137",
  lon: "4.8320114",
  name: "Lyon",
  addresstype: "city",
  address: { city: "Lyon", state: "Auvergne-Rhône-Alpes", country: "France", country_code: "fr" },
};
const POSTCODE = {
  lat: "45.7597",
  lon: "4.8422",
  name: "69003",
  addresstype: "postcode",
  address: { postcode: "69003", city: "Lyon", country: "France", country_code: "fr" },
};
const STREET = { lat: "45.76", lon: "4.83", name: "Rue de la République", addresstype: "road", address: { road: "Rue de la République", city: "Lyon", country_code: "fr" } };

/** A fake clock: sleep() moves time forward, and every call is recorded. */
function setup(answer: (url: URL) => Promise<Response> | Response) {
  let t = 1_000_000;
  const calls: { url: URL; at: number; headers: Record<string, string> }[] = [];
  const fetchFn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, at: t, headers: init?.headers as Record<string, string> });
    return answer(url);
  });
  const g = createGeocoder({
    fetch: fetchFn as unknown as typeof fetch,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    baseUrl: "https://geo.test",
  });
  return { g, calls, advance: (ms: number) => (t += ms) };
}

describe("geocode (Nominatim)", () => {
  it("returns a city-level place for the user, with source and date", async () => {
    const { g, calls } = setup(() => Response.json([LYON]));
    const lieu = await locateUser("Lyon", g);
    expect(lieu).toMatchObject({ libelle: "Lyon, France", pays: "FR", precision: "ville", source_nom: GEOCODER_SOURCE_NOM });
    expect(lieu.point).toEqual({ lat: 45.758, lon: 4.832 });
    expect(calls[0].url.searchParams.get("q")).toBe("Lyon");
    expect(calls[0].url.searchParams.get("format")).toBe("jsonv2");
  });

  it("sends a generic app User-Agent (no person, no email)", async () => {
    const { g, calls } = setup(() => Response.json([LYON]));
    await g.search("Lyon");
    const ua = calls[0].headers["User-Agent"];
    expect(ua).toMatch(/^LutinVocalDuPole\//);
    expect(ua).not.toMatch(/@|murilo/i);
  });

  it("reads a postal code at postal-code precision", async () => {
    const { g } = setup(() => Response.json([POSTCODE]));
    expect(await g.search("69003")).toMatchObject({ precision: "code_postal", libelle: "69003, Lyon, France", code_postal: "69003" });
  });

  it("searches a bare postal code in France only; a code with a country searches everywhere", async () => {
    const { g, calls } = setup(() => Response.json([POSTCODE]));
    await g.search("69003");
    await g.search("94107 USA");
    expect(calls[0].url.searchParams.get("countrycodes")).toBe("fr");
    expect(calls[1].url.searchParams.get("countrycodes")).toBeNull();
  });

  it("refuses street-level matches: not found rather than an address", async () => {
    const { g } = setup(() => Response.json([STREET]));
    await expect(g.search("rue de la république")).rejects.toBeInstanceOf(GeoNotFoundError);
    expect(toGeoResult(STREET)).toBeNull();
  });

  it("not found -> GeoNotFoundError, and the miss is cached (no repeated query)", async () => {
    const { g, calls } = setup(() => Response.json([]));
    await expect(g.search("Zzyzx-sur-Mer")).rejects.toBeInstanceOf(GeoNotFoundError);
    await expect(g.search("zzyzx-sur-mer")).rejects.toBeInstanceOf(GeoNotFoundError);
    expect(calls).toHaveLength(1);
  });

  it("caches results", async () => {
    const { g, calls } = setup(() => Response.json([LYON]));
    await g.search("Lyon");
    await g.search(" lyon ");
    expect(calls).toHaveLength(1);
  });

  it("timeout or network failure -> GeoServiceError", async () => {
    const { g } = setup(() => {
      throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    });
    const err = await g.search("Lyon").catch((e) => e);
    expect(err).toBeInstanceOf(GeoServiceError);
    expect(err.message).toBe("geocoder timeout");
    expect(err.message).not.toContain("Lyon"); // the query is never in logs or errors
  });

  it("HTTP error -> GeoServiceError", async () => {
    const { g } = setup(() => new Response("busy", { status: 429 }));
    await expect(g.search("Paris")).rejects.toBeInstanceOf(GeoServiceError);
  });

  it("aborts a slow request after 3 s (real timer)", async () => {
    const g = createGeocoder({
      baseUrl: "https://geo.test",
      fetch: ((_u: URL, init?: RequestInit) =>
        new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch,
    });
    const started = Date.now();
    await expect(g.search("Lyon")).rejects.toBeInstanceOf(GeoServiceError);
    expect(Date.now() - started).toBeGreaterThanOrEqual(2900);
    expect(Date.now() - started).toBeLessThan(4500);
  }, 10_000);

  it("sends at most one request per second, one at a time", async () => {
    const { g, calls } = setup(() => Response.json([LYON]));
    await Promise.all([g.search("Lyon"), g.search("Paris"), g.search("Lille"), g.search("Nantes")]);
    expect(calls).toHaveLength(4);
    for (let i = 1; i < calls.length; i++) expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(1000);
  });

  it("structured lookup for a seller place uses city/postalcode/country fields", async () => {
    const { g, calls } = setup(() => Response.json([LYON]));
    await g.searchStructured({ ville: "Lyon", pays: "FR" });
    expect(calls[0].url.searchParams.get("city")).toBe("Lyon");
    expect(calls[0].url.searchParams.get("countrycodes")).toBe("fr");
    expect(calls[0].url.searchParams.get("q")).toBeNull();
  });
});
