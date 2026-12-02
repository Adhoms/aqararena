import { AR, type T } from "@/i18n/ui";
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { cairoDate, monthsBetween } from "@/lib/catalog/schedule";
import { logActivity } from "./activity-log";
import { plansForType } from "./budget";
import { clientBusy, clientGone, lockClient } from "./client-lock";
import { pickClient } from "./client-service";
import { canSeeClient, type ClientActor } from "./clients";
import { COMPARE_MAX, COMPARE_MIN, COMPARISON_SNAPSHOT_VERSION, asComparisonSnapshot, planFigures, takenMessage, type ComparisonSnapshot, type ComparisonUnit } from "./comparison";
import { isBusy } from "./hold-errors";
import { TX_OPTIONS, limitLockWait, salesHoldWhere } from "./hold-service";
import { salesState, type SalesState } from "./holds";
import { salesPlans } from "./inventory";
import { unitLabel } from "./labels";
import { isComparisonToken, newComparisonToken } from "./offer-token";
import { salesClientWhere, salesComparisonWhere, salesUnitWhere } from "./scope";

// Comparisons (spec 5.5; phase-4 decision 6). Units come only from the salesperson's developer's Sales
// inventory (scope.ts salesUnitWhere): another company's unit id simply drops out. A comparison stores
// a snapshot of its units' figures, never their state; the client's page reads each unit's availability live, never its
// price. With a client, making it and sending it on WhatsApp write lines on the client's file.

export type ComparisonResult = { ok: true; id: string } | { ok: false; message: string };
export const countMessage = (t: T = AR) => t("Choose from 2 to 4 units", "اختار من وحدتين لـ ٤ وحدات");
const busy = (t: T) => t("The comparison wasn't made right now, try again shortly", "المقارنة ماتعملتش دلوقتي، جرّب تاني بعد شوية");
const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));

/** A unit on the compare page: what a comparison would freeze (`unit`), and its state now, which is never frozen. */
export type ComparisonRow = { unit: ComparisonUnit; state: SalesState; hold: { name: string; mine: boolean; expiresAt: Date } | null };

/** The units as a comparison shows them now, in the order asked. Ids outside the developer's Sales inventory drop out. */
export async function comparisonRows(me: ClientActor, unitIds: string[], now = new Date()): Promise<ComparisonRow[]> {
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
      availability: true,
      typologyId: true,
      holds: { where: salesHoldWhere(me.developerId, now), take: 1, select: { salesAccountId: true, expiresAt: true, salesAccount: { select: { nameAr: true, nameEn: true } } } },
      typology: {
        select: {
          code: true,
          nameAr: true, nameEn: true,
          subType: true,
          bedrooms: true,
          buaM2: true,
          gardenM2: true,
          roofM2: true,
          priceFrom: true,
          projectId: true,
          project: { select: { nameAr: true, nameEn: true, currency: true, deliveryDate: true } },
        },
      },
    },
  });
  const plans = await salesPlans(me.developerId, [...new Set(units.map((u) => u.typology.projectId))]);
  const byId = new Map(units.map((u) => [u.id, u]));
  return unitIds.flatMap((id): ComparisonRow[] => {
    const u = byId.get(id);
    if (!u) return [];
    const t = u.typology;
    // A unit in Sales always has a price, its own or its type's starting price (scope.ts).
    // Whole, as an offer's price is (offer-service.ts listPriceOf).
    const price = Math.round(Number(u.price ?? t.priceFrom));
    const handover = monthsBetween(cairoDate(now), t.project.deliveryDate.toISOString().slice(0, 10));
    const hold = u.holds[0];
    const unit: ComparisonUnit = {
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
      plans: planFigures(price, plansForType(plans.get(t.projectId) ?? [], u.typologyId), handover),
    };
    return [
      {
        unit,
        state: salesState(u.availability, Boolean(hold)),
        hold: hold ? { name: hold.salesAccount.nameAr, mine: hold.salesAccountId === me.id, expiresAt: hold.expiresAt } : null,
      },
    ];
  });
}

/**
 * Makes a comparison of 2 to 4 of the developer's units, optionally for one of the salesperson's clients.
 * `refuse` is asked last, once nothing else stops it (the rate limit: a refusal of ours uses none of it),
 * and answers why not, or null. A unit reserved or sold a moment later is not waited for: no unit is
 * locked, and the client's page says so live.
 */
