import { profileCacheKey } from "./cache.ts";
import {
  budgetErrors,
  capConfiance,
  confidenceCap,
  localGaps,
  readBudget,
  sanitizeGaps,
  semanticRejections,
  verifiedPriceErrors,
  withEstimateDisclaimer,
} from "./constraints.ts";
import { buildMockRecommendation } from "./mock.ts";
import {
  generationInput,
  generationInstructions,
  verificationInput,
  verificationInstructions,
} from "./prompt.ts";
import { parseRecommendation, parseVerdict, recommendationSchema, verificationSchema } from "./schema.ts";
import { createGrokModel } from "./grok.ts";
import { RecommendationError } from "./types.ts";
import type {
  Proposition,
  Recommendation,
  RecommendationModel,
  RecommendEvent,
  RecommendOptions,
  Recipient,
} from "./types.ts";

export const TOTAL_TIMEOUT_MS = 90_000;
export const REQUEST_TIMEOUT_MS = 30_000;

const defaultCache = new Map<string, Recommendation>();

export async function recommend(
  recipient: Recipient,
  options: RecommendOptions = {},
): Promise<Recommendation> {
  let recommendation: Recommendation | undefined;
  for await (const event of recommendEvents(recipient, options)) {
    if (event.type === "resultat") recommendation = event.recommendation;
  }
  if (!recommendation) {
    throw new RecommendationError("invalid_response", "Aucune recommandation produite.");
  }
  return recommendation;
}

export async function* recommendEvents(
  recipient: Recipient,
  options: RecommendOptions = {},
): AsyncGenerator<RecommendEvent, Recommendation> {
  const generator = run(recipient, options);
  try {
    let step = await generator.next();
    while (!step.done) {
      yield step.value;
      step = await generator.next();
    }
    return step.value;
  } catch (error) {
    const wrapped = asError(error);
    yield { type: "erreur", message: wrapped.message };
    throw wrapped;
  }
}

async function* run(
  recipient: Recipient,
  options: RecommendOptions,
): AsyncGenerator<RecommendEvent, Recommendation> {
  if (typeof recipient?.id !== "string" || recipient.id.trim() === "") {
    throw new RecommendationError("constraint_failed", "L'identifiant du destinataire est absent.");
  }

  const totalMs = options.timeoutMs ?? readTimeoutMs("RECOMMENDATION_TIMEOUT_MS", TOTAL_TIMEOUT_MS);
  const started = Date.now();
  const deadline = AbortSignal.timeout(totalMs);
  const remaining = () => Math.max(0, totalMs - (Date.now() - started));
  const requestBudget =
    options.requestTimeoutMs ??
    readTimeoutMs("RECOMMENDATION_REQUEST_TIMEOUT_MS", REQUEST_TIMEOUT_MS);
  const requestTimeout = () => Math.min(requestBudget, Math.max(1, remaining() - 50));
  const signalFor = () =>
    options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;

  const cache = resolveCache(options);
  const cacheKey = profileCacheKey(recipient);
  if (cache) {
    const hit = cache.get(cacheKey);
    if (hit) {
      yield { type: "progress", etape: "cache", message: `Idées déjà prêtes pour ${label(recipient)}.` };
      yield* explanations(hit);
      yield { type: "resultat", recommendation: hit };
      return hit;
    }
  }

  const client = options.client ?? createClient(recipient, options);
  const maxAttempts = options.maxAttempts ?? 2;
  const now = options.now ?? new Date();
  let feedback: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    ensureTime(options.signal, deadline);
    if (attempt > 1) {
      yield {
        type: "progress",
        etape: "retry",
        message: "Correction des idées qui ne convenaient pas.",
      };
    }
    yield {
      type: "progress",
      etape: "generation",
      message: `Choix de trois cadeaux pour ${label(recipient)}.`,
    };

    let generated: unknown;
    try {
      generated = await client.complete({
        purpose: "generation",
        instructions: generationInstructions(),
        input: generationInput(recipient, feedback),
        schemaName: "gift_recommendation",
        schema: recommendationSchema,
        signal: signalFor(),
        timeoutMs: requestTimeout(),
      });
    } catch (error) {
      const wrapped = asError(error);
      if (attempt < maxAttempts && wrapped.retryable && remaining() > 2_000) {
        feedback = [wrapped.message];
        continue;
      }
      throw wrapped;
    }

    yield {
      type: "progress",
      etape: "validation",
      message: "Contrôle du format, des prix et du destinataire.",
    };
    const structural = validateGenerated(generated, recipient);
    if (!structural.ok) {
      if (attempt >= maxAttempts || remaining() < 1_500) {
        throw failure(structural.errors, structural.errors.some((item) => item.includes("JSON")));
      }
      feedback = structural.errors;
      continue;
    }

    yield {
      type: "progress",
      etape: "verification",
      message: "Vérification des exclusions et des cadeaux déjà offerts.",
    };
    const localRejections = semanticRejections(structural.value.propositions, recipient);
    if (localRejections.length > 0) {
      if (attempt >= maxAttempts || remaining() < 1_500) {
        throw failure(localRejections.map((item) => item.motif));
      }
      feedback = localRejections.map((item) => item.motif);
      continue;
    }

    let verdict: unknown;
    try {
      ensureTime(options.signal, deadline);
      verdict = await client.complete({
        purpose: "verification",
        instructions: verificationInstructions(),
        input: verificationInput(recipient, structural.value.propositions),
        schemaName: "gift_verification",
        schema: verificationSchema,
        signal: signalFor(),
        timeoutMs: requestTimeout(),
      });
    } catch (error) {
      const wrapped = asError(error);
      if (attempt < maxAttempts && wrapped.retryable && remaining() > 2_000) {
        feedback = [wrapped.message];
        continue;
      }
      throw wrapped;
    }

    const parsedVerdict = parseVerdict(verdict);
    const modelRejections = verdictRejections(parsedVerdict);
    if (modelRejections.length > 0) {
      if (attempt >= maxAttempts || remaining() < 1_500) throw failure(modelRejections);
      feedback = modelRejections;
      continue;
    }

    const recommendation = finalize(structural.value, recipient, now);
    cache?.set(cacheKey, recommendation);
    yield* explanations(recommendation);
    yield { type: "resultat", recommendation };
    return recommendation;
  }

  throw new RecommendationError("constraint_failed", "Aucune proposition n'a passé la vérification.");
}

