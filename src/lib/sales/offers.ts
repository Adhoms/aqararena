import { AR, type T } from "@/i18n/ui";
import type { FormReader } from "@/lib/admin/form";
import { OFFER_CLIENT_FIELDS, readClientFields, type ClientChoice } from "./clients";

// Price-offer rules (spec sections 4, 5.4 and 7) as pure functions, so they are unit-tested: the
// developer's settings, the discount each role may give, who may see, share, approve or cancel an
// offer, and the state it shows in Sales lists and to the client.

export const OFFER_VALIDITY_MIN = 1;
export const OFFER_VALIDITY_MAX = 30;
export const DEFAULT_OFFER_VALIDITY = 7;
/** No discount above this, whatever the developer sets (the database checks it too). */
export const DISCOUNT_CAP = 20;
export const OFFER_LANGUAGES = ["ar", "en"] as const;
export type OfferLanguage = (typeof OFFER_LANGUAGES)[number];
export type OfferStatusValue = "PENDING_APPROVAL" | "ISSUED" | "CANCELLED";
export type DiscountLimits = { agentDiscountPct: number; leadDiscountPct: number };

/** The signed-in salesperson. */
/** `t`: the language messages about this salesperson's actions are written in (Arabic where left out). */
export type OfferActor = { id: string; role: "AGENT" | "LEAD"; developerId: string; t?: T };
/** What the permission rules need to know about an offer. */
export type OfferFacts = { salesAccountId: string; developerId: string; status: OfferStatusValue };

/** Percentages are compared in hundredths, so 2.5 and 2.50 are the same. */
const hundredths = (pct: number) => Math.round(pct * 100);
const pctText = (pct: number) => String(Number(pct.toFixed(2)));

export type DiscountDecision = { ok: false; message: string } | { ok: true; status: "ISSUED" | "PENDING_APPROVAL" };

/**
 * Within the role's own limit the offer goes out at once; above it, it waits for a team lead. Above
 * the team lead's limit it is refused for everyone, so no request reaches a lead who can't approve it.
 */
export function discountDecision(role: OfferActor["role"], discountPct: number, limits: DiscountLimits, t: T = AR): DiscountDecision {
  const d = hundredths(discountPct);
  if (!Number.isFinite(d) || d < 0 || d > hundredths(DISCOUNT_CAP)) return { ok: false, message: t(`The discount must be from 0 to ${DISCOUNT_CAP}%`, `الخصم من 0 لـ ${DISCOUNT_CAP}%`) };
  const lead = hundredths(limits.leadDiscountPct);
  if (d > lead) return { ok: false, message: lead === 0 ? t("The company hasn't set a discount on offers yet", "الشركة لسه ماحددتش خصم على العروض") : t(`Maximum discount ${pctText(limits.leadDiscountPct)}%`, `أقصى خصم ${pctText(limits.leadDiscountPct)}%`) };
  const own = role === "LEAD" ? lead : hundredths(limits.agentDiscountPct);
  return { ok: true, status: d <= own ? "ISSUED" : "PENDING_APPROVAL" };
}

const sameCompany = (actor: OfferActor, offer: OfferFacts) => actor.developerId === offer.developerId;
/** The salesperson who made it, or a team lead of the same company. */
export const canSeeOffer = (actor: OfferActor, offer: OfferFacts) => sameCompany(actor, offer) && (offer.salesAccountId === actor.id || actor.role === "LEAD");
/** Only the salesperson who made it sends it, and only once it is out. */
export const canShareOffer = (actor: OfferActor, offer: OfferFacts) => sameCompany(actor, offer) && offer.salesAccountId === actor.id && offer.status === "ISSUED";
/** A team lead of the same company approves or rejects an offer waiting for approval. */
export const canDecideOffer = (actor: OfferActor, offer: OfferFacts) => sameCompany(actor, offer) && actor.role === "LEAD" && offer.status === "PENDING_APPROVAL";
export const canCancelOffer = (actor: OfferActor, offer: OfferFacts) => canSeeOffer(actor, offer) && offer.status !== "CANCELLED";

/** An offer is valid for whole days from when it went out. */
export const offerValidUntil = (issuedAt: Date, days: number) => new Date(issuedAt.getTime() + days * 86_400_000);

export const OFFER_STATES = ["VALID", "PENDING", "EXPIRED", "PRICE_CHANGED", "UNIT_TAKEN", "CANCELLED"] as const;
export type OfferState = (typeof OFFER_STATES)[number];
/** An offer's state in the reader's language (Arabic where `t` is left out). */
export const offerStateLabel = (state: OfferState, t: T = AR): string =>
  ({
    VALID: t("Valid", "ساري"),
    PENDING: t("Waiting for approval", "مستني موافقة"),
    EXPIRED: t("Expired", "انتهت صلاحيته"),
    PRICE_CHANGED: t("Price changed", "السعر اتغيّر"),
    UNIT_TAKEN: t("Unit sold or reserved", "الوحدة اتباعت أو اتحجزت"),
    CANCELLED: t("Cancelled", "اتلغى"),
  })[state];

/** The unit now: available; held by another salesperson; or taken (reserved, sold, deleted, or out of Sales). */
export type UnitNow = "AVAILABLE" | "HELD_BY_OTHER" | "TAKEN";
export type OfferStateFacts = { status: OfferStatusValue; validUntil: Date; unitNow: UnitNow; priceChanged: boolean };

