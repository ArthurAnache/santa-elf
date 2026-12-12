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

/** Placeholder snow globe (SVG data URL) until member D's image route exists. */
export function mockSnowglobeUrl(cadeau: string): string {
  const label = cadeau.replace(/[<>&"]/g, "").slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220"><rect width="200" height="220" fill="#0b1d33"/><circle cx="100" cy="95" r="80" fill="#f4f8ff" fill-opacity=".15" stroke="#f4f8ff"/><rect x="55" y="170" width="90" height="30" rx="6" fill="#c0392b"/><text x="100" y="100" fill="#f5c25b" font-size="12" text-anchor="middle" font-family="serif">${label}</text><text x="100" y="190" fill="#f4f8ff" font-size="9" text-anchor="middle">maquette</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
