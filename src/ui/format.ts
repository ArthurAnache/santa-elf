// Display helpers for date-only strings (YYYY-MM-DD, see src/lib/dates.ts).
// Formatted in UTC so the calendar day never shifts with the viewer's time zone.

const DAY_LONG = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const DAY_SHORT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const DAY_TINY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

const utc = (isoDay: string) => new Date(`${isoDay.slice(0, 10)}T00:00:00Z`);

export const formatDayLong = (isoDay: string) => DAY_LONG.format(utc(isoDay));
export const formatDay = (isoDay: string) => DAY_SHORT.format(utc(isoDay));
export const formatDayTiny = (isoDay: string) => DAY_TINY.format(utc(isoDay));
