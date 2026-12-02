import { AR, EN, type T } from "@/i18n/ui";
import { UNITS_NOUN, countUi, formatDateTimeUi, isolate } from "@/lib/format";
import { packText } from "./bilingual";
import { stageLabel, type ClientStageValue } from "./clients";
import type { HoldReleaseReasonValue } from "./holds";
import { holdOutcome } from "./labels";

// The lines of a client's file (spec 5.6; phase-4 decision 4), as pure functions so they are tested.
// A line is stored as text when the event happens (src/lib/sales/activity-log.ts), so it reads the same
// after the offer, hold or unit it names has changed or gone.

export const ACTIVITY_KINDS = ["OFFER", "HOLD", "COMPARISON", "NOTE", "STAGE", "TRANSFER"] as const;
export type ActivityKindValue = (typeof ACTIVITY_KINDS)[number];
export const activityKindLabel = (kind: ActivityKindValue, t: T = AR): string =>
  ({ OFFER: t("Offer", "عرض"), HOLD: t("Hold", "حجز"), COMPARISON: t("Comparison", "مقارنة"), NOTE: t("Note", "ملاحظة"), STAGE: t("Stage", "المرحلة"), TRANSFER: t("Transfer", "نقل") })[kind];

export type ShareChannelValue = "WHATSAPP" | "TELEGRAM" | "EMAIL" | "DEVICE";
/** How each share ends the line «عرض … اتبعت …»: on an app or by email, or from the phone's own share sheet. */
const channelPhrase = (channel: ShareChannelValue, t: T): string =>
  ({ WHATSAPP: t("on WhatsApp", "على واتساب"), TELEGRAM: t("on Telegram", "على تليجرام"), EMAIL: t("by email", "على الإيميل"), DEVICE: t("from the phone", "من الموبايل") })[channel];

/** The unit and project a line is about. */
export type Subject = { unit: string; project: string };

export type ActivityEvent =
  | ({ type: "OFFER_ISSUED" | "OFFER_PENDING" | "OFFER_APPROVED" | "OFFER_REJECTED" | "OFFER_CANCELLED" } & Subject)
  | ({ type: "OFFER_SHARED"; channel: ShareChannelValue } & Subject)
  | ({ type: "HOLD_PLACED"; until: Date } & Subject)
  | ({ type: "HOLD_CONVERTED" } & Subject)
  | ({ type: "HOLD_RELEASED"; reason: HoldReleaseReasonValue } & Subject)
  | { type: "COMPARISON_CREATED" | "COMPARISON_SHARED"; units: number }
  | { type: "NOTE"; text: string }
  | { type: "STAGE"; from: ClientStageValue; to: ClientStageValue }
  | { type: "TRANSFER"; from: string; to: string };

/** The text column's size (ClientActivity.text). */
export const ACTIVITY_TEXT_MAX = 2000;
const on = (s: Subject, t: T) => `${isolate(s.unit)} ${t("in", "في")} ${isolate(s.project)}`;

/** The kind and the line for an event in one language (Arabic where `t` is left out); what is stored is describeActivity's. */
export function activityLine(e: ActivityEvent, t: T = AR): { kind: ActivityKindValue; text: string } {
  const loc = t.locale;
  switch (e.type) {
    case "OFFER_ISSUED":
      return { kind: "OFFER", text: t(`Made a price offer on ${on(e, t)}`, `طلع عرض سعر على ${on(e, t)}`) };
    case "OFFER_PENDING":
      return { kind: "OFFER", text: t(`Price offer on ${on(e, t)} waiting for the team lead's approval`, `عرض سعر على ${on(e, t)} مستني موافقة قائد الفريق`) };
    case "OFFER_APPROVED":
      return { kind: "OFFER", text: t(`The discount on the offer ${on(e, t)} was approved and the offer went out`, `اتوافق على خصم عرض ${on(e, t)} والعرض طلع`) };
    case "OFFER_REJECTED":
      return { kind: "OFFER", text: t(`The discount on the offer ${on(e, t)} was rejected`, `اترفض خصم عرض ${on(e, t)}`) };
    case "OFFER_CANCELLED":
      return { kind: "OFFER", text: t(`The offer ${on(e, t)} was cancelled`, `اتلغى عرض ${on(e, t)}`) };
    case "OFFER_SHARED":
      return { kind: "OFFER", text: t(`The offer ${on(e, t)} was sent ${channelPhrase(e.channel, t)}`, `عرض ${on(e, t)} اتبعت ${channelPhrase(e.channel, t)}`) };
    case "HOLD_PLACED":
      return { kind: "HOLD", text: t(`Temporary hold on ${on(e, t)} until ${formatDateTimeUi(e.until, loc)}`, `حجز مؤقت على ${on(e, t)} لحد ${formatDateTimeUi(e.until, loc)}`) };
    case "HOLD_CONVERTED":
      return { kind: "HOLD", text: t(`The hold on ${on(e, t)} was confirmed: the unit is now reserved`, `الحجز على ${on(e, t)} اتأكد: الوحدة بقت محجوزة`) };
    case "HOLD_RELEASED":
      return { kind: "HOLD", text: t(`The hold on ${on(e, t)}: ${holdOutcome({ status: "RELEASED", releaseReason: e.reason }, t)}`, `الحجز على ${on(e, t)} ${holdOutcome({ status: "RELEASED", releaseReason: e.reason }, t)}`) };
    case "COMPARISON_CREATED":
      return { kind: "COMPARISON", text: t(`A comparison of ${countUi(e.units, UNITS_NOUN, loc)} was made`, `اتعملت مقارنة بين ${countUi(e.units, UNITS_NOUN, loc)}`) };
    case "COMPARISON_SHARED":
      return { kind: "COMPARISON", text: t(`The comparison of ${countUi(e.units, UNITS_NOUN, loc)} was sent on WhatsApp`, `المقارنة بين ${countUi(e.units, UNITS_NOUN, loc)} اتبعتت على واتساب`) };
    case "NOTE":
      return { kind: "NOTE", text: e.text.trim() };
    case "STAGE":
      return { kind: "STAGE", text: t(`Stage changed from "${stageLabel(e.from, t)}" to "${stageLabel(e.to, t)}"`, `المرحلة اتغيّرت من «${stageLabel(e.from, t)}» لـ «${stageLabel(e.to, t)}»`) };
    case "TRANSFER":
      return { kind: "TRANSFER", text: t(`The client was moved from ${isolate(e.from)} to ${isolate(e.to)}`, `العميل اتنقل من ${isolate(e.from)} لـ ${isolate(e.to)}`) };
  }
}

/** The kind and the text a client's file stores for an event: both languages (bilingual.ts); a typed note as typed. */
export function describeActivity(e: ActivityEvent): { kind: ActivityKindValue; text: string } {
  const ar = activityLine(e, AR);
  if (e.type === "NOTE") return { kind: ar.kind, text: ar.text.slice(0, ACTIVITY_TEXT_MAX) };
  return { kind: ar.kind, text: packText(ar.text, activityLine(e, EN).text, ACTIVITY_TEXT_MAX) };
}
