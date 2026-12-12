import type { Recommendation } from "@/contracts";
import { MOCK_RECIPIENT } from "./recipient";

// Prices match the demo catalogue (src/catalog/adapters/demo.ts) so figures agree across screens.
export const MOCK_RECOMMENDATION: Recommendation = {
  recipient_id: MOCK_RECIPIENT.id,
  propositions: [
    {
      cadeau: "Beginner telescope 70 mm",
      categorie: "astronomy",
      prix_estime_eur: 89.9,
      raison: "Léa loves stargazing and already has binoculars: a telescope is the next step.",
      confiance: "elevee",
      a_verifier: "Room to set it up and a clear sky near her home",
    },
    {
      cadeau: "Watercolour set, 36 colours",
      categorie: "art",
      prix_estime_eur: 34.9,
      raison: "For her love of drawing, with everything she needs to paint her winter skies.",
      confiance: "moyenne",
      a_verifier: "Whether she prefers pencil or paint",
    },
    {
      cadeau: "Cooperative board game",
      categorie: "games",
      prix_estime_eur: 29.9,
      raison: "Something to share with the family over the holidays.",
      confiance: "faible",
      a_verifier: "Whether she likes board games, and how many players",
    },
  ],
  informations_manquantes: ["Léa's age"],
};
