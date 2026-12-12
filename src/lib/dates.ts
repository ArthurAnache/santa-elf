// Calendar helpers on date-only strings (YYYY-MM-DD), in the Europe/Paris time zone.
// Date-only strings avoid time-zone drift when we add or compare days.

export type IsoDate = string; // YYYY-MM-DD

const PARIS = "Europe/Paris";

export function todayParis(now: Date = new Date()): IsoDate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: PARIS }).format(now);
}

function toUtc(d: IsoDate): Date {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fromUtc(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: IsoDate, n: number): IsoDate {
  const x = toUtc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromUtc(x);
}

export function diffDays(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

export function minDate(a: IsoDate, b: IsoDate): IsoDate {
  return a <= b ? a : b;
}

// Fixed-date French public holidays. Easter-based holidays are left out:
// none of them falls between November and early January, the window that matters here.
const FIXED_HOLIDAYS = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];

export function isBusinessDay(d: IsoDate): boolean {
  const dow = toUtc(d).getUTCDay(); // 0 = Sunday
  if (dow === 0 || dow === 6) return false;
  return !FIXED_HOLIDAYS.includes(d.slice(5, 10));
}

/** Date reached after `n` business days counted from `d` (d itself not counted). */
export function addBusinessDays(d: IsoDate, n: number): IsoDate {
  let cur = d;
  let left = Math.max(0, Math.ceil(n));
  while (left > 0) {
    cur = addDays(cur, 1);
    if (isBusinessDay(cur)) left--;
  }
  return cur;
}

/** Latest day on which an order placed with a `n` business-day delay still arrives by `target`. */
export function subtractBusinessDays(target: IsoDate, n: number): IsoDate {
  let cur = target;
  let left = Math.max(0, Math.ceil(n));
  while (left > 0) {
    if (isBusinessDay(cur)) left--;
    cur = addDays(cur, -1);
  }
  return cur;
}

/** Business days from `from` (excluded) to `to` (included). */
export function businessDaysBetween(from: IsoDate, to: IsoDate): number {
  let count = 0;
  let cur = from;
  while (cur < to) {
    cur = addDays(cur, 1);
    if (isBusinessDay(cur)) count++;
  }
  return count;
}
