// Straight-line ("à vol d'oiseau") distance between two points. The one place for this rule:
// the map card and the voice brief both import it.
// It is NOT a road distance and says nothing about delivery time: arrival dates come from the
// delay the source publishes (src/catalog/delivery.ts), never from a distance.

import type { GeoPoint } from "./types";

const EARTH_RADIUS_KM = 6371.0088; // mean Earth radius

/** Great-circle distance in kilometres (haversine), rounded to the kilometre. */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h))));
}
