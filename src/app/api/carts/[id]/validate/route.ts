// Called ONLY by the UI "Valider" button, after its confirmation dialog.
// No voice tool maps to this route. Validation records the user's agreement: it does
// not pay. The user finishes the purchase on the merchant's site.
import { NextResponse } from "next/server";
import { z } from "zod";
import { applyEvent } from "@/cart/service";
import { errorResponse } from "@/lib/http";

const Body = z.object({ confirme: z.literal(true), origine: z.literal("bouton_interface") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    Body.parse(await req.json());
    return NextResponse.json(applyEvent((await params).id, "valider"));
  } catch (e) {
    return errorResponse(e);
  }
}
