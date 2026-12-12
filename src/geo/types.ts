// Places on the map: where a seller ships from and where the user is.
// Shared by C (catalogue), A (voice) and the map card.
// Not in contracts.ts yet: it moves there only with the whole team's agreement.

/** A point on the map (WGS 84). */
export type GeoPoint = { lat: number; lon: number };

/** How precise a place is. A point is the centre of that area, never a street address. */
export type PrecisionLieu = "ville" | "code_postal" | "pays";

/**
 * Where a seller ships from, as published by the price source.
 * Rule 6: never invented. A source that publishes no location gives no LieuVendeur at all
 * (the field is absent on the offer). The demo sources publish none.
 */
export type LieuVendeur = {
  libelle: string; // shown to the user, ex. "Lyon, France"
  pays: string; // ISO 3166-1 alpha-2
  ville?: string;
  code_postal?: string; // as published by the source; may be partial ("941**")
  precision: PrecisionLieu;
  /** Centre of the published place. Absent when the place could not be located: never guessed. */
  point?: GeoPoint;
  source_nom: string; // who published the location (the offer's source)
  date_releve_iso: string;
};

/**
 * The user's own place, from POST /api/geo. City or postal code level only.
 * It lives in the browser's memory (src/geo/userPlace.ts): never stored on the server, never logged.
 */
export type LieuUtilisateur = {
  libelle: string;
  pays?: string;
  precision: PrecisionLieu;
  point: GeoPoint;
  source_nom: string; // the geocoding service, ex. "OpenStreetMap Nominatim"
  date_releve_iso: string;
};
