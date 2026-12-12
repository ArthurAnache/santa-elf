import type { Recommendation } from "@/contracts";
import { MOCK_RECIPIENT } from "./recipient";

// Prices match the demo catalogue (src/catalog/adapters/demo.ts) so figures agree across screens.
export const MOCK_RECOMMENDATION: Recommendation = {
  recipient_id: MOCK_RECIPIENT.id,
  propositions: [
    {
      cadeau: "Télescope d'initiation 70 mm",
      categorie: "astronomie",
      prix_estime_eur: 89.9,
      raison: "Léa aime observer les étoiles et a déjà des jumelles : un télescope est l'étape suivante.",
      confiance: "elevee",
      a_verifier: "Place pour l'installer et un ciel dégagé près de chez elle",
    },
    {
      cadeau: "Coffret aquarelle 36 couleurs",
      categorie: "art",
      prix_estime_eur: 34.9,
      raison: "Pour son goût du dessin, avec de quoi peindre ses ciels d'hiver.",
      confiance: "moyenne",
      a_verifier: "Si elle préfère le crayon ou la peinture",
    },
    {
      cadeau: "Jeu de société coopératif",
      categorie: "jeux",
      prix_estime_eur: 29.9,
      raison: "Une activité à partager en famille pendant les fêtes.",
      confiance: "faible",
      a_verifier: "Si elle aime les jeux de société, et le nombre de joueurs",
    },
  ],
  informations_manquantes: ["âge de Léa"],
};
