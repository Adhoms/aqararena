import assert from "node:assert/strict";
import { test } from "node:test";
import { holdEndNotice, isSoonHold, noticeHref, noticeTextAr, SOON_MS } from "./notices";

const subject = { unit: "B1 · 101", project: "ريفان" };
const HOUR = 3_600_000;
/** The text without its isolation marks. */
const plain = (s: string) => s.replace(/[\u2068\u2069]/g, "");

test("each notice says what happened, to which unit, and by whom", () => {
  assert.equal(
    plain(noticeTextAr({ kind: "OFFER_PENDING", ...subject, by: "منى", discountPct: 2.5 })),
    "عرض منى على B1 · 101 في ريفان مستني موافقتك: خصم 2.5%",
  );
  assert.equal(plain(noticeTextAr({ kind: "OFFER_APPROVED", ...subject, by: "كريم" })), "كريم وافق على عرضك على B1 · 101 في ريفان، وتقدر تبعته دلوقتي");
  assert.equal(plain(noticeTextAr({ kind: "OFFER_REJECTED", ...subject, by: "كريم" })), "كريم رفض خصم عرضك على B1 · 101 في ريفان");
  assert.equal(plain(noticeTextAr({ kind: "OFFER_CANCELLED", ...subject, by: "كريم" })), "كريم لغى عرضك على B1 · 101 في ريفان");
  assert.equal(plain(noticeTextAr({ kind: "CLIENT_RECEIVED", by: "كريم" })), "كريم نقلّك عميل");
  assert.equal(plain(noticeTextAr({ kind: "HOLD_ENDED", ...subject, reason: "EXPIRED" })), "حجزك على B1 · 101 في ريفان خلص وقته من غير تأكيد");
  assert.equal(plain(noticeTextAr({ kind: "HOLD_ENDED", ...subject, reason: "CANCELLED", by: "كريم" })), "كريم لغى حجزك على B1 · 101 في ريفان");
  assert.equal(plain(noticeTextAr({ kind: "HOLD_ENDED", ...subject, reason: "PORTAL_STATUS_CHANGE" })), "حجزك على B1 · 101 في ريفان اتلغى: الشركة غيّرت حالة الوحدة");
});

test("a text longer than its column is cut", () => {
  assert.equal(noticeTextAr({ kind: "OFFER_CANCELLED", unit: "x".repeat(900), project: "y", by: "z" }).length, 500);
});

test("a notice opens what it is about", () => {
  assert.equal(noticeHref("OFFER_PENDING", "abc"), "/sales/offers/abc");
  assert.equal(noticeHref("OFFER_REJECTED", "abc"), "/sales/offers/abc");
  assert.equal(noticeHref("CLIENT_RECEIVED", "abc"), "/sales/clients/abc");
  assert.equal(noticeHref("HOLD_ENDED", "abc"), "/sales/holds");
  assert.equal(noticeHref("OFFER_PENDING", null), "/sales/offers");
});

test("a hold's end is told to its holder, unless they ended it or their account was off", () => {
  const hold = { salesAccountId: "me" };
  assert.equal(holdEndNotice(hold, { status: "RELEASED", releaseReason: "EXPIRED" }), true);
  assert.equal(holdEndNotice(hold, { status: "RELEASED", releaseReason: "CANCELLED", releasedById: "lead" }), true);
  assert.equal(holdEndNotice(hold, { status: "RELEASED", releaseReason: "CANCELLED", releasedById: "me" }), false);
  assert.equal(holdEndNotice(hold, { status: "RELEASED", releaseReason: "ACCOUNT_DISABLED" }), false);
  assert.equal(holdEndNotice(hold, { status: "CONVERTED" }), false);
});

test("a hold ends soon in its last 6 hours, or its last quarter when it is short", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  const hold = (totalHours: number, leftHours: number) => ({
    createdAt: new Date(now.getTime() - (totalHours - leftHours) * HOUR),
    expiresAt: new Date(now.getTime() + leftHours * HOUR),
  });
  assert.equal(SOON_MS, 6 * HOUR);
  assert.equal(isSoonHold(hold(48, 6), now), true);
  assert.equal(isSoonHold(hold(48, 6.1), now), false);
  assert.equal(isSoonHold(hold(4, 1), now), true);
  assert.equal(isSoonHold(hold(4, 1.1), now), false);
  assert.equal(isSoonHold(hold(48, 0), now), false, "over, not ending soon");
});
