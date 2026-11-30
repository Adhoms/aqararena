import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentBreakdown } from "@/lib/catalog/payment";
import { buildSchedule, planSteps } from "@/lib/catalog/schedule";
import { formatMoney, isolate } from "@/lib/format";
import type { SalesPlan } from "./budget";
import {
  COMPARE_MAX,
  asComparisonSnapshot,
  comparisonMessage,
  comparisonUrl,
  parseTray,
  planFigures,
  planLines,
  readUnitIds,
  takenMessage,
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

/** Well before handover, unless a test says otherwise. */
const HANDOVER = 30;
const figures = (p: SalesPlan, handover = HANDOVER) => planFigures(4_800_000, [p], handover)[0];
const lines = (p: SalesPlan, handover = HANDOVER) => planLines(figures(p, handover)).map((l) => [l.label, l.value]);

test("a monthly plan: its real installment, said «شهري»", () => {
  assert.deepEqual(figures(plan()), {
    name: "10% مقدم · 8 سنين",
    cash: false,
    average: false,
    down: 480_000,
    installment: 45_000,
    frequency: "MONTHLY",
    monthly: 45_000,
    delivery: 0,
  });
  assert.deepEqual(lines(plan()), [
    ["مقدم", 480_000],
    ["شهري", 45_000],
  ]);
});

test("a plan that isn't monthly: the payment as it is made, then the monthly average", () => {
  for (const [frequency, label, payment] of [
    ["QUARTERLY", "كل ٣ شهور", 135_000],
    ["SEMI_ANNUAL", "كل ٦ شهور", 270_000],
    ["ANNUAL", "كل سنة", 540_000],
  ] as const) {
    const f = figures(plan({ frequency }));
    assert.equal(f.installment, payment);
    assert.equal(f.frequency, frequency);
    assert.deepEqual(lines(plan({ frequency })), [
      ["مقدم", 480_000],
      [label, payment],
      ["متوسط شهري", 45_000],
    ]);
  }
});

test("a cash plan is one payment; a plan paid at contract and handover has no installments", () => {
  assert.deepEqual(figures(plan({ years: 0, cashDiscountPct: 10 })), {
    name: "كاش (خصم 10%)",
    cash: true,
    average: false,
    down: 4_320_000,
    installment: null,
    frequency: null,
    monthly: null,
    delivery: 0,
  });
  assert.deepEqual(lines(plan({ years: 0, cashDiscountPct: 10 })), [["كاش", 4_320_000]]);
  assert.deepEqual(lines(plan({ downPaymentPct: 50, deliveryPaymentPct: 50, years: 3 })), [
    ["مقدم", 2_400_000],
    ["عند الاستلام", 2_400_000],
  ]);
});

test("the delivery payment; on a delivered project it is paid at contract, as in the offer's first row", () => {
  const p = plan({ downPaymentPct: 10, deliveryPaymentPct: 5, frequency: "QUARTERLY" });
  assert.deepEqual(lines(p), [
    ["مقدم", 480_000],
    ["كل ٣ شهور", 127_500],
    ["متوسط شهري", 42_500],
    ["عند الاستلام", 240_000],
  ]);
  const delivered = figures(p, 0);
  assert.equal(delivered.delivery, 0);
  for (const handover of [0, 6, HANDOVER]) {
    const offer = buildSchedule(4_800_000, planSteps({ ...p, steps: [] }, handover), 0, handover);
    assert.equal(figures(p, handover).down, offer.rows[0].amount, `handover in ${handover}`);
  }
});

test("a delivery payment after the last installment is the offer's last row, rounding included", () => {
  // 10% + 5% at handover of a price that doesn't divide evenly; handover two years after the last installment.
  for (const price of [4_999_999, 3_333_337]) {
    const p = plan({ years: 1, deliveryPaymentPct: 5 });
    const offer = buildSchedule(price, planSteps({ ...p, steps: [] }, 36), 0, 36);
    assert.equal(planFigures(price, [p], 36)[0].delivery, offer.rows.at(-1)!.amount, String(price));
  }
  // Nothing between contract and handover: the same last row.
  const p = plan({ downPaymentPct: 33.33, deliveryPaymentPct: 66.67, years: 3 });
  const offer = buildSchedule(4_999_999, planSteps({ ...p, steps: [] }, HANDOVER), 0, HANDOVER);
  assert.equal(planFigures(4_999_999, [p], HANDOVER)[0].delivery, offer.rows.at(-1)!.amount);
  // On an installment's month the row holds both: the delivery share alone.
  assert.equal(planFigures(4_800_000, [plan({ years: 1, deliveryPaymentPct: 5 })], 12)[0].delivery, 240_000);
});

test("a custom schedule that starts after the contract: «أول دفعة», not «مقدم»", () => {
  const steps = (first: number) =>
    plan({
      steps: [
        { monthOffset: first, pct: 20, kind: "PAYMENT" },
        { monthOffset: 24, pct: 80, kind: "PAYMENT" },
      ],
    });
  assert.deepEqual(lines(steps(0))[0], ["مقدم", 960_000]);
  assert.deepEqual(lines(steps(3))[0], ["أول دفعة", 960_000]);
  assert.equal(figures(steps(0)).later, undefined, "only said when it is later");
});

test("a plan without a down payment says so", () => {
  assert.deepEqual(lines(plan({ downPaymentPct: 0 })), [
    ["من غير مقدم", null],
    ["شهري", 50_000],
  ]);
});

test("a custom schedule's figures are the same as the calculator's and the offer's, and its monthly figure an average", () => {
  const stepped = plan({
    downPaymentPct: 10,
    years: 2,
    frequency: "QUARTERLY",
    steps: [
      { monthOffset: 0, pct: 10, kind: "PAYMENT" },
      { monthOffset: 12, pct: 45, kind: "PAYMENT" },
      { monthOffset: 24, pct: 45, kind: "PAYMENT" },
    ],
  });
  const [f] = planFigures(5_000_000, [stepped], HANDOVER);
  const b = paymentBreakdown(5_000_000, stepped);
  assert.equal(f.average, true);
  assert.equal(f.down, Math.round(b.down));
  assert.equal(f.monthly, Math.round(b.monthly));
  assert.equal(f.installment, null);
  assert.equal(f.frequency, null);
  assert.deepEqual(
    planLines(f).map((l) => l.label),
    ["مقدم", "متوسط شهري"],
  );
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
    plans: planFigures(5_000_000, [plan({ frequency: "QUARTERLY" }), plan({ years: 0 })], HANDOVER),
  })),
});

