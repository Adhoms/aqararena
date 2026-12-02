/* i18n-skip-file: the emails stay Arabic */
import "server-only";
import { db } from "@/lib/db";
import { emailEnabled, sendEmails } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { withinRate } from "@/lib/throttle";
import { noticeTextAr, type NoticeEvent } from "./notices";
import { asSnapshot } from "./offer-snapshot";
import { salesOfferWhere } from "./scope";

// The notices that shouldn't wait for someone to open Sales are emailed too: an offer waiting for
// approval (to the team leads), and the decision (to its salesperson). Sent after the response, from what
// the database says then; a failed email is only logged (the notice is in Sales anyway). To accounts that
// have an email and left «نبّهني بالإيميل» on («ملفي»). No client's details in them.

const COMPANY_EMAILS_PER_HOUR = 100;
/** Text someone typed (a name), kept on one line. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

async function send(developerId: string, to: string[], subject: string, event: NoticeEvent, offerId: string) {
  // Two accounts may share an address: one email each address.
  const addresses = [...new Set(to.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  if (!addresses.length) return;
  if (!(await withinRate(`notice-email:${developerId}`, COMPANY_EMAILS_PER_HOUR, 60))) return;
  const url = `${SITE_URL}/sales/offers/${offerId}`;
  const text = [oneLine(noticeTextAr(event)), "", `افتحه من هنا: ${url}`, "", "لو مش عايز تنبيهات بالإيميل، اقفلها من «ملفي» في AqarArena Sales."].join("\n");
  await sendEmails(addresses.map((address) => ({ to: address, subject, text, linkOnly: url })));
}

const reachable = { status: "ACTIVE", emailNotices: true, email: { not: null } } as const;

async function offerFor(developerId: string, offerId: string) {
  const offer = await db.salesOffer.findFirst({
    where: { id: offerId, ...salesOfferWhere(developerId), developer: { salesEnabled: true } },
    select: {
      status: true,
      wasIssued: true,
      discountPct: true,
      snapshot: true,
      salesAccountId: true,
      approvedById: true,
      cancelledById: true,
      salesAccount: { select: { nameAr: true, nameEn: true, email: true, emailNotices: true, status: true } },
      approvedBy: { select: { nameAr: true, nameEn: true } },
      cancelledBy: { select: { nameAr: true, nameEn: true } },
    },
  });
  const snap = offer && asSnapshot(offer.snapshot);
  return offer && snap ? { ...offer, subject: { unit: snap.unit.label, project: snap.project.nameAr } } : null;
}

/** Runs an email after the response; whatever goes wrong is only logged. */
async function quietly(what: string, offerId: string, run: () => Promise<void>) {
  if (!emailEnabled()) return;
  try {
    await run();
  } catch (e) {
    console.error("[notice-email]", { what, offer: offerId }, e);
  }
}

/** Tells the company's team leads that an offer waits for them, when it still does. */
export const emailOfferPending = (developerId: string, offerId: string) =>
  quietly("pending", offerId, async () => {
    const offer = await offerFor(developerId, offerId);
    if (!offer || offer.status !== "PENDING_APPROVAL") return;
    const leads = await db.salesAccount.findMany({ where: { developerId, role: "LEAD", NOT: { id: offer.salesAccountId }, ...reachable }, select: { email: true } });
    await send(
      developerId,
      leads.flatMap((l) => l.email ?? []),
      "عرض سعر مستني موافقتك · AqarArena Sales",
      { kind: "OFFER_PENDING", ...offer.subject, by: offer.salesAccount.nameAr, discountPct: Number(offer.discountPct) },
      offerId,
    );
  });

/** Tells an offer's salesperson that a team lead approved or rejected it. Nothing for their own cancel, or a later one. */
export const emailOfferDecided = (developerId: string, offerId: string) =>
  quietly("decided", offerId, async () => {
    const offer = await offerFor(developerId, offerId);
    if (!offer || !offer.salesAccount.email || !offer.salesAccount.emailNotices || offer.salesAccount.status !== "ACTIVE") return;
    const approved = offer.status === "ISSUED" && offer.approvedById !== null && offer.approvedById !== offer.salesAccountId;
    const rejected = offer.status === "CANCELLED" && !offer.wasIssued && offer.cancelledById !== null && offer.cancelledById !== offer.salesAccountId;
    if (!approved && !rejected) return;
    const by = (approved ? offer.approvedBy : offer.cancelledBy)?.nameAr ?? "قائد الفريق";
    await send(
      developerId,
      [offer.salesAccount.email],
      approved ? "عرضك اتوافق عليه · AqarArena Sales" : "خصم عرضك اترفض · AqarArena Sales",
      { kind: approved ? "OFFER_APPROVED" : "OFFER_REJECTED", ...offer.subject, by },
      offerId,
    );
  });
