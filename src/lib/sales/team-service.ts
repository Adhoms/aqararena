import "server-only";
import { db } from "@/lib/db";
import { releaseExpiredOnLoad, salesHoldWhere } from "./hold-service";
import { salesOfferWhere, salesUnitWhere, teamHoldWhere, type ScopeActor } from "./scope";
import { sinceDays, teamRows, type TeamRow } from "./team";

const byAccount = (rows: { salesAccountId: string; _count: { _all: number } }[]) => new Map(rows.map((r) => [r.salesAccountId, r._count._all]));

/** For a team lead: each salesperson's last 30 days and live holds now. Nothing for an agent. */
export async function teamActivity(lead: ScopeActor, now = new Date()): Promise<TeamRow[]> {
  if (lead.role !== "LEAD") return [];
  const dev = lead.developerId;
  const since = sinceDays(now);
  // Holds whose time ran out are marked released first (the live count leaves them out either way).
  await releaseExpiredOnLoad(teamHoldWhere(lead), now);
  const [members, offers, holds, sales, live] = await Promise.all([
    db.salesAccount.findMany({ where: { developerId: dev }, select: { id: true, nameAr: true, role: true, status: true } }),
    // Offers that went out in the period (at once or on approval), as «ملفي» counts them.
    db.salesOffer.groupBy({ by: ["salesAccountId"], where: { ...salesOfferWhere(dev), wasIssued: true, issuedAt: { gte: since } }, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...teamHoldWhere(lead), createdAt: { gte: since } }, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...teamHoldWhere(lead), status: "CONVERTED", convertedAt: { gte: since } }, _count: { _all: true } }),
    // Live in Sales: on a unit Sales still shows this developer, as «حجوزاتي» lists them.
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...salesHoldWhere(dev, now), unit: salesUnitWhere(dev) }, _count: { _all: true } }),
  ]);
  return teamRows(members, { offers: byAccount(offers), holds: byAccount(holds), sales: byAccount(sales), live: byAccount(live) });
}
