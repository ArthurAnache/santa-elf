import type { InterestCategory, InterestSuggestion } from "./types.ts";

const CATEGORIES = new Set<InterestCategory>(["loisir", "sport", "livre", "musique", "voyage"]);

const SENSITIVE =
  /\b(politic\w*|politique|election|élection|religion|religieux|eglise|église|islam|chretien\w*|chrétien\w*|juif|sante|santé|maladie|vaccin\w*|grossesse|sexuel\w*|sexual\w*|lgbt|gay|lesbienne|ethni\w*|racisme|salaire|revenu|adresse|domicile|avortement|handicap\w*)\b/i;

export function isSensitiveText(value: string): boolean {
  return SENSITIVE.test(value);
}

export function filterSuggestions(
  value: unknown,
  evidenceUrls: readonly string[],
  handle: string,
): InterestSuggestion[] {
  const items = readItems(value);
  const evidence = new Set(evidenceUrls);
  const kept: InterestSuggestion[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.replace(/\s+/g, " ").trim() : "";
    const categorie = record.categorie;
    const preuve = typeof record.preuve_url === "string" ? record.preuve_url : "";
    if (label.length < 2 || label.length > 40) continue;
    if (typeof categorie !== "string" || !CATEGORIES.has(categorie as InterestCategory)) continue;
    if (isSensitiveText(label)) continue;
    if (!evidence.has(preuve) || !citationMatchesHandle(preuve, handle)) continue;
    const key = label.toLocaleLowerCase("fr-FR");
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ label, categorie: categorie as InterestCategory, preuve_url: preuve });
    if (kept.length === 8) break;
  }
  return kept;
}

export function applyApprovedInterests(
  centresInteret: readonly string[],
  suggestions: readonly InterestSuggestion[],
  approved: readonly string[],
): string[] {
  const allowed = new Map(suggestions.map((item) => [normalize(item.label), item.label]));
  const result = [...centresInteret.map((item) => item.trim()).filter(Boolean)];
  const seen = new Set(result.map((item) => normalize(item)));
  for (const label of approved) {
    const canonical = allowed.get(normalize(label));
    if (!canonical || seen.has(normalize(canonical))) continue;
    result.push(canonical);
    seen.add(normalize(canonical));
  }
  return result;
}

function readItems(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.interets)) return record.interets;
  if (Array.isArray(record.interests)) return record.interests;
  return [];
}

function citationMatchesHandle(value: string, handle: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "x.com" && host !== "twitter.com" && host !== "mobile.twitter.com") return false;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() === handle.toLowerCase()) return true;
    return parts[0] === "i" && parts[1] === "status" && parts[2] !== undefined;
  } catch {
    return false;
  }
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("fr-FR");
}
