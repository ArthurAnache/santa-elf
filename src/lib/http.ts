import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { CartError } from "@/cart/service";
import { SnowGlobeError } from "@/images/snowglobe";
import { WebSearchError } from "@/websearch/types";

export function errorResponse(e: unknown) {
  if (e instanceof ZodError) return NextResponse.json({ erreur: "Entrée invalide", details: e.issues }, { status: 400 });
  if (e instanceof SnowGlobeError) return NextResponse.json({ erreur: e.message }, { status: e.status });
  if (e instanceof WebSearchError) return NextResponse.json({ erreur: e.message }, { status: e.status });
  if (e instanceof CartError) return NextResponse.json({ erreur: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ erreur: "Erreur interne" }, { status: 500 });
}
