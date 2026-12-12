"use client";
// Map of the parcel journey: seller -> user, one straight line (no road route).
// Rule 6: a seller pin exists only when the price source publishes a place. The demo sources
// publish none, so today the card says so instead of showing a pin. Nothing is invented.
// The user's place is city or postal-code level and lives in this page's memory only
// (src/geo/userPlace.ts). Arrival dates come from the offer, never from the distance.
//
// Tiles: OpenStreetMap standard layer, under https://operations.osmfoundation.org/policies/tiles/
// (read 2026-12-12): the exact HTTPS URL, the attribution always visible on the map, the browser's
// own cache and Referer left untouched, no prefetch and no offline copy. The map is created only
// when there is a pin to show, so no tile is fetched for an empty map.

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GeoPoint } from "@/geo/types";
import { getUserPlace, onUserPlace, setUserPlace } from "@/geo/userPlace";
import {
  GEO_INDISPONIBLE, LIBELLE_PRECISION, lignesLieuUtilisateur, lignesOffre, meilleureOffre, memeOffre,
  messageErreurGeo, offreKey, parseLieuUtilisateur, phraseSansVendeur, texteDistance, distanceOffre, trierOffres,
} from "./mapOffers";
import type { PrixData } from "./types";

const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type Repere = { point: GeoPoint; titre: string; lignes: string[]; genre: "vous" | "retenue" | "vendeur"; zoom: number };

/** Popup content built with textContent: seller names come from outside and are never parsed as HTML. */
function popupNode(r: Repere): HTMLElement {
  const box = document.createElement("div");
  box.className = "bulle-carte";
  const titre = document.createElement("strong");
  titre.textContent = r.titre;
  box.append(titre);
  for (const ligne of r.lignes) {
    const span = document.createElement("span");
    span.textContent = ligne;
    box.append(span);
  }
  return box;
}

type CarteLeaflet = { L: typeof Leaflet; map: Leaflet.Map; calque: Leaflet.LayerGroup; calme: boolean };

function Carte({ reperes, trait }: { reperes: Repere[]; trait: [GeoPoint, GeoPoint] | null }) {
  const el = useRef<HTMLDivElement>(null);
  const [carte, setCarte] = useState<CarteLeaflet | null>(null);
  const [echec, setEchec] = useState(false);

  // Leaflet reads window when it loads: import it in the browser only, after mount.
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    import("leaflet")
      .then((mod) => {
        if (cancelled || !el.current) return;
        const L = (mod as { default?: typeof Leaflet }).default ?? mod;
        const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        map = L.map(el.current, {
          zoomAnimation: !calme,
          fadeAnimation: !calme,
          markerZoomAnimation: !calme,
          inertia: !calme,
          scrollWheelZoom: false, // the wheel scrolls the page; zoom with the buttons, a pinch or the keyboard
        });
        L.tileLayer(OSM_TILES, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(map);
        setCarte({ L, map, calque: L.layerGroup().addTo(map), calme });
      })
      .catch(() => {
        if (!cancelled) setEchec(true);
      });
    return () => {
      cancelled = true;
      map?.remove();
      setCarte(null);
    };
  }, []);

  // Redraw the pins and the line, then show them all. No animation under prefers-reduced-motion.
  useEffect(() => {
    if (!carte) return;
    const { L, map, calque, calme } = carte;
    calque.clearLayers();
    if (trait) {
      L.polyline(trait.map((p): [number, number] => [p.lat, p.lon]), { className: "trait-colis", interactive: false }).addTo(calque);
    }
    for (const r of reperes) {
      L.marker([r.point.lat, r.point.lon], {
        icon: L.divIcon({ className: `repere ${r.genre}`, iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -10] }),
        title: r.titre,
        alt: r.titre,
        zIndexOffset: r.genre === "vendeur" ? 0 : 500,
      })
        .bindPopup(popupNode(r))
        .addTo(calque);
    }
    const points = reperes.map((r) => L.latLng(r.point.lat, r.point.lon));
    if (points.length === 1) map.setView(points[0], reperes[0].zoom, { animate: !calme });
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 10, animate: !calme });
  }, [carte, reperes, trait]);

  return (
    <>
      <div ref={el} className="carte-osm" role="region" aria-label="Carte du trajet du colis. Les mêmes informations sont dans la liste sous la carte." />
      {echec && <p className="erreur" role="alert">La carte n'a pas pu être chargée. Les informations restent dans la liste ci-dessous.</p>}
    </>
  );
}

