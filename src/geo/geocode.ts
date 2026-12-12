// Server-side geocoder on OpenStreetMap Nominatim. Not in contracts.ts yet.
// Usage policy (https://operations.osmfoundation.org/policies/nominatim/), followed here:
// - at most 1 request per second for the whole app: one queue, one request at a time;
// - a User-Agent naming the application (no person, no email);
// - results cached (also "not found", so the same query is never repeated);
// - the service can be switched without a code change (GEOCODER_URL);
// - no autocomplete: only explicit lookups (the user's place, a seller's published place);
// - the UI must show "© OpenStreetMap contributors" next to geocoded places (map card).
// Privacy: the query text is never logged. Results are city / postal-code level only: a street or
// house match is refused, never shown as a point.

import type { GeoPoint, LieuUtilisateur, PrecisionLieu } from "./types";
import { singleton } from "@/lib/singleton";

export const GEOCODER_SOURCE_NOM = "OpenStreetMap Nominatim";
const DEFAULT_URL = "https://nominatim.openstreetmap.org";
const DEFAULT_POSTAL_COUNTRY = "fr";
const USER_AGENT = "LutinVocalDuPole/0.1 (hackathon gift-assistant demo)";
const TIMEOUT_MS = 3000;
const MIN_INTERVAL_MS = 1000;
const CACHE_TTL_MS = 24 * 3600_000;
// A failed lookup is not retried for this long: repeating the same query hammers the service.
const FAILURE_TTL_MS = 60_000;

export class GeoNotFoundError extends Error {}
export class GeoServiceError extends Error {}

/** A place found by the geocoder, before it is shaped for the user or a seller. */
export type GeoResult = {
  libelle: string;
  pays?: string;
  ville?: string;
  code_postal?: string;
  precision: PrecisionLieu;
  point: GeoPoint;
  date_releve_iso: string;
};

type NominatimHit = {
  lat: string;
  lon: string;
  name?: string;
  addresstype?: string;
  address?: Record<string, string>;
};

// Nominatim address types we accept, and the precision they give. Anything finer (road, house,
// shop…) is refused: we never place someone, or a seller, at a street address.
const PRECISION_BY_TYPE: Record<string, PrecisionLieu> = {
  postcode: "code_postal",
  city: "ville",
  town: "ville",
  village: "ville",
  municipality: "ville",
  hamlet: "ville",
  suburb: "ville",
  city_district: "ville",
  borough: "ville",
  county: "ville",
  state: "pays",
  country: "pays",
};

function cityOf(a: Record<string, string> = {}): string | undefined {
  return a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet ?? a.suburb;
}

/** Keeps a point at about 100 m: the centre of an area, not more precise than needed. */
const round = (x: number) => Math.round(x * 1000) / 1000;

export function toGeoResult(hit: NominatimHit, now = new Date()): GeoResult | null {
  const precision = hit.addresstype ? PRECISION_BY_TYPE[hit.addresstype] : undefined;
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!precision || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const a = hit.address ?? {};
  const ville = cityOf(a) ?? (precision === "ville" ? hit.name : undefined);
  const code_postal = a.postcode;
  const pays = a.country_code?.toUpperCase();
  const libelle = [precision === "code_postal" ? code_postal : undefined, ville ?? (precision === "pays" ? hit.name : undefined), a.country]
    .filter(Boolean)
    .join(", ");
  return {
    libelle: libelle || hit.name || "Lieu",
    pays,
    ville,
    code_postal,
    precision,
    point: { lat: round(lat), lon: round(lon) },
    date_releve_iso: now.toISOString(),
  };
}

type Deps = {
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  baseUrl: string;
};

export class Geocoder {
  private cache = new Map<string, { value: GeoResult | null | Error; expiresAt: number }>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequestAt = -Infinity;

  constructor(private deps: Deps) {}

