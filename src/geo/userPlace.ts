// The user's place (city level), kept in the browser's memory only.
// The map card writes it; the voice tool runner reads it to say a distance.
// No localStorage, no cookie, no server copy: it is gone when the page is closed.

import type { LieuUtilisateur } from "./types";

let current: LieuUtilisateur | null = null;
const listeners = new Set<(lieu: LieuUtilisateur | null) => void>();

export function getUserPlace(): LieuUtilisateur | null {
  return current;
}

export function setUserPlace(lieu: LieuUtilisateur | null): void {
  current = lieu;
  for (const fn of listeners) fn(lieu);
}

/** Returns the function that stops the subscription. */
export function onUserPlace(fn: (lieu: LieuUtilisateur | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
