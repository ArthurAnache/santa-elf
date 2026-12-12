"use client";
// One call to POST /api/where-to-buy per idea, shared by the first interface (WhereToFind.tsx) and
// the tabbed screens (src/app/ecrans/extras.tsx). Only the idea and the budget are sent: nothing
// about the recipient (rule 7). The server caches each answer, so a second screen does not search again.

import { useEffect, useState } from "react";
import type { TrouvaillesData } from "./types";

export type WhereToBuyState =
  | { statut: "chargement" }
  | { statut: "ok"; data: TrouvaillesData }
  /** erreur: the server's message (French), when it gave one. */
  | { statut: "indisponible"; erreur?: string };

export function useWhereToBuy(cadeau: string, maxEur?: number): WhereToBuyState {
  const [etat, setEtat] = useState<WhereToBuyState>({ statut: "chargement" });
  useEffect(() => {
    const ctrl = new AbortController();
    setEtat({ statut: "chargement" });
    fetch("/api/where-to-buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadeau, ...(maxEur && maxEur > 0 ? { max_eur: maxEur } : {}) }),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (TrouvaillesData & { erreur?: string }) | null;
        if (!r.ok || !json || !Array.isArray(json.trouvailles)) return setEtat({ statut: "indisponible", erreur: json?.erreur });
        setEtat({ statut: "ok", data: json });
      })
      .catch((e: unknown) => {
        if ((e as { name?: string })?.name !== "AbortError") setEtat({ statut: "indisponible" });
      });
    return () => ctrl.abort();
  }, [cadeau, maxEur]);
  return etat;
}
