import { readBudget } from "./constraints.ts";
import type { Proposition, Recipient } from "./types.ts";

const SHARED_RULES = [
  "Tu aides à choisir des cadeaux de Noël à partir du seul profil fourni.",
  "N'utilise aucune recherche web et n'invente aucun fait sur la personne.",
  "Ne propose pas d'acheter, de commander, de réserver ou de payer.",
  "Chaque prix est une estimation indicative, jamais un prix constaté chez un marchand.",
  "Réponds uniquement par les champs demandés, sans raisonnement visible.",
].join(" ");

// The texts the shopper reads (cadeau, raison, a_verifier, informations_manquantes) follow the
// elf's language: English by default, French with NEXT_PUBLIC_ELF_LANG=fr (see src/voice/persona.ts;
// read here from env because this module imports nothing from the app).
export function outputLanguageRule(lang = process.env.NEXT_PUBLIC_ELF_LANG): string {
  return lang === "fr"
    ? "Rédige en français tous les textes de ta réponse."
    : "Rédige en anglais tous les textes de ta réponse (noms de cadeaux, raisons, points à vérifier, informations manquantes), même si le profil est en français.";
}

export function generationInstructions(): string {
  return [
    SHARED_RULES,
    outputLanguageRule(),
    "Propose exactement trois cadeaux distincts.",
    "Si le budget est absent ou invalide, n'invente aucun plafond et ne cite aucun montant de budget.",
    "Écarte ce qui est à éviter et ce qui a déjà été offert, y compris les équivalents (écharpe et foulard, écouteurs et casque).",
    "La raison tient en une phrase utile pour la personne qui offre.",
    "a_verifier rappelle que le prix est estimé et non vérifié.",
  ].join(" ");
}

export function verificationInstructions(): string {
  return [
    SHARED_RULES,
    "Tu vérifies trois cadeaux déjà proposés.",
    "Refuse un cadeau s'il est sémantiquement équivalent à une exclusion ou à un cadeau déjà offert, même si les mots diffèrent.",
    "Refuse aussi un doublon, un prix négatif, un prix au-dessus du budget fourni, ou un prix présenté comme vérifié.",
    "N'invente pas de budget lorsqu'il est absent.",
    "N'ajoute pas de nouveau cadeau.",
  ].join(" ");
}

export function generationInput(
  recipient: Recipient,
  feedback: string[],
): string {
  const budget = readBudget(recipient.budget_max_eur);
  const profile = {
    id: recipient.id,
    prenom: recipient.prenom,
    budget_max_eur: budget.valid ? budget.amount : null,
    budget_statut: budget.valid ? "fourni" : "absent_ou_invalide",
    date_limite_livraison: recipient.date_limite_livraison,
    centres_interet: recipient.centres_interet ?? [],
    a_eviter: recipient.a_eviter ?? [],
    deja_offert: recipient.deja_offert ?? [],
    souvenir_partage: recipient.souvenir_partage ?? null,
  };
  const lines = [
    "Profil du destinataire :",
    JSON.stringify(profile),
    `recipient_id attendu : ${recipient.id}`,
  ];
  if (!budget.valid) {
    lines.push(
      "Le budget n'est pas utilisable. N'invente aucun montant et ne suppose aucun plafond.",
    );
  }
  if (feedback.length > 0) {
    lines.push("La tentative précédente a été refusée :", ...feedback.map((item) => `- ${item}`));
    lines.push("Propose trois autres cadeaux qui évitent ces refus.");
  }
  return lines.join("\n");
}

export function verificationInput(
  recipient: Recipient,
  propositions: Proposition[],
): string {
  const budget = readBudget(recipient.budget_max_eur);
  return [
    "Profil :",
    JSON.stringify({
      id: recipient.id,
      budget_max_eur: budget.valid ? budget.amount : null,
      budget_statut: budget.valid ? "fourni" : "absent_ou_invalide",
      a_eviter: recipient.a_eviter ?? [],
      deja_offert: recipient.deja_offert ?? [],
    }),
    "Cadeaux à vérifier :",
    JSON.stringify(propositions),
    "Accepte seulement si les trois cadeaux sont distincts, dans le budget lorsqu'il est fourni, et éloignés des exclusions comme des cadeaux déjà offerts.",
  ].join("\n");
}
