// Tool definitions sent to the Realtime session. None of them validates a purchase:
// there is deliberately no tool for POST /api/carts/:id/validate.

import type { VoiceToolName } from "@/contracts";

type ToolDef = {
  type: "function";
  name: VoiceToolName;
  description: string;
  parameters: Record<string, unknown>;
};

const str = (description: string) => ({ type: "string", description });
const strList = (description: string) => ({ type: "array", items: { type: "string" }, description });

export const VOICE_TOOLS: ToolDef[] = [
  {
    type: "function",
    name: "ajouter_destinataire",
    description: "Enregistre le destinataire du cadeau avec ce que l'utilisateur a dit. Renvoie son identifiant.",
    parameters: {
      type: "object",
      properties: {
        prenom: str("Prénom du destinataire"),
        nom_famille: str("Nom de famille du destinataire, seulement si l'utilisateur l'a dit. Il ne sert qu'à la simulation affichée à l'écran"),
        budget_max_eur: { type: "number", description: "Budget maximum en euros, livraison comprise" },
        date_limite_livraison: str("Date limite de livraison, format AAAA-MM-JJ"),
        centres_interet: strList("Centres d'intérêt"),
        a_eviter: strList("Ce qu'il faut éviter"),
        deja_offert: strList("Cadeaux déjà offerts"),
        souvenir_partage: str("Souvenir partagé, seulement si l'utilisateur l'a dit lui-même"),
      },
      required: ["prenom", "budget_max_eur", "date_limite_livraison", "centres_interet"],
    },
  },
  {
    type: "function",
    name: "recommander_cadeaux",
    description: "Demande trois idées de cadeaux justifiées pour un destinataire enregistré.",
    parameters: { type: "object", properties: { recipient_id: str("Identifiant du destinataire") }, required: ["recipient_id"] },
  },
  {
    type: "function",
    name: "comparer_prix",
    description: "Cherche le cadeau choisi dans le catalogue et compare les prix, livraison comprise, avec source et date.",
    parameters: {
      type: "object",
      properties: { recipient_id: str("Identifiant du destinataire"), cadeau: str("Nom du cadeau choisi") },
      required: ["recipient_id", "cadeau"],
    },
  },
  {
    type: "function",
    name: "generer_boule_a_neige",
    description: "Affiche à l'écran une boule à neige contenant le cadeau choisi.",
    parameters: { type: "object", properties: { cadeau: str("Nom du cadeau") }, required: ["cadeau"] },
  },
  {
    type: "function",
    name: "preparer_panier",
    description:
      "Prépare le panier pour l'offre choisie et le met en attente de validation. Ne valide pas et ne paie pas : seul le bouton Valider de l'écran le fait.",
    parameters: {
      type: "object",
      properties: {
        recipient_id: str("Identifiant du destinataire"),
        produit_id: str("Identifiant du produit renvoyé par comparer_prix"),
        vendeur: str("Vendeur de l'offre choisie, renvoyé par comparer_prix"),
      },
      required: ["recipient_id", "produit_id"],
    },
  },
];
