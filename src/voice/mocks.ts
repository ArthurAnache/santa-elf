// Mocks for the voice tools, so module A works before members B, C and D ship.
// Used when NEXT_PUBLIC_VOICE_MOCKS=1, or automatically when a route answers 404.

import type { Recipient, Recommendation } from "@/contracts";

export function mockRecipient(input: Partial<Recipient>): Recipient {
  return {
    id: `mock-${Math.random().toString(36).slice(2, 8)}`,
    prenom: input.prenom ?? "Inconnu",
    budget_max_eur: input.budget_max_eur ?? 50,
    date_limite_livraison: input.date_limite_livraison ?? "2026-12-24",
    centres_interet: input.centres_interet ?? [],
    a_eviter: input.a_eviter ?? [],
    deja_offert: input.deja_offert ?? [],
    souvenir_partage: input.souvenir_partage,
  };
}

export const MOCK_REASONING = [
  "Je relis le profil… ",
  "Le budget limite les options tech haut de gamme. ",
  "Les centres d'intérêt pointent vers une activité à partager. ",
  "J'écarte ce qui a déjà été offert. ",
];

export function mockRecommendation(r: Recipient): Recommendation {
  const interet = r.centres_interet[0] ?? "surprise";
  const b = r.budget_max_eur;
  return {
    recipient_id: r.id,
    propositions: [
      { cadeau: "Télescope d'initiation 70 mm", categorie: "loisirs", prix_estime_eur: Math.min(90, b), raison: `Pour nourrir le goût de ${r.prenom} pour ${interet}.`, confiance: "moyenne", a_verifier: "Place disponible pour l'installer" },
      { cadeau: "Coffret aquarelle 36 couleurs", categorie: "art", prix_estime_eur: Math.min(35, b), raison: "Une activité calme pour les soirées d'hiver.", confiance: "faible", a_verifier: "Goût pour le dessin" },
      { cadeau: "Jeu de société coopératif", categorie: "jeux", prix_estime_eur: Math.min(30, b), raison: "À partager en famille pendant les fêtes.", confiance: "moyenne", a_verifier: "Nombre de joueurs habituel" },
    ],
    informations_manquantes: ["âge", "ce qu'il faut éviter"],
  };
}

/** Placeholder snow globe until member D's image route exists: D's own drawing (src/mocks/snowglobe.ts). */
export { mockSnowglobeSvg as mockSnowglobeUrl } from "@/mocks/snowglobe";
