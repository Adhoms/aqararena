import { AR, type T } from "@/i18n/ui";
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { formatDateTimeUi } from "@/lib/format";
import type { Currency } from "@/lib/property";
import { logActivity, type ActivityEntry } from "./activity-log";
import type { Subject } from "./client-activity";
import { clientGone, lockClient } from "./client-lock";
import { isActiveHoldClash, isBusy } from "./hold-errors";
import { canCancelHold, canConvertHold, effectiveHoldHours, holdExpiry, type AvailabilityValue, type HoldActor, type HoldFacts, type HoldReleaseReasonValue } from "./holds";
import { unitLabel } from "./labels";
import { holdEndNotice } from "./notices";
import { nameOf, notify } from "./notify";
import { salePriceOf } from "./sale-price";
import { holdInSales, salesClientWhere, salesOfferWhere, salesUnitWhere } from "./scope";

// Temporary holds (spec section 6). Creating and converting a hold each run in one transaction that
// locks the unit row first: a portal or admin status change also updates the unit row before it
// releases holds, and a change that takes units out of Sales (project moved or unpublished, type
// without a price) locks them before releasing their holds, so the two wait for each other instead of
// leaving a live hold behind, and they never deadlock. Cancelling only ends a hold and never touches
// the unit, so it needs no lock. The partial unique index "UnitHold_unitId_active_key" is the real
// guarantee of one hold per unit.
//
// A hold counts only while Sales shows its unit to the holder's own developer (src/lib/sales/scope.ts).
// The writes that break that release the hold in the same transaction (OUT_OF_SALES); every Sales read
// also checks the holder's developer, so a hold that slipped through is never shown across companies.

type Client = typeof db;
type Tx = Prisma.TransactionClient;
export type HoldResult = { ok: boolean; message: string };
/** `t`: the language the result messages are written in (Arabic where left out). */
type Options = { client?: Client; now?: Date; t?: T };

/**
 * Starts a hold transaction. The admin's workbook import can keep unit rows locked for up to two
 * minutes; a hold waits at most 3 seconds for a unit row (or for a competing insert), then tells the
 * salesperson to try again.
 */
export const limitLockWait = (tx: Tx) => tx.$executeRaw`SET LOCAL lock_timeout = '3s'`;
/** Both comfortably longer than the 3-second lock wait, so that fails first, with a clear answer. */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };
export const busy = (t: T = AR): HoldResult => ({ ok: false, message: t("The unit is being updated right now, try again shortly", "الوحدة بتتحدّث دلوقتي، جرّب تاني بعد شوية") });

/** Holds that still count: ACTIVE and not yet expired. */
export function liveHoldWhere(now = new Date()): Prisma.UnitHoldWhereInput {
  return { status: "ACTIVE", expiresAt: { gt: now } };
}

/** Live holds that count on `developerId`'s units: held by one of that developer's own salespeople. */
export function salesHoldWhere(developerId: string, now = new Date()): Prisma.UnitHoldWhereInput {
  return { ...liveHoldWhere(now), salesAccount: { developerId } };
}

/** Live holds that count on one project's units: held by a salesperson of the developer that owns the project. */
function projectHoldWhere(projectId: string, now: Date): Prisma.UnitHoldWhereInput {
  return { ...liveHoldWhere(now), salesAccount: { developer: { projects: { some: { id: projectId } } } } };
}

/** For a project's units query (admin and portal pages): `holds: projectUnitHolds(projectId)` gives each unit's live hold, if any. */
export function projectUnitHolds(projectId: string, now = new Date()) {
  return { where: projectHoldWhere(projectId, now), take: 1, select: { expiresAt: true, salesAccount: { select: { nameAr: true, nameEn: true } } } } satisfies Prisma.Unit$holdsArgs;
}

/** How many of a project's units have a live hold (the pages list only the first units). */
export function projectLiveHoldCount(projectId: string, now = new Date()) {
  return db.unitHold.count({ where: { ...projectHoldWhere(projectId, now), unit: { typology: { projectId } } } });
}

