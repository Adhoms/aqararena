import { AR, type T } from "@/i18n/ui";
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { clientBusy, clientGone, lockClient } from "./client-lock";
import { DELETED_CLIENT_NAME, canDeleteClient, emailKey, sameClientContact, type ClientActor, type KnownContacts } from "./clients";
import { isBusy, isDeadlock } from "./hold-errors";
import { limitLockWait, TX_OPTIONS } from "./hold-service";
import { deleteOfferPdfs } from "./offer-blob";
import { cancelOfferTx } from "./offer-service";
import { eraseSnapshotClient } from "./offer-snapshot";
import { recipientKey } from "./recipient-key";
import { salesClientWhere, salesOfferWhere, teamAccountWhere, teamClientWhere, teamHoldWhere } from "./scope";

// Deleting a client (spec section 9; phase-4 decision 1, revised): the privacy-request path, a real
// erasure. Its own module because it needs the offer cancel path, and offer-service.ts imports
// client-service.ts. What it can't reach the privacy policy says (src/content/pages.ts): emails and
// WhatsApp messages already sent, a name typed as a note on a hold not linked to the client, and an offer
// from before clients existed without the client's phone or email, or with somebody else's phone.

type Result = { ok: boolean; message: string };
const gone = (t: T): Result => ({ ok: false, message: clientGone(t) });
const busy = (t: T): Result => ({ ok: false, message: clientBusy(t) });
export const erasedMessage = (t: T = AR) =>
  t(
    "Client deleted ✓ Their name, number and email were removed from the offers and holds linked to their file, and from older offers with their number, or their email where it has no different number. What isn't deleted: a name written as a note on a hold that isn't linked to their file, and an old offer without their number or email, or with someone else's number.",
    "العميل اتمسح ✓ واسمه ورقمه وإيميله اتشالوا من العروض والحجوزات المربوطة بملفه، والعروض القديمة برقمه، أو بإيميله لو مش عليها رقم مختلف. اللي مش بيتمسح: اسم مكتوب كملاحظة على حجز مش مربوط بملفه، وعرض قديم من غير رقمه أو إيميله، أو عليه رقم حد تاني.",
  );

const offerSelect = { id: true, salesAccountId: true, developerId: true, status: true, clientId: true, clientPhone: true, clientEmail: true, snapshot: true } satisfies Prisma.SalesOfferSelect;
/** A client with several hundred offers takes a few statements for each. */
const ERASE_TX = { ...TX_OPTIONS, timeout: 120_000 };

/** The developer's other clients' numbers and its salespeople's addresses: an old offer carrying one isn't this client's (sameClientContact). */
async function knownContacts(tx: Prisma.TransactionClient, lead: ClientActor, clientId: string): Promise<KnownContacts> {
  const others = await tx.client.findMany({ where: { ...teamClientWhere(lead), NOT: { id: clientId }, phoneKey: { not: null } }, select: { phoneKey: true } });
  const staff = await tx.salesAccount.findMany({ where: { ...teamAccountWhere(lead), email: { not: null } }, select: { email: true } });
  return { otherPhoneKeys: new Set(others.flatMap((c) => c.phoneKey ?? [])), staffEmails: new Set(staff.flatMap((a) => emailKey(a.email) ?? [])) };
}

/** The erasure's transaction: how many offers it erased, or null when there is no such client for `lead`. */
async function erase(tx: Prisma.TransactionClient, lead: ClientActor, id: string, now: Date, pdfs: string[]): Promise<{ offers: number } | null> {
  await limitLockWait(tx);
  // The client's row first, then read through the scope: a new offer or hold for it waits, or is seen below.
  if (!(await lockClient(tx, lead.developerId, id, "UPDATE"))) return null;
  const client = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true, phoneKey: true, email: true } });
  if (!client || !canDeleteClient(lead, client)) return null;
  const scope = salesOfferWhere(lead.developerId);
  // Offers from before clients existed carry no clientId: they are this client's when their phone or
  // email says so (clients.ts sameClientContact), and are erased the same way.
  const known = await knownContacts(tx, lead, client.id);
  const matches = (o: { clientPhone: string | null; clientEmail: string | null }) => sameClientContact(client, o, known);
  const unlinked =
    client.phoneKey || client.email
      ? await tx.salesOffer.findMany({ where: { ...scope, clientId: null, OR: [{ clientPhone: { not: null } }, { clientEmail: { not: null } }] }, select: { id: true, clientPhone: true, clientEmail: true } })
      : [];
  const linked = await tx.salesOffer.findMany({ where: { ...scope, clientId: client.id }, select: { id: true } });
  const ids = [...new Set([...linked.map((o) => o.id), ...unlinked.filter(matches).map((o) => o.id)])];
  // Then its offers, locked in id order, and only then read and matched again: an offer not linked to the
  // client isn't covered by the client's lock, so an approval or a share may have changed it a moment ago.
  if (ids.length) await tx.$queryRaw`SELECT "id" FROM "SalesOffer" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  const locked = await tx.salesOffer.findMany({ where: { ...scope, id: { in: ids } }, orderBy: { id: "asc" }, select: offerSelect });
  const rows = locked.filter((o) => o.clientId === client.id || (o.clientId === null && matches(o)));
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
  // The hashed counters of the addresses its offers were emailed to (recipient-key.ts).
  const recipients = [client.email, ...rows.map((o) => o.clientEmail)].flatMap((email) => recipientKey(email) ?? []);
  if (recipients.length) await tx.authThrottle.deleteMany({ where: { key: { in: [...new Set(recipients)] } } });
  // Notices never name a client (notices.ts); the one that links to this file goes with it.
  await tx.salesNotice.deleteMany({ where: { kind: "CLIENT_RECEIVED", refId: client.id } });
  await tx.client.delete({ where: { id: client.id } });
  return { offers: rows.length };
}

/**
 * A team lead deletes a client, in one transaction: every offer of the client (linked to it, or made
 * before clients existed with its phone, or its email and no other phone) is renamed «عميل محذوف» without phone or email, in
 * its row and in its snapshot; those still waiting for approval or issued are cancelled through the
 * phase-3 cancel path (cancelOfferTx), and their PDFs deleted after the commit; its holds' notes become
 * «عميل محذوف»; its comparisons only lose the link (their snapshot holds no client data, comparison.ts
 * ComparisonSnapshot); then the client goes, and its file with it (ClientActivity cascades; offers,
 * holds and comparisons get clientId null). A deadlock (a share or a hold on the client at that very
 * moment) is retried once.
 */
export async function deleteClient(lead: ClientActor, id: string, now = new Date()): Promise<Result> {
  if (lead.role !== "LEAD") return gone(lead.t ?? AR);
  let pdfs: string[] = [];
  let erased: { offers: number } | null = null;
  for (let attempt = 1; ; attempt++) {
    pdfs = [];
    try {
      erased = await db.$transaction((tx) => erase(tx, lead, id, now, pdfs), ERASE_TX);
      break;
    } catch (e) {
      if (attempt === 1 && isDeadlock(e)) continue;
      if (isBusy(e)) return busy(lead.t ?? AR);
      throw e;
    }
  }
  if (!erased) return gone(lead.t ?? AR);
  await deleteOfferPdfs(pdfs);
  // For the record of privacy requests: which client of which company, who, and how much was erased; never who the client was.
  console.info("[client-delete]", { developer: lead.developerId, client: id, by: lead.id, offers: erased.offers, pdfs: pdfs.length });
  return { ok: true, message: erasedMessage(lead.t) };
}
