"use server";

import { getT } from "@/i18n/server";
import { AR, type T } from "@/i18n/ui";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { emailEnabled, sendEmail } from "@/lib/email";
import { emailProblem } from "@/lib/email-typo";
import { FormReader, type FormState } from "@/lib/admin/form";
import { fill } from "@/lib/format";
import { clearExpired, withinRate } from "@/lib/throttle";
import { isBusy } from "@/lib/sales/hold-errors";
import { emailOfferDecided, emailOfferPending } from "@/lib/sales/notice-email";
import { OFFER_COPY } from "@/lib/sales/offer-copy";
import { ensureOfferPdf, offerFileName, offerUrl, pdfAvailable, requestOrigin } from "@/lib/sales/offer-pdf";
import { preprintOfferPdf } from "@/lib/sales/offer-preprint";
import { approveOffer, cancelOffer, createOffer, loadOffer, recordShare, type ShareChannel } from "@/lib/sales/offer-service";
import { readOfferForm, type OfferActor } from "@/lib/sales/offers";
import { PdfBusyError } from "@/lib/sales/pdf";
import { RECIPIENT_PREFIX, recipientKey } from "@/lib/sales/recipient-key";
import { offerMessage } from "@/lib/sales/share";
import { requireSales, type SalesUser } from "@/lib/sales/session";

// Each action re-reads the session (requireSales signs out a disabled account) and hands the offer
// service the salesperson's own developer, which scopes every query: another company's ids find nothing.

const actor = (me: SalesUser, t: T): OfferActor => ({ id: me.id, role: me.role, developerId: me.developer.id, t });
const gone = (t: T): FormState => ({ ok: false, message: t("This offer doesn't exist", "العرض ده مش موجود") });
const EMAILS_PER_HOUR = 20;
/** All of one company's salespeople together. */
const COMPANY_EMAILS_PER_HOUR = 100;
/** To one address, from anyone: a client is never flooded with offers. */
const RECIPIENT_EMAILS_PER_HOUR = 3;
/** How often an email also clears the expired counters (about one in 50). */
const CLEAR_CHANCE = 0.02;
const isId = (v: string) => /^[a-z0-9]{10,40}$/i.test(v);
/** One address, nothing that would make it a list of them. */
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
/** Text someone typed (a name), kept on one line inside the email. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * An offer just went out: its PDF is made after the response, ready for the first share. A page that
 * posts an action calling this needs the PDF browser (next.config.ts) and the time (maxDuration).
 */
function preprintAfter(me: SalesUser, id: string) {
  if (!pdfAvailable()) return;
  after(() => preprintOfferPdf(id, () => loadOffer(actor(me, AR), id), (offer) => ensureOfferPdf(offer, requestOrigin())));
}

/** A new offer from the unit page. Issued at once within the salesperson's limit, otherwise it waits for a team lead. */
export async function createOfferAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const input = readOfferForm(f);
  if (!f.ok || !input.unitId || !input.planId) return f.result();
  const result = await createOffer(actor(me, await getT()), { ...input, unitId: input.unitId, planId: input.planId });
  if (!result.ok) return { ok: false, message: result.message };
  if (result.status === "PENDING_APPROVAL") after(() => emailOfferPending(me.developer.id, result.id));
  else preprintAfter(me, result.id);
  revalidatePath("/sales", "layout");
  redirect(`/sales/offers/${result.id}`);
}

/** A team lead approves an offer waiting for approval: it goes out from now. */
export async function approveOfferAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const id = new FormReader(data, t).id("offerId");
  if (!id) return gone(t);
  const result = await approveOffer(actor(me, await getT()), id);
  if (result.ok) {
    after(() => emailOfferDecided(me.developer.id, id));
    preprintAfter(me, id);
  }
  revalidatePath("/sales", "layout");
  return result;
}

/** Cancel (the salesperson or a team lead), or reject an offer waiting for approval (a team lead). */
export async function cancelOfferAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const id = new FormReader(data, t).id("offerId");
  if (!id) return gone(t);
  const result = await cancelOffer(actor(me, await getT()), id);
  if (result.ok) after(() => emailOfferDecided(me.developer.id, id));
  revalidatePath("/sales", "layout");
  return result;
}

/** Notes a share. It has already happened, so a busy row (and, once an email went out, anything else) is only logged, never shown as a failure. */
async function noteShare(...args: Parameters<typeof recordShare>) {
  try {
    await recordShare(...args);
  } catch (e) {
    if (!isBusy(e) && args[2] !== "EMAIL") throw e;
    console.error("[offer-share] not recorded", { offer: args[1], channel: args[2] }, e);
  }
}

const TAPPED: readonly ShareChannel[] = ["WHATSAPP", "TELEGRAM", "DEVICE"];

/**
 * Called when the salesperson opens WhatsApp or Telegram, or shares from the phone's share sheet. The
 * service ignores it unless the offer is theirs and may be sent now.
 */
export async function recordShareAction(offerId: string, channel: Exclude<ShareChannel, "EMAIL">): Promise<void> {
  const me = await requireSales();
  if (typeof offerId !== "string" || !isId(offerId) || !TAPPED.includes(channel)) return;
  await noteShare(actor(me, await getT()), offerId, channel);
  revalidatePath(`/sales/offers/${offerId}`);
}