export async function createComparison(
  me: ClientActor,
  input: { unitIds: string[]; clientId: string | null },
  refuse: () => Promise<string | null> = async () => null,
): Promise<ComparisonResult> {
  const t = me.t ?? AR;
  const ids = [...new Set(input.unitIds)];
  if (ids.length < COMPARE_MIN || ids.length > COMPARE_MAX) return { ok: false, message: countMessage(t) };
  // Every id is checked against the developer's Sales inventory. One that isn't there (left it since the
  // page was opened, or never was in it) stops the link, so the client never gets fewer units than were chosen.
  const rows = await comparisonRows(me, ids);
  if (rows.length < ids.length) return { ok: false, message: t("A unit isn't in your company's inventory or was removed. Check the comparison and try again", "فيه وحدة مش في مخزون شركتك أو اتشالت. راجع المقارنة وجرّب تاني") };
  const taken = takenMessage(rows, t);
  if (taken) return { ok: false, message: taken };
  const account = await db.salesAccount.findFirst({
    where: { id: me.id, developerId: me.developerId, status: "ACTIVE", developer: { salesEnabled: true } },
    select: { nameAr: true, nameEn: true, phone: true, whatsapp: true, email: true, developer: { select: { nameAr: true, nameEn: true, logoUrl: true, hotline: true } } },
  });
  if (!account) return { ok: false, message: t("Your account is suspended. Talk to the company", "حسابك اتوقف. كلّم الشركة") };
  // Looked at here so a wrong client uses none of the limit; locked and read again in the transaction.
  if (input.clientId && !(await db.client.findFirst({ where: { id: input.clientId, ...salesClientWhere(me) }, select: { id: true } }))) {
    return { ok: false, message: clientGone(t) };
  }
  const refusal = await refuse();
  if (refusal) return { ok: false, message: refusal };
  const { developer, ...salesperson } = account;
  // Only what is frozen on purpose: `rows` also knows each unit's state.
  const units = rows.map((r) => r.unit);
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
    // With a client, it is being deleted or transferred at this moment.
    if (isBusy(e)) return { ok: false, message: input.clientId ? clientBusy(t) : busy(t) };
    throw e;
  }
}

/** Which of these units of a comparison are still for sale: not one reserved, sold, deleted or out of its developer's Sales inventory. */
async function stillOpen(developerId: string, units: { id: string }[]): Promise<Set<string>> {
  const open = await db.unit.findMany({
    where: { id: { in: units.map((u) => u.id) }, availability: "AVAILABLE", ...salesUnitWhere(developerId) },
    select: { id: true },
  });
  return new Set(open.map((u) => u.id));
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
      salesAccount: { select: { nameAr: true, nameEn: true } },
      client: { select: { id: true, name: true, phone: true, ownerId: true, developerId: true } },
    },
  });
  const snap = row && asComparisonSnapshot(row.snapshot);
  if (!row || !snap) return null;
  // A client transferred since to someone `me` can't follow is not shown.
  const client = row.client && canSeeClient(me, row.client) ? { id: row.client.id, name: row.client.name, phone: row.client.phone } : null;
  // `open`: the units still for sale now.
  const open = await stillOpen(me.developerId, snap.units);
  return { id: row.id, token: row.token, createdAt: row.createdAt, sharedAt: row.sharedAt, mine: row.salesAccountId === me.id, owner: row.salesAccount.nameAr, client, snap, open };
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

/**
 * Its salesperson opened WhatsApp with it: noted once, and on the client's file while the client is still
 * theirs to follow. A row someone else is changing makes it throw (isBusy).
 */
export async function recordComparisonShare(me: ClientActor, id: string, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const row = await tx.comparison.findFirst({ where: { id, ...salesComparisonWhere(me), salesAccountId: me.id }, select: { id: true, clientId: true, unitIds: true } });
    if (!row) return;
    await limitLockWait(tx);
    // The client's row before the comparison's, the order a team lead deleting the client takes them
    // (client-erasure.ts), so the two never deadlock. A client deleted, or handed to a colleague, gets no line.
    const client =
      row.clientId && (await lockClient(tx, me.developerId, row.clientId, "KEY SHARE"))
        ? await tx.client.findFirst({ where: { id: row.clientId, ...salesClientWhere(me) }, select: { id: true } })
        : null;
    const { count } = await tx.comparison.updateMany({ where: { id: row.id, sharedAt: null }, data: { sharedAt: now } });
    if (count && client) {
      await logActivity(tx, me.developerId, [{ clientId: client.id, salesAccountId: me.id, refId: row.id, event: { type: "COMPARISON_SHARED", units: row.unitIds.length } }]);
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
  const open = await stillOpen(row.developerId, snap.units);
  const { developer, salesperson, units } = snap;
  return { createdAt: row.createdAt, developer, salesperson, units: units.map(({ id, ...u }) => ({ ...u, available: open.has(id) })) };
}
