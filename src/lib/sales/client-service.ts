import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { logActivity } from "./activity-log";
import { cairoDayEnd } from "./cairo-time";
import { CLIENT_GONE, lockClient } from "./client-lock";
import {
  CLIENT_STAGES,
  canDeleteClient,
  canEditClient,
  canExportClients,
  canTransferClient,
  registeredWith,
  typedPhoneMatch,
  type ClientActor,
  type ClientChoice,
  type ClientStageValue,
  type NewClient,
} from "./clients";
import { isClientPhoneClash } from "./hold-errors";
import { TX_OPTIONS } from "./hold-service";
import { salesClientWhere, salesComparisonWhere, teamClientWhere, transferTargetWhere } from "./scope";

// A developer's clients (spec sections 3, 4, 5.6 and 9; phase-4 decisions 1, 2, 4 and 5). An agent
// reads and changes their own clients, a team lead the team's (scope.ts salesClientWhere): another
// salesperson's or another company's id finds nothing and gets "not found". One client per phone
// within a developer: checked first to say whose client it is, and guaranteed by the partial unique
// index "Client_developerId_phoneKey_key". Every line of a client's file is written by logActivity, in
// the same transaction as the change.

type Client = typeof db;
type Tx = Prisma.TransactionClient;
/** `field`: the form field the message is about (a phone already someone's client). */
export type ActionResult = { ok: boolean; message: string; field?: "phone" };
export type CreateResult = { ok: true; id: string } | { ok: false; message: string; field?: "phone" };

const GONE = { ok: false, message: CLIENT_GONE } as const;
/** How many clients a list shows; the page says so when it hits it. */
export const CLIENT_LIST_LIMIT = 200;
/** How many lines of a client's file the page shows, newest first. */
export const ACTIVITY_LIMIT = 200;
/** At most this many rows in one export. */
export const EXPORT_LIMIT = 10_000;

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
  owner: { select: { nameAr: true } },
} satisfies Prisma.ClientSelect;
export type ClientRow = Prisma.ClientGetPayload<{ select: typeof clientRowSelect }>;
export type ClientOption = { id: string; name: string; phone: string | null };

/** The team's client with this phone, if any (decision 2: within one developer only). */
function phoneOwner(client: Client | Tx, me: ClientActor, phoneKey: string, exceptId?: string) {
  return client.client.findFirst({
    where: { ...teamClientWhere(me), phoneKey, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true, ownerId: true, developerId: true, owner: { select: { nameAr: true } } },
  });
}

/** «العميل ده مسجّل عند …» for a phone that is already a client of the team, or null. */
export async function phoneTakenMessage(me: ClientActor, phoneKey: string | null, exceptId?: string): Promise<string | null> {
  if (!phoneKey) return null;
  const taken = await phoneOwner(db, me, phoneKey, exceptId);
  return taken ? registeredWith(taken.owner.nameAr, taken.ownerId === me.id) : null;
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
export function dueFollowUps(me: ClientActor, now = new Date()) {
  return db.client.findMany({
    where: { ...salesClientWhere(me), nextFollowUpAt: { lt: cairoDayEnd(now) } },
    orderBy: [{ nextFollowUpAt: "asc" }, { id: "asc" }],
    take: CLIENT_LIST_LIMIT,
    select: clientRowSelect,
  });
}

/** How many follow-ups are due today, for the menu. */
export function dueFollowUpCount(me: ClientActor, now = new Date()) {
  return db.client.count({ where: { ...salesClientWhere(me), nextFollowUpAt: { lt: cairoDayEnd(now) } } });
}

/** A client's file for its owner or a team lead: details, lines newest first, what `me` may do. Null otherwise. */
export async function loadClient(me: ClientActor, id: string) {
  const client = await db.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { ...clientRowSelect, notes: true } });
  if (!client) return null;
  const activity = await db.clientActivity.findMany({
    where: { clientId: client.id, client: salesClientWhere(me) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ACTIVITY_LIMIT,
    select: { id: true, kind: true, text: true, refId: true, createdAt: true, salesAccount: { select: { nameAr: true } } },
  });
  // Comparison lines link to the comparison when `me` may open it (offer lines link from the offers list).
  const comparisonIds = [...new Set(activity.flatMap((a) => (a.kind === "COMPARISON" && a.refId ? [a.refId] : [])))];
  const open = comparisonIds.length
    ? await db.comparison.findMany({ where: { id: { in: comparisonIds }, ...salesComparisonWhere(me) }, select: { id: true } })
    : [];
  return {
    client,
    activity,
    openComparisons: new Set(open.map((c) => c.id)),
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
    return { ok: false, message: (await phoneTakenMessage(me, input.phoneKey)) ?? "الرقم ده لسه اتسجّل لعميل، جرّب تاني", field: "phone" };
  }
}

/** Changes a client's details (its owner or a team lead). A phone that is another client's is refused. */
export async function updateClient(me: ClientActor, id: string, input: NewClient & { notes: string | null }): Promise<ActionResult> {
  const found = await db.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
  if (!found) return GONE;
  const taken = await phoneTakenMessage(me, input.phoneKey, found.id);
  if (taken) return { ok: false, message: taken, field: "phone" };
  try {
    const { count } = await db.client.updateMany({
      where: { id: found.id, ...salesClientWhere(me) },
      data: { name: input.name, phone: input.phone, phoneKey: input.phoneKey, email: input.email, notes: input.notes },
    });
    return count ? { ok: true, message: "اتحفظ ✓" } : GONE;
  } catch (e) {
    if (!isClientPhoneClash(e)) throw e;
    return { ok: false, message: (await phoneTakenMessage(me, input.phoneKey, found.id)) ?? "الرقم ده لسه اتسجّل لعميل تاني", field: "phone" };
  }
}