  /** Free text from the user ("Lyon", "69003"). Throws GeoNotFoundError / GeoServiceError. */
  async search(text: string): Promise<GeoResult> {
    const q = text.trim();
    // A bare postal code is ambiguous worldwide ("69003" is also in Ukraine). The app's market is
    // France (EUR, EBAY_FR), so a code alone is searched in France; "94107 USA" searches everywhere.
    const params: Record<string, string> = { q };
    if (/^\d{4,5}$/.test(q)) params.countrycodes = DEFAULT_POSTAL_COUNTRY;
    return this.lookup(`q:${JSON.stringify(params).toLowerCase()}`, params);
  }

  /** A place published by a price source (eBay item location). */
  async searchStructured(p: { ville?: string; code_postal?: string; pays: string }): Promise<GeoResult> {
    const params: Record<string, string> = { countrycodes: p.pays.toLowerCase() };
    if (p.ville) params.city = p.ville;
    if (p.code_postal) params.postalcode = p.code_postal;
    if (!p.ville && !p.code_postal) params.country = p.pays;
    const key = `s:${JSON.stringify(params).toLowerCase()}`;
    return this.lookup(key, params);
  }

  private async lookup(key: string, params: Record<string, string>): Promise<GeoResult> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > this.deps.now()) return unwrap(hit.value);
    let value: GeoResult | null | Error;
    try {
      value = await this.enqueue(() => this.request(params));
      this.cache.set(key, { value, expiresAt: this.deps.now() + CACHE_TTL_MS });
    } catch (e) {
      value = e instanceof Error ? e : new GeoServiceError(String(e));
      this.cache.set(key, { value, expiresAt: this.deps.now() + FAILURE_TTL_MS });
    }
    return unwrap(value);
  }

  /** One request at a time, at least MIN_INTERVAL_MS apart, for the whole process. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const wait = this.lastRequestAt + MIN_INTERVAL_MS - this.deps.now();
      if (wait > 0) await this.deps.sleep(wait);
      this.lastRequestAt = this.deps.now();
      return task();
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async request(params: Record<string, string>): Promise<GeoResult | null> {
    const url = new URL("/search", this.deps.baseUrl);
    for (const [k, v] of Object.entries({ ...params, format: "jsonv2", addressdetails: "1", limit: "5" })) {
      url.searchParams.set(k, v);
    }
    let res: Response;
    try {
      res = await this.deps.fetch(url, {
        headers: { "User-Agent": USER_AGENT, "Accept-Language": "fr,en" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      // Never log the query: only the kind of failure.
      const timeout = (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError";
      throw new GeoServiceError(timeout ? "geocoder timeout" : "geocoder unreachable");
    }
    if (!res.ok) throw new GeoServiceError(`geocoder HTTP ${res.status}`);
    const hits = (await res.json()) as NominatimHit[];
    for (const h of hits) {
      const r = toGeoResult(h, new Date(this.deps.now()));
      if (r) return r;
    }
    return null;
  }
}

function unwrap(v: GeoResult | null | Error): GeoResult {
  if (v instanceof Error) throw v;
  if (v === null) throw new GeoNotFoundError("not found");
  return v;
}

export function createGeocoder(deps: Partial<Deps> = {}): Geocoder {
  return new Geocoder({
    fetch: deps.fetch ?? ((...a) => fetch(...a)),
    now: deps.now ?? Date.now,
    sleep: deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
    baseUrl: deps.baseUrl ?? process.env.GEOCODER_URL ?? DEFAULT_URL,
  });
}

export const geocoder = () => singleton("geocoder", () => createGeocoder());

/** The user's place for POST /api/geo. */
export async function locateUser(text: string, g: Geocoder = geocoder()): Promise<LieuUtilisateur> {
  const r = await g.search(text);
  return {
    libelle: r.libelle,
    pays: r.pays,
    precision: r.precision,
    point: r.point,
    source_nom: GEOCODER_SOURCE_NOM,
    date_releve_iso: r.date_releve_iso,
  };
}
