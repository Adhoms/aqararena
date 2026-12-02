import { AR, type T } from "@/i18n/ui";
import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { logActivity } from "./activity-log";
import { nameOf, notify } from "./notify";
import { cairoDayEnd } from "./cairo-time";
import { clientBusy, clientGone, lockClient } from "./client-lock";
import {
  clientChanged,
  CLIENT_STAGES,
  fieldChanged,
  canDeleteClient,
  canEditClient,
  canExportClients,
  canTransferClient,
  detailsText,
  mergeEdit,
  mergeStatus,
  registeredWith,
  statusText,
  typedPhoneMatch,
  type ClientActor,
  type ClientChoice,
  type ClientStageValue,
  type DetailsText,
  type NewClient,
  type StatusText,
} from "./clients";
import { isBusy, isClientPhoneClash } from "./hold-errors";
import { TX_OPTIONS, limitLockWait } from "./hold-service";
import { openOfferWhere, salesClientWhere, salesComparisonWhere, teamClientWhere, transferTargetWhere } from "./scope";

// A developer's clients (spec sections 3, 4, 5.6 and 9; phase-4 decisions 1, 2, 4 and 5). An agent
// reads and changes their own clients, a team lead the team's (scope.ts salesClientWhere): another
// salesperson's or another company's id finds nothing and gets "not found". One client per phone
// within a developer: checked first to say whose client it is, and guaranteed by the partial unique
// index "Client_developerId_phoneKey_key". Every line of a client's file is written by logActivity, in
// the same transaction as the change.

type Client = typeof db;
type Tx = Prisma.TransactionClient;
/** `errors`: the form fields the message is about (a phone already someone's client, a field changed meanwhile). */
export type ActionResult = { ok: boolean; message: string; errors?: Record<string, string> };
export type CreateResult = { ok: true; id: string } | { ok: false; message: string; field?: "phone" };

const gone = (me: { t?: T }) => ({ ok: false, message: clientGone(me.t) }) as const;
const saved = (me: { t?: T }): ActionResult => ({ ok: true, message: (me.t ?? AR)("Saved ✓", "اتحفظ ✓") });
/** How many clients a list shows; the page says so when it hits it. */
export const CLIENT_LIST_LIMIT = 200;
/** How many lines of a client's file the page shows, newest first. */
export const ACTIVITY_LIMIT = 200;
/** At most this many rows in one export. */
export const EXPORT_LIMIT = 10_000;
/** How many of a salesperson's clients a picker lists; a form whose picker hits it says so. */
export const CLIENT_OPTIONS_LIMIT = 300;

export const clientRowSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  stage: true,
  nextFollowUpAt: true,
  createdAt: true,
  updatedAt: true,
  ownerId: true,
  developerId: true,
  owner: { select: { nameAr: true, nameEn: true } },
} satisfies Prisma.ClientSelect;
export type ClientRow = Prisma.ClientGetPayload<{ select: typeof clientRowSelect }>;
export type ClientOption = { id: string; name: string; phone: string | null };

/** The team's client with this phone, if any (decision 2: within one developer only). */
function phoneOwner(client: Client | Tx, me: ClientActor, phoneKey: string, exceptId?: string) {
  return client.client.findFirst({
    where: { ...teamClientWhere(me), phoneKey, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true, ownerId: true, developerId: true, owner: { select: { nameAr: true, nameEn: true } } },
  });
}

/** «العميل ده مسجّل عند …» for a phone that is already a client of the team, or null. */
export async function phoneTakenMessage(me: ClientActor, phoneKey: string | null, exceptId?: string): Promise<string | null> {
  if (!phoneKey) return null;
  const taken = await phoneOwner(db, me, phoneKey, exceptId);
  return taken ? registeredWith(taken.owner.nameAr, taken.ownerId === me.id, me.t) : null;
}

/** Digits typed in the search box, without a leading 0 (keys start with the country code). */
const searchDigits = (q: string) =>
  q
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "")
    .replace(/^0+/, "");

