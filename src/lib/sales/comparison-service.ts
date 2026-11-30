import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { logActivity } from "./activity-log";
import { plansForType } from "./budget";
import { lockClient } from "./client-lock";
import { pickClient } from "./client-service";
import { canSeeClient, type ClientActor } from "./clients";
import { COMPARE_MAX, COMPARE_MIN, COMPARISON_SNAPSHOT_VERSION, asComparisonSnapshot, planFigures, type ComparisonSnapshot, type ComparisonUnit } from "./comparison";
import { isBusy } from "./hold-errors";
import { TX_OPTIONS, limitLockWait } from "./hold-service";
import { salesPlans } from "./inventory";
import { unitLabel } from "./labels";
import { isComparisonToken, newComparisonToken } from "./offer-token";
import { salesComparisonWhere, salesUnitWhere } from "./scope";

// Comparisons (spec 5.5; phase-4 decision 6). Units come only from the salesperson's developer's Sales
// inventory (scope.ts salesUnitWhere): another company's unit id simply drops out. A comparison stores
// a snapshot of its units' figures; the client's page reads each unit's availability live, never its
// price. With a client, making it and sending it on WhatsApp write lines on the client's file.

export type ComparisonResult = { ok: true; id: string } | { ok: false; message: string };
export const COUNT_MESSAGE = "اختار من وحدتين لـ ٤ وحدات";
const BUSY = "العميل ده بيتعدّل دلوقتي، جرّب تاني بعد شوية";
const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));

/** The units as a comparison shows them now, in the order asked. Ids outside the developer's Sales inventory drop out. */
export async function comparisonUnits(me: ClientActor, unitIds: string[]): Promise<ComparisonUnit[]> {
  if (!unitIds.length) return [];
  const units = await db.unit.findMany({
    where: { id: { in: unitIds }, ...salesUnitWhere(me.developerId) },
    select: {
      id: true,
      building: true,
      unitNumber: true,
      floor: true,
      view: true,
      price: true,
      typologyId: true,
      typology: {
        select: {
          code: true,
          nameAr: true,
          subType: true,
          bedrooms: true,
          buaM2: true,
          gardenM2: true,
          roofM2: true,
          priceFrom: true,
          projectId: true,
          project: { select: { nameAr: true, currency: true, deliveryDate: true } },
        },
      },
    },
  });
  const plans = await salesPlans(me.developerId, [...new Set(units.map((u) => u.typology.projectId))]);
  const byId = new Map(units.map((u) => [u.id, u]));
  return unitIds.flatMap((id): ComparisonUnit[] => {
    const u = byId.get(id);
    if (!u) return [];
    const t = u.typology;
    // A unit in Sales always has a price, its own or its type's starting price (scope.ts).
    const price = Number(u.price ?? t.priceFrom);
    return [
      {
        id: u.id,
        label: unitLabel(u),
        project: t.project.nameAr,
        typeCode: t.code,
        typeName: t.nameAr,
        subType: t.subType,
        bedrooms: t.bedrooms,
        floor: u.floor,
        view: u.view,
        buaM2: Number(t.buaM2),
        gardenM2: dec(t.gardenM2),
        roofM2: dec(t.roofM2),
        deliveryYear: t.project.deliveryDate.getUTCFullYear(),
        price,
        currency: t.project.currency,
        plans: planFigures(price, plansForType(plans.get(t.projectId) ?? [], u.typologyId)),
      },
    ];
  });
}

