// Money is handled in integer cents. Euros appear only at the edges (input, display).

export type Cents = number;

export function toCents(eur: number): Cents {
  if (!Number.isFinite(eur)) throw new Error(`Invalid amount: ${eur}`);
  // Round half away from zero on the third decimal, after removing float noise.
  return Math.round(Number((eur * 100).toFixed(4)));
}

export function toEur(cents: Cents): number {
  if (!Number.isInteger(cents)) throw new Error(`Cents must be an integer: ${cents}`);
  return cents / 100;
}

export function addEur(...amounts: number[]): number {
  return toEur(amounts.reduce((sum, a) => sum + toCents(a), 0));
}

export function formatEur(eur: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(eur);
}

/** Parses "12,99", "12.99 EUR", "1 299,00 €". Returns null when no amount is found. */
export function parseEur(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? toEur(toCents(raw)) : null;
  const cleaned = raw.replace(/[\s €]|EUR/gi, "").replace(",", ".");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? toEur(toCents(n)) : null;
}
