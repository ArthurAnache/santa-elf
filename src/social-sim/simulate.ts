// Demo-only SIMULATION of a search of the recipient's public profiles.
// NOTHING IS SEARCHED: this file makes no network call, and the name never leaves the browser.
// It shows what such a search could add if it were built and allowed. Rule 7 (no research on the
// recipient) forbids the real thing, and rule 6 forbids showing invented data as real, so:
// - every result carries `simulation: true`, and every screen that shows it says "Simulation";
// - the interests it adds are FICTIONAL, picked from a fixed list by a hash of the name (the same
//   name always gets the same ones). They are not facts about the person;
// - the elf says so out loud (persona, step 3).
// Proposed for the demo; it needs the team's agreement (CLAUDE.md, rule 7).
// NEXT_PUBLIC_PROFILE_SIM=0 turns it off: then only what the user said is used.

export const PROFILE_SIM_ON = process.env.NEXT_PUBLIC_PROFILE_SIM !== "0";

export type ProfileSim = {
  simulation: true;
  /** The name as the user said it. */
  personne: string;
  /** What the steps of a search could look like. Fictional. */
  etapes: { reseau: string; texte: string }[];
  /** Fictional interests added to the profile for the demo. */
  interets_ajoutes: string[];
};

type Lang = "fr" | "en";
type Signal = { reseau: string; interet: Record<Lang, string>; texte: Record<Lang, string> };

// Fictional signals. Network names only say where such a signal could come from.
const SIGNALS: Signal[] = [
  { reseau: "Instagram", interet: { en: "photography", fr: "photographie" }, texte: { en: "recent public posts tagged #photography", fr: "des publications publiques récentes avec #photographie" } },
  { reseau: "X", interet: { en: "board games", fr: "jeux de société" }, texte: { en: "public replies about board game nights", fr: "des réponses publiques sur des soirées jeux de société" } },
  { reseau: "Pinterest", interet: { en: "baking", fr: "pâtisserie" }, texte: { en: "a public board of winter baking recipes", fr: "un tableau public de recettes de pâtisserie d'hiver" } },
  { reseau: "Strava", interet: { en: "running", fr: "course à pied" }, texte: { en: "weekly runs shared publicly", fr: "des sorties hebdomadaires partagées publiquement" } },
  { reseau: "Instagram", interet: { en: "houseplants", fr: "plantes d'intérieur" }, texte: { en: "public photos of a growing plant shelf", fr: "des photos publiques d'une étagère de plantes" } },
  { reseau: "X", interet: { en: "science fiction", fr: "science-fiction" }, texte: { en: "public posts about science-fiction novels", fr: "des messages publics sur des romans de science-fiction" } },
  { reseau: "Pinterest", interet: { en: "watercolour", fr: "aquarelle" }, texte: { en: "a public board of watercolour sketches", fr: "un tableau public de croquis à l'aquarelle" } },
  { reseau: "Spotify", interet: { en: "live music", fr: "concerts" }, texte: { en: "public playlists of live recordings", fr: "des listes publiques d'enregistrements de concerts" } },
];

const ADDED = 2;

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text.toLowerCase()) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Pure. `dits`: the interests the user said, which are never repeated as "found". */
export function simulateProfileSearch(prenom: string, nomFamille: string | undefined, dits: string[], lang: Lang = "en"): ProfileSim {
  const personne = [prenom, nomFamille].map((s) => s?.trim()).filter(Boolean).join(" ");
  const said = dits.map((d) => d.toLowerCase());
  const fresh = SIGNALS.filter((s) => !said.some((d) => d.includes(s.interet.fr) || d.includes(s.interet.en)));
  const start = hash(personne) % Math.max(1, fresh.length);
  const picked = Array.from({ length: Math.min(ADDED, fresh.length) }, (_, i) => fresh[(start + i * 3) % fresh.length]).filter((s, i, all) => all.indexOf(s) === i);
  const intro = lang === "fr" ? `recherche des profils publics au nom de « ${personne} »` : `looking for public profiles named "${personne}"`;
  return {
    simulation: true,
    personne,
    etapes: [{ reseau: lang === "fr" ? "Réseaux" : "Networks", texte: intro }, ...picked.map((s) => ({ reseau: s.reseau, texte: s.texte[lang] }))],
    interets_ajoutes: picked.map((s) => s.interet[lang]),
  };
}