/**
 * Emails the offer to the client from the site's address, with the PDF attached when server PDFs are on
 * (otherwise the link); replies go to the salesperson. At most EMAILS_PER_HOUR an hour per salesperson,
 * COMPANY_EMAILS_PER_HOUR per developer and RECIPIENT_EMAILS_PER_HOUR to one address.
 */
export async function emailOfferAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("offerId");
  const to = f.text("email", { required: true, max: 200 });
  const wrong = to && emailProblem(to, EMAIL, t);
  if (wrong) f.errors.email = wrong;
  if (!f.ok || !to) return f.result(t("Enter the client's email", "اكتب إيميل العميل"));
  if (!id) return gone(t);
  // Its state now: only the salesperson's own issued offer, valid or only re-priced, goes out.
  const offer = await loadOffer(actor(me, AR), id);
  if (!offer) return gone(t);
  const snap = offer.snap;
  if (!offer.canShare || !offer.token || !snap) return { ok: false, message: t("This offer can't be sent right now", "العرض ده مينفعش يتبعت دلوقتي") };
  if (!emailEnabled()) return { ok: false, message: t("Email isn't set up on the site yet. Send the offer on WhatsApp or Telegram, or copy the link", "الإيميل مش متفعّل على الموقع لسه. ابعت العرض على واتساب أو تليجرام، أو انسخ الرابط") };
  // The address first, so a refused one uses up nothing of the salesperson's or the company's hour.
  const recipient = recipientKey(to);
  if (recipient && !(await withinRate(recipient, RECIPIENT_EMAILS_PER_HOUR, 60))) {
    return { ok: false, message: t("Too many offers were sent to this email this hour. Try again shortly, or send on WhatsApp", "اتبعت للإيميل ده عروض كتير في الساعة دي. جرّب بعد شوية، أو ابعت على واتساب") };
  }
  if (!(await withinRate(`offer-email:${me.id}`, EMAILS_PER_HOUR, 60))) {
    return { ok: false, message: t(`You sent ${EMAILS_PER_HOUR} emails this hour. Try again shortly, or send on WhatsApp`, `بعتّ ${EMAILS_PER_HOUR} إيميل في الساعة دي. جرّب بعد شوية، أو ابعت على واتساب`) };
  }
  if (!(await withinRate(`offer-email-dev:${me.developer.id}`, COMPANY_EMAILS_PER_HOUR, 60))) {
    return { ok: false, message: t("Your company sent too many emails this hour. Try again shortly, or send on WhatsApp", "شركتك بعتت إيميلات كتير في الساعة دي. جرّب بعد شوية، أو ابعت على واتساب") };
  }
  // Now and then, the addresses' counters whose hour has ended go: one is left behind for every address.
  if (Math.random() < CLEAR_CHANCE) await clearExpired(RECIPIENT_PREFIX).catch((e) => console.error("[offer-email] expired counters not cleared", e));
  let pdf: string | null = null;
  try {
    pdf = await ensureOfferPdf({ id: offer.id, token: offer.token, pdfUrl: offer.pdfUrl }, requestOrigin());
  } catch (e) {
    // Another PDF is being made, or printing failed: the email goes with the link only.
    if (!(e instanceof PdfBusyError)) console.error("[offer-pdf]", e);
  }
  const c = OFFER_COPY[offer.language];
  const url = offerUrl(offer.token);
  const unit = snap.unit.label;
  const project = offer.language === "ar" ? snap.project.nameAr : snap.project.nameEn;
  const salesperson = offer.language === "ar" ? snap.salesperson.nameAr : (snap.salesperson.nameEn ?? snap.salesperson.nameAr);
  const sent = await sendEmail({
    to,
    // The unit and project only: never the client's link, which opens the offer for anyone who has it.
    subject: fill(c.emailSubject, { unit, project }),
    text: [
      fill(c.emailHello, { name: oneLine(offer.clientName) }),
      "",
      fill(c.emailBody, { attached: pdf ? c.emailAttached : "" }),
      url,
      "",
      offerMessage({ language: offer.language, currency: snap.currency, unit, project, price: snap.price, down: snap.schedule.rows[0]?.amount ?? 0, cash: snap.plan.cash, validUntil: offer.validUntil }),
      "",
      `${oneLine(salesperson)} · ${snap.salesperson.phone}`,
    ].join("\n"),
    // Only the offer's own link is a link in the HTML; the names are escaped there like all the text.
    linkOnly: url,
    replyTo: me.email ?? undefined,
    attachments: pdf ? [{ filename: offerFileName(unit, snap.project.nameEn), path: pdf }] : undefined,
  });
  if (!sent) return { ok: false, message: t("The email wasn't sent. Try again, or send the link on WhatsApp", "الإيميل مااتبعتش. جرّب تاني، أو ابعت الرابط على واتساب") };
  // For spotting abuse in the logs: the company, the offer and the address's domain, never the address.
  console.info("[offer-email]", { developer: me.developer.id, offer: offer.id, domain: to.slice(to.lastIndexOf("@") + 1).toLowerCase() });
  // The address goes on the offer (never on the client's file) in the share's own transaction (recordShare), only while it is issued.
  await noteShare(actor(me, await getT()), offer.id, "EMAIL", { email: to });
  revalidatePath(`/sales/offers/${offer.id}`);
  return { ok: true, message: pdf ? t(`Sent ✓ to ${to} with the PDF attached`, `اتبعت ✓ لـ ${to} والـ PDF مرفق`) : t(`Sent ✓ to ${to} with the offer link`, `اتبعت ✓ لـ ${to} برابط العرض`) };
}
