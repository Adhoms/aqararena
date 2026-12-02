import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { releaseExpiredOnLoad, salesHoldWhere } from "./hold-service";
import { salesValue, salesValueBy, type SaleGroup } from "./sale-price";
import { companyHoldWhere, salesOfferWhere, salesUnitWhere, type ScopeActor } from "./scope";
import { periodBefore, projectRows, sinceDays, soldBetween, soldSince, TEAM_DAYS, teamRows, type ActivityDays, type TeamCounts, type TeamRow } from "./team";

// The sales figures of a company: for its team leads in Sales (/sales/team) and for its own account in the
// portal (/portal/activity). Counts and names of salespeople, units and projects only: no client's details.

const byAccount = (rows: { salesAccountId: string; _count: { _all: number } }[]) => new Map(rows.map((r) => [r.salesAccountId, r._count._all]));
const byUnit = (rows: { unitId: string | null; _count: { _all: number } }[]) => new Map(rows.flatMap((r) => (r.unitId ? [[r.unitId, r._count._all] as const] : [])));

/** Some sales of one currency, as the value totals read them. */
const saleGroup = (r: { saleCurrency: SaleGroup["currency"]; _sum: { salePrice: Prisma.Decimal | null }; _count: { _all: number } }): SaleGroup => ({
  currency: r.saleCurrency,
  total: Number(r._sum.salePrice ?? 0),
  sales: r._count._all,
});

/** What each figure counts, for one company since `since`. */
function figureWheres(developerId: string, since: Date, now: Date) {
  return {
    // Offers that went out in the period (at once or on approval), as «ملفي» counts them.
    offers: { ...salesOfferWhere(developerId), wasIssued: true, issuedAt: { gte: since } } satisfies Prisma.SalesOfferWhereInput,
    holds: { ...companyHoldWhere(developerId), createdAt: { gte: since } } satisfies Prisma.UnitHoldWhereInput,
    sales: { ...companyHoldWhere(developerId), ...soldSince(since) } satisfies Prisma.UnitHoldWhereInput,
    // Live in Sales: on a unit Sales still shows this developer, as «حجوزاتي» lists them.
    live: { ...salesHoldWhere(developerId, now), unit: salesUnitWhere(developerId) } satisfies Prisma.UnitHoldWhereInput,
  };
}

async function salespeople(developerId: string, days: number, now: Date): Promise<TeamRow[]> {
  const where = figureWheres(developerId, sinceDays(now, days), now);
  const [members, offers, holds, sales, live] = await Promise.all([
    db.salesAccount.findMany({ where: { developerId }, select: { id: true, nameAr: true, nameEn: true, role: true, status: true } }),
    db.salesOffer.groupBy({ by: ["salesAccountId"], where: where.offers, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: where.holds, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: where.sales, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: where.live, _count: { _all: true } }),
  ]);
  return teamRows(members, { offers: byAccount(offers), holds: byAccount(holds), sales: byAccount(sales), live: byAccount(live) });
}

/** For a team lead: each salesperson's last 30 days and live holds now. Nothing for an agent. */
export async function teamActivity(lead: ScopeActor, now = new Date()): Promise<TeamRow[]> {
  if (lead.role !== "LEAD") return [];
  // Holds whose time ran out are marked released first (the live count leaves them out either way).
  await releaseExpiredOnLoad(companyHoldWhere(lead.developerId), now);
  return salespeople(lead.developerId, TEAM_DAYS, now);
}

/** How many live holds and recent sales the portal lists. */
export const ACTIVITY_LIST_LIMIT = 30;

const unitSelect = { select: { building: true, unitNumber: true, typology: { select: { project: { select: { id: true, nameAr: true, nameEn: true } } } } } } as const;

/**
 * A company's sales activity for its portal account (`developerId` is the signed-in account's own): totals
 * and sales value beside the period before, each salesperson, each project, the live holds and the latest sales.
 */
export async function companyActivity(developerId: string, days: ActivityDays, now = new Date()) {
  await releaseExpiredOnLoad(companyHoldWhere(developerId), now);
  const since = sinceDays(now, days);
  const where = figureWheres(developerId, since, now);
  const before = periodBefore(now, days);
  const [rows, offers, holds, sales, live, sold] = await Promise.all([
    salespeople(developerId, days, now),
    db.salesOffer.groupBy({ by: ["unitId"], where: where.offers, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["unitId"], where: where.holds, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["unitId"], where: where.sales, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["unitId"], where: where.live, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId", "unitId", "saleCurrency"], where: where.sales, _sum: { salePrice: true }, _count: { _all: true } }),
  ]);
  const counts: TeamCounts = { offers: byUnit(offers), holds: byUnit(holds), sales: byUnit(sales), live: byUnit(live) };
  const unitIds = [...new Set(Object.values(counts).flatMap((m) => [...m.keys()]))];
  // A unit that moved to another company since isn't this company's to name.
  const units = unitIds.length
    ? await db.unit.findMany({ where: { id: { in: unitIds }, typology: { project: { developerId } } }, select: { id: true, typology: { select: { project: { select: { id: true, nameAr: true, nameEn: true } } } } } })
    : [];
  const projectOf = new Map(units.map((u) => [u.id, u.typology.project.id]));
  const soldGroups = sold.map((r) => ({ ...saleGroup(r), salesAccountId: r.salesAccountId, unitId: r.unitId }));
  const [offersBefore, holdsBefore, salesBefore, soldBefore, pending, liveHolds, recentSales] = await Promise.all([
    db.salesOffer.count({ where: { ...salesOfferWhere(developerId), wasIssued: true, issuedAt: { gte: before.from, lt: before.to } } }),
    db.unitHold.count({ where: { ...companyHoldWhere(developerId), createdAt: { gte: before.from, lt: before.to } } }),
    db.unitHold.count({ where: { ...companyHoldWhere(developerId), ...soldBetween(before.from, before.to) } }),
    db.unitHold.groupBy({ by: ["saleCurrency"], where: { ...companyHoldWhere(developerId), ...soldBetween(before.from, before.to) }, _sum: { salePrice: true }, _count: { _all: true } }),
    db.salesOffer.count({ where: { ...salesOfferWhere(developerId), status: "PENDING_APPROVAL" } }),
    db.unitHold.findMany({
      where: where.live,
      orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
      take: ACTIVITY_LIST_LIMIT,
      select: { id: true, expiresAt: true, salesAccount: { select: { nameAr: true, nameEn: true } }, unit: unitSelect },
    }),
    db.unitHold.findMany({
      where: { ...where.sales, unit: { typology: { project: { developerId } } } },
      orderBy: [{ convertedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      take: ACTIVITY_LIST_LIMIT,
      select: { id: true, convertedAt: true, updatedAt: true, salesAccount: { select: { nameAr: true, nameEn: true } }, unit: unitSelect },
    }),
  ]);
  return {
    rows,
    projects: projectRows(
      units.map((u) => ({ id: u.id, projectId: u.typology.project.id, project: u.typology.project.nameAr })),
      counts,
    ),
    before: { offers: offersBefore, holds: holdsBefore, sales: salesBefore },
    value: {
      total: salesValue(soldGroups),
      before: salesValue(soldBefore.map(saleGroup)),
      byAccount: salesValueBy(soldGroups, (g) => g.salesAccountId),
      byProject: salesValueBy(soldGroups, (g) => projectOf.get(g.unitId)),
    },
    pending,
    liveHolds,
    recentSales,
  };
}