/** What an offer shows in Sales lists, so nobody sends an old offer thinking it still holds. */
export function offerState(f: OfferStateFacts, now = new Date()): OfferState {
  if (f.status === "CANCELLED") return "CANCELLED";
  if (f.status === "PENDING_APPROVAL") return "PENDING";
  if (f.unitNow !== "AVAILABLE") return "UNIT_TAKEN";
  if (now.getTime() >= f.validUntil.getTime()) return "EXPIRED";
  if (f.priceChanged) return "PRICE_CHANGED";
  return "VALID";
}

/**
 * States an offer may still be sent in: valid, or valid with a price that moved since (the client gets
 * the offer as issued; the salesperson sees «السعر اتغيّر»). Expired, cancelled or on a unit that is
 * sold or held by a colleague, it stays where it is.
 */
export const SHAREABLE_STATES: readonly OfferState[] = ["VALID", "PRICE_CHANGED"];

/** The salesperson may send this offer now: theirs, issued, and in a state worth sending. */
export const canShareOfferNow = (actor: OfferActor, offer: OfferFacts, state: OfferState) => canShareOffer(actor, offer) && SHAREABLE_STATES.includes(state);

export type ClientBanner = "CANCELLED" | "SOLD" | "BOUGHT" | "EXPIRED" | null;

/**
 * The banner over the client's page (spec 7): cancelled, sold or reserved (`boughtByClient`: to this very
 * client, who isn't told to look for another unit), or expired. A colleague's
 * temporary hold and a later price change are Sales' business, not the client's: the offer stands as issued.
 */
export function clientBanner(f: { status: OfferStatusValue; validUntil: Date; unitTaken: boolean; boughtByClient?: boolean }, now = new Date()): ClientBanner {
  if (f.status === "CANCELLED") return "CANCELLED";
  if (f.unitTaken) return f.boughtByClient ? "BOUGHT" : "SOLD";
  if (now.getTime() >= f.validUntil.getTime()) return "EXPIRED";
  return null;
}

/**
 * A percentage as typed: digits (Western or Arabic-Indic) with "." or the Arabic decimal separator.
 * No thousands separators, signs, exponents or hex: "1,5" or "0x2" is not 2 or 15 by accident.
 */
export function parsePct(raw: string): { value: number; decimals: number } | null {
  const text = raw
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u066B/g, ".");
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text);
  return m ? { value: Number(text), decimals: m[2]?.length ?? 0 } : null;
}

/** A discount field: 0 to 20 with at most two decimals. Empty reads as null. */
function readDiscount(f: FormReader, name: string): number | null {
  const raw = f.raw(name);
  if (!raw) return null;
  const pct = parsePct(raw);
  if (pct && pct.decimals > 2) {
    f.errors[name] = f.t("At most two digits after the point", "رقمين بعد العلامة بالكتير");
    return null;
  }
  if (!pct || pct.value > DISCOUNT_CAP) {
    f.errors[name] = f.t(`Enter a percentage from 0 to ${DISCOUNT_CAP}`, `اكتب نسبة من 0 لـ ${DISCOUNT_CAP}`);
    return null;
  }
  return pct.value;
}

function readValidity(f: FormReader, name: string): number | null {
  const days = f.int(name, { required: true, min: OFFER_VALIDITY_MIN, max: OFFER_VALIDITY_MAX });
  if (f.errors[name] && f.errors[name] !== f.t("This field is required", "هذا الحقل مطلوب")) f.errors[name] = f.t(`Enter a number of days from ${OFFER_VALIDITY_MIN} to ${OFFER_VALIDITY_MAX}`, `اكتب عدد أيام من ${OFFER_VALIDITY_MIN} لـ ${OFFER_VALIDITY_MAX}`);
  return days;
}

/** The developer's offer settings from «فريق المبيعات». */
export function readOfferSettings(f: FormReader) {
  const offerValidityDays = readValidity(f, "offerValidityDays");
  const agentDiscountPct = readDiscount(f, "agentDiscountPct") ?? 0;
  const leadDiscountPct = readDiscount(f, "leadDiscountPct") ?? 0;
  if (f.ok && hundredths(agentDiscountPct) > hundredths(leadDiscountPct)) f.errors.agentDiscountPct = f.t("The salesperson's limit can't exceed the team lead's", "حد السيلز مايعدّيش حد قائد الفريق");
  return { offerValidityDays: offerValidityDays ?? DEFAULT_OFFER_VALIDITY, agentDiscountPct, leadDiscountPct };
}

/**
 * The new-offer form. The client is one of mine (clientId) or a new one typed in the same form (phase-4
 * decision 3); the unit, plan, client and limits are checked by the service against the database.
 */
export function readOfferForm(f: FormReader) {
  const unitId = f.id("unitId");
  if (!unitId) f.errors.unitId = f.t("Unknown unit, open the offer from the unit's page", "الوحدة مش معروفة، افتح العرض من صفحة الوحدة");
  const planId = f.id("planId");
  if (!planId) f.errors.planId = f.t("Choose the payment plan", "اختار خطة السداد");
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = f.t("Choose the client from the list", "اختار العميل من القايمة");
  const client: ClientChoice = typedClient ? { id: clientId ?? "" } : { new: readClientFields(f, OFFER_CLIENT_FIELDS) };
  return {
    unitId,
    planId,
    client,
    language: f.oneOf("language", OFFER_LANGUAGES, { required: true }) ?? "ar",
    validityDays: readValidity(f, "validityDays") ?? DEFAULT_OFFER_VALIDITY,
    discountPct: readDiscount(f, "discountPct") ?? 0,
  };
}