/** The stage and next follow-up. A new stage writes a STAGE line, in the same transaction. */
export async function updateClientStatus(me: ClientActor, id: string, s: { stage: ClientStageValue; nextFollowUpAt: Date | null }): Promise<ActionResult> {
  return db.$transaction(async (tx): Promise<ActionResult> => {
    // Locked, then read through the scope: two changes at once each log the stage they really changed from.
    if (!(await lockClient(tx, me.developerId, id, "UPDATE"))) return GONE;
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true, stage: true } });
    if (!found) return GONE;
    await tx.client.update({ where: { id: found.id }, data: { stage: s.stage, nextFollowUpAt: s.nextFollowUpAt } });
    if (found.stage !== s.stage) {
      await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "STAGE", from: found.stage, to: s.stage } }]);
    }
    return { ok: true, message: "اتحفظ ✓" };
  }, TX_OPTIONS);
}

/** A dated note on the client's file. */
export async function addClientNote(me: ClientActor, id: string, text: string): Promise<ActionResult> {
  return db.$transaction(async (tx): Promise<ActionResult> => {
    if (!(await lockClient(tx, me.developerId, id, "UPDATE"))) return GONE;
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
    if (!found) return GONE;
    await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "NOTE", text } }]);
    // The list puts the client just touched first.
    await tx.client.update({ where: { id: found.id }, data: { updatedAt: new Date() } });
    return { ok: true, message: "الملاحظة اتسجّلت ✓" };
  }, TX_OPTIONS);
}

/** A team lead hands a client to another active salesperson of the developer (a TRANSFER line). */
export async function transferClient(lead: ClientActor, id: string, toId: string): Promise<ActionResult> {
  if (lead.role !== "LEAD") return GONE;
  return db.$transaction(async (tx): Promise<ActionResult> => {
    if (!(await lockClient(tx, lead.developerId, id, "UPDATE"))) return GONE;
    const current = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true, owner: { select: { nameAr: true } } } });
    if (!current || !canTransferClient(lead, current)) return GONE;
    const target = await tx.salesAccount.findFirst({ where: { id: toId, ...transferTargetWhere(lead) }, select: { id: true, nameAr: true } });
    if (!target) return { ok: false, message: "اختار سيلز شغّال من فريقك" };
    if (target.id === current.ownerId) return { ok: false, message: `العميل عند ${target.nameAr} بالفعل` };
    await tx.client.update({ where: { id: current.id }, data: { ownerId: target.id } });
    await logActivity(tx, lead.developerId, [{ clientId: current.id, salesAccountId: lead.id, event: { type: "TRANSFER", from: current.owner.nameAr, to: target.nameAr } }]);
    return { ok: true, message: `العميل اتنقل لـ ${target.nameAr} ✓` };
  }, TX_OPTIONS);
}

// Deleting a client (the privacy erasure) is in client-erasure.ts (Task 8): it needs the offer cancel
// path, and offer-service.ts imports this file.

/** My own clients for a picker (a new offer, a hold, a comparison), the latest touched first. */
export function myClientOptions(me: ClientActor): Promise<ClientOption[]> {
  return db.client.findMany({
    where: { ...salesClientWhere(me), ownerId: me.id },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 300,
    select: { id: true, name: true, phone: true },
  });
}

/** Who a team lead may hand a client to. */
export async function transferTargets(lead: ClientActor) {
  if (lead.role !== "LEAD") return [];
  return db.salesAccount.findMany({ where: transferTargetWhere(lead), orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, role: true } });
}

/** The team's clients for a team lead's CSV (spec section 9). Nothing for anyone else. */
export async function exportClients(lead: ClientActor) {
  if (!canExportClients(lead)) return [];
  return db.client.findMany({
    where: salesClientWhere(lead),
    orderBy: [{ owner: { nameAr: "asc" } }, { name: "asc" }],
    take: EXPORT_LIMIT,
    select: { name: true, phone: true, email: true, stage: true, nextFollowUpAt: true, createdAt: true, owner: { select: { nameAr: true } } },
  });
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
    if (!(await lockClient(tx, me.developerId, choice.id, "KEY SHARE"))) return GONE;
    const found = await tx.client.findFirst({ where: { id: choice.id, ...salesClientWhere(me) }, select: pickedSelect });
    return found ? { ok: true, client: found } : GONE;
  }
  const typed = choice.new;
  if (typed.phoneKey) {
    const taken = await phoneOwner(tx, me, typed.phoneKey);
    if (taken) {
      const match = typedPhoneMatch(me, { ownerId: taken.ownerId, developerId: taken.developerId, ownerName: taken.owner.nameAr });
      if (!match.reuse) return { ok: false, message: match.message };
      if (!(await lockClient(tx, me.developerId, taken.id, "KEY SHARE"))) return GONE;
      // Only my own client's missing email is filled in; then read again, through the scope, under the lock.
      if (typed.email) await tx.client.updateMany({ where: { id: taken.id, ownerId: me.id, email: null }, data: { email: typed.email } });
      const found = await tx.client.findFirst({ where: { id: taken.id, ...salesClientWhere(me) }, select: pickedSelect });
      return found ? { ok: true, client: found } : GONE;
    }
  }
  const created = await tx.client.create({
    data: { developerId: me.developerId, ownerId: me.id, name: typed.name, phone: typed.phone, phoneKey: typed.phoneKey, email: typed.email },
    select: pickedSelect,
  });
  return { ok: true, client: created };
}
