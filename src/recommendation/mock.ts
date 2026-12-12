import {
  capConfiance,
  confidenceCap,
  ESTIMATE_NOTE,
  localGaps,
  readBudget,
  semanticallySameGift,
} from "./constraints.ts";
import { RecommendationError } from "./types.ts";
import type { Proposition, Recipient, Recommendation } from "./types.ts";

type Idea = {
  cadeau: string;
  categorie: string;
  prix: number;
  tags: string[];
  raison: string;
};

const CATALOG: Idea[] = [
  {
    cadeau: "Recueil de nouvelles illustrées",
    categorie: "Lecture",
    prix: 22,
    tags: ["lecture", "livre", "librairie"],
    raison: "Un livre à feuilleter, dans l'esprit d'une librairie aimée.",
  },
  {
    cadeau: "Coffret de thés d'hiver",
    categorie: "Cuisine",
    prix: 18,
    tags: ["the", "infusion", "tisane"],
    raison: "Une sélection de thés pour les soirées froides.",
  },
  {
    cadeau: "Gourde isotherme légère",
    categorie: "Plein air",
    prix: 24,
    tags: ["randonnee", "montagne", "nature"],
    raison: "Utile pour une sortie au froid, sans encombrer le sac.",
  },
  {
    cadeau: "Tablier en lin",
    categorie: "Cuisine",
    prix: 28,
    tags: ["cuisine", "patisserie"],
    raison: "Pour cuisiner ensemble, simplement.",
  },
  {
    cadeau: "Marque-page gravé",
    categorie: "Papeterie",
    prix: 8,
    tags: ["lecture", "papeterie"],
    raison: "Un petit objet durable pour les lectures en cours.",
  },
  {
    cadeau: "Jeu de cartes coopératif",
    categorie: "Jeu",
    prix: 16,
    tags: ["jeu", "societe"],
    raison: "Une partie courte à offrir sans matériel encombrant.",
  },
  {
    cadeau: "Carnet relié",
    categorie: "Papeterie",
    prix: 14,
    tags: ["ecriture", "papeterie"],
    raison: "Un carnet neutre, facile à glisser sous le sapin.",
  },
  {
    cadeau: "Affiche illustrée",
    categorie: "Décoration",
    prix: 19,
    tags: ["illustration", "art", "deco"],
    raison: "Une illustration à accrocher, au format facile à poster.",
  },
  {
    cadeau: "Graines de fleurs mellifères",
    categorie: "Jardin",
    prix: 7,
    tags: ["jardin", "fleurs"],
    raison: "De quoi semer au printemps, pour un cadeau léger.",
  },
  {
    cadeau: "Carte illustrée",
    categorie: "Papeterie",
    prix: 4,
    tags: ["illustration"],
    raison: "Une attention légère, facile à poster.",
  },
  {
    cadeau: "Mot manuscrit",
    categorie: "Attention",
    prix: 2,
    tags: [],
    raison: "Quelques lignes personnelles, sans achat à prévoir.",
  },
];

function blocked(idea: Idea, recipient: Recipient, chosen: Idea[]): boolean {
  const avoided = recipient.a_eviter ?? [];
  if (
    avoided.some(
      (item) =>
        semanticallySameGift(idea.cadeau, item) || semanticallySameGift(idea.categorie, item),
    )
  ) {
    return true;
  }
  if ((recipient.deja_offert ?? []).some((item) => semanticallySameGift(idea.cadeau, item))) {
    return true;
  }
  return chosen.some((other) => semanticallySameGift(other.cadeau, idea.cadeau));
}

function handmade(budget: number): Idea[] {
  return [
    ["Brin de houx séché", "Décoration"],
    ["Galet peint", "Atelier"],
    ["Origami de saison", "Atelier"],
  ].map(([cadeau, categorie]) => ({
    cadeau,
    categorie,
    prix: budget,
    tags: [],
    raison: "Une petite attention réalisable dans le budget indiqué.",
  }));
}

function matchesInterest(idea: Idea, recipient: Recipient): boolean {
  const interests = (recipient.centres_interet ?? []).filter(
    (item): item is string => typeof item === "string",
  );
  return idea.tags.some((tag) => interests.some((interest) => semanticallySameGift(interest, tag)));
}

export function buildMockRecommendation(recipient: Recipient, now: Date): Recommendation {
  const budget = readBudget(recipient.budget_max_eur);
  const affordable = CATALOG.filter((idea) => !budget.valid || idea.prix <= budget.amount);
  const personalized = affordable.filter(
    (idea) => matchesInterest(idea, recipient) && !blocked(idea, recipient, []),
  );
  const chosen: Idea[] = [];
  for (const idea of [...personalized, ...affordable]) {
    if (chosen.length === 3) break;
    if (blocked(idea, recipient, chosen)) continue;
    chosen.push(idea);
  }
  if (budget.valid) {
    for (const extra of handmade(budget.amount)) {
      if (chosen.length === 3) break;
      if (!blocked(extra, recipient, chosen)) chosen.push(extra);
    }
  }
  if (chosen.length < 3) {
    throw new RecommendationError(
      "constraint_failed",
      "Le profil ne laisse pas trois cadeaux compatibles.",
    );
  }

  const gaps = localGaps(recipient, now);
  const cap = confidenceCap(gaps);
  const souvenir = recipient.prenom?.trim()
    ? `${recipient.prenom.trim()} : `
    : "";
  const propositions: Proposition[] = chosen.map((idea) => ({
    cadeau: idea.cadeau,
    categorie: idea.categorie,
    prix_estime_eur: idea.prix,
    raison: `${souvenir}${idea.raison}`.trim(),
    confiance: capConfiance(matchesInterest(idea, recipient) ? "elevee" : "moyenne", cap),
    a_verifier: ESTIMATE_NOTE,
  }));

  return {
    recipient_id: recipient.id,
    propositions,
    informations_manquantes: gaps,
  };
}
