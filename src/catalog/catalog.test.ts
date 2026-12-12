import { describe, expect, it } from "vitest";
import type { PriceQuote } from "@/contracts";
import { nextStatus } from "@/cart/machine";
import { addBusinessDays, subtractBusinessDays } from "@/lib/dates";
import { parseCsv } from "@/lib/csv";
import { addEur, parseEur, toCents } from "@/lib/money";
import { parseDeliveryDays } from "./adapters/awin";
import { checkDelivery, targetArrivalDate } from "./delivery";
import { buildHistory, DEMO_HISTORY_LABEL } from "./history";
import { analyzeQuotes, choose } from "./optimize";

const q = (vendeur: string, prix: number, port: number, delai: number): PriceQuote => ({
  produit_id: "demo:x",
  vendeur,
  prix_eur: prix,
  frais_livraison_eur: port,
  delai_jours: delai,
  date_releve_iso: "2026-12-12T10:00:00.000Z",
  source: "flux_partenaire",
  source_nom: "test",
});

describe("money", () => {
  it("adds in exact cents", () => {
    expect(addEur(0.1, 0.2)).toBe(0.3);
    expect(addEur(19.99, 4.99)).toBe(24.98);
    expect(toCents(1.005)).toBe(101);
  });
  it("parses French amounts", () => {
    expect(parseEur("1 299,90 €")).toBe(1299.9);
    expect(parseEur("12.5 EUR")).toBe(12.5);
    expect(parseEur("")).toBeNull();
  });
});

describe("dates and delivery", () => {
  // 2026-12-12 is a Saturday.
  it("skips weekends and Christmas", () => {
    expect(addBusinessDays("2026-12-12", 1)).toBe("2026-12-14");
    expect(addBusinessDays("2026-12-24", 1)).toBe("2026-12-28");
  });
  it("computes the last order day", () => {
    expect(subtractBusinessDays("2026-12-24", 3)).toBe("2026-12-21");
  });
  it("caps the target at Christmas Eve", () => {
    expect(targetArrivalDate("2027-01-10", "2026-12-12")).toBe("2026-12-24");
    expect(targetArrivalDate("2026-12-20", "2026-12-12")).toBe("2026-12-20");
  });
  it("flags late deliveries", () => {
    expect(checkDelivery(3, "2026-12-24", "2026-12-12").a_temps).toBe(true);
    expect(checkDelivery(12, "2026-12-24", "2026-12-12").a_temps).toBe(false);
  });
});

describe("optimize", () => {
  const quotes = [q("Lent", 80, 0, 15), q("Moyen", 85, 0, 5), q("Rapide", 86, 0, 2)];
  it("picks the cheapest that arrives in time", () => {
    const { moins_cher_a_temps } = choose(analyzeQuotes(quotes, "2026-12-24", 100, "2026-12-12"));
    expect(moins_cher_a_temps?.vendeur).toBe("Moyen");
  });
  it("prefers 1 € more for 3 days earlier", () => {
    const { meilleur_compromis } = choose(analyzeQuotes(quotes, "2026-12-24", 100, "2026-12-12"));
    expect(meilleur_compromis?.vendeur).toBe("Rapide");
  });
  it("respects the budget, shipping included", () => {
    const r = analyzeQuotes([q("A", 48, 4, 2)], "2026-12-24", 50, "2026-12-12");
    expect(r[0].dans_budget).toBe(false);
    expect(choose(r).moins_cher_a_temps).toBeNull();
  });
});

describe("history", () => {
  it("labels generated history as demonstration", () => {
    const h = buildHistory("demo:x", [q("A", 10, 1, 2)], 30, "2026-12-12");
    expect(h.reel).toHaveLength(1);
    expect(h.demonstration).toHaveLength(30);
    expect(h.demonstration!.at(-1)!.total_eur).toBe(11);
    expect(h.libelle_demonstration).toBe(DEMO_HISTORY_LABEL);
  });
  it("shows nothing invented when there is no real reading", () => {
    expect(buildHistory("demo:x", [], 30, "2026-12-12").demonstration).toBeNull();
  });
});

describe("cart state machine", () => {
  it("follows brouillon -> en_attente_validation -> valide", () => {
    expect(nextStatus("brouillon", "preparer")).toBe("en_attente_validation");
    expect(nextStatus("en_attente_validation", "valider")).toBe("valide");
  });
  it("refuses to validate a draft", () => {
    expect(() => nextStatus("brouillon", "valider")).toThrow();
  });
});

describe("partner feed parsing", () => {
  it("parses quoted CSV", () => {
    const rows = parseCsv('a,b\n"x, y","say ""hi"""\r\n1,2\n');
    expect(rows).toEqual([{ a: "x, y", b: 'say "hi"' }, { a: "1", b: "2" }]);
  });
  it("reads delivery delays", () => {
    expect(parseDeliveryDays("2-3 jours ouvrés")).toBe(3);
    expect(parseDeliveryDays("48h")).toBe(2);
    expect(parseDeliveryDays("rapide")).toBeNull();
  });
});
