// "Où le trouver": real product pages found by Grok web search. Not in contracts.ts yet.
// Web search is not an official merchant API: results are labelled with their source and the time
// of the search, and kept only when the link was really cited by the search (see service.ts).

export const WEB_SEARCH_SOURCE_NOM = "Recherche web Grok (xAI)";

export type Trouvaille = {
  nom: string;
  marchand: string;
  url: string;
  prix_lu_eur: number | null; // price read on the page; null = unknown, never 0
  hors_budget?: true;
  image_url?: string;
  source_nom: string;
  date_releve_iso: string;
};

export type WhereToBuy = {
  cadeau: string;
  trouvailles: Trouvaille[];
  source_nom: string;
  date_releve_iso: string;
};

export class WebSearchError extends Error {
  constructor(message: string, public status: 502 | 503 | 504) {
    super(message);
  }
}