test("a stored snapshot is read only when it is one this code knows", () => {
  const s = snapshot();
  assert.equal(asComparisonSnapshot(s), s);
  assert.notEqual(asComparisonSnapshot(JSON.parse(JSON.stringify(snapshot(4)))), null);
  assert.equal(asComparisonSnapshot({ ...s, v: 2 }), null);
  assert.equal(asComparisonSnapshot(snapshot(1)), null);
  assert.equal(asComparisonSnapshot(snapshot(5)), null, "more than four");
  for (const bad of [null, "x", 1, [], {}]) assert.equal(asComparisonSnapshot(bad), null);
});

test("a snapshot with one broken part is not read at all", () => {
  const s = snapshot();
  const [first, second] = s.units;
  const withUnit = (over: Record<string, unknown>) => ({ ...s, units: [first, { ...second, ...over }] });
  const withPlan = (over: Record<string, unknown>) => withUnit({ plans: [{ ...second.plans[0], ...over }] });
  const broken: Record<string, unknown> = {
    "a null unit": { ...s, units: [first, null] },
    "no label": withUnit({ label: undefined }),
    "a numeric project": withUnit({ project: 5 }),
    "a price as text": withUnit({ price: "5000000" }),
    "a price that isn't finite": withUnit({ price: NaN }),
    "no area": withUnit({ buaM2: null }),
    "a garden as text": withUnit({ gardenM2: "90" }),
    "an unknown currency": withUnit({ currency: "EUR" }),
    "an unknown type": withUnit({ subType: "TENT" }),
    "plans that aren't a list": withUnit({ plans: {} }),
    "a null plan": withUnit({ plans: [null] }),
    "a plan without a name": withPlan({ name: null }),
    "a plan without a first payment": withPlan({ down: undefined }),
    "a later first payment that isn't a yes or no": withPlan({ later: "yes" }),
    "an unknown frequency": withPlan({ frequency: "WEEKLY" }),
    "an installment without its frequency": withPlan({ frequency: null }),
    "no developer": { ...s, developer: undefined },
    "a developer without a name": { ...s, developer: { ...s.developer, nameAr: null } },
    "a salesperson without a phone": { ...s, salesperson: { ...s.salesperson, phone: 10 } },
  };
  for (const [what, json] of Object.entries(broken)) assert.equal(asComparisonSnapshot(json), null, what);
});

test("the WhatsApp message names each unit and its price, names isolated; the link follows it", () => {
  const units = [
    { label: "B1 · 101", project: "ريفان", price: 5_000_000, currency: "EGP" as const },
    { label: "V-7", project: "Palm Hills", price: 250_000, currency: "USD" as const },
  ];
  assert.equal(
    comparisonMessage(units),
    [
      "مقارنة بين وحدتين:",
      `• ${isolate("B1 · 101")}، ${isolate("ريفان")}: ${formatMoney(5_000_000, "ar", "EGP")}`,
      `• ${isolate("V-7")}، ${isolate("Palm Hills")}: ${formatMoney(250_000, "ar", "USD")}`,
      "التفاصيل وخطط السداد على الرابط:",
    ].join("\n"),
  );
  assert.match(comparisonUrl("abc"), /\/c\/abc$/);
});

test("units a client can't take any more are named; held ones are not", () => {
  const row = (label: string, state: "AVAILABLE" | "HELD" | "RESERVED" | "SOLD") => ({ unit: { label }, state });
  assert.equal(takenMessage([row("B1 · 101", "AVAILABLE"), row("B1 · 102", "HELD")]), null);
  assert.equal(takenMessage([row("B1 · 101", "SOLD"), row("B1 · 102", "HELD")]), `${isolate("B1 · 101")} مبقتش متاحة، شيلها من المقارنة`);
  assert.equal(
    takenMessage([row("B1 · 101", "SOLD"), row("V-7", "RESERVED")]),
    `${isolate("B1 · 101")}، ${isolate("V-7")} مبقتش متاحة، شيلها من المقارنة`,
  );
});
