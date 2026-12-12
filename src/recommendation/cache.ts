import { createHash } from "node:crypto";
import type { Recipient, Recommendation, RecommendationCache } from "./types.ts";

export function profileCacheKey(recipient: Recipient): string {
  const canonical = JSON.stringify({
    id: recipient.id,
    prenom: recipient.prenom,
    budget_max_eur: recipient.budget_max_eur,
    date_limite_livraison: recipient.date_limite_livraison,
    centres_interet: sortable(recipient.centres_interet),
    a_eviter: sortable(recipient.a_eviter),
    deja_offert: sortable(recipient.deja_offert),
    souvenir_partage: recipient.souvenir_partage ?? "",
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function sortable(values: string[] | undefined): string[] {
  return [...(values ?? [])]
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .sort((a, b) => a.localeCompare(b, "fr"));
}

export function createMemoryCache(): RecommendationCache {
  const store = new Map<string, Recommendation>();
  return {
    get(key) {
      const hit = store.get(key);
      return hit ? structuredClone(hit) : undefined;
    },
    set(key, value) {
      store.set(key, structuredClone(value));
    },
  };
}