/** The confirmed sales among a unit's holds. Deleting the unit deletes them too, so they leave the activity page: the delete question says so. */
export const confirmedSales = { status: "CONVERTED" } as const satisfies Prisma.UnitHoldWhereInput;

/** How many confirmed sales a project's units have, by unit type. */
export async function projectSalesByType(projectId: string): Promise<Map<string, number>> {
  const sales = await db.unitHold.findMany({ where: { ...confirmedSales, unit: { typology: { projectId } } }, select: { unit: { select: { typologyId: true } } } });
  const byType = new Map<string, number>();
  for (const s of sales) byType.set(s.unit.typologyId, (byType.get(s.unit.typologyId) ?? 0) + 1);
  return byType;
}

/** How many of these units have a live hold, for an import's warning before saving. */
export function liveHoldCount(units: Prisma.UnitWhereInput, now = new Date()) {
  return db.unitHold.count({ where: { ...liveHoldWhere(now), unit: units } });
}

/** How a hold ends: released for a reason (by someone, for a cancel), or converted by its holder. */
type HoldEnd = { status: "RELEASED"; releaseReason: HoldReleaseReasonValue; releasedById?: string } | { status: "CONVERTED"; convertedAt: Date; salePrice: number | null; saleCurrency: Currency | null };

/** The unit and project each client line names, read inside the transaction. */
async function subjectsOf(tx: Tx, unitIds: string[]): Promise<Map<string, Subject>> {
  const units = await tx.unit.findMany({
    where: { id: { in: unitIds } },
    select: { id: true, building: true, unitNumber: true, typology: { select: { project: { select: { nameAr: true, nameEn: true } } } } },
  });
  return new Map(units.map((u) => [u.id, { unit: unitLabel(u), project: u.typology.project.nameAr }]));
}

/**
 * Ends the ACTIVE holds matching `where`, writes a line on the file of each one's client and tells the
 * holder when they didn't end it themself, in the same transaction (phase-4 decision 4). Every hold status change goes through here. updateManyAndReturn
 * returns only the holds this statement changed, so a hold ended twice at the same moment gets one line.
 * The line's author is whoever ended it, or the holder when it ran out or the company ended it. Each
 * line is scoped to the holder's developer (logActivity's developerId): a hold's client is always one of
 * the holder's own developer, and one call can end holds of several developers (an admin import).
 */
async function endHolds(tx: Tx, where: Prisma.UnitHoldWhereInput, end: HoldEnd): Promise<number> {
  const ended = await tx.unitHold.updateManyAndReturn({
    where: { AND: [where, { status: "ACTIVE" }] },
    data: end,
    select: { id: true, unitId: true, clientId: true, salesAccountId: true },
  });
  const withClient = ended.filter((h) => h.clientId !== null);
  // The holder hears of an end they didn't make (notices.ts holdEndNotice).
  const told = end.status === "RELEASED" ? ended.filter((h) => holdEndNotice(h, end)) : [];
  if (!withClient.length && !told.length) return ended.length;
  const subjects = await subjectsOf(tx, [...new Set([...withClient, ...told].map((h) => h.unitId))]);
  if (end.status === "RELEASED" && told.length) {
    const by = end.releasedById ? await nameOf(tx, end.releasedById) : undefined;
    await notify(
      tx,
      told.flatMap((h) => {
        const subject = subjects.get(h.unitId);
        return subject ? [{ to: h.salesAccountId, refId: h.id, event: { kind: "HOLD_ENDED" as const, reason: end.releaseReason, by, ...subject } }] : [];
      }),
    );
  }
  if (withClient.length) {
    const holders = await tx.salesAccount.findMany({ where: { id: { in: [...new Set(withClient.map((h) => h.salesAccountId))] } }, select: { id: true, developerId: true } });
    const developerOf = new Map(holders.map((a) => [a.id, a.developerId]));
    const byDeveloper = new Map<string, ActivityEntry[]>();
    for (const h of withClient) {
      const subject = subjects.get(h.unitId);
      const developerId = developerOf.get(h.salesAccountId);
      if (!h.clientId || !subject || !developerId) continue;
      const entries = byDeveloper.get(developerId) ?? [];
      byDeveloper.set(developerId, entries);
      entries.push({
        clientId: h.clientId,
        salesAccountId: end.status === "RELEASED" ? (end.releasedById ?? h.salesAccountId) : h.salesAccountId,
        refId: h.id,
        event: end.status === "CONVERTED" ? { type: "HOLD_CONVERTED", ...subject } : { type: "HOLD_RELEASED", reason: end.releaseReason, ...subject },
      });
    }
    for (const [developerId, entries] of byDeveloper) await logActivity(tx, developerId, entries);
  }
  return ended.length;
}

