// Alert scheduler: re-reads prices on a timer and raises alerts when
//  - the best total goes under the threshold the user chose, or
//  - the last day to order for Christmas is close.

import { randomUUID } from "node:crypto";
import { todayParis } from "@/lib/dates";
import { formatEur, toCents } from "@/lib/money";
import { singleton } from "@/lib/singleton";
import { getRecipient } from "@/recipients/store";
import { targetArrivalDate } from "./delivery";
import { analyzeQuotes, choose } from "./optimize";
import { fetchQuotes } from "./prices";

export type AlertRule = { id: string; produit_id: string; recipient_id: string; seuil_eur?: number };
export type Alert = {
  id: string;
  rule_id: string;
  type: "prix_sous_seuil" | "commander_bientot" | "trop_tard";
  message: string;
  date_iso: string;
};

const ORDER_SOON_BUSINESS_DAYS = 2;
const INTERVAL_MS = Number(process.env.ALERT_INTERVAL_MS ?? 15 * 60_000);

const state = () =>
  singleton("alerts", () => ({ rules: new Map<string, AlertRule>(), alerts: [] as Alert[], timer: null as NodeJS.Timeout | null }));

export function addRule(rule: Omit<AlertRule, "id">): AlertRule {
  const r = { ...rule, id: randomUUID() };
  state().rules.set(r.id, r);
  return r;
}

export function listAlerts(): Alert[] {
  return state().alerts;
}

function raise(rule: AlertRule, type: Alert["type"], message: string) {
  const s = state();
  // One alert of each type per rule and per day.
  const day = todayParis();
  if (s.alerts.some((a) => a.rule_id === rule.id && a.type === type && a.date_iso.startsWith(day))) return;
  s.alerts.push({ id: randomUUID(), rule_id: rule.id, type, message, date_iso: new Date().toISOString() });
}

export async function checkRules() {
  for (const rule of state().rules.values()) {
    const recipient = getRecipient(rule.recipient_id);
    if (!recipient) continue;
    try {
      const { quotes } = await fetchQuotes(rule.produit_id);
      const analyzed = analyzeQuotes(quotes, targetArrivalDate(recipient.date_limite_livraison), recipient.budget_max_eur);
      const { moins_cher_a_temps: best } = choose(analyzed);
      if (!best) {
        if (analyzed.length > 0) raise(rule, "trop_tard", `Plus aucune offre n'arrive à temps pour ${recipient.prenom}.`);
        continue;
      }
      if (rule.seuil_eur !== undefined && toCents(best.total_eur) <= toCents(rule.seuil_eur)) {
        raise(rule, "prix_sous_seuil", `${formatEur(best.total_eur)} chez ${best.vendeur} (${best.source_nom}), sous votre seuil de ${formatEur(rule.seuil_eur)}.`);
      }
      if (best.jours_de_marge <= ORDER_SOON_BUSINESS_DAYS) {
        raise(rule, "commander_bientot", `Commandez avant le ${best.date_limite_commande} pour une arrivée à temps pour ${recipient.prenom}.`);
      }
    } catch (e) {
      console.warn("[alerts] rule failed", rule.id, e);
    }
  }
}

export function startScheduler() {
  const s = state();
  if (s.timer) return;
  s.timer = setInterval(() => void checkRules(), INTERVAL_MS);
  s.timer.unref?.();
}
