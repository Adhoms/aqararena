import { isolate } from "@/lib/format";
import type { HoldReleaseReasonValue } from "./holds";
import { holdOutcome } from "./labels";

// Notices to a salesperson («التنبيهات»), as pure functions so they are tested. A notice is stored as
// text when the event happens (notice-service.ts notify). Never a client's name, phone or email in it:
// erasing a client (client-erasure.ts) then has nothing to clean here but the line that links to its file.

export type NoticeKindValue = "OFFER_PENDING" | "OFFER_APPROVED" | "OFFER_REJECTED" | "OFFER_CANCELLED" | "HOLD_ENDED" | "CLIENT_RECEIVED";
export const NOTICE_LABELS: Record<NoticeKindValue, string> = {
  OFFER_PENDING: "مستني موافقتك",
  OFFER_APPROVED: "اتوافق",
  OFFER_REJECTED: "اترفض",
  OFFER_CANCELLED: "عرض اتلغى",
  HOLD_ENDED: "حجز خلص",
  CLIENT_RECEIVED: "عميل جديد ليك",
};

type Subject = { unit: string; project: string };
export type NoticeEvent =
  | ({ kind: "OFFER_PENDING"; by: string; discountPct: number } & Subject)
  | ({ kind: "OFFER_APPROVED" | "OFFER_REJECTED" | "OFFER_CANCELLED"; by: string } & Subject)
  | ({ kind: "HOLD_ENDED"; reason: HoldReleaseReasonValue; by?: string } & Subject)
  | { kind: "CLIENT_RECEIVED"; by: string };

/** The text column's size (SalesNotice.text). */
export const NOTICE_TEXT_MAX = 500;
const on = (s: Subject) => `${isolate(s.unit)} في ${isolate(s.project)}`;

function line(e: NoticeEvent): string {
  switch (e.kind) {
    case "OFFER_PENDING":
      return `عرض ${isolate(e.by)} على ${on(e)} مستني موافقتك: خصم ${e.discountPct}%`;
    case "OFFER_APPROVED":
      return `${isolate(e.by)} وافق على عرضك على ${on(e)}، وتقدر تبعته دلوقتي`;
    case "OFFER_REJECTED":
      return `${isolate(e.by)} رفض خصم عرضك على ${on(e)}`;
    case "OFFER_CANCELLED":
      return `${isolate(e.by)} لغى عرضك على ${on(e)}`;
    case "HOLD_ENDED":
      return e.by ? `${isolate(e.by)} لغى حجزك على ${on(e)}` : `حجزك على ${on(e)} ${holdOutcome({ status: "RELEASED", releaseReason: e.reason })}`;
    case "CLIENT_RECEIVED":
      return `${isolate(e.by)} نقلّك عميل`;
  }
}
export const noticeText = (e: NoticeEvent) => line(e).slice(0, NOTICE_TEXT_MAX);

/** The page a notice opens. */
export function noticeHref(kind: NoticeKindValue, refId: string | null): string {
  if (kind === "HOLD_ENDED") return "/sales/holds";
  const section = kind === "CLIENT_RECEIVED" ? "/sales/clients" : "/sales/offers";
  return refId ? `${section}/${refId}` : section;
}

/** Whether a hold's end is news to its holder: not one they ended or confirmed, nor one ended with their own account. */
export function holdEndNotice(hold: { salesAccountId: string }, end: { status: string; releaseReason?: HoldReleaseReasonValue; releasedById?: string }): boolean {
  return end.status === "RELEASED" && end.releaseReason !== "ACCOUNT_DISABLED" && end.releasedById !== hold.salesAccountId;
}

/** A hold is about to end in its last 6 hours… */
export const SOON_MS = 6 * 3_600_000;
/** …or in its last quarter, when that is less (a launch day's hold of a few hours isn't "soon" from the start). */
export function isSoonHold(hold: { createdAt: Date; expiresAt: Date }, now: Date): boolean {
  const left = hold.expiresAt.getTime() - now.getTime();
  return left > 0 && left <= Math.min(SOON_MS, (hold.expiresAt.getTime() - hold.createdAt.getTime()) / 4);
}