/**
 * Marks the expired ACTIVE holds among `where` as RELEASED (EXPIRED): "released the first time something
 * touches it". Inside a transaction only (it writes client lines too); outside one, call it as
 * `db.$transaction((tx) => releaseExpired(tx, …), TX_OPTIONS)`.
 * Must be given a transaction (tx), never `db`: the client lines it writes belong to that transaction.
 */
export function releaseExpired(tx: Tx, where: Prisma.UnitHoldWhereInput, now = new Date()): Promise<number> {
  return endHolds(tx, { AND: [where, { expiresAt: { lte: now } }] }, { status: "RELEASED", releaseReason: "EXPIRED" });
}

/**
 * releaseExpired in its own transaction, for a page as it loads (the unit page, «حجوزاتي»). A busy
 * database (a lock wait, a deadlock, a transaction that never started) is ignored: the page's reads
 * already leave expired holds out (liveHoldWhere), and the next look releases them.
 */
export async function releaseExpiredOnLoad(where: Prisma.UnitHoldWhereInput, now = new Date()): Promise<void> {
  try {
    await db.$transaction(async (tx) => {
      await limitLockWait(tx);
      await releaseExpired(tx, where, now);
    }, TX_OPTIONS);
  } catch (e) {
    if (!isBusy(e)) throw e;
  }
}

/** Takes a row lock on the unit for the rest of the transaction. */
export const lockUnit = (tx: Tx, unitId: string) => tx.$queryRaw`SELECT "id" FROM "Unit" WHERE "id" = ${unitId} FOR UPDATE`;

/**
 * Locks every unit matching `where`, in id order, and returns their ids. Every write that changes
 * many units takes their locks this way first, before writing any unit, so two of them never deadlock.
 */