export type ClientFilter = { stage?: ClientStageValue; q?: string };

/** The clients list: the latest touched first, with how many are at each stage (for the same search). */
export async function listClients(me: ClientActor, filter: ClientFilter = {}) {
  const scope = salesClientWhere(me);
  const q = filter.q?.trim().slice(0, 100) ?? "";
  const digits = searchDigits(q);
  const search: Prisma.ClientWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          ...(digits.length >= 3 ? [{ phoneKey: { contains: digits } }] : []),
        ],
      }
    : {};
  const [rows, groups] = await Promise.all([
    db.client.findMany({
      where: { AND: [scope, search, filter.stage ? { stage: filter.stage } : {}] },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: CLIENT_LIST_LIMIT,
      select: clientRowSelect,
    }),
    db.client.groupBy({ by: ["stage"], where: { AND: [scope, search] }, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(CLIENT_STAGES.map((s) => [s, 0])) as Record<ClientStageValue, number>;
  for (const g of groups) counts[g.stage] = g._count._all;
  return { rows, counts, total: CLIENT_STAGES.reduce((n, s) => n + counts[s], 0) };
}

/** «متابعات النهارده» (decision 5): due before the end of today on Cairo's calendar, overdue included, soonest first. */
export function dueFollowUps(me: ClientActor, now = new Date(), take = CLIENT_LIST_LIMIT) {
  return db.client.findMany({
    where: { ...salesClientWhere(me), nextFollowUpAt: { lt: cairoDayEnd(now) } },
    orderBy: [{ nextFollowUpAt: "asc" }, { id: "asc" }],
    take,
    select: clientRowSelect,
  });
}

// One count per request: the clients page and the menu both ask for it. cache() compares arguments by
// identity, so it takes the actor's parts.
const dueCount = cache(async (id: string, role: ClientActor["role"], developerId: string): Promise<number | null> => {
  try {
    return await db.client.count({ where: { ...salesClientWhere({ id, role, developerId }), nextFollowUpAt: { lt: cairoDayEnd(new Date()) } } });
  } catch (e) {
    // Only a badge: the page it is on still opens.
    console.error("[follow-up-count]", e);
    return null;
  }
});

/** How many follow-ups are due today, for the menu's badge and the list's heading; null when it couldn't be counted. */
export const dueFollowUpCount = (me: ClientActor) => dueCount(me.id, me.role, me.developerId);

/** A client's file for its owner or a team lead: details, lines newest first, what `me` may do. Null otherwise. */
export async function loadClient(me: ClientActor, id: string) {
  const client = await db.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { ...clientRowSelect, notes: true } });
  if (!client) return null;
  const lines = await db.clientActivity.findMany({
    where: { clientId: client.id, client: salesClientWhere(me) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ACTIVITY_LIMIT + 1,
    select: { id: true, kind: true, text: true, refId: true, createdAt: true, salesAccount: { select: { nameAr: true, nameEn: true } } },
  });
  const activity = lines.slice(0, ACTIVITY_LIMIT);
  // A line links to its offer or comparison when `me` may open it.
  const refs = (kind: "OFFER" | "COMPARISON") => [...new Set(activity.flatMap((a) => (a.kind === kind && a.refId ? [a.refId] : [])))];
  const [offerIds, comparisonIds] = [refs("OFFER"), refs("COMPARISON")];
  const offers = offerIds.length ? await db.salesOffer.findMany({ where: { id: { in: offerIds }, ...openOfferWhere(me) }, select: { id: true } }) : [];
  const comparisons = comparisonIds.length
    ? await db.comparison.findMany({ where: { id: { in: comparisonIds }, ...salesComparisonWhere(me) }, select: { id: true } })
    : [];
  return {
    client,
    activity,
    moreActivity: lines.length > activity.length,
    openOffers: new Set(offers.map((o) => o.id)),
    openComparisons: new Set(comparisons.map((c) => c.id)),
    can: { edit: canEditClient(me, client), transfer: canTransferClient(me, client), delete: canDeleteClient(me, client) },
  };
}

/** A new client of mine. A phone already in the team is refused with whose client it is. */
export async function createClient(
  me: ClientActor,
  input: NewClient & { notes: string | null; stage: ClientStageValue; nextFollowUpAt: Date | null },
): Promise<CreateResult> {
  const taken = await phoneTakenMessage(me, input.phoneKey);
  if (taken) return { ok: false, message: taken, field: "phone" };
  try {
    const created = await db.client.create({
      data: {
        developerId: me.developerId,
        ownerId: me.id,
        name: input.name,
        phone: input.phone,
        phoneKey: input.phoneKey,
        email: input.email,
        notes: input.notes,
        stage: input.stage,
        nextFollowUpAt: input.nextFollowUpAt,
      },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  } catch (e) {
    // Someone saved the same phone a moment ago: the index refused this one.
    if (!isClientPhoneClash(e)) throw e;
    return { ok: false, message: (await phoneTakenMessage(me, input.phoneKey)) ?? (me.t ?? AR)("This number was just registered to a client, try again", "الرقم ده لسه اتسجّل لعميل، جرّب تاني"), field: "phone" };
  }
}

/** A change to one client, with the lock wait bounded: a row someone else is changing answers CLIENT_BUSY. */
async function changeClient(me: { t?: T }, body: (tx: Tx) => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await db.$transaction(async (tx) => {
      await limitLockWait(tx);
      return body(tx);
    }, TX_OPTIONS);
  } catch (e) {
    if (isBusy(e)) return { ok: false, message: clientBusy(me.t) };
    throw e;
  }
}

/** Fields changed by someone else since the form was opened, and by the user too: refused, each one marked. */
const changedMeanwhile = (me: { t?: T }, clash: string[]): ActionResult => ({ ok: false, message: clientChanged(me.t), errors: Object.fromEntries(clash.map((k) => [k, fieldChanged(me.t)])) });
const phoneRefused = (message: string): ActionResult => ({ ok: false, message, errors: { phone: message } });

/**
 * Changes a client's details (its owner or a team lead). `was` is what the form was opened with: only the
 * fields the user changed are written, and one someone else changed meanwhile too is refused (mergeEdit).
 * A phone that is another client's is refused.
 */
export async function updateClient(me: ClientActor, id: string, input: NewClient & { notes: string | null }, was: DetailsText): Promise<ActionResult> {
  try {
    return await changeClient(me, async (tx) => {
      if (!(await lockClient(tx, me.developerId, id, "NO KEY UPDATE"))) return gone(me);
      const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true, name: true, phone: true, email: true, notes: true } });
      if (!found) return gone(me);
      const { data, clash } = mergeEdit(was, detailsText(input), detailsText(found));
      if (clash.length) return changedMeanwhile(me, clash);
      if (data.phone !== undefined && input.phoneKey) {
        const taken = await phoneOwner(tx, me, input.phoneKey, found.id);
        if (taken) return phoneRefused(registeredWith(taken.owner.nameAr, taken.ownerId === me.id, me.t));
      }
      if (Object.keys(data).length) {
        await tx.client.update({ where: { id: found.id }, data: { ...data, ...(data.phone !== undefined && { phoneKey: input.phoneKey }) } });
      }
      return saved(me);
    });
  } catch (e) {
    if (!isClientPhoneClash(e)) throw e;
    return phoneRefused((await phoneTakenMessage(me, input.phoneKey, id)) ?? (me.t ?? AR)("This number was just registered to another client", "الرقم ده لسه اتسجّل لعميل تاني"));
  }
}

