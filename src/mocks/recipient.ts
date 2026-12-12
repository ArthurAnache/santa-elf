import type { Recipient } from "@/contracts";

// Only what the user said in the mock conversation (CLAUDE.md rule 7): no souvenir_partage.
export const MOCK_RECIPIENT: Recipient = {
  id: "mock-lea",
  prenom: "Léa",
  budget_max_eur: 100,
  date_limite_livraison: "2026-12-23",
  centres_interet: ["astronomy", "drawing"],
  a_eviter: ["perfume"],
  deja_offert: ["binoculars"],
};