export async function lockUnits(tx: Tx, where: Prisma.UnitWhereInput): Promise<string[]> {
  const ids = (await tx.unit.findMany({ where, orderBy: { id: "asc" }, select: { id: true } })).map((u) => u.id);
  if (ids.length) await tx.$queryRaw`SELECT "id" FROM "Unit" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  return ids;
}

/** Releases the ACTIVE holds on these (locked) units that Sales no longer shows to the holder's developer. */
async function releaseStrayHolds(tx: Tx, unitIds: string[]): Promise<number> {
  const active = await tx.unitHold.findMany({
    where: { unitId: { in: unitIds }, status: "ACTIVE" },
    select: {
      id: true,
      salesAccount: { select: { developerId: true } },
      unit: { select: { typology: { select: { priceFrom: true, project: { select: { developerId: true, published: true } } } } } },
    },
  });
  const stray = active
    .filter(
      (h) =>
        !holdInSales({
          holderDeveloperId: h.salesAccount.developerId,
          unitDeveloperId: h.unit.typology.project.developerId,
          published: h.unit.typology.project.published,
          priced: h.unit.typology.priceFrom !== null,
        }),
    )
    .map((h) => h.id);
  if (!stray.length) return 0;
  return endHolds(tx, { id: { in: stray } }, { status: "RELEASED", releaseReason: "OUT_OF_SALES" });
}

/**
 * After a write that can take units out of a developer's Sales inventory (a project moved to another
 * developer or unpublished, a unit type left without a price, a unit moved to such a type), releases
 * the holds on the units matching `units` that no longer belong in Sales. Call it inside the
 * transaction that made the change, after the change. It locks those units first, so a hold being
 * made on one right now either finishes first and is released here, or waits and sees the change.
 * Returns how many live holds it released.
 */
export async function releaseHoldsOutOfSales(tx: Tx, units: Prisma.UnitWhereInput, now = new Date()): Promise<number> {
  const ids = await lockUnits(tx, units);
  if (!ids.length) return 0;
  await releaseExpired(tx, { unitId: { in: ids } }, now);
  return releaseStrayHolds(tx, ids);
}

/** When a salesperson's account is disabled: releases their holds. Call it in the transaction that disables the account, after the update. */
export async function releaseHoldsOfAccount(tx: Tx, salesAccountId: string, now = new Date()): Promise<number> {
  await releaseExpired(tx, { salesAccountId }, now);
  return endHolds(tx, { salesAccountId }, { status: "RELEASED", releaseReason: "ACCOUNT_DISABLED" });
}

/** When Sales is turned off for a company: releases its whole team's holds. Call it in the transaction that turns it off (sales-switch.ts). */
export async function releaseHoldsOfCompany(tx: Tx, developerId: string, now = new Date()): Promise<number> {
  const where = { salesAccount: { developerId } };
  await releaseExpired(tx, where, now);
  return endHolds(tx, where, { status: "RELEASED", releaseReason: "ACCOUNT_DISABLED" });
}

/**
 * Whether the company still has AqarArena Sales. Ask it after the account's row lock: turning Sales off
 * locks the accounts too, so whoever waited on that lock reads the new answer here (a separate statement,
 * which sees what committed meanwhile).
 */
export async function salesIsOn(tx: Tx, developerId: string): Promise<boolean> {
  return (await tx.developer.count({ where: { id: developerId, salesEnabled: true } })) > 0;
}
/** What a salesperson whose company no longer has Sales is told. */
export const salesOff = (t: T = AR) => t("AqarArena Sales isn't turned on for your company right now. Talk to your account manager", "AqarArena Sales مش مفعّل لشركتك دلوقتي. كلّم مدير الحساب في شركتك");

const own = (t: T): HoldResult => ({ ok: false, message: t("You already hold this unit", "الوحدة دي محجوزة ليك بالفعل") });

/** Holds `unitId` for the salesperson, for the project's (or developer's) hold hours; optionally for one of their clients. */
export async function createHold(
  input: { account: HoldActor; unitId: string; clientNote: string | null; clientId?: string | null },
  { client = db, now = new Date(), t = AR }: Options = {},
): Promise<HoldResult> {
  const { account, unitId, clientNote } = input;
  try {
    return await client.$transaction(async (tx): Promise<HoldResult> => {
      await limitLockWait(tx);
      // 1. Lock the unit, then check under the lock that Sales shows it to this developer (the rule in
      //    scope.ts). A change that takes it out of Sales locks it too before releasing holds
      //    (releaseHoldsOutOfSales), so either that change waits and releases this hold, or this check
      //    runs after it and sees it.
      await lockUnit(tx, unitId);
      const unit = await tx.unit.findFirst({
        where: { id: unitId, ...salesUnitWhere(account.developerId) },
        select: {
          building: true,
          unitNumber: true,
          availability: true,
          typology: { select: { project: { select: { nameAr: true, nameEn: true, holdHours: true, developer: { select: { holdHours: true } } } } } },
        },
      });
      if (!unit) return { ok: false, message: t("This unit isn't in your company's projects", "الوحدة دي مش موجودة في مشروعات شركتك") };
      // 2. The salesperson's account must still be on. The share lock makes disabling the account
      //    (which releases its holds) wait for this hold, or this wait for it and see it disabled.
      const active = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "SalesAccount"
        WHERE "id" = ${account.id} AND "developerId" = ${account.developerId} AND "status" = 'ACTIVE'
        FOR SHARE`;
      if (!active.length) return { ok: false, message: t("Your account is suspended. Talk to the company", "حسابك اتوقف. كلّم الشركة") };
      if (!(await salesIsOn(tx, account.developerId))) return { ok: false, message: salesOff(t) };
      // 2b. The client it is for, if any: key-share locked first (a team lead deleting the client waits
      //     for this hold; logActivity takes the same lock again), then read through the scope: one this
      //     salesperson may see (scope.ts).
      let forClient: { id: string; name: string } | null = null;
      if (input.clientId) {
        if (!(await lockClient(tx, account.developerId, input.clientId, "KEY SHARE"))) return { ok: false, message: clientGone(t) };
        forClient = await tx.client.findFirst({ where: { id: input.clientId, ...salesClientWhere(account) }, select: { id: true, name: true } });
        if (!forClient) return { ok: false, message: clientGone(t) };
      }
      // 3. A hold whose time ran out no longer blocks the unit, and neither does one left from before
      //    the unit came to this developer (it should have been released then).
      await releaseExpired(tx, { unitId }, now);
      await releaseStrayHolds(tx, [unitId]);
      // 4. Only an available unit can be held (checked first, so a sold unit never reads as "held by X").
      if (unit.availability !== "AVAILABLE") return { ok: false, message: t("This unit isn't available right now", "الوحدة دي مش متاحة دلوقتي") };
      // 5. A live hold (a colleague's) blocks it: say whose, and until when.
      const live = await tx.unitHold.findFirst({
        where: { unitId, ...liveHoldWhere(now) },
        select: { salesAccountId: true, expiresAt: true, salesAccount: { select: { nameAr: true, nameEn: true } } },
      });
      if (live) {
        if (live.salesAccountId === account.id) return own(t);
        return { ok: false, message: t(`Temporarily held for ${live.salesAccount.nameEn?.trim() || live.salesAccount.nameAr} until ${formatDateTimeUi(live.expiresAt, "en")}`, `محجوزة مؤقتًا لـ ${live.salesAccount.nameAr} لحد ${formatDateTimeUi(live.expiresAt, "ar")}`) };
      }
      const project = unit.typology.project;
      const expiresAt = holdExpiry(now, effectiveHoldHours(project.holdHours, project.developer.holdHours));
      // 6. Insert. The partial unique index refuses a second ACTIVE hold (P2002) if one slipped past the lock.
      //    With a client and no note, the note is the client's name: it stays if the client is deleted.
      const hold = await tx.unitHold.create({
        data: { unitId, salesAccountId: account.id, clientId: forClient?.id ?? null, clientNote: clientNote ?? forClient?.name ?? null, expiresAt },
        select: { id: true },
      });
      if (forClient) {
        await logActivity(tx, account.developerId, [
          { clientId: forClient.id, salesAccountId: account.id, refId: hold.id, event: { type: "HOLD_PLACED", unit: unitLabel(unit), project: project.nameAr, until: expiresAt } },
        ]);
      }
      return { ok: true, message: t(`Held for you ✓ until ${formatDateTimeUi(expiresAt, "en")}`, `اتحجزت ليك ✓ لحد ${formatDateTimeUi(expiresAt, "ar")}`) };
    }, TX_OPTIONS);
  } catch (e) {
    if (isBusy(e)) return busy(t);
    if (!isActiveHoldClash(e)) throw e;
    // 7. The backstop: someone else's hold got there first.
    const winner = await client.unitHold.findFirst({
      where: { unitId, status: "ACTIVE" },
      select: { salesAccountId: true, salesAccount: { select: { nameAr: true, nameEn: true } } },
    });
    if (winner?.salesAccountId === account.id) return own(t);
    return { ok: false, message: t(`The unit was just held for ${winner?.salesAccount.nameEn?.trim() || winner?.salesAccount.nameAr || t("a colleague", "زميل")}`, `الوحدة لسه اتحجزت لـ ${winner?.salesAccount.nameAr ?? "زميل"}`) };
  }
}