/**
 * The stage and next follow-up, merged with what is saved now as updateClient does (mergeStatus, which also
 * clears the old follow-up when the stage closes). A new stage writes a STAGE line, in the same transaction.
 */
export async function updateClientStatus(me: ClientActor, id: string, s: { stage: ClientStageValue; nextFollowUpAt: Date | null }, was: StatusText): Promise<ActionResult> {
  return changeClient(me, async (tx) => {
    // Locked, then read through the scope: two changes at once each log the stage they really changed from.
    if (!(await lockClient(tx, me.developerId, id, "NO KEY UPDATE"))) return gone(me);
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true, stage: true, nextFollowUpAt: true } });
    if (!found) return gone(me);
    const { data, clash } = mergeStatus(was, statusText(s), statusText(found));
    if (clash.length) return changedMeanwhile(me, clash);
    if (Object.keys(data).length) {
      await tx.client.update({
        where: { id: found.id },
        // data holds the form's text: the values themselves come from `s` (null: the follow-up is cleared).
        data: { ...(data.stage && { stage: s.stage }), ...(data.nextFollowUpAt !== undefined && { nextFollowUpAt: data.nextFollowUpAt === null ? null : s.nextFollowUpAt }) },
      });
    }
    if (data.stage) {
      await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "STAGE", from: found.stage, to: s.stage } }]);
    }
    return saved(me);
  });
}

