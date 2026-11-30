import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { CLIENT_BUSY, CLIENT_GONE, lockClient } from "./client-lock";
import { DELETED_CLIENT_NAME, canDeleteClient, sameClientContact, type ClientActor } from "./clients";
import { isBusy, isDeadlock } from "./hold-errors";
import { limitLockWait, TX_OPTIONS } from "./hold-service";
import { cancelOfferTx, deleteOfferPdf } from "./offer-service";
import { eraseSnapshotClient } from "./offer-snapshot";
import { salesClientWhere, salesOfferWhere, teamHoldWhere } from "./scope";

// Deleting a client (spec section 9; phase-4 decision 1, revised): the privacy-request path, a real
// erasure. Its own module because it needs the offer cancel path, and offer-service.ts imports
// client-service.ts. What it can't reach the privacy policy says: emails and WhatsApp messages already
// sent, and holds made before clients existed (they carry only a typed note, which can't be matched).

type Result = { ok: boolean; message: string };
const GONE: Result = { ok: false, message: CLIENT_GONE };
const BUSY: Result = { ok: false, message: CLIENT_BUSY };
export const ERASED_MESSAGE = "العميل اتمسح ✓ واسمه ورقمه وإيميله اتشالوا من عروضه وحجوزاته. الحجوزات القديمة اللي اتكتب اسمه عليها كملاحظة قبل ملفات العملاء مش بتتمسح.";

const offerSelect = { id: true, salesAccountId: true, developerId: true, status: true, clientId: true, snapshot: true } satisfies Prisma.SalesOfferSelect;

/** The erasure's transaction: how many offers it erased, or null when there is no such client for `lead`. */
async function erase(tx: Prisma.TransactionClient, lead: ClientActor, id: string, now: Date, pdfs: string[]): Promise<{ offers: number } | null> {
  await limitLockWait(tx);
  // The client's row first, then read through the scope: a new offer or hold for it waits, or is seen below.
  if (!(await lockClient(tx, lead.developerId, id, "UPDATE"))) return null;
  const client = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true, phoneKey: true, email: true } });
  if (!client || !canDeleteClient(lead, client)) return null;
  const scope = salesOfferWhere(lead.developerId);
  // Offers from before clients existed carry no clientId: they are this client's when their phone or
  // email is the client's (clients.ts sameClientContact), and are erased the same way.
  const unlinked =
    client.phoneKey || client.email
      ? await tx.salesOffer.findMany({ where: { ...scope, clientId: null, OR: [{ clientPhone: { not: null } }, { clientEmail: { not: null } }] }, select: { id: true, clientPhone: true, clientEmail: true } })
      : [];
  const matched = unlinked.filter((o) => sameClientContact(client, o)).map((o) => o.id);
  const linked = await tx.salesOffer.findMany({ where: { ...scope, clientId: client.id }, select: { id: true } });
  const ids = [...new Set([...linked.map((o) => o.id), ...matched])];
  // Then its offers, locked in id order, and only then read: an offer not linked to the client isn't covered
  // by the client's lock, so an approval or a share may have changed it a moment ago.
  if (ids.length) await tx.$queryRaw`SELECT "id" FROM "SalesOffer" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  const rows = await tx.salesOffer.findMany({ where: { ...scope, id: { in: ids } }, orderBy: { id: "asc" }, select: offerSelect });
  for (const offer of rows) {
    if (offer.status !== "CANCELLED") {
      const { count, oldPdf } = await cancelOfferTx(tx, lead, offer, now, { log: false });
      // Read under its lock, so this can't be: nothing is erased rather than an offer left issued.
      if (!count) throw new Error(`client-delete: offer ${offer.id} could not be cancelled`);
      if (oldPdf) pdfs.push(oldPdf);
    }
    await tx.salesOffer.update({
      where: { id: offer.id },
      data: { clientName: DELETED_CLIENT_NAME, clientPhone: null, clientEmail: null, snapshot: eraseSnapshotClient(offer.snapshot) as Prisma.InputJsonValue },
    });
  }
  await tx.unitHold.updateMany({ where: { clientId: client.id, ...teamHoldWhere(lead) }, data: { clientNote: DELETED_CLIENT_NAME } });
  await tx.client.delete({ where: { id: client.id } });
  return { offers: rows.length };
}

/**
 * A team lead deletes a client, in one transaction: every offer of the client (linked to it, or made
 * before clients existed with its phone or email) is renamed «عميل محذوف» without phone or email, in
 * its row and in its snapshot; those still waiting for approval or issued are cancelled through the
 * phase-3 cancel path (cancelOfferTx), and their PDFs deleted after the commit; its holds' notes become
 * «عميل محذوف»; its comparisons only lose the link (their snapshot holds no client data, comparison.ts
 * ComparisonSnapshot); then the client goes, and its file with it (ClientActivity cascades; offers,
 * holds and comparisons get clientId null). A deadlock (a share or a hold on the client at that very
 * moment) is retried once.
 */
export async function deleteClient(lead: ClientActor, id: string, now = new Date()): Promise<Result> {
  if (lead.role !== "LEAD") return GONE;
  let pdfs: string[] = [];
  let erased: { offers: number } | null = null;
  for (let attempt = 1; ; attempt++) {
    pdfs = [];
    try {
      erased = await db.$transaction((tx) => erase(tx, lead, id, now, pdfs), TX_OPTIONS);
      break;
    } catch (e) {
      if (attempt === 1 && isDeadlock(e)) continue;
      if (isBusy(e)) return BUSY;
      throw e;
    }
  }
  if (!erased) return GONE;
  for (const url of pdfs) await deleteOfferPdf(url);
  // For the record of privacy requests: which client of which company, who, and how much was erased; never who the client was.
  console.info("[client-delete]", { developer: lead.developerId, client: id, by: lead.id, offers: erased.offers, pdfs: pdfs.length });
  return { ok: true, message: ERASED_MESSAGE };
}
