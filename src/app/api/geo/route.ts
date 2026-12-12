// Not in contracts.ts yet: geocodes the user's place (city or postal code) for the map card.
// POST, not GET: the place stays in the body, out of URLs and access logs. Nothing is stored or
// logged here; the browser keeps the result in memory (src/geo/userPlace.ts).
import { NextResponse } from "next/server";
import { z } from "zod";
import { GeoNotFoundError, GeoServiceError, locateUser } from "@/geo/geocode";
import { errorResponse } from "@/lib/http";

const Body = z.object({ lieu: z.string().trim().min(2).max(80) });

export async function POST(req: Request) {
  try {
    const { lieu } = Body.parse(await req.json());
    return NextResponse.json(await locateUser(lieu));
  } catch (e) {
    if (e instanceof GeoNotFoundError) return NextResponse.json({ erreur: "Lieu introuvable" }, { status: 404 });
    if (e instanceof GeoServiceError)
      return NextResponse.json(
        { erreur: "Le service de localisation (OpenStreetMap) ne répond pas pour le moment. Réessayez dans un instant." },
        { status: 502 },
      );
    if (e instanceof SyntaxError) return NextResponse.json({ erreur: "Entrée invalide" }, { status: 400 });
    return errorResponse(e);
  }
}
