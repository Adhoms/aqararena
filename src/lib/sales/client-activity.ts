import { UNITS_NOUN, countAr, formatDateTimeAr } from "@/lib/format";
import { STAGE_LABELS, type ClientStageValue } from "./clients";
import type { HoldReleaseReasonValue } from "./holds";
import { holdOutcome } from "./labels";

// The lines of a client's file (spec 5.6; phase-4 decision 4), as pure functions so they are tested.
// A line is stored as text when the event happens (src/lib/sales/activity-log.ts), so it reads the same
// after the offer, hold or unit it names has changed or gone.

export const ACTIVITY_KINDS = ["OFFER", "HOLD", "COMPARISON", "NOTE", "STAGE", "TRANSFER"] as const;
export type ActivityKindValue = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_KIND_LABELS: Record<ActivityKindValue, string> = {
  OFFER: "عرض",
  HOLD: "حجز",
  COMPARISON: "مقارنة",
  NOTE: "ملاحظة",
  STAGE: "المرحلة",
  TRANSFER: "نقل",
};

export type ShareChannelValue = "WHATSAPP" | "TELEGRAM" | "EMAIL" | "DEVICE";
/** How each share ends the line «عرض … اتبعت …»: on an app or by email, or from the phone's own share sheet. */
export const CHANNEL_PHRASES: Record<ShareChannelValue, string> = { WHATSAPP: "على واتساب", TELEGRAM: "على تليجرام", EMAIL: "على الإيميل", DEVICE: "من الموبايل" };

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
/** A unit label or a name inside an Arabic line, isolated (first-strong isolate … pop) so the line reads in order wherever it shows. */
const isolate = (s: string) => `\u2068${s}\u2069`;
const on = (s: Subject) => `${isolate(s.unit)} في ${isolate(s.project)}`;

function line(e: ActivityEvent): { kind: ActivityKindValue; text: string } {
  switch (e.type) {
    case "OFFER_ISSUED":
      return { kind: "OFFER", text: `طلع عرض سعر على ${on(e)}` };
    case "OFFER_PENDING":
      return { kind: "OFFER", text: `عرض سعر على ${on(e)} مستني موافقة قائد الفريق` };
    case "OFFER_APPROVED":
      return { kind: "OFFER", text: `اتوافق على خصم عرض ${on(e)} والعرض طلع` };
    case "OFFER_REJECTED":
      return { kind: "OFFER", text: `اترفض خصم عرض ${on(e)}` };
    case "OFFER_CANCELLED":
      return { kind: "OFFER", text: `اتلغى عرض ${on(e)}` };
    case "OFFER_SHARED":
      return { kind: "OFFER", text: `عرض ${on(e)} اتبعت ${CHANNEL_PHRASES[e.channel]}` };
    case "HOLD_PLACED":
      return { kind: "HOLD", text: `حجز مؤقت على ${on(e)} لحد ${formatDateTimeAr(e.until)}` };
    case "HOLD_CONVERTED":
      return { kind: "HOLD", text: `الحجز على ${on(e)} اتأكد: الوحدة بقت محجوزة` };
    case "HOLD_RELEASED":
      return { kind: "HOLD", text: `الحجز على ${on(e)} ${holdOutcome({ status: "RELEASED", releaseReason: e.reason })}` };
    case "COMPARISON_CREATED":
      return { kind: "COMPARISON", text: `اتعملت مقارنة بين ${countAr(e.units, UNITS_NOUN)}` };
    case "COMPARISON_SHARED":
      return { kind: "COMPARISON", text: `المقارنة بين ${countAr(e.units, UNITS_NOUN)} اتبعتت على واتساب` };
    case "NOTE":
      return { kind: "NOTE", text: e.text.trim() };
    case "STAGE":
      return { kind: "STAGE", text: `المرحلة اتغيّرت من «${STAGE_LABELS[e.from]}» لـ «${STAGE_LABELS[e.to]}»` };
    case "TRANSFER":
      return { kind: "TRANSFER", text: `العميل اتنقل من ${isolate(e.from)} لـ ${isolate(e.to)}` };
  }
}

/** The kind and the Arabic line a client's file stores for an event. */
export function describeActivity(e: ActivityEvent): { kind: ActivityKindValue; text: string } {
  const { kind, text } = line(e);
  return { kind, text: text.slice(0, ACTIVITY_TEXT_MAX) };
}
