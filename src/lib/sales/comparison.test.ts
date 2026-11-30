import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentBreakdown } from "@/lib/catalog/payment";
import { formatMoney } from "@/lib/format";
import type { SalesPlan } from "./budget";
import {
  COMPARE_MAX,
  asComparisonSnapshot,
  comparisonMessage,
  comparisonUrl,
  parseTray,
  planFigures,
  readUnitIds,
  toggleTray,
  type ComparisonSnapshot,
} from "./comparison";

const A = "cunit0000000000001";
const B = "cunit0000000000002";
const C = "cunit0000000000003";
const D = "cunit0000000000004";
const E = "cunit0000000000005";

test("unit ids from the address or the tray: valid ids, each once, at most four", () => {
  assert.deepEqual(readUnitIds(`${A},${B}`), [A, B]);
  assert.deepEqual(readUnitIds([A, `${B},${A}`]), [A, B], "repeated params, a repeated id");
  assert.deepEqual(readUnitIds(` ${A} , ../x, ${B},,`), [A, B], "spaces and junk");
  assert.deepEqual(readUnitIds([A, B, C, D, E].join(",")), [A, B, C, D]);
  assert.deepEqual(readUnitIds(undefined), []);
  assert.deepEqual(readUnitIds(""), []);
});

test("the tray as stored: JSON of ids; anything else is an empty tray", () => {
  assert.deepEqual(parseTray(JSON.stringify([A, B, A])), [A, B]);
  for (const bad of [null, "", "{", "\"x\"", "{\"a\":1}", "[1,2]"]) assert.deepEqual(parseTray(bad), [], String(bad));
});

test("adding to the tray: in or out; a fifth unit is refused and the tray stays as it was", () => {
  assert.deepEqual(toggleTray([A], B), { ids: [A, B], full: false });
  assert.deepEqual(toggleTray([A, B], A), { ids: [B], full: false });
  const four = [A, B, C, D];
  assert.equal(four.length, COMPARE_MAX);
  assert.deepEqual(toggleTray(four, E), { ids: four, full: true });
  assert.deepEqual(toggleTray(four, D), { ids: [A, B, C], full: false });
});

const plan = (over: Partial<SalesPlan> = {}): SalesPlan => ({
  id: "p1",
  typologyId: null,
  name: { ar: "", en: "" },
  downPaymentPct: 10,
  deliveryPaymentPct: 0,
  years: 8,
  frequency: "MONTHLY",
  ...over,
});

test("each plan's first payment and monthly figure, from the calculator's own math", () => {
  assert.deepEqual(planFigures(4_800_000, [plan()]), [{ name: "10% مقدم · 8 سنين", cash: false, custom: false, down: 480_000, monthly: 45_000, years: 8 }]);
  assert.deepEqual(planFigures(4_800_000, [plan({ years: 0, cashDiscountPct: 10 })]), [{ name: "كاش (خصم 10%)", cash: true, custom: false, down: 4_320_000, monthly: null, years: 0 }]);
  // Paid entirely at contract and handover: no installments, no monthly figure.
  assert.equal(planFigures(4_800_000, [plan({ downPaymentPct: 50, deliveryPaymentPct: 50, years: 3 })])[0].monthly, null);
});

test("a custom schedule's figures are the same as the calculator's and the offer's", () => {
  const stepped = plan({
    downPaymentPct: 10,
    years: 2,
    steps: [
      { monthOffset: 0, pct: 10, kind: "PAYMENT" },
      { monthOffset: 12, pct: 45, kind: "PAYMENT" },
      { monthOffset: 24, pct: 45, kind: "PAYMENT" },
    ],
  });
  const [f] = planFigures(5_000_000, [stepped]);
  const b = paymentBreakdown(5_000_000, stepped);
  assert.equal(f.custom, true);
  assert.equal(f.down, Math.round(b.down));
  assert.equal(f.monthly, Math.round(b.monthly));
});

const snapshot = (units = 2): ComparisonSnapshot => ({
  v: 1,
  developer: { nameAr: "مطور", logoUrl: null, hotline: null },
  salesperson: { nameAr: "سارة", phone: "01000000000", whatsapp: null, email: null },
  units: Array.from({ length: units }, (_, i): ComparisonSnapshot["units"][number] => ({
    id: `u${i}`,
    label: `B1 · 10${i}`,
    project: "ريفان",
    typeCode: "A",
    typeName: null,
    subType: "APARTMENT",
    bedrooms: 3,
    floor: 2,
    view: null,
    buaM2: 150,
    gardenM2: null,
    roofM2: null,
    deliveryYear: 2029,
    price: 5_000_000,
    currency: "EGP",
    plans: [],
  })),
});

test("a stored snapshot is read only when it is one this code knows", () => {
  const s = snapshot();
  assert.equal(asComparisonSnapshot(s), s);
  assert.equal(asComparisonSnapshot({ ...s, v: 2 }), null);
  assert.equal(asComparisonSnapshot(snapshot(1)), null);
  assert.equal(asComparisonSnapshot(null), null);
  assert.equal(asComparisonSnapshot("x"), null);
});

test("the WhatsApp message names each unit and its price; the link follows it", () => {
  const units = [
    { label: "B1 · 101", project: "ريفان", price: 5_000_000, currency: "EGP" as const },
    { label: "V-7", project: "الساحل", price: 250_000, currency: "USD" as const },
  ];
  assert.equal(
    comparisonMessage(units),
    ["مقارنة بين وحدتين:", `• B1 · 101، ريفان: ${formatMoney(5_000_000, "ar", "EGP")}`, `• V-7، الساحل: ${formatMoney(250_000, "ar", "USD")}`, "التفاصيل وخطط السداد على الرابط:"].join("\n"),
  );
  assert.match(comparisonUrl("abc"), /\/c\/abc$/);
});