/** A dated note on the client's file. */
export async function addClientNote(me: ClientActor, id: string, text: string): Promise<ActionResult> {
  return changeClient(me, async (tx) => {
    if (!(await lockClient(tx, me.developerId, id, "NO KEY UPDATE"))) return gone(me);
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
    if (!found) return gone(me);
    await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "NOTE", text } }]);
    // The list puts the client just touched first.
    await tx.client.update({ where: { id: found.id }, data: { updatedAt: new Date() } });
    return { ok: true, message: (me.t ?? AR)("Note logged ✓", "الملاحظة اتسجّلت ✓") };
  });
}

/** A team lead hands a client to another active salesperson of the developer (a TRANSFER line). */
export async function transferClient(lead: ClientActor, id: string, toId: string): Promise<ActionResult> {
  if (lead.role !== "LEAD") return gone(lead);
  return changeClient(lead, async (tx) => {
    if (!(await lockClient(tx, lead.developerId, id, "UPDATE"))) return gone(lead);
    const current = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true, owner: { select: { nameAr: true, nameEn: true } } } });
    if (!current || !canTransferClient(lead, current)) return gone(lead);
    const target = await tx.salesAccount.findFirst({ where: { id: toId, ...transferTargetWhere(lead) }, select: { id: true, nameAr: true, nameEn: true } });
    if (!target) return { ok: false, message: (lead.t ?? AR)("Choose an active salesperson from your team", "اختار سيلز شغّال من فريقك") };
    if (target.id === current.ownerId) return { ok: false, message: (lead.t ?? AR)(`The client is already with ${target.nameEn?.trim() || target.nameAr}`, `العميل عند ${target.nameAr} بالفعل`) };
    await tx.client.update({ where: { id: current.id }, data: { ownerId: target.id } });
    await logActivity(tx, lead.developerId, [{ clientId: current.id, salesAccountId: lead.id, event: { type: "TRANSFER", from: current.owner.nameAr, to: target.nameAr } }]);
    // An earlier handover's notice would open a file its reader may no longer see.
    await tx.salesNotice.deleteMany({ where: { kind: "CLIENT_RECEIVED", refId: current.id } });
    if (target.id !== lead.id) await notify(tx, [{ to: target.id, refId: current.id, event: { kind: "CLIENT_RECEIVED", by: await nameOf(tx, lead.id) } }]);
    return { ok: true, message: (lead.t ?? AR)(`Client moved to ${target.nameEn?.trim() || target.nameAr} ✓`, `العميل اتنقل لـ ${target.nameAr} ✓`) };
  });
}

// Deleting a client (the privacy erasure) is in client-erasure.ts (Task 8): it needs the offer cancel
// path, and offer-service.ts imports this file.

