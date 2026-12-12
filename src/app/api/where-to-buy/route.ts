// Not in contracts.ts yet: "Où le trouver", real product pages found by Grok web search.
// Web search is not an official merchant API: every result is labelled "Recherche web Grok (xAI)"
// with the time of the search. Only the gift idea and the budget are sent (rule 7).
import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http";
import { webSearch } from "@/websearch/service";

const Body = z.object({ cadeau: z.string().trim().min(2).max(80), max_eur: z.number().positive().optional() });

export async function POST(req: Request) {
  try {
    const { cadeau, max_eur } = Body.parse(await req.json().catch(() => ({})));
    return NextResponse.json(await webSearch().find(cadeau, max_eur));
  } catch (e) {
    return errorResponse(e);
  }
}
