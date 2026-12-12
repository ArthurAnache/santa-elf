export type Confiance = "elevee" | "moyenne" | "faible";

export type Recipient = {
  id: string;
  prenom: string;
  budget_max_eur: number;
  date_limite_livraison: string;
  centres_interet: string[];
  a_eviter: string[];
  deja_offert: string[];
  souvenir_partage?: string;
};

export type Proposition = {
  cadeau: string;
  categorie: string;
  prix_estime_eur: number;
  raison: string;
  confiance: Confiance;
  a_verifier: string;
};

export type Recommendation = {
  recipient_id: string;
  propositions: Proposition[];
  informations_manquantes: string[];
};

export type ProgressEtape =
  | "cache"
  | "generation"
  | "validation"
  | "verification"
  | "retry";

export type RecommendEvent =
  | { type: "progress"; etape: ProgressEtape; message: string }
  | { type: "explication"; index: number; cadeau: string; raison: string }
  | { type: "resultat"; recommendation: Recommendation }
  | { type: "erreur"; message: string };

export type RecommendationErrorCode =
  | "missing_api_key"
  | "invalid_response"
  | "constraint_failed"
  | "timeout"
  | "api_error"
  | "aborted";

export class RecommendationError extends Error {
  readonly code: RecommendationErrorCode;
  readonly retryable: boolean;

  constructor(
    code: RecommendationErrorCode,
    message: string,
    retryable = false,
  ) {
    super(message);
    this.name = "RecommendationError";
    this.code = code;
    this.retryable = retryable;
  }
}

export type JsonSchema = Record<string, unknown>;

export type GrokPurpose = "generation" | "verification";

export interface GrokCompleteRequest {
  purpose: GrokPurpose;
  instructions: string;
  input: string;
  schemaName: string;
  schema: JsonSchema;
  signal: AbortSignal;
  timeoutMs: number;
}

export interface RecommendationModel {
  complete(request: GrokCompleteRequest): Promise<unknown>;
}

export interface RecommendationCache {
  get(key: string): Recommendation | undefined;
  set(key: string, value: Recommendation): void;
}

export interface RecommendOptions {
  mock?: boolean;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  cache?: RecommendationCache | null;
  signal?: AbortSignal;
  timeoutMs?: number;
  requestTimeoutMs?: number;
  maxAttempts?: number;
  now?: Date;
  client?: RecommendationModel;
}
