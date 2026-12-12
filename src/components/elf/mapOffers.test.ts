import { describe, expect, it } from "vitest";
import type { LieuUtilisateur, LieuVendeur } from "@/geo/types";
import {
  GEO_INDISPONIBLE, lignesOffre, meilleureOffre, messageErreurGeo, parseLieuUtilisateur, phraseSansVendeur,
  texteDistance, trierOffres,
} from "./mapOffers";
import type { Offre } from "./types";
import { eur, jour, releve } from "./types";

const PARIS = { lat: 48.8566, lon: 2.3522 };
const LYON = { lat: 45.764, lon: 4.8357 };
const RELEVE = "2026-12-12T09:30:00Z";

// Offre is the server's QuoteAnalysis: the fields the map does not read are filled once here.
const offre = (vendeur: string, lieu_vendeur?: LieuVendeur): Offre => ({
  produit_id: "test:1", delai_jours: 3, source: "flux_partenaire", jours_de_marge: 2,
  vendeur, prix_eur: 80, frais_livraison_eur: 5, total_eur: 85,
  date_arrivee_estimee: "2026-12-18", date_limite_commande: "2026-12-15", a_temps: true, dans_budget: true,
  source_nom: "Source test", date_releve_iso: RELEVE,
  ...(lieu_vendeur ? { lieu_vendeur } : {}),
});
const lieuVendeur = (extra: Partial<LieuVendeur> = {}): LieuVendeur => ({
  libelle: "Paris, France", pays: "FR", precision: "ville", source_nom: "Source test", date_releve_iso: RELEVE, ...extra,
});
const VOUS: LieuUtilisateur = {
  libelle: "Lyon, France", pays: "FR", precision: "ville", point: LYON, source_nom: "OpenStreetMap Nominatim", date_releve_iso: RELEVE,
};

describe("trierOffres", () => {
  it("pins only offers whose published place has a usable point", () => {
    const tri = trierOffres([
      offre("A", lieuVendeur({ point: PARIS })),
      offre("B", lieuVendeur()), // published, not located
      offre("C", lieuVendeur({ point: { lat: 95, lon: Number.NaN } })), // unusable point: never pinned
      offre("D"), // the source publishes no place
    ]);
    expect(tri.surCarte.map((o) => o.vendeur)).toEqual(["A"]);
    expect(tri.nonLocalisees.map((o) => o.vendeur)).toEqual(["B", "C"]);
    expect(tri.sansLieu.map((o) => o.vendeur)).toEqual(["D"]);
  });
  it("says why no seller is on the map, and says nothing when one is", () => {
    expect(phraseSansVendeur(trierOffres([offre("D")]))).toContain("ne publie le lieu d'expédition");
    expect(phraseSansVendeur(trierOffres([offre("B", lieuVendeur()), offre("D")]))).toContain("impossible à situer");
    expect(phraseSansVendeur(trierOffres([offre("A", lieuVendeur({ point: PARIS }))]))).toBeNull();
    expect(phraseSansVendeur(trierOffres([]))).toBeNull();
  });
});

describe("labels", () => {
  it("labels a distance as straight-line, and 0 km as under 1 km", () => {
    expect(texteDistance(392)).toBe("environ 392 km à vol d'oiseau");
    expect(texteDistance(0)).toBe("moins de 1 km à vol d'oiseau");
  });
  it("gives seller place, total, source, reading date and the offer's arrival date; distance only with a user place", () => {
    const [o] = trierOffres([offre("A", lieuVendeur({ point: PARIS }))]).surCarte;
    const sans = lignesOffre(o, null).join("\n");
    for (const part of ["Paris, France", "centre de la ville", eur(85), "Source test", releve(RELEVE), jour("2026-12-18")]) expect(sans).toContain(part);
    expect(sans).not.toContain("vol d'oiseau");
    const km = Number(/environ (\d+) km à vol d'oiseau/.exec(lignesOffre(o, VOUS).join("\n"))?.[1]);
    expect(km).toBeGreaterThanOrEqual(390);
    expect(km).toBeLessThanOrEqual(394);
  });
});

describe("meilleureOffre", () => {
  const compromis = offre("B");
  const choix = { moins_cher_a_temps: null, meilleur_compromis: compromis, raison_compromis: null };
  it("reads the server's offre_retenue, even null, and falls back to meilleur_compromis only when it is absent", () => {
    expect(meilleureOffre({ choix, offre_retenue: offre("A") })?.vendeur).toBe("A");
    expect(meilleureOffre({ choix, offre_retenue: null })).toBeNull();
    expect(meilleureOffre({ choix })?.vendeur).toBe("B");
  });
});

describe("POST /api/geo answers", () => {
  it("keeps a valid place and refuses one without a usable point", () => {
    expect(parseLieuUtilisateur(VOUS)).toEqual(VOUS);
    expect(parseLieuUtilisateur({ ...VOUS, point: undefined })).toBeNull();
    expect(parseLieuUtilisateur({ ...VOUS, point: { lat: 45, lon: 200 } })).toBeNull();
    expect(parseLieuUtilisateur({ ...VOUS, precision: "adresse" })).toBeNull();
    expect(parseLieuUtilisateur(null)).toBeNull();
  });
  it("shows the route's French error, and 'unavailable' (not 'not found') when there is none", () => {
    expect(messageErreurGeo({ erreur: "Lieu introuvable" })).toBe("Lieu introuvable");
    expect(messageErreurGeo(null)).toBe(GEO_INDISPONIBLE);
  });
});
