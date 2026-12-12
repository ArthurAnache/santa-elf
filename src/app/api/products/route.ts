// Not in contracts.ts yet: the voice tool needs it to turn a gift idea into product ids.
import { NextResponse } from "next/server";
import { searchProducts } from "@/catalog/prices";
import { errorResponse } from "@/lib/http";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    if (!q) return NextResponse.json({ erreur: "Paramètre q requis" }, { status: 400 });
    const max = url.searchParams.get("max_eur");
    return NextResponse.json(await searchProducts(q, max ? Number(max) : undefined));
  } catch (e) {
    return errorResponse(e);
  }
}
