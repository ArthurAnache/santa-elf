import type { Confiance, Proposition, Recipient } from "./types.ts";

export const BUDGET_MISSING =
  "Le budget maximum est absent ou invalide. Aucun plafond n'a été supposé.";

export const ESTIMATE_NOTE = "Prix estimé, non vérifié auprès d'un marchand.";

const VERIFIED_PRICE =
  /prix (exact|vérifié|verifie|confirmé|confirme|garanti)|tarif (officiel|confirmé|confirme|vérifié|verifie)/i;

const STOP = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "un",
  "une",
  "et",
  "en",
  "pour",
  "avec",
  "au",
  "aux",
  "d",
  "l",
  "a",
  "dans",
  "sur",
  "par",
  "ou",
  "sans",
]);

const SYNONYM_GROUPS = [
  ["echarpe", "foulard", "cache col"],
  ["ecouteurs", "casque", "casque audio", "oreillettes", "airpods"],
  ["parfum", "eau de parfum", "eau de toilette", "eau de cologne"],
  ["bougie", "bougie parfumee"],
  ["vin", "alcool", "biere", "champagne", "spiritueux", "whisky"],
  ["livre", "roman", "bande dessinee", "manga"],
  ["chocolat", "bonbon", "bonbons", "confiserie"],
  ["montre", "smartwatch"],
  ["the", "infusion", "tisane"],
  ["pull", "sweater", "gilet"],
];

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr-FR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.length >= 4 && word.endsWith("s") ? word.slice(0, -1) : word))
    .join(" ");
}

function phraseIn(haystack: string, needle: string): boolean {
  if (needle.length < 2) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

function tokens(value: string): string[] {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 0 && !STOP.has(token));
}

export function semanticallySameGift(candidate: string, reference: string): boolean {
  const left = normalizeText(candidate);
  const right = normalizeText(reference);
  if (!left || !right) return false;
  if (left === right || phraseIn(left, right) || phraseIn(right, left)) return true;

  const sameGroup = SYNONYM_GROUPS.some((group) => {
    const hit = (text: string) =>
      group.some((term) => {
        const normalized = normalizeText(term);
        return text === normalized || phraseIn(text, normalized);
      });
    return hit(left) && hit(right);
  });
  if (sameGroup) return true;

  const leftTokens = tokens(candidate);
  const rightTokens = tokens(reference);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;
  const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const longer = new Set(leftTokens.length <= rightTokens.length ? rightTokens : leftTokens);
  return shorter.every((token) => longer.has(token)) && shorter.some((token) => token.length >= 4);
}

export function readBudget(
  value: unknown,
): { valid: true; amount: number } | { valid: false } {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return { valid: false };
  }
  return { valid: true, amount: value };
}

export function localGaps(recipient: Recipient, now: Date): string[] {
  const gaps: string[] = [];
  if (!readBudget(recipient.budget_max_eur).valid) gaps.push(BUDGET_MISSING);
  const interests = (recipient.centres_interet ?? [])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  if (interests.length === 0) {
    gaps.push("Les centres d'intérêt sont absents, la personnalisation reste limitée.");
  }
  const date =
    typeof recipient.date_limite_livraison === "string"
      ? recipient.date_limite_livraison.trim()
      : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00`))) {
    gaps.push("La date limite de livraison est absente ou invalide.");
  } else if (new Date(`${date}T23:59:59`).getTime() < now.getTime()) {
    gaps.push("La date limite de livraison est déjà passée.");
  }
  if (typeof recipient.prenom !== "string" || recipient.prenom.trim() === "") {
    gaps.push("Le prénom est absent.");
  }
  return gaps;
}

export function budgetErrors(
  propositions: Proposition[],
  recipient: Recipient,
): string[] {
  const budget = readBudget(recipient.budget_max_eur);
  if (!budget.valid) return [];
  return propositions.flatMap((proposition, index) =>
    proposition.prix_estime_eur <= budget.amount
      ? []
      : [
          `Proposition ${index + 1} est estimée à ${proposition.prix_estime_eur} €, au-dessus du budget de ${budget.amount} €.`,
        ],
  );
}

export function verifiedPriceErrors(propositions: Proposition[]): string[] {
  return propositions.flatMap((proposition, index) => {
    const text = `${proposition.cadeau} ${proposition.raison} ${proposition.a_verifier}`;
    return VERIFIED_PRICE.test(text)
      ? [`Proposition ${index + 1} présente son prix comme un prix marchand vérifié.`]
      : [];
  });
}

export type SemanticRejection = { index: number; motif: string };

export function semanticRejections(
  propositions: Proposition[],
  recipient: Recipient,
): SemanticRejection[] {
  const rejets: SemanticRejection[] = [];
  const avoided = (recipient.a_eviter ?? []).filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );
  const prior = (recipient.deja_offert ?? []).filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );

  propositions.forEach((proposition, index) => {
    for (const item of avoided) {
      if (
        semanticallySameGift(proposition.cadeau, item) ||
        semanticallySameGift(proposition.categorie, item)
      ) {
        rejets.push({
          index,
          motif: `« ${proposition.cadeau} » est trop proche de l'exclusion « ${item} ».`,
        });
        break;
      }
    }
    for (const item of prior) {
      if (semanticallySameGift(proposition.cadeau, item)) {
        rejets.push({
          index,
          motif: `« ${proposition.cadeau} » reprend un cadeau déjà offert (« ${item} »).`,
        });
        break;
      }
    }
  });

  for (let i = 0; i < propositions.length; i += 1) {
    for (let j = i + 1; j < propositions.length; j += 1) {
      if (semanticallySameGift(propositions[i].cadeau, propositions[j].cadeau)) {
        rejets.push({
          index: j,
          motif: `« ${propositions[j].cadeau} » fait doublon avec « ${propositions[i].cadeau} ».`,
        });
      }
    }
  }
  return rejets;
}

const RANK: Record<Confiance, number> = { faible: 0, moyenne: 1, elevee: 2 };

export function capConfiance(value: Confiance, cap: Confiance): Confiance {
  return RANK[value] <= RANK[cap] ? value : cap;
}

export function confidenceCap(gaps: string[]): Confiance {
  if (
    gaps.some(
      (gap) =>
        gap === BUDGET_MISSING || gap.startsWith("Les centres d'intérêt sont absents"),
    )
  ) {
    return "faible";
  }
  if (gaps.some((gap) => gap.includes("date limite"))) return "moyenne";
  return "elevee";
}

export function withEstimateDisclaimer(proposition: Proposition): Proposition {
  if (/estim/i.test(proposition.a_verifier)) return proposition;
  return {
    ...proposition,
    a_verifier: `${proposition.a_verifier} ${ESTIMATE_NOTE}`.trim(),
  };
}

export function sanitizeGaps(gaps: string[], budgetValid: boolean): string[] {
  const cleaned = gaps.map((gap) => gap.trim()).filter(Boolean);
  const withoutInventedBudget = budgetValid
    ? cleaned
    : cleaned.filter(
        (gap) => gap === BUDGET_MISSING || !/\d+(?:[.,]\d+)?\s*(?:€|eur)\b/i.test(gap),
      );
  const merged = budgetValid
    ? withoutInventedBudget
    : [BUDGET_MISSING, ...withoutInventedBudget.filter((gap) => gap !== BUDGET_MISSING)];
  return [...new Set(merged)];
}
