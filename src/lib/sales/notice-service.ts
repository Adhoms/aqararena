import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { releaseExpiredOnLoad, salesHoldWhere } from "./hold-service";
import { isSoonHold, SOON_MS } from "./notices";
import { salesUnitWhere, type ScopeActor } from "./scope";

// A salesperson's notices («التنبيهات»): reading them, and marking them read. They are written by
// notify.ts, in the transaction of the event.
//
// Two things are read live, never stored: a hold about to end (notices.ts isSoonHold), and one that ran
// out with nobody looking (it gets its stored notice when the notices page opens and releases it).

export const NOTICE_LIST_LIMIT = 100;
/** Read notices older than this go when the list is opened. */
const KEEP_READ_DAYS = 60;
const DAY = 86_400_000;

/** My live holds that end soon, the first to end on top. */
async function soonHolds(me: ScopeActor, now: Date) {
  const holds = await db.unitHold.findMany({
    where: { AND: [salesHoldWhere(me.developerId, now), { salesAccountId: me.id, expiresAt: { lte: new Date(now.getTime() + SOON_MS) }, unit: salesUnitWhere(me.developerId) }] },
    orderBy: { expiresAt: "asc" },
    select: { id: true, unitId: true, createdAt: true, expiresAt: true, unit: { select: { building: true, unitNumber: true, typology: { select: { project: { select: { nameAr: true, nameEn: true } } } } } } },
  });
  return holds.filter((h) => isSoonHold(h, now));
}

/** The notices page: holds about to end, the notices newest first, and how many are unread. */
export async function myNotices(me: ScopeActor, now = new Date()) {
  await releaseExpiredOnLoad({ salesAccountId: me.id }, now);
  await db.salesNotice.deleteMany({ where: { salesAccountId: me.id, readAt: { lt: new Date(now.getTime() - KEEP_READ_DAYS * DAY) } } });
  const [soon, rows, unread] = await Promise.all([
    soonHolds(me, now),
    db.salesNotice.findMany({
      where: { salesAccountId: me.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: NOTICE_LIST_LIMIT + 1,
      select: { id: true, kind: true, refId: true, text: true, readAt: true, createdAt: true },
    }),
    db.salesNotice.count({ where: { salesAccountId: me.id, readAt: null } }),
  ]);
  return { soon, notices: rows.slice(0, NOTICE_LIST_LIMIT), more: rows.length > NOTICE_LIST_LIMIT, unread };
}

/** Marks my notices read: one, or all of them. */
export async function markNoticesRead(me: { id: string }, id?: string, now = new Date()): Promise<void> {
  await db.salesNotice.updateMany({ where: { salesAccountId: me.id, readAt: null, ...(id !== undefined && { id }) }, data: { readAt: now } });
}

// One count per request, for the menu's badge. cache() compares arguments by identity, so it takes parts.
const count = cache(async (id: string, role: ScopeActor["role"], developerId: string): Promise<number | null> => {
  const now = new Date();
  try {
    const [unread, soon, over] = await Promise.all([
      db.salesNotice.count({ where: { salesAccountId: id, readAt: null } }),
      soonHolds({ id, role, developerId }, now),
      db.unitHold.count({ where: { salesAccountId: id, status: "ACTIVE", expiresAt: { lte: now } } satisfies Prisma.UnitHoldWhereInput }),
    ]);
    return unread + soon.length + over;
  } catch (e) {
    // Only a badge: the page it is on still opens.
    console.error("[notice-count]", e);
    return null;
  }
});

/** Unread notices, holds about to end and holds that ran out unseen, for the menu's badge; null when it couldn't be counted. */
export const noticeCount = (me: ScopeActor) => count(me.id, me.role, me.developerId);