/** A hold by one of this developer's salespeople, on a unit Sales shows this developer, with what the rules need. */
async function findHold(client: Client, developerId: string, holdId: string): Promise<(HoldFacts & { id: string; unitId: string }) | null> {
  const h = await client.unitHold.findFirst({
    where: { id: holdId, salesAccount: { developerId }, unit: salesUnitWhere(developerId) },
    select: { id: true, unitId: true, salesAccountId: true, status: true, expiresAt: true, unit: { select: { typology: { select: { project: { select: { developerId: true } } } } } } },
  });
  return h && { id: h.id, unitId: h.unitId, salesAccountId: h.salesAccountId, status: h.status, expiresAt: h.expiresAt, developerId: h.unit.typology.project.developerId };
}

const gone = (t: T): HoldResult => ({ ok: false, message: t("This hold doesn't exist", "الحجز ده مش موجود") });
const over = (t: T): HoldResult => ({ ok: false, message: t("This hold ran out or was cancelled", "الحجز ده خلص وقته أو اتلغى") });

/** The holder confirms: the unit becomes RESERVED and the hold CONVERTED, together. */
export async function convertHold(account: HoldActor, holdId: string, { client = db, now = new Date(), t = AR }: Options = {}): Promise<HoldResult> {
  const hold = await findHold(client, account.developerId, holdId);
  if (!hold) return gone(t);
  if (!canConvertHold(account, hold, now)) {
    return hold.salesAccountId !== account.id ? { ok: false, message: t("Only the holder can confirm it", "صاحب الحجز بس هو اللي يقدر يأكده") } : over(t);
  }
  try {
    return await client.$transaction(async (tx): Promise<HoldResult> => {
      await limitLockWait(tx);
      await lockUnit(tx, hold.unitId);
      // Re-checked under the lock. A hold whose time ran out is marked so first.
      await releaseExpired(tx, { id: hold.id }, now);
      const unit = await tx.unit.findFirst({ where: { id: hold.unitId, ...salesUnitWhere(account.developerId) }, select: { availability: true, price: true, typology: { select: { priceFrom: true, project: { select: { currency: true } } } } } });
      if (!unit) {
        // The unit left this developer's Sales inventory while the hold was being confirmed.
        const released = await endHolds(tx, { id: hold.id }, { status: "RELEASED", releaseReason: "OUT_OF_SALES" });
        return released ? { ok: false, message: t("The unit is no longer offered to the sales team, so the hold wasn't confirmed", "الوحدة مبقتش معروضة لفريق المبيعات، فالحجز ماتأكدش") } : over(t);
      }
      if (unit.availability !== "AVAILABLE") {
        // The unit left the market without its hold being released: end the hold now, so it doesn't
        // linger as ACTIVE on a reserved or sold unit. Status changes outside Sales are the
        // developer's, so the closest reason is PORTAL_STATUS_CHANGE.
        const released = await endHolds(tx, { id: hold.id }, { status: "RELEASED", releaseReason: "PORTAL_STATUS_CHANGE" });
        return released ? { ok: false, message: t("The unit is no longer available, so the hold wasn't confirmed", "الوحدة مبقتش متاحة، فالحجز ماتأكدش") } : over(t);
      }
      // What it was sold for (salePriceOf), read here and never sent by the browser.
      const forSale = await tx.unitHold.findUnique({ where: { id: hold.id }, select: { clientId: true } });
      const offers = await tx.salesOffer.findMany({
        where: { ...salesOfferWhere(account.developerId), unitId: hold.unitId, salesAccountId: account.id, status: "ISSUED", validUntil: { gt: now } },
        select: { id: true, clientId: true, status: true, issuedAt: true, validUntil: true, snapshot: true },
      });
      const money = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
      const sale = salePriceOf(
        forSale?.clientId ?? null,
        offers,
        { price: money(unit.price), typePrice: money(unit.typology.priceFrom), currency: unit.typology.project.currency },
        now,
      );
      const converted = await endHolds(
        tx,
        { id: hold.id, salesAccountId: account.id, expiresAt: { gt: now } },
        { status: "CONVERTED", convertedAt: now, salePrice: sale?.price ?? null, saleCurrency: sale?.currency ?? null },
      );
      if (!converted) return over(t);
      await tx.unit.update({ where: { id: hold.unitId }, data: { availability: "RESERVED" } });
      const won = forSale?.clientId ? await markClientWon(tx, account, forSale.clientId) : false;
      return { ok: true, message: won ? t("Hold confirmed ✓ The unit is now reserved, and the client's stage is now \"Bought\"", "الحجز اتأكد ✓ الوحدة بقت محجوزة، ومرحلة العميل بقت «اشترى»") : t("Hold confirmed ✓ The unit is now reserved", "الحجز اتأكد ✓ الوحدة بقت محجوزة") };
    }, TX_OPTIONS);
  } catch (e) {
    if (isBusy(e)) return busy(t);
    throw e;
  }
}

