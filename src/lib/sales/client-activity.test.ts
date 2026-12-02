import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateTimeUi } from "@/lib/format";
import { unpackText } from "./bilingual";
import { activityLine, describeActivity } from "./client-activity";

// Unit labels are Latin ("B1 · 101"): the stored line isolates them (U+2068 … U+2069) so it reads in order.
const unit = { unit: "B1 · 101", project: "ريفان" };
const on = "\u2068B1 · 101\u2069 في \u2068ريفان\u2069";

test("offers: issued, waiting, approved, rejected, cancelled and shared", () => {
  assert.deepEqual(activityLine({ type: "OFFER_ISSUED", ...unit }), { kind: "OFFER", text: `طلع عرض سعر على ${on}` });
  assert.deepEqual(activityLine({ type: "OFFER_PENDING", ...unit }), { kind: "OFFER", text: `عرض سعر على ${on} مستني موافقة قائد الفريق` });
  assert.deepEqual(activityLine({ type: "OFFER_APPROVED", ...unit }), { kind: "OFFER", text: `اتوافق على خصم عرض ${on} والعرض طلع` });
  assert.deepEqual(activityLine({ type: "OFFER_REJECTED", ...unit }), { kind: "OFFER", text: `اترفض خصم عرض ${on}` });
  assert.deepEqual(activityLine({ type: "OFFER_CANCELLED", ...unit }), { kind: "OFFER", text: `اتلغى عرض ${on}` });
  assert.deepEqual(activityLine({ type: "OFFER_SHARED", channel: "WHATSAPP", ...unit }), { kind: "OFFER", text: `عرض ${on} اتبعت على واتساب` });
  assert.equal(activityLine({ type: "OFFER_SHARED", channel: "DEVICE", ...unit }).text, `عرض ${on} اتبعت من الموبايل`);
  assert.equal(activityLine({ type: "OFFER_SHARED", channel: "EMAIL", ...unit }).text, `عرض ${on} اتبعت على الإيميل`);
  assert.equal(activityLine({ type: "OFFER_SHARED", channel: "TELEGRAM", ...unit }).text, `عرض ${on} اتبعت على تليجرام`);
});

test("holds: placed until when, confirmed, and every way one ends", () => {
  const until = new Date("2026-11-27T10:00:00Z");
  assert.deepEqual(activityLine({ type: "HOLD_PLACED", until, ...unit }), { kind: "HOLD", text: `حجز مؤقت على ${on} لحد ${formatDateTimeUi(until, "ar")}` });
  assert.deepEqual(activityLine({ type: "HOLD_CONVERTED", ...unit }), { kind: "HOLD", text: `الحجز على ${on} اتأكد: الوحدة بقت محجوزة` });
  assert.equal(activityLine({ type: "HOLD_RELEASED", reason: "EXPIRED", ...unit }).text, `الحجز على ${on} خلص وقته من غير تأكيد`);
  assert.equal(activityLine({ type: "HOLD_RELEASED", reason: "CANCELLED", ...unit }).text, `الحجز على ${on} اتلغى`);
  assert.equal(activityLine({ type: "HOLD_RELEASED", reason: "PORTAL_STATUS_CHANGE", ...unit }).text, `الحجز على ${on} اتلغى: الشركة غيّرت حالة الوحدة`);
});

test("comparisons, notes, stages and transfers", () => {
  assert.deepEqual(activityLine({ type: "COMPARISON_CREATED", units: 3 }), { kind: "COMPARISON", text: "اتعملت مقارنة بين ٣ وحدات" });
  assert.deepEqual(activityLine({ type: "COMPARISON_SHARED", units: 2 }), { kind: "COMPARISON", text: "المقارنة بين وحدتين اتبعتت على واتساب" });
  assert.deepEqual(activityLine({ type: "NOTE", text: "  هيرد بكرة  " }), { kind: "NOTE", text: "هيرد بكرة" });
  assert.deepEqual(activityLine({ type: "STAGE", from: "NEW", to: "NEGOTIATING" }), { kind: "STAGE", text: "المرحلة اتغيّرت من «جديد» لـ «بنتفاوض»" });
  assert.deepEqual(activityLine({ type: "TRANSFER", from: "أحمد", to: "سارة" }), { kind: "TRANSFER", text: "العميل اتنقل من \u2068أحمد\u2069 لـ \u2068سارة\u2069" });
});

test("a line never passes the column's 2000 characters", () => {
  assert.equal(describeActivity({ type: "NOTE", text: "x".repeat(2500) }).text.length, 2000);
});

test("a stored line carries both languages and reads in the reader's", () => {
  const stored = describeActivity({ type: "OFFER_ISSUED", ...unit });
  assert.equal(unpackText(stored.text, "ar"), `طلع عرض سعر على ${on}`);
  assert.equal(unpackText(stored.text, "en"), `Made a price offer on ${on.replace(" في ", " in ")}`);
  // A line written before both were stored is Arabic only, and shown as it is in either language.
  assert.equal(unpackText("طلع عرض قديم", "en"), "طلع عرض قديم");
  // A typed note is stored as typed.
  assert.equal(describeActivity({ type: "NOTE", text: "  hello  " }).text, "hello");
});