function createClient(recipient: Recipient, options: RecommendOptions): RecommendationModel {
  if (mockRequested(options)) {
    return {
      async complete(request) {
        if (request.purpose === "verification") return { accepte: true, rejets: [] };
        return buildMockRecommendation(recipient, options.now ?? new Date());
      },
    };
  }
  return createGrokModel(options);
}

export function mockRequested(options: RecommendOptions): boolean {
  if (options.mock === false) return false;
  if (options.mock === true) return true;
  const flag = process.env.RECOMMENDATION_MOCK;
  return flag === "1" || flag === "true";
}

function validateGenerated(
  value: unknown,
  recipient: Recipient,
): { ok: true; value: Recommendation } | { ok: false; errors: string[] } {
  const parsed = parseRecommendation(value, recipient.id);
  if (!parsed.ok) return parsed;
  const errors = [
    ...budgetErrors(parsed.value.propositions, recipient),
    ...verifiedPriceErrors(parsed.value.propositions),
  ];
  if (errors.length > 0) return { ok: false, errors };
  return parsed;
}

function finalize(recommendation: Recommendation, recipient: Recipient, now: Date): Recommendation {
  const budgetValid = readBudget(recipient.budget_max_eur).valid;
  const gaps = sanitizeGaps(
    [...localGaps(recipient, now), ...recommendation.informations_manquantes],
    budgetValid,
  );
  const cap = confidenceCap(gaps);
  const propositions: Proposition[] = recommendation.propositions.map((proposition) =>
    withEstimateDisclaimer({
      ...proposition,
      confiance: capConfiance(proposition.confiance, cap),
    }),
  );
  return {
    recipient_id: recipient.id,
    propositions,
    informations_manquantes: gaps,
  };
}

function* explanations(recommendation: Recommendation): Generator<RecommendEvent> {
  for (const [index, proposition] of recommendation.propositions.entries()) {
    yield {
      type: "explication",
      index,
      cadeau: proposition.cadeau,
      raison: proposition.raison,
    };
  }
}

function resolveCache(options: RecommendOptions) {
  if (options.cache === null) return null;
  if (options.cache) return options.cache;
  return {
    get: (key: string) => {
      const hit = defaultCache.get(key);
      return hit ? structuredClone(hit) : undefined;
    },
    set: (key: string, value: Recommendation) => {
      defaultCache.set(key, structuredClone(value));
    },
  };
}

function readTimeoutMs(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function ensureTime(userSignal: AbortSignal | undefined, deadline: AbortSignal): void {
  if (userSignal?.aborted) throw new RecommendationError("aborted", "Recommandation annulée.");
  if (deadline.aborted) {
    throw new RecommendationError("timeout", "Le délai de recommandation est dépassé.");
  }
}

function verdictRejections(
  parsed: ReturnType<typeof parseVerdict>,
): string[] {
  if (!parsed.ok) return parsed.errors;
  if (parsed.value.accepte && parsed.value.rejets.length === 0) return [];
  if (parsed.value.rejets.length === 0) return ["La vérification a refusé les propositions."];
  return parsed.value.rejets.map((item) => item.motif);
}

function failure(errors: string[], invalid = false): RecommendationError {
  return new RecommendationError(
    invalid ? "invalid_response" : "constraint_failed",
    errors[0] ?? "Les propositions ne respectent pas les contraintes.",
  );
}

function asError(error: unknown): RecommendationError {
  if (error instanceof RecommendationError) return error;
  if (error instanceof Error && error.name === "TimeoutError") {
    return new RecommendationError("timeout", "Le délai de recommandation est dépassé.");
  }
  if (error instanceof Error && error.name === "AbortError") {
    return new RecommendationError("aborted", "Recommandation annulée.");
  }
  return new RecommendationError("api_error", "La recommandation a échoué.");
}

function label(recipient: Recipient): string {
  const name = typeof recipient.prenom === "string" ? recipient.prenom.trim() : "";
  return name || "cette personne";
}
