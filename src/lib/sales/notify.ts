import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { noticeText, type NoticeEvent } from "./notices";

// Writes notices. Apart from notice-service.ts (which reads them and needs hold-service.ts), because
// hold-service.ts writes them too. Always inside the event's own transaction, so a notice never speaks
// of something that was rolled back. Recipients come from the rows the event is about, never from a form.

type Tx = Prisma.TransactionClient;

/** `to`: the salesperson it is for. `refId`: the offer, hold or client it opens. */
export type NoticeEntry = { to: string; refId: string | null; event: NoticeEvent };

export async function notify(tx: Tx, entries: NoticeEntry[]): Promise<void> {
  if (!entries.length) return;
  await tx.salesNotice.createMany({ data: entries.map((n) => ({ salesAccountId: n.to, kind: n.event.kind, refId: n.refId, text: noticeText(n.event) })) });
}

/** Whom an offer that waits for approval is told to: the company's active team leads. */
export async function teamLeadIds(tx: Tx, developerId: string): Promise<string[]> {
  const leads = await tx.salesAccount.findMany({ where: { developerId, role: "LEAD", status: "ACTIVE" }, orderBy: { id: "asc" }, select: { id: true } });
  return leads.map((l) => l.id);
}

/** A salesperson's name, for the notice that says who did it. */
export async function nameOf(tx: Tx, salesAccountId: string): Promise<string> {
  return (await tx.salesAccount.findUnique({ where: { id: salesAccountId }, select: { nameAr: true, nameEn: true } }))?.nameAr ?? "قائد الفريق"; // i18n-skip: stored in the notice; shown as stored
}

/** An offer was decided or cancelled: nobody needs to look at its request any more. */
export async function closeRequestNotices(tx: Tx, offerId: string, now: Date): Promise<void> {
  await tx.salesNotice.updateMany({ where: { refId: offerId, kind: "OFFER_PENDING", readAt: null }, data: { readAt: now } });
}
