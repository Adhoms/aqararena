import type { Prisma } from "@/generated/prisma/client";

// The team page's figures (spec 5.8; phase-4 decision 7) as pure functions: one row per salesperson
// over the last 30 days, the busiest first. The counting queries are in team-service.ts.

export const TEAM_DAYS = 30;
export type TeamMember = { id: string; nameAr: string; nameEn?: string | null; role: "AGENT" | "LEAD"; status: string };
/** Offers issued, holds placed and sales (holds confirmed) in the period; live holds right now. */
export type TeamFigures = { offers: number; holds: number; sales: number; live: number };
export type TeamRow = TeamMember & TeamFigures;
export type TeamCounts = Record<keyof TeamFigures, Map<string, number>>;

/** Where the period starts. */
export const sinceDays = (now: Date, days = TEAM_DAYS) => new Date(now.getTime() - days * 86_400_000);

/**
 * Holds confirmed in the period, counted as sales. One without its time (confirmed by the version still
 * running while a deploy added the column) counts by its last change, which was the confirming.
 */
export const soldSince = (since: Date): Prisma.UnitHoldWhereInput => ({
  status: "CONVERTED",
  OR: [{ convertedAt: { gte: since } }, { convertedAt: null, updatedAt: { gte: since } }],
});

/** The same for a period that is over: from `from`, before `to`. */
export const soldBetween = (from: Date, to: Date): Prisma.UnitHoldWhereInput => ({
  status: "CONVERTED",
  OR: [{ convertedAt: { gte: from, lt: to } }, { convertedAt: null, updatedAt: { gte: from, lt: to } }],
});

/** Active salespeople always; a disabled one only when the period has something of theirs. Most sales, then offers, then holds first. */
export function teamRows(members: TeamMember[], counts: TeamCounts): TeamRow[] {
  return members
    .map((m) => ({ ...m, offers: counts.offers.get(m.id) ?? 0, holds: counts.holds.get(m.id) ?? 0, sales: counts.sales.get(m.id) ?? 0, live: counts.live.get(m.id) ?? 0 }))
    .filter((r) => r.status === "ACTIVE" || r.offers + r.holds + r.sales + r.live > 0)
    .sort(
      (a, b) =>
        Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") ||
        b.sales - a.sales ||
        b.offers - a.offers ||
        b.holds - a.holds ||
        a.nameAr.localeCompare(b.nameAr, "ar"),
    );
}

export function teamTotals(rows: TeamRow[]): TeamFigures {
  return rows.reduce((t, r) => ({ offers: t.offers + r.offers, holds: t.holds + r.holds, sales: t.sales + r.sales, live: t.live + r.live }), { offers: 0, holds: 0, sales: 0, live: 0 });
}

/** The periods a company's account may look at in the portal («نشاط المبيعات»). */
export const ACTIVITY_DAYS = [7, 30, 90] as const;
export type ActivityDays = (typeof ACTIVITY_DAYS)[number];
/** The period asked for in the address; 30 days when it isn't one of them. */
export const readActivityDays = (raw: string | string[] | undefined): ActivityDays => ACTIVITY_DAYS.find((d) => String(d) === raw) ?? TEAM_DAYS;

/** The period of the same length just before the last `days`, to compare with. */
export const periodBefore = (now: Date, days: number) => ({ from: sinceDays(now, days * 2), to: sinceDays(now, days) });

export type ProjectRow = { id: string; name: string } & TeamFigures;

/** The same figures per project, from counts per unit: most sales, then offers, then holds first. A unit that was deleted isn't in `units`, so it counts for no project. */
export function projectRows(units: { id: string; projectId: string; project: string }[], counts: TeamCounts): ProjectRow[] {
  const rows = new Map<string, ProjectRow>();
  for (const u of units) {
    const row = rows.get(u.projectId) ?? { id: u.projectId, name: u.project, offers: 0, holds: 0, sales: 0, live: 0 };
    for (const key of ["offers", "holds", "sales", "live"] as const) row[key] += counts[key].get(u.id) ?? 0;
    rows.set(u.projectId, row);
  }
  return [...rows.values()]
    .filter((r) => r.offers + r.holds + r.sales + r.live > 0)
    .sort((a, b) => b.sales - a.sales || b.offers - a.offers || b.holds - a.holds || a.name.localeCompare(b.name, "ar"));
}
