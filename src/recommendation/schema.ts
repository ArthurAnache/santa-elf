import type { JsonSchema, Proposition, Recommendation } from "./types.ts";

const CONFIANCE = ["elevee", "moyenne", "faible"] as const;

export const recommendationSchema: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["recipient_id", "propositions", "informations_manquantes"],
  properties: {
    recipient_id: { type: "string", minLength: 1 },
    informations_manquantes: {
      type: "array",
      items: { type: "string" },
    },
    propositions: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "cadeau",
          "categorie",
          "prix_estime_eur",
          "raison",
          "confiance",
          "a_verifier",
        ],
        properties: {
          cadeau: { type: "string", minLength: 1 },
          categorie: { type: "string", minLength: 1 },
          prix_estime_eur: { type: "number", minimum: 0 },
          raison: { type: "string", minLength: 1, maxLength: 240 },
          confiance: { type: "string", enum: [...CONFIANCE] },
          a_verifier: { type: "string", minLength: 1, maxLength: 300 },
        },
      },
    },
  },
};

export const verificationSchema: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["accepte", "rejets"],
  properties: {
    accepte: { type: "boolean" },
    rejets: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "motif"],
        properties: {
          index: { type: "integer", minimum: 0, maximum: 2 },
          motif: { type: "string", minLength: 1 },
        },
      },
    },
  },
};

export type Verdict = {
  accepte: boolean;
  rejets: { index: number; motif: string }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseRecommendation(
  value: unknown,
  expectedId: string,
): { ok: true; value: Recommendation } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { ok: false, errors: ["La réponse n'est pas un objet JSON."] };
  }

  const extra = Object.keys(value).filter(
    (key) =>
      key !== "recipient_id" &&
      key !== "propositions" &&
      key !== "informations_manquantes",
  );
  if (extra.length > 0) {
    errors.push("La réponse contient des champs inattendus.");
  }

  if (value.recipient_id !== expectedId) {
    errors.push("L'identifiant du destinataire ne correspond pas.");
  }

  const gaps = value.informations_manquantes;
  if (!Array.isArray(gaps) || gaps.some((item) => typeof item !== "string")) {
    errors.push("informations_manquantes doit être une liste de textes.");
  }

  const propositions = value.propositions;
  if (!Array.isArray(propositions) || propositions.length !== 3) {
    errors.push("Exactement trois propositions sont requises.");
  } else {
    propositions.forEach((item, index) => {
      errors.push(...propositionErrors(item, index));
    });
    errors.push(...exactDuplicateErrors(propositions));
  }

  if (errors.length > 0 || !Array.isArray(propositions) || !Array.isArray(gaps)) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      recipient_id: expectedId,
      propositions: propositions.map((item) => normalizeProposition(item as Proposition)),
      informations_manquantes: gaps.map((item) => item.trim()).filter(Boolean),
    },
  };
}

function propositionErrors(value: unknown, index: number): string[] {
  const label = `Proposition ${index + 1}`;
  if (!isRecord(value)) return [`${label} est illisible.`];
  const errors: string[] = [];
  const extra = Object.keys(value).filter(
    (key) =>
      ![
        "cadeau",
        "categorie",
        "prix_estime_eur",
        "raison",
        "confiance",
        "a_verifier",
      ].includes(key),
  );
  if (extra.length > 0) errors.push(`${label} contient des champs inattendus.`);
  if (!nonEmptyString(value.cadeau)) errors.push(`${label} n'a pas de cadeau.`);
  if (!nonEmptyString(value.categorie)) errors.push(`${label} n'a pas de catégorie.`);
  if (typeof value.prix_estime_eur !== "number" || !Number.isFinite(value.prix_estime_eur)) {
    errors.push(`${label} n'a pas de prix estimé exploitable.`);
  } else if (value.prix_estime_eur < 0) {
    errors.push(`${label} a un prix négatif.`);
  }
  if (!nonEmptyString(value.raison) || value.raison.trim().length > 240) {
    errors.push(`${label} n'a pas d'explication concise.`);
  }
  if (!CONFIANCE.includes(value.confiance as (typeof CONFIANCE)[number])) {
    errors.push(`${label} a un niveau de confiance invalide.`);
  }
  if (!nonEmptyString(value.a_verifier) || value.a_verifier.trim().length > 300) {
    errors.push(`${label} n'indique pas quoi vérifier.`);
  }
  return errors;
}

function exactDuplicateErrors(propositions: unknown[]): string[] {
  const seen = new Map<string, number>();
  const errors: string[] = [];
  propositions.forEach((item, index) => {
    if (!isRecord(item) || typeof item.cadeau !== "string") return;
    const key = item.cadeau.trim().toLocaleLowerCase("fr-FR");
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push(`Proposition ${index + 1} répète la proposition ${first + 1}.`);
    } else {
      seen.set(key, index);
    }
  });
  return errors;
}

function normalizeProposition(proposition: Proposition): Proposition {
  return {
    cadeau: proposition.cadeau.trim(),
    categorie: proposition.categorie.trim(),
    prix_estime_eur: proposition.prix_estime_eur,
    raison: proposition.raison.trim(),
    confiance: proposition.confiance,
    a_verifier: proposition.a_verifier.trim(),
  };
}

export function parseVerdict(
  value: unknown,
): { ok: true; value: Verdict } | { ok: false; errors: string[] } {
  if (!isRecord(value)) {
    return { ok: false, errors: ["La vérification n'est pas un objet JSON."] };
  }
  if (typeof value.accepte !== "boolean" || !Array.isArray(value.rejets)) {
    return { ok: false, errors: ["La vérification est incomplète."] };
  }
  const rejets: Verdict["rejets"] = [];
  for (const item of value.rejets) {
    if (
      !isRecord(item) ||
      typeof item.index !== "number" ||
      !Number.isInteger(item.index) ||
      item.index < 0 ||
      item.index > 2 ||
      !nonEmptyString(item.motif)
    ) {
      return { ok: false, errors: ["Un rejet de vérification est illisible."] };
    }
    rejets.push({ index: item.index, motif: item.motif.trim() });
  }
  return { ok: true, value: { accepte: value.accepte, rejets } };
}
