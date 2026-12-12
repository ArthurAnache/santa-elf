// Pure helpers of the map card: which offers can be put on the map and the texts shown in
// the pins and in the list under the map. No Leaflet and no DOM here: tested in mapOffers.test.ts.
// Rule 6: a seller place is shown only as the source published it. Nothing here guesses a place.

import { distanceKm } from "@/geo/distance";
import type { GeoPoint, LieuUtilisateur, LieuVendeur, PrecisionLieu } from "@/geo/types";
import type { Offre, PrixData } from "./types";
import { eur, jour, releve } from "./types";

/** An offer whose published place has a point: the only kind that gets a pin. */
export type OffreSurCarte = Offre & { lieu_vendeur: LieuVendeur & { point: GeoPoint } };

/** Same key as the price table (JSON loses object identity). */
export const offreKey = (o: Offre) => `${o.source_nom}|${o.vendeur}`;
export const memeOffre = (a: Offre | null, b: Offre) => !!a && offreKey(a) === offreKey(b);

/** Finite coordinates inside the WGS 84 ranges. Anything else is treated as "not located". */
export function isValidPoint(p: unknown): p is GeoPoint {
  if (typeof p !== "object" || p === null) return false;
  const { lat, lon } = p as Record<string, unknown>;
  return (
    typeof lat === "number" && typeof lon === "number" &&
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  );
}

export type OffresTriees = {
  /** The source published a place and it has a point. */
  surCarte: OffreSurCarte[];
  /** The source published a place, but it could not be located: listed, never pinned. */
  nonLocalisees: (Offre & { lieu_vendeur: LieuVendeur })[];
  /** The source publishes no place (all demo offers today). */
  sansLieu: Offre[];
};

/** Splits the offers by what the source says about the shipping place. Order is kept. */
export function trierOffres(offres: Offre[]): OffresTriees {
  const tri: OffresTriees = { surCarte: [], nonLocalisees: [], sansLieu: [] };
  for (const o of offres) {
    const lieu = o.lieu_vendeur;
    if (!lieu) tri.sansLieu.push(o);
    else if (isValidPoint(lieu.point)) tri.surCarte.push(o as OffreSurCarte);
    else tri.nonLocalisees.push({ ...o, lieu_vendeur: lieu });
  }
  return tri;
}

/**
 * The offer the dashed line starts from. The ranking rule lives on the server
 * (retainedOffer in src/catalog/optimize.ts, sent as offre_retenue): it is read here, not redone.
 * Older responses without offre_retenue fall back to the server's meilleur_compromis.
 */
export function meilleureOffre(data: Pick<PrixData, "choix" | "offre_retenue">): Offre | null {
  return data.offre_retenue !== undefined ? data.offre_retenue : data.choix.meilleur_compromis;
}

/** A pin is the centre of an area, never an address: say which area. */
export const LIBELLE_PRECISION: Record<PrecisionLieu, string> = {
  ville: "centre de la ville",
  code_postal: "centre de la zone postale",
  pays: "centre du pays",
};

const km = new Intl.NumberFormat("fr-FR");

/**
 * Text of a straight-line distance. distanceKm rounds to the kilometre, so 0 means "under 1 km"
 * between the two centres, not "no distance".
 */
export function texteDistance(distance: number): string {
  return distance < 1 ? "moins de 1 km à vol d'oiseau" : `environ ${km.format(distance)} km à vol d'oiseau`;
}

/** Straight-line distance seller -> user, or null while the user's place is unknown. */
export function distanceOffre(o: OffreSurCarte, lieu: LieuUtilisateur | null): number | null {
  return lieu ? distanceKm(o.lieu_vendeur.point, lieu.point) : null;
}

/**
 * The lines of a seller pin. The popup and the list under the map both render these, so they
 * always say the same thing. The arrival date is the offer's own date, never a guess from the distance.
 */
export function lignesOffre(o: OffreSurCarte, lieu: LieuUtilisateur | null): string[] {
  const l = o.lieu_vendeur;
  const lignes = [
    `Expédié depuis ${l.libelle} (${LIBELLE_PRECISION[l.precision]}) · lieu publié par ${l.source_nom}`,
    `Total livraison comprise : ${eur(o.total_eur)}`,
    `Source : ${o.source_nom} · relevé le ${releve(o.date_releve_iso)}`,
    `Arrivée estimée : ${jour(o.date_arrivee_estimee)} (date annoncée par l'offre)`,
  ];
  const d = distanceOffre(o, lieu);
  if (d !== null) lignes.push(`Distance jusqu'à vous : ${texteDistance(d)}`);
  return lignes;
}

/** The lines of the user's pin. */
export function lignesLieuUtilisateur(lieu: LieuUtilisateur): string[] {
  return [
    `${lieu.libelle} (${LIBELLE_PRECISION[lieu.precision]})`,
    `Source : ${lieu.source_nom} · relevé le ${releve(lieu.date_releve_iso)}`,
  ];
}

/**
 * The sentence shown when no seller is on the map, or null when at least one is (or when there
 * is no offer at all, which the card words differently). "Not published" and "not located" are
 * two different facts, so they get two different sentences.
 */
export function phraseSansVendeur(tri: OffresTriees): string | null {
  if (tri.surCarte.length > 0) return null;
  if (tri.sansLieu.length + tri.nonLocalisees.length === 0) return null;
  if (tri.nonLocalisees.length === 0) {
    return "Aucune source de ces offres ne publie le lieu d'expédition : aucun vendeur n'est donc placé sur la carte. Le lutin n'invente pas de lieu.";
  }
  return "Aucun vendeur n'a pu être placé sur la carte : le lieu d'expédition est soit non publié par la source, soit impossible à situer. Le lutin n'invente pas de lieu.";
}

const PRECISIONS: readonly string[] = ["ville", "code_postal", "pays"];

/** Checks the body of POST /api/geo before it is kept: a place without a usable point is refused. */
export function parseLieuUtilisateur(json: unknown): LieuUtilisateur | null {
  if (typeof json !== "object" || json === null) return null;
  const j = json as Record<string, unknown>;
  if (typeof j.libelle !== "string" || j.libelle.trim() === "") return null;
  if (typeof j.precision !== "string" || !PRECISIONS.includes(j.precision)) return null;
  if (!isValidPoint(j.point)) return null;
  if (typeof j.source_nom !== "string" || typeof j.date_releve_iso !== "string") return null;
  return {
    libelle: j.libelle,
    ...(typeof j.pays === "string" ? { pays: j.pays } : {}),
    precision: j.precision as PrecisionLieu,
    point: { lat: j.point.lat, lon: j.point.lon },
    source_nom: j.source_nom,
    date_releve_iso: j.date_releve_iso,
  };
}

export const GEO_INDISPONIBLE = "Le service de localisation n'est pas disponible pour le moment.";

/**
 * The message for a failed POST /api/geo. The route answers { erreur } in French (404 not found,
 * 400 invalid input, 502 geocoder down). A failure without that body (route missing, HTML error page)
 * is "service unavailable", never "place not found": we do not know that.
 */
export function messageErreurGeo(json: unknown): string {
  const erreur = typeof json === "object" && json !== null ? (json as Record<string, unknown>).erreur : undefined;
  return typeof erreur === "string" && erreur.trim() !== "" ? erreur : GEO_INDISPONIBLE;
}