/** Makes a comparison of 2 to 4 of the developer's units, optionally for one of the salesperson's clients. */
export async function createComparison(me: ClientActor, input: { unitIds: string[]; clientId: string | null }): Promise<ComparisonResult> {
  const ids = [...new Set(input.unitIds)];
  if (ids.length < COMPARE_MIN || ids.length > COMPARE_MAX) return { ok: false, message: COUNT_MESSAGE };
  // Every id is checked against the developer's Sales inventory. One that isn't there (left it since the
  // page was opened, or never was in it) stops the link, so the client never gets fewer units than were chosen.
  const units = await comparisonUnits(me, ids);
  if (units.length < ids.length) return { ok: false, message: "فيه وحدة مش في مخزون شركتك أو اتشالت. راجع المقارنة وجرّب تاني" };
  const account = await db.salesAccount.findFirst({
    where: { id: me.id, developerId: me.developerId, status: "ACTIVE" },
    select: { nameAr: true, phone: true, whatsapp: true, email: true, developer: { select: { nameAr: true, logoUrl: true, hotline: true } } },
  });
  if (!account) return { ok: false, message: "حسابك اتوقف. كلّم الشركة" };
  const { developer, ...salesperson } = account;
  const snapshot: ComparisonSnapshot = { v: COMPARISON_SNAPSHOT_VERSION, developer, salesperson, units };
  try {
    return await db.$transaction(async (tx): Promise<ComparisonResult> => {
      await limitLockWait(tx);
      let clientId: string | null = null;
      if (input.clientId) {
        const picked = await pickClient(tx, me, { id: input.clientId });
        if (!picked.ok) return picked;
        clientId = picked.client.id;
      }
      const comparison = await tx.comparison.create({
        data: {
          token: newComparisonToken(),
          developerId: me.developerId,
          salesAccountId: me.id,
          clientId,
          unitIds: units.map((u) => u.id),
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      if (clientId) await logActivity(tx, me.developerId, [{ clientId, salesAccountId: me.id, refId: comparison.id, event: { type: "COMPARISON_CREATED", units: units.length } }]);
      return { ok: true, id: comparison.id };
    }, TX_OPTIONS);
  } catch (e) {
    // A team lead is deleting or transferring the client at this moment.
    if (isBusy(e)) return { ok: false, message: BUSY };
    throw e;
  }
}

/** One comparison for its salesperson or a team lead, with the client when `me` may see that client. Null otherwise. */
export async function loadComparison(me: ClientActor, id: string) {
  const row = await db.comparison.findFirst({
    where: { id, ...salesComparisonWhere(me) },
    select: {
      id: true,
      token: true,
      createdAt: true,
      sharedAt: true,
      salesAccountId: true,
      snapshot: true,
      salesAccount: { select: { nameAr: true } },
      client: { select: { id: true, name: true, phone: true, ownerId: true, developerId: true } },
    },
  });
  const snap = row && asComparisonSnapshot(row.snapshot);
  if (!row || !snap) return null;
  // A client transferred since to someone `me` can't follow is not shown.
  const client = row.client && canSeeClient(me, row.client) ? { id: row.client.id, name: row.client.name, phone: row.client.phone } : null;
  return { id: row.id, token: row.token, createdAt: row.createdAt, sharedAt: row.sharedAt, mine: row.salesAccountId === me.id, owner: row.salesAccount.nameAr, client, snap };
}

/** My latest comparisons, for the compare page. */
export async function myComparisons(me: ClientActor, take = 10) {
  const rows = await db.comparison.findMany({
    where: { ...salesComparisonWhere(me), salesAccountId: me.id },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, snapshot: true, client: { select: { name: true, ownerId: true, developerId: true } } },
  });
  return rows.flatMap((r) => {
    const snap = asComparisonSnapshot(r.snapshot);
    // As in loadComparison: a client transferred since to someone else is not named.
    const client = r.client && canSeeClient(me, r.client) ? r.client.name : null;
    return snap ? [{ id: r.id, createdAt: r.createdAt, client, units: snap.units.map((u) => u.label) }] : [];
  });
}

/** Its salesperson opened WhatsApp with it: noted once, and on the client's file when a client is attached. */
export async function recordComparisonShare(me: ClientActor, id: string, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const row = await tx.comparison.findFirst({ where: { id, ...salesComparisonWhere(me), salesAccountId: me.id }, select: { id: true, clientId: true, unitIds: true } });
    if (!row) return;
    // The client's row before the comparison's, the order a team lead deleting the client takes them
    // (client-erasure.ts), so the two never deadlock. A client deleted a moment ago gets no line.
    const client = row.clientId && (await lockClient(tx, me.developerId, row.clientId, "KEY SHARE")) ? row.clientId : null;
    const { count } = await tx.comparison.updateMany({ where: { id: row.id, sharedAt: null }, data: { sharedAt: now } });
    if (count && client) {
      await logActivity(tx, me.developerId, [{ clientId: client, salesAccountId: me.id, refId: row.id, event: { type: "COMPARISON_SHARED", units: row.unitIds.length } }]);
    }
  }, TX_OPTIONS);
}

/** A unit as the client's page gets it: as frozen, without its id, and whether it is still for sale. */
export type PublicComparisonUnit = Omit<ComparisonUnit, "id"> & { available: boolean };
/** What the client's page gets: the frozen figures field by field, nothing internal (no ids, no client, no offers). */
export type PublicComparison = Pick<ComparisonSnapshot, "developer" | "salesperson"> & { createdAt: Date; units: PublicComparisonUnit[] };

/** The comparison behind a client's link. Live state only: which units are still AVAILABLE, never their prices now. */
export async function loadPublicComparison(token: string): Promise<PublicComparison | null> {
  if (!isComparisonToken(token)) return null;
  const row = await db.comparison.findUnique({ where: { token }, select: { createdAt: true, developerId: true, snapshot: true } });
  const snap = row && asComparisonSnapshot(row.snapshot);
  if (!row || !snap) return null;
  const ids = snap.units.map((u) => u.id);
  // A unit sold, reserved, deleted or out of its developer's Sales inventory is no longer available.
  const open = new Set(
    (await db.unit.findMany({ where: { id: { in: ids }, availability: "AVAILABLE", ...salesUnitWhere(row.developerId) }, select: { id: true } })).map((u) => u.id),
  );
  const { developer, salesperson, units } = snap;
  return { createdAt: row.createdAt, developer, salesperson, units: units.map(({ id, ...u }) => ({ ...u, available: open.has(id) })) };
}