/**
 * The client a confirmed hold was for bought: its stage becomes «اشترى», with a line on its file. Its next
 * follow-up stays (the contract is still ahead). False when it was already there, or is gone.
 */
async function markClientWon(tx: Tx, account: HoldActor, clientId: string): Promise<boolean> {
  // Locked first, so the line says the stage it really changed from.
  if (!(await lockClient(tx, account.developerId, clientId, "NO KEY UPDATE"))) return false;
  const client = await tx.client.findFirst({ where: { id: clientId, developerId: account.developerId, stage: { not: "WON" } }, select: { stage: true } });
  if (!client) return false;
  await tx.client.update({ where: { id: clientId }, data: { stage: "WON" } });
  await logActivity(tx, account.developerId, [{ clientId, salesAccountId: account.id, event: { type: "STAGE", from: client.stage, to: "WON" } }]);
  return true;
}

/** The holder or a team lead cancels: the hold is RELEASED and the unit stays AVAILABLE. */
export async function cancelHold(account: HoldActor, holdId: string, { client = db, now = new Date(), t = AR }: Options = {}): Promise<HoldResult> {
  const hold = await findHold(client, account.developerId, holdId);
  if (!hold) return gone(t);
  if (!canCancelHold(account, hold, now)) {
    return hold.salesAccountId !== account.id && account.role !== "LEAD" ? { ok: false, message: t("Only the holder or a team lead can cancel it", "صاحب الحجز أو قائد الفريق بس هو اللي يقدر يلغيه") } : over(t);
  }
  try {
    const count = await client.$transaction(async (tx) => {
      await limitLockWait(tx);
      return endHolds(tx, { id: hold.id, expiresAt: { gt: now } }, { status: "RELEASED", releaseReason: "CANCELLED", releasedById: account.id });
    }, TX_OPTIONS);
    return count ? { ok: true, message: t("Hold cancelled ✓ The unit is available again", "اتلغى الحجز ✓ الوحدة رجعت متاحة") } : over(t);
  } catch (e) {
    if (isBusy(e)) return busy(t);
    throw e;
  }
}

/**
 * After a portal or admin change, releases the holds on units that are no longer AVAILABLE.
 * Call it inside the transaction that changed the units, after the change (the unit rows are then
 * locked, so no new hold can slip in). Returns how many live holds were released.
 * It trusts the caller: every id must be a unit the caller has already scoped to one developer.
 */
export async function releaseHoldsOfUnavailable(
  tx: Tx,
  units: { id: string; availability: AvailabilityValue }[],
  reason: "PORTAL_STATUS_CHANGE" | "ADMIN_STATUS_CHANGE",
  now = new Date(),
): Promise<number> {
  const ids = units.filter((u) => u.availability !== "AVAILABLE").map((u) => u.id);
  if (!ids.length) return 0;
  await releaseExpired(tx, { unitId: { in: ids } }, now);
  return endHolds(tx, { unitId: { in: ids } }, { status: "RELEASED", releaseReason: reason });
}
