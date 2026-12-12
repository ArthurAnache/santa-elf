export type InterestCategory = "loisir" | "sport" | "livre" | "musique" | "voyage";

export type AuthorizedProfile = {
  prenom: string;
  nom: string;
  handle: string;
  display_name?: string;
  profile_url?: string;
  description?: string;
};

export type ProfileChoice = {
  display_name?: string;
  handle: string;
  profile_url: string;
  description?: string;
};

export type CitedPost = {
  url: string;
  text?: string;
};

export type ProfilePreview = ProfileChoice & {
  confirmation_token: string;
  citations?: CitedPost[];
};

export type InterestSuggestion = {
  label: string;
  categorie: InterestCategory;
  preuve_url: string;
};

export type SocialErrorCode =
  | "permission_required"
  | "invalid_handle"
  | "not_authorized"
  | "confirmation_required"
  | "unavailable"
  | "missing_api_key"
  | "api_error"
  | "timeout";

export class SocialError extends Error {
  readonly code: SocialErrorCode;

  constructor(code: SocialErrorCode, message: string) {
    super(message);
    this.name = "SocialError";
    this.code = code;
  }
}

export interface XSearchClient {
  search(handle: string, purpose: "preview" | "interests"): Promise<unknown>;
}
