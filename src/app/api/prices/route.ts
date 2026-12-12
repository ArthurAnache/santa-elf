import { NextResponse } from "next/server";
import { targetArrivalDate } from "@/catalog/delivery";
import { buildHistory } from "@/catalog/history";
import { analyzeQuotes, choose, retainedOffer } from "@/catalog/optimize";
import { fetchQuotes } from "@/catalog/prices";
import { priceStore } from "@/catalog/store";
import { getRecipient } from "@/recipients/store";
import { errorResponse } from "@/lib/http";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const produitId = url.searchParams.get("produit_id");
    const recipientId = url.searchParams.get("recipient_id");
    if (!produitId) return NextResponse.json({ erreur: "Paramètre produit_id requis" }, { status: 400 });
    const recipient = recipientId ? getRecipient(recipientId) : undefined;
    if (recipientId && !recipient) return NextResponse.json({ erreur: "Destinataire inconnu" }, { status: 404 });

    const { quotes, sources } = await fetchQuotes(produitId);
    const cible = targetArrivalDate(recipient?.date_limite_livraison);
    const offres = analyzeQuotes(quotes, cible, recipient?.budget_max_eur);
    const choix = choose(offres);
    return NextResponse.json({
      produit_id: produitId,
      recipient_id: recipientId,
      date_arrivee_cible: cible,
      offres,
      choix,
      // Not in contracts.ts yet: the offer the voice talks about, with date_limite_commande
      // (last day to order), jours_de_marge, hors_budget and trop_tard.
      offre_retenue: retainedOffer(offres, choix),
      historique: buildHistory(produitId, priceStore().all(produitId)),
      sources,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
