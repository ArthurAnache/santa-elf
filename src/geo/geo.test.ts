import { describe, expect, it } from "vitest";
import { distanceKm } from "./distance";
import { getUserPlace, onUserPlace, setUserPlace } from "./userPlace";
import type { LieuUtilisateur } from "./types";

const PARIS = { lat: 48.8566, lon: 2.3522 };
const LYON = { lat: 45.764, lon: 4.8357 };
const SAN_FRANCISCO = { lat: 37.7749, lon: -122.4194 };

describe("distanceKm", () => {
  it("is 0 between a point and itself", () => expect(distanceKm(PARIS, PARIS)).toBe(0));
  it("gives the known Paris-Lyon straight-line distance", () => {
    expect(distanceKm(PARIS, LYON)).toBeGreaterThanOrEqual(390);
    expect(distanceKm(PARIS, LYON)).toBeLessThanOrEqual(394);
  });
  it("is the same in both directions", () => expect(distanceKm(PARIS, LYON)).toBe(distanceKm(LYON, PARIS)));
  it("crosses the antimeridian side correctly (Paris-San Francisco)", () => {
    expect(distanceKm(PARIS, SAN_FRANCISCO)).toBeGreaterThanOrEqual(8940);
    expect(distanceKm(PARIS, SAN_FRANCISCO)).toBeLessThanOrEqual(8990);
  });
});

describe("user place store", () => {
  const lieu: LieuUtilisateur = {
    libelle: "Lyon, France", pays: "FR", precision: "ville", point: LYON,
    source_nom: "test", date_releve_iso: "2026-12-12T00:00:00Z",
  };
  it("starts empty, notifies listeners and stops after unsubscribe", () => {
    expect(getUserPlace()).toBeNull();
    const seen: (LieuUtilisateur | null)[] = [];
    const stop = onUserPlace((l) => seen.push(l));
    setUserPlace(lieu);
    expect(getUserPlace()).toEqual(lieu);
    stop();
    setUserPlace(null);
    expect(seen).toEqual([lieu]);
    expect(getUserPlace()).toBeNull();
  });
});