export function MapCard({ data, loading }: { data: PrixData | null; loading: boolean }) {
  const lieu = useSyncExternalStore(onUserPlace, getUserPlace, () => null);
  const champ = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const tri = useMemo(() => trierOffres(data?.offres ?? []), [data]);
  const retenue = useMemo(() => (data ? meilleureOffre(data) : null), [data]);
  const depart = useMemo(() => tri.surCarte.find((o) => memeOffre(retenue, o)) ?? null, [tri, retenue]);

  // Memoized: the map redraws and refits only when the offers or the user's place change.
  const reperes = useMemo<Repere[]>(
    () => [
      ...tri.surCarte.map((o): Repere => ({
        point: o.lieu_vendeur.point,
        titre: o.vendeur,
        lignes: lignesOffre(o, lieu),
        genre: memeOffre(retenue, o) ? "retenue" : "vendeur",
        zoom: o.lieu_vendeur.precision === "pays" ? 4 : 9,
      })),
      ...(lieu
        ? [{ point: lieu.point, titre: "Vous", lignes: lignesLieuUtilisateur(lieu), genre: "vous", zoom: lieu.precision === "pays" ? 4 : 9 } satisfies Repere]
        : []),
    ],
    [tri, retenue, lieu],
  );
  const trait = useMemo<[GeoPoint, GeoPoint] | null>(
    () => (depart && lieu ? [depart.lieu_vendeur.point, lieu.point] : null),
    [depart, lieu],
  );

  async function chercher(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const saisie = String(new FormData(form).get("lieu") ?? "").trim();
    if (saisie.length < 2) {
      setErr("Écrivez au moins deux caractères : une ville ou un code postal.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      // The place travels in the body, never in the URL (URLs end up in logs).
      const res = await fetch("/api/geo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lieu: saisie }),
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setErr(messageErreurGeo(json));
        return;
      }
      const trouve = parseLieuUtilisateur(json);
      if (!trouve) {
        setErr(GEO_INDISPONIBLE);
        return;
      }
      setUserPlace(trouve);
      form.reset();
    } catch {
      setErr(GEO_INDISPONIBLE);
    } finally {
      setBusy(false);
    }
  }

  const sansVendeur = phraseSansVendeur(tri);
  const distanceTrait = depart ? distanceOffre(depart, lieu) : null;

  return (
    <section className="carte" aria-label="Trajet du colis" aria-busy={loading}>
      <span className="etiquette">Trajet du colis · à vol d'oiseau</span>
      <h2>D'où part le colis ?</h2>
      <p className="sous-titre">
        Du vendeur jusqu'à vous, en ligne droite : ce n'est pas un itinéraire. Les dates d'arrivée viennent de l'offre, jamais de la distance.
      </p>

      <form className="lieu-form" onSubmit={chercher}>
        <label htmlFor={champ}>Votre ville ou code postal</label>
        <input id={champ} name="lieu" type="text" minLength={2} maxLength={80} required autoComplete="off" placeholder="ex. Lyon ou 69001" />
        <button className="bouton secondaire" type="submit" disabled={busy}>{busy ? "Un instant…" : "Me placer sur la carte"}</button>
        {lieu && (
          <button className="bouton danger" type="button" onClick={() => { setUserPlace(null); setErr(null); }}>Effacer mon lieu</button>
        )}
      </form>
      {err && <p className="erreur" role="alert">{err}</p>}
      <p className="note-carte">
        Votre lieu est seulement cherché sur OpenStreetMap pour placer le repère : il reste dans cette page et le lutin ne l'enregistre jamais.
      </p>
      <p className="sr-only" role="status">{lieu ? `Repère placé : ${lieu.libelle}` : ""}</p>

      {reperes.length > 0 ? (
        <>
          <Carte reperes={reperes} trait={trait} />
          <div className="legende">
            {lieu && <span><i className="pastille vous" />Vous</span>}
            {depart && <span><i className="pastille retenue" />Offre retenue</span>}
            {tri.surCarte.length > (depart ? 1 : 0) && <span><i className="pastille vendeur" />{depart ? "Autre vendeur" : "Vendeur"}</span>}
            {trait && <span><i className="demo" />Ligne droite, pas un itinéraire</span>}
          </div>
        </>
      ) : (
        <p className="carte-vide">
          {data ? "Rien à placer sur la carte pour l'instant. " : ""}Indiquez votre ville ou votre code postal pour vous placer sur la carte.
        </p>
      )}

      {!data && [0, 1].map((i) => <div key={i} className="chargement" />)}
      {data && data.offres.length === 0 && <p className="compromis">Aucune offre à placer sur la carte.</p>}
      {sansVendeur && <p className="alerte-demo">{sansVendeur}</p>}
      {trait && depart && distanceTrait !== null && (
        <p className="compromis">
          ✦ Pointillés : ligne droite entre {depart.vendeur} ({depart.lieu_vendeur.libelle}) et vous, {texteDistance(distanceTrait)}.
        </p>
      )}

      {(lieu || (data && data.offres.length > 0)) && (
        <ul className="lieux" aria-label="Lieux du trajet, en texte">
          {lieu && (
            <li>
              <b>Vous</b>
              {lignesLieuUtilisateur(lieu).map((l) => <span key={l} className="source">{l}</span>)}
            </li>
          )}
          {tri.surCarte.map((o, i) => (
            <li key={`${offreKey(o)}|${i}`}>
              <b>{o.vendeur}</b>
              {memeOffre(retenue, o) && <span className="tag or">offre retenue</span>}
              {lignesOffre(o, lieu).map((l) => <span key={l} className="source">{l}</span>)}
            </li>
          ))}
          {tri.nonLocalisees.map((o, i) => (
            <li key={`${offreKey(o)}|${i}`}>
              <b>{o.vendeur}</b>
              <span className="tag neutre">non situé sur la carte</span>
              <span className="source">
                Lieu publié par {o.lieu_vendeur.source_nom} : {o.lieu_vendeur.libelle}. Il n'a pas pu être situé, donc aucun repère n'est affiché.
              </span>
            </li>
          ))}
          {tri.sansLieu.map((o, i) => (
            <li key={`${offreKey(o)}|${i}`}>
              <b>{o.vendeur}</b>
              <span className="tag neutre">lieu d'expédition non publié par la source</span>
              <span className="source">Source : {o.source_nom}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="note-carte">
        Un repère marque le {LIBELLE_PRECISION.ville} ou le {LIBELLE_PRECISION.code_postal}, jamais une adresse.
        {" "}Lieux situés avec OpenStreetMap Nominatim · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors.
      </p>
    </section>
  );
}
