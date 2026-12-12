// Used by the voice tool preparer_panier: brouillon -> en_attente_validation. Never validates.
import { NextResponse } from "next/server";
import { applyEvent } from "@/cart/service";
import { errorResponse } from "@/lib/http";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return NextResponse.json(applyEvent((await params).id, "preparer"));
  } catch (e) {
    return errorResponse(e);
  }
}
