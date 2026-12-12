// contracts.ts : source de vérité commune à toute l'équipe
export type Recipient = {
  id: string;
  prenom: string;
  budget_max_usd: number;
  date_limite_livraison: string;      // ISO 8601
  centres_interet: string[];
  a_eviter: string[];
  deja_offert: string[];
  souvenir_partage?: string;          // uniquement si la personne l'a écrit elle-même
};

export type Proposition = {
  cadeau: string;
  categorie: string;
  prix_estime_usd: number;
  raison: string;                     // lien direct avec le profil
  confiance: "elevee" | "moyenne" | "faible";
  a_verifier: string;
};

export type Recommendation = {
  recipient_id: string;
  propositions: Proposition[];        // exactement 3
  informations_manquantes: string[];
};

export type PriceQuote = {
  produit_id: string;
  vendeur: string;
  prix_usd: number;
  frais_livraison_usd: number;
  delai_jours: number;
  date_releve_iso: string;
  source: "api_officielle" | "flux_partenaire";
  source_nom: string;                 // nom du marchand ou du programme, affiché à l'écran
};

export type Cart = {
  id: string;
  recipient_id: string;
  produit_id: string;
  total_usd: number;
  date_arrivee_estimee: string;
  statut: "brouillon" | "en_attente_validation" | "valide";
};

// PROPOSITION D'AJOUT (Membre D → Membre C) : l'interface a besoin de l'historique
// pour le graphique. Endpoint proposé : GET /api/prices/history?produit_id=
export type PricePoint = {
  date_releve_iso: string;
  prix_usd: number;
  source: "api_officielle" | "flux_partenaire";
  source_nom: string;
};
