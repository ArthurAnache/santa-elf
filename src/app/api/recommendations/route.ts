// Starts a recommendation for a stored recipient. The work itself runs in the SSE stream:
// GET /api/recommendations/:id/stream, where :id is the recipient id returned here.
import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http";
import { getRecipient } from "@/recipients/store";

// Accepts a full Recipient (its `id`) or `{ recipient_id }`.
const Body = z.union([z.object({ recipient_id: z.string().min(1) }), z.object({ id: z.string().min(1) })]);

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    const id = "recipient_id" in body ? body.recipient_id : body.id;
    // Only recipients the user described through POST /api/recipients: nothing is looked up elsewhere.
    if (!getRecipient(id)) return NextResponse.json({ erreur: "Destinataire inconnu" }, { status: 404 });
    return NextResponse.json({ id, stream: `/api/recommendations/${encodeURIComponent(id)}/stream` }, { status: 202 });
  } catch (e) {
    return errorResponse(e);
  }
}
