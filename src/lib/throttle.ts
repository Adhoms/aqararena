import { AR, type T } from "@/i18n/ui";
import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";

// Slows down password guessing: after too many wrong passwords for the same key (an IP
// address, or a username) within WINDOW_MINUTES, sign-in is refused until the window ends.
// Kept in the database so it holds across server instances.

const MAX_FAILURES = 5;
// Sign-in addresses are often a whole office behind one IP, and their counters aren't cleared
// by a good sign-in, so a few typos across a team mustn't lock everyone out.
const SHARED_ADDRESS_FAILURES = 20;
const WINDOW_MINUTES = 15;

const SIGN_IN_ADDRESS = "signin-ip:";

/** The address key for a sign-in area ("portal", "sales"): allows SHARED_ADDRESS_FAILURES instead of MAX_FAILURES. */
export const signInAddressKey = (area: string, ip: string) => `${SIGN_IN_ADDRESS}${area}:${ip}`;

const limitFor = (key: string) => (key.startsWith(SIGN_IN_ADDRESS) ? SHARED_ADDRESS_FAILURES : MAX_FAILURES);

/** The visitor's IP address as Vercel reports it. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Minutes left before the key may try again, or 0 when it may try now. */
export async function lockedMinutes(keys: string[]): Promise<number> {
  const found = await db.authThrottle.findMany({ where: { key: { in: keys }, failures: { gte: MAX_FAILURES }, resetAt: { gt: new Date() } } });
  const rows = found.filter((r) => r.failures >= limitFor(r.key));
  if (!rows.length) return 0;
  const until = Math.max(...rows.map((r) => r.resetAt.getTime()));
  return Math.max(1, Math.ceil((until - Date.now()) / 60_000));
}

/** Counts one wrong password for each key. */
export async function recordFailure(keys: string[]) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + WINDOW_MINUTES * 60_000);
  for (const key of keys) {
    const row = await db.authThrottle.findUnique({ where: { key } });
    if (!row || row.resetAt <= now) {
      await db.authThrottle.upsert({ where: { key }, create: { key, failures: 1, resetAt }, update: { failures: 1, resetAt } });
    } else {
      await db.authThrottle.update({ where: { key }, data: { failures: { increment: 1 } } });
    }
  }
}

/** Deletes the counters of one kind (a key prefix) whose window has ended: they count for nothing any more. */
export async function clearExpired(prefix: string) {
  await db.authThrottle.deleteMany({ where: { key: { startsWith: prefix }, resetAt: { lte: new Date() } } });
}

/** Forgets the failures after a successful sign-in. */
export async function clearFailures(keys: string[]) {
  await db.authThrottle.deleteMany({ where: { key: { in: keys } } });
}

export const lockedMessage = (minutes: number, t: T = AR) => t(`Too many wrong attempts. Try again in ${minutes} minutes.`, `محاولات كتير غلط. جرّب تاني بعد ${minutes} دقيقة.`);

/**
 * Counts one more use of `key` in a window of `minutes`, and says whether it is still within `max`
 * (e.g. offer emails per salesperson). One statement, so two requests can't both slip under the limit.
 * Keys of this kind start with their own prefix ("offer-email:"), so lockedMinutes, which only looks up
 * the sign-in keys it is given, never reads them as wrong passwords.
 */
export async function withinRate(key: string, max: number, minutes: number): Promise<boolean> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + minutes * 60_000);
  // The column has no time zone and Prisma keeps UTC in it: both times go in as UTC text, whatever the
  // database session's time zone (a time zone in the text is ignored by a ::timestamp cast).
  const [row] = await db.$queryRaw<{ failures: number }[]>`
    INSERT INTO "AuthThrottle" ("key", "failures", "resetAt") VALUES (${key}, 1, ${resetAt.toISOString()}::timestamp(3))
    ON CONFLICT ("key") DO UPDATE SET
      "failures" = CASE WHEN "AuthThrottle"."resetAt" <= ${now.toISOString()}::timestamp(3) THEN 1 ELSE "AuthThrottle"."failures" + 1 END,
      "resetAt" = CASE WHEN "AuthThrottle"."resetAt" <= ${now.toISOString()}::timestamp(3) THEN EXCLUDED."resetAt" ELSE "AuthThrottle"."resetAt" END
    RETURNING "failures"`;
  return (row?.failures ?? 1) <= max;
}
