// Not in contracts.ts yet: the voice tool needs it to turn a gift idea into product ids.
// GET /api/products?q=&max_eur=&estime_eur=
import { NextResponse } from "next/server";
import { searchProducts } from "@/catalog/prices";
import { errorResponse } from "@/lib/http";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    if (!q) return NextResponse.json({ erreur: "Paramètre q requis" }, { status: 400 });
    const max = url.searchParams.get("max_eur");
    // estime_eur: the elf's estimated price for the idea. It only guides the demonstration's stand-in.
    const estime = Number(url.searchParams.get("estime_eur"));
    return NextResponse.json(await searchProducts(q, max ? Number(max) : undefined, undefined, Number.isFinite(estime) && estime > 0 ? estime : undefined));
  } catch (e) {
    return errorResponse(e);
  }
}
