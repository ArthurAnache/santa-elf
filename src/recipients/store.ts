// Recipients, in memory. Only what the user said: no lookup about the person.

import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Recipient } from "@/contracts";
import { singleton } from "@/lib/singleton";

export const RecipientInput = z.object({
  prenom: z.string().trim().min(1),
  budget_max_eur: z.number().positive(),
  date_limite_livraison: z.string().regex(/^\d{4}-\d{2}-\d{2}/, "ISO 8601 date expected"),
  centres_interet: z.array(z.string()).default([]),
  a_eviter: z.array(z.string()).default([]),
  deja_offert: z.array(z.string()).default([]),
  souvenir_partage: z.string().optional(),
});

const recipients = () => singleton("recipients", () => new Map<string, Recipient>());

export function addRecipient(input: z.input<typeof RecipientInput>): Recipient {
  const r: Recipient = { id: randomUUID(), ...RecipientInput.parse(input) };
  recipients().set(r.id, r);
  return r;
}

export function getRecipient(id: string): Recipient | undefined {
  return recipients().get(id);
}
