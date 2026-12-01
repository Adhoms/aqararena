import { cairoDate } from "@/lib/catalog/schedule";

// AqarArena Sales is free for a company's first year, from the day the admin first turns it on
// (sales-switch.ts). After it, the company pays. Only a date to go by: nothing turns off by itself.
// Days are Cairo's; a date is kept as midnight UTC of that day.

const DAY = 86_400_000;
const midnight = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** The last free day for a year that starts now. 29 February ends on the 28th. */
export function freeYearEnd(now: Date): Date {
  const [y, m, d] = cairoDate(now).split("-").map(Number);
  const last = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  return new Date(Date.UTC(y + 1, m - 1, Math.min(d, last)));
}

/** Whole days left until `until` (0 on that day, negative once it is over); null when no date is set. */
export function freeYearState(until: Date | null, now: Date): { over: boolean; days: number } | null {
  if (!until) return null;
  const days = Math.round((until.getTime() - midnight(cairoDate(now)).getTime()) / DAY);
  return { over: days < 0, days };
}
