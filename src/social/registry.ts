import { createHash } from "node:crypto";
import { isSensitiveText } from "./interests.ts";
import { parseHandle, profileUrl } from "./parseHandle.ts";
import { SocialError } from "./types.ts";
import type { AuthorizedProfile, CitedPost, ProfileChoice, ProfilePreview } from "./types.ts";

export function findAuthorizedProfiles(
  query: { prenom?: string; nom?: string },
  profiles: readonly AuthorizedProfile[] = [],
): ProfileChoice[] {
  const prenom = normalizeName(query.prenom ?? "");
  const nom = normalizeName(query.nom ?? "");
  if (!prenom || !nom) return [];
  const choices: ProfileChoice[] = [];
  for (const profile of profiles) {
    if (normalizeName(profile.prenom) !== prenom || normalizeName(profile.nom) !== nom) continue;
    const choice = toChoice(profile);
    if (choice) choices.push(choice);
  }
  return choices;
}

export function previewAuthorizedProfile(
  choice: ProfileChoice,
  profiles: readonly AuthorizedProfile[],
  permission: boolean,
): ProfilePreview {
  requirePermission(permission);
  const stored = profiles
    .map((profile) => toChoice(profile))
    .filter((profile): profile is ProfileChoice => profile !== undefined)
    .find((profile) => sameChoice(profile, choice));
  if (!stored) {
    throw new SocialError(
      "not_authorized",
      "Ce profil ne fait pas partie des comptes autorisés pour l'application.",
    );
  }
  return withToken(stored);
}

export function skipEnrichment(): { status: "skipped" } {
  return { status: "skipped" };
}

export function withToken(choice: ProfileChoice & { citations?: CitedPost[] }): ProfilePreview {
  return { ...choice, confirmation_token: previewToken(choice) };
}

export function previewToken(choice: ProfileChoice & { citations?: CitedPost[] }): string {
  const payload: Record<string, unknown> = {
    display_name: choice.display_name ?? "",
    handle: choice.handle,
    profile_url: choice.profile_url,
    description: choice.description ?? "",
  };
  if (choice.citations?.length) payload.citations = choice.citations.map((item) => item.url);
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function requirePermission(permission: boolean): void {
  if (permission !== true) {
    throw new SocialError(
      "permission_required",
      "Le destinataire doit autoriser la lecture du profil avant tout accès.",
    );
  }
}

function toChoice(profile: AuthorizedProfile): ProfileChoice | undefined {
  const handle = parseHandle(profile.handle) ?? parseHandle(profile.profile_url ?? "");
  if (!handle) return undefined;
  const description = cleanDescription(profile.description);
  const display_name = profile.display_name?.trim();
  const publicName = display_name && !isSensitiveText(display_name) ? display_name : undefined;
  return {
    handle,
    profile_url: profileUrl(handle),
    ...(publicName ? { display_name: publicName } : {}),
    ...(description ? { description } : {}),
  };
}

function sameChoice(stored: ProfileChoice, choice: ProfileChoice): boolean {
  return (
    stored.handle.toLowerCase() === choice.handle.toLowerCase() &&
    stored.profile_url === choice.profile_url &&
    (stored.display_name ?? "") === (choice.display_name ?? "") &&
    (stored.description ?? "") === (choice.description ?? "")
  );
}

function cleanDescription(value: string | undefined): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim();
  if (!text || isSensitiveText(text)) return undefined;
  return text.slice(0, 180);
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr-FR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