/** My own clients for a picker (a new offer, a hold, a comparison), the latest touched first; `more` when the list is cut. */
export async function myClientOptions(me: ClientActor): Promise<{ clients: ClientOption[]; more: boolean }> {
  const rows = await db.client.findMany({
    where: { ...salesClientWhere(me), ownerId: me.id },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: CLIENT_OPTIONS_LIMIT + 1,
    select: { id: true, name: true, phone: true },
  });
  return { clients: rows.slice(0, CLIENT_OPTIONS_LIMIT), more: rows.length > CLIENT_OPTIONS_LIMIT };
}

/** Who a team lead may hand a client to. */
export async function transferTargets(lead: ClientActor) {
  if (lead.role !== "LEAD") return [];
  return db.salesAccount.findMany({ where: transferTargetWhere(lead), orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true, role: true } });
}

/** The team's clients for a team lead's CSV (spec section 9), at most EXPORT_LIMIT: `truncated` when there are more. Nothing for anyone else. */
export async function exportClients(lead: ClientActor) {
  if (!canExportClients(lead)) return { rows: [], truncated: false };
  const rows = await db.client.findMany({
    where: salesClientWhere(lead),
    orderBy: [{ owner: { nameAr: "asc" } }, { name: "asc" }],
    take: EXPORT_LIMIT + 1,
    select: { name: true, phone: true, email: true, stage: true, nextFollowUpAt: true, createdAt: true, owner: { select: { nameAr: true, nameEn: true } } },
  });
  return { rows: rows.slice(0, EXPORT_LIMIT), truncated: rows.length > EXPORT_LIMIT };
}

export type PickedClient = { id: string; name: string; phone: string | null; email: string | null };
const pickedSelect = { id: true, name: true, phone: true, email: true } satisfies Prisma.ClientSelect;

/**
 * Who an offer, a hold or a comparison is for, inside its transaction (decision 3): one `me` may see, by
 * id; or a new one typed in the form. A typed phone that is already a client `me` may use (typedPhoneMatch:
 * an agent their own, a team lead any of the team's, as by id) reuses that client: it keeps its saved
 * name, and an email typed now fills in one my own client lacked. A colleague's is refused for an agent,
 * with whose it is; otherwise the client is created as mine. The row is key-share locked first and then
 * read through the scope, and stays locked until the transaction ends, so a team lead deleting it waits;
 * one deleted a moment earlier answers «العميل ده مش موجود». A clash with the phone index aborts the
 * transaction: the caller answers it with phoneTakenMessage.
 */
export async function pickClient(tx: Tx, me: ClientActor, choice: ClientChoice): Promise<{ ok: true; client: PickedClient } | { ok: false; message: string }> {
  if ("id" in choice) {
    if (!(await lockClient(tx, me.developerId, choice.id, "KEY SHARE"))) return gone(me);
    const found = await tx.client.findFirst({ where: { id: choice.id, ...salesClientWhere(me) }, select: pickedSelect });
    return found ? { ok: true, client: found } : gone(me);
  }
  const typed = choice.new;
  if (typed.phoneKey) {
    const taken = await phoneOwner(tx, me, typed.phoneKey);
    if (taken) {
      const match = typedPhoneMatch(me, { ownerId: taken.ownerId, developerId: taken.developerId, ownerName: taken.owner.nameAr });
      if (!match.reuse) return { ok: false, message: match.message };
      if (!(await lockClient(tx, me.developerId, taken.id, "KEY SHARE"))) return gone(me);
      // Only my own client's missing email is filled in; then read again, through the scope, under the lock.
      if (typed.email) await tx.client.updateMany({ where: { id: taken.id, ...salesClientWhere(me), ownerId: me.id, email: null }, data: { email: typed.email } });
      const found = await tx.client.findFirst({ where: { id: taken.id, ...salesClientWhere(me) }, select: pickedSelect });
      return found ? { ok: true, client: found } : gone(me);
    }
  }
  const created = await tx.client.create({
    data: { developerId: me.developerId, ownerId: me.id, name: typed.name, phone: typed.phone, phoneKey: typed.phoneKey, email: typed.email },
    select: pickedSelect,
  });
  return { ok: true, client: created };
}
