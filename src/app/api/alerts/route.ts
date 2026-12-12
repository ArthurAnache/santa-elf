// Not in contracts.ts yet: price threshold and order-deadline alerts.
import { NextResponse } from "next/server";
import { z } from "zod";
import { addRule, checkRules, listAlerts } from "@/catalog/alerts";
import { errorResponse } from "@/lib/http";

const Body = z.object({ produit_id: z.string(), recipient_id: z.string(), seuil_eur: z.number().positive().optional() });

export async function GET() {
  return NextResponse.json({ alertes: listAlerts() });
}

export async function POST(req: Request) {
  try {
    const rule = addRule(Body.parse(await req.json()));
    await checkRules();
    return NextResponse.json({ regle: rule, alertes: listAlerts() }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
