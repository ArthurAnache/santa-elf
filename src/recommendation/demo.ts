import { pathToFileURL } from "node:url";
import { formatSse, recommendEvents } from "./index.ts";
import type { Recipient } from "./types.ts";

export const sampleRecipient: Recipient = {
  id: "rec-camille-2026",
  prenom: "Camille",
  budget_max_eur: 45,
  date_limite_livraison: "2026-12-20",
  centres_interet: ["lecture", "thé", "randonnée"],
  a_eviter: ["parfum", "alcool"],
  deja_offert: ["écharpe en laine", "bougie parfumée"],
  souvenir_partage: "Week-end à Annecy : elle s'est attardée dans la librairie au bord du lac.",
};

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  const explicitMock = process.argv.includes("--mock");
  const envMock =
    process.env.RECOMMENDATION_MOCK === "true" || process.env.RECOMMENDATION_MOCK === "1";
  const hasKey = Boolean(process.env.XAI_API_KEY?.trim());

  if (!explicitMock && !envMock && !hasKey) {
    console.error(
      "Définis XAI_API_KEY côté serveur (injection 1Password) ou lance : npm run demo -- --mock",
    );
    process.exit(1);
  }

  for await (const event of recommendEvents(sampleRecipient, { mock: explicitMock || undefined })) {
    process.stdout.write(formatSse(event));
  }
}
