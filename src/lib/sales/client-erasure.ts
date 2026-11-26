import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DELETED_CLIENT_NAME, canDeleteClient, type ClientActor } from "./clients";
import { isBusy } from "./hold-errors";
import { BUSY, limitLockWait, TX_OPTIONS } from "./hold-service";
import { cancelOfferTx, deleteOfferPdf } from "./offer-service";
import { eraseSnapshotClient } from "./offer-snapshot";
import { salesClientWhere, salesOfferWhere, teamHoldWhere } from "./scope";

// Deleting a client (spec section 9; phase-4 decision 1, revised): the privacy-request path, a real
// erasure. Its own module because it needs the offer cancel path, and offer-service.ts imports
// client-service.ts. What it can't reach (emails and WhatsApp messages already sent) the privacy
// policy says.

const GONE = { ok: false, message: "العميل ده مش موجود" };

/**
 * A team lead deletes a client, in one transaction: every offer of the client is renamed «عميل محذوف»
 * without phone or email, in its row and in its snapshot; those still waiting for approval or issued are
 * cancelled through the phase-3 cancel path (cancelOfferTx), and their PDFs deleted after the commit;
 * its holds' notes become «عميل محذوف»; its comparisons only lose the link (their snapshot holds no client
 * data, comparison.ts ComparisonSnapshot); then the client goes, and its file with it (ClientActivity
 * cascades; offers, holds and comparisons get clientId null).
 */
export async function deleteClient(lead: ClientActor, id: string, now = new Date()): Promise<{ ok: boolean; message: string }> {
  if (lead.role !== "LEAD") return GONE;
  const pdfs: string[] = [];
  let offers = 0;
  try {
    const erased = await db.$transaction(async (tx): Promise<boolean> => {
      await limitLockWait(tx);
      const client = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true } });
      if (!client || !canDeleteClient(lead, client)) return false;
      // The client first, then its offers in id order: a new offer or hold for it waits, or is seen below.
      await tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${client.id} FOR UPDATE`;
      const rows = await tx.salesOffer.findMany({
        where: { clientId: client.id, ...salesOfferWhere(lead.developerId) },
        orderBy: { id: "asc" },
        select: { id: true, salesAccountId: true, developerId: true, status: true, clientId: true, snapshot: true },
      });
      for (const offer of rows) {
        if (offer.status !== "CANCELLED") {
          const { oldPdf } = await cancelOfferTx(tx, lead, offer, now, { log: false });
          if (oldPdf) pdfs.push(oldPdf);
        }
        await tx.salesOffer.update({
          where: { id: offer.id },
          data: { clientName: DELETED_CLIENT_NAME, clientPhone: null, clientEmail: null, snapshot: eraseSnapshotClient(offer.snapshot) as Prisma.InputJsonValue },
        });
      }
      offers = rows.length;
      await tx.unitHold.updateMany({ where: { clientId: client.id, ...teamHoldWhere(lead) }, data: { clientNote: DELETED_CLIENT_NAME } });
      await tx.client.delete({ where: { id: client.id } });
      return true;
    }, TX_OPTIONS);
    if (!erased) return GONE;
  } catch (e) {
    if (isBusy(e)) return BUSY;
    throw e;
  }
  for (const url of pdfs) await deleteOfferPdf(url);
  // For the record of privacy requests: which client of which company, who, and how much was erased; never who the client was.
  console.info("[client-delete]", { developer: lead.developerId, client: id, by: lead.id, offers, pdfs: pdfs.length });
  return { ok: true, message: "العميل اتمسح ✓ واسمه ورقمه وإيميله اتشالوا من عروضه وحجوزاته" };
}
