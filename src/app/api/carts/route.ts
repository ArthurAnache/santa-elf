import { NextResponse } from "next/server";
import { z } from "zod";
import { createCart } from "@/cart/service";
import { errorResponse } from "@/lib/http";

const Body = z.object({
  recipient_id: z.string().min(1),
  produit_id: z.string().min(1),
  vendeur: z.string().optional(),
  source_nom: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    return NextResponse.json(await createCart(Body.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
