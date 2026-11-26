import { cairoDate } from "@/lib/catalog/schedule";

// Follow-ups are set and listed on Cairo's clock (spec 5.6), whatever the server's time zone. Egypt
// moves its clocks at midnight (summer time from the last Friday of April to the last Thursday of
// October), so a day can start at 01:00 or have 23:00 twice. Cairo is UTC+2 or UTC+3: each function
// tries both offsets and keeps the one Intl confirms, never assuming which applies.

const HOUR = 3_600_000;
const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A moment as "YYYY-MM-DDTHH:mm" on Cairo's clock: the value a datetime-local field shows. */
export function toCairoLocal(at: Date): string {
  const p = Object.fromEntries(PARTS.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * What a datetime-local value typed in Cairo means. Null when it isn't a time, or doesn't exist that day
 * (the hour skipped in spring). An autumn time that happens twice reads as its first time. Seconds and
 * milliseconds ("…T10:30:00", "…T10:30:00.000", which some browsers send) are accepted and ignored.
 */
export function fromCairoLocal(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::[0-5]\d(?:\.\d{1,3})?)?$/.exec(value.trim());
  if (!m) return null;
  const typed = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  const asUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  for (const offset of [3, 2]) {
    const at = new Date(asUtc - offset * HOUR);
    if (toCairoLocal(at) === typed) return at;
  }
  return null;
}

/** The first moment of tomorrow on Cairo's calendar: anything before it is due "today" (overdue included). */
export function cairoDayEnd(now: Date): Date {
  const today = cairoDate(now);
  const [y, m, d] = today.split("-").map(Number);
  const nextMidnightAsUtc = Date.UTC(y, m - 1, d + 1);
  for (const offset of [3, 2]) {
    const at = new Date(nextMidnightAsUtc - offset * HOUR);
    if (cairoDate(at) !== today && cairoDate(new Date(at.getTime() - 1)) === today) return at;
  }
  return new Date(nextMidnightAsUtc - 2 * HOUR);
}
