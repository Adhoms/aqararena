import { AR, type T } from "@/i18n/ui";
import { paymentBreakdown } from "@/lib/catalog/payment";
import { buildSchedule, payablePrice, planSteps } from "@/lib/catalog/schedule";
import { UNITS_NOUN, countAr, formatMoney, isolate } from "@/lib/format";
import { INSTALLMENT_FREQUENCIES, isCurrency, isSubType, type Currency, type InstallmentFrequency, type SubType } from "@/lib/property";
import { SITE_URL } from "@/lib/site";
import { planLabel, type SalesPlan } from "./budget";
import type { SalesState } from "./holds";

// Comparisons (spec 5.5; phase-4 decision 6) as pure rules, so they are tested: which unit ids a tray
// or an address may hold, each plan's figures (the calculator's own math, custom schedules included),
// the snapshot a comparison stores, and the WhatsApp message. A comparison freezes its figures when it
// is made; the client's page reads only each unit's availability live.

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;
const ID = /^[a-z0-9]{10,40}$/i;

/** Unit ids as an address or the tray give them ("a,b", or repeated): valid ids, each once, at most four. */
export function readUnitIds(raw: string | string[] | null | undefined): string[] {
  const parts = (Array.isArray(raw) ? raw : [raw ?? ""]).flatMap((s) => s.split(","));
  const ids: string[] = [];
  for (const part of parts) {
    const id = part.trim();
    if (ID.test(id) && !ids.includes(id)) ids.push(id);
    // Stops here however long the rest is: an address or a form can send anything.
    if (ids.length === COMPARE_MAX) break;
  }
  return ids;
}

/** The tray as the browser stores it (a JSON list of ids), by the same rule. Anything unreadable is an empty tray. */
export function parseTray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? readUnitIds(value.filter((x): x is string => typeof x === "string")) : [];
  } catch {
    return [];
  }
}

/** Puts a unit in the tray or takes it out. A fifth unit is refused (`full`) and the tray stays as it was. */
export function toggleTray(ids: string[], id: string): { ids: string[]; full: boolean } {
  if (ids.includes(id)) return { ids: ids.filter((x) => x !== id), full: false };
  if (ids.length >= COMPARE_MAX) return { ids, full: true };
  return { ids: [...ids, id], full: false };
}

/** One plan of a unit as compared, in whole pounds or dollars: what the buyer pays, when and how often. */
export type ComparisonPlan = {
  name: string;
  cash: boolean;
  /** A custom schedule: its payments differ, so only their monthly average is given. */
  average: boolean;
  /** The first payment, as in an offer's first row: at contract (on a delivered project with the delivery payment in it), unless `later`. */
  down: number;
  /** A custom schedule whose first payment is some months after the contract. Absent otherwise. */
  later?: true;
  /** Each equal payment and how often it is made; null on a cash plan, a custom schedule, or without installments. */
  installment: number | null;
  frequency: InstallmentFrequency | null;
  /** The installments spread over every month; null without installments. */
  monthly: number | null;
  /** Paid at handover, when it is still ahead. */
  delivery: number;
};

/** One unit as a comparison freezes it. Never its live state: that is read when it is shown. */
export type ComparisonUnit = {
  id: string;
  /** Building, then number: "B1 · 101". */
  label: string;
  project: string;
  typeCode: string;
  typeName: string | null;
  subType: SubType;
  bedrooms: number | null;
  floor: number | null;
  view: string | null;
  buaM2: number;
  gardenM2: number | null;
  roofM2: number | null;
  deliveryYear: number;
  /** The unit's price in its project's currency, whole. */
  price: number;
  currency: Currency;
  plans: ComparisonPlan[];
};

export const COMPARISON_SNAPSHOT_VERSION = 1;

/** Everything a comparison shows, as of when it was made (Comparison.snapshot). No client data. */
export type ComparisonSnapshot = {
  v: typeof COMPARISON_SNAPSHOT_VERSION;
  developer: { nameAr: string; logoUrl: string | null; hotline: string | null };
  salesperson: { nameAr: string; phone: string; whatsapp: string | null; email: string | null };
  units: ComparisonUnit[];
};

/**
 * Each plan's figures on this price with handover `handoverMonth` months away (0: delivered), from the
 * same math as the calculator and the offers (catalog/payment.ts, catalog/schedule.ts).
 */
export function planFigures(listPrice: number, plans: SalesPlan[], handoverMonth: number): ComparisonPlan[] {
  return plans.map((p) => {
    const price = payablePrice(listPrice, p);
    const name = planLabel(p);
    const none = { installment: null, frequency: null, monthly: null, delivery: 0 };
    if (p.years === 0) return { name, cash: true, average: false, down: price, ...none };
    // The cash discount applies to cash plans only, so `price` is the list price here.
    const b = paymentBreakdown(price, p);
    const monthly = b.installmentsTotal > 0 ? Math.round(b.monthly) : null;
    if (b.custom) {
      const later = (buildSchedule(price, p.steps ?? [], 0, 0).rows[0]?.monthOffset ?? 0) > 0;
      return { name, cash: false, average: true, down: Math.round(b.down), ...(later && { later }), ...none, monthly };
    }
    const steps = planSteps({ ...p, steps: [] }, handoverMonth);
    const rows = buildSchedule(price, steps, 0, handoverMonth).rows;
    // The delivery payment alone in the last row takes the schedule's rounding there, as on the offer.
    const last = rows.at(-1);
    const deliveryLast = p.deliveryPaymentPct > 0 && last?.monthOffset === handoverMonth && steps.filter((s) => s.monthOffset === handoverMonth).length === 1;
    return {
      name,
      cash: false,
      average: false,
      down: rows.find((r) => r.monthOffset === 0)?.amount ?? 0,
      installment: monthly === null ? null : Math.round(b.installment),
      frequency: monthly === null ? null : p.frequency,
      monthly,
      delivery: handoverMonth <= 0 ? 0 : deliveryLast && last ? last.amount : Math.round(b.delivery),
    };
  });
}

const every = (frequency: InstallmentFrequency, t: T): string =>
  ({ MONTHLY: t("Monthly", "شهري"), QUARTERLY: t("Every 3 months", "كل ٣ شهور"), SEMI_ANNUAL: t("Every 6 months", "كل ٦ شهور"), ANNUAL: t("Every year", "كل سنة") })[frequency];

/** A line of a plan as the table shows it; `value` null when the words say it all; `quiet`: an average beside the real payment. */
export type PlanLine = { label: string; value: number | null; quiet?: boolean };

/** A plan's lines. «شهري» only for a payment really made every month; any other plan's monthly figure is «متوسط شهري». */
export function planLines(p: ComparisonPlan, t: T = AR): PlanLine[] {
  if (p.cash) return [{ label: t("Cash", "كاش"), value: p.down }];
  const lines: PlanLine[] = [p.down > 0 ? { label: p.later ? t("First payment", "أول دفعة") : t("Down payment", "مقدم"), value: p.down } : { label: t("No down payment", "من غير مقدم"), value: null }];
  const payment = p.installment !== null && p.frequency !== null;
  if (payment) lines.push({ label: every(p.frequency!, t), value: p.installment });
  if (p.monthly !== null && p.frequency !== "MONTHLY") lines.push({ label: t("Monthly average", "متوسط شهري"), value: p.monthly, quiet: payment });
  if (p.delivery > 0) lines.push({ label: t("On delivery", "عند الاستلام"), value: p.delivery });
  return lines;
}

/** Why a link can't be made of these units now: those reserved or sold, named; null when none is. A temporary hold doesn't stop it. */
export function takenMessage(rows: { unit: { label: string }; state: SalesState }[], t: T = AR): string | null {
  const taken = rows.filter((r) => r.state === "RESERVED" || r.state === "SOLD");
  return taken.length ? t(`${taken.map((r) => isolate(r.unit.label)).join(", ")} ${taken.length === 1 ? "is" : "are"} no longer available, remove ${taken.length === 1 ? "it" : "them"} from the comparison`, `${taken.map((r) => isolate(r.unit.label)).join("، ")} مبقتش متاحة، شيلها من المقارنة`) : null;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const strOrNull = (v: unknown) => v === null || str(v);
const numOrNull = (v: unknown) => v === null || num(v);
const bool = (v: unknown) => typeof v === "boolean";
const frequency = (v: unknown) => (INSTALLMENT_FREQUENCIES as readonly unknown[]).includes(v);

const planOk = (p: unknown) =>
  obj(p) &&
  str(p.name) &&
  bool(p.cash) &&
  bool(p.average) &&
  num(p.down) &&
  (p.later === undefined || p.later === true) &&
  numOrNull(p.monthly) &&
  num(p.delivery) &&
  (p.installment === null ? p.frequency === null : num(p.installment) && frequency(p.frequency));

const unitOk = (u: unknown) =>
  obj(u) &&
  [u.id, u.label, u.project, u.typeCode].every(str) &&
  [u.typeName, u.view].every(strOrNull) &&
  [u.buaM2, u.deliveryYear, u.price].every(num) &&
  [u.bedrooms, u.floor, u.gardenM2, u.roofM2].every(numOrNull) &&
  isSubType(u.subType) &&
  isCurrency(u.currency) &&
  Array.isArray(u.plans) &&
  u.plans.every(planOk);

/** A stored snapshot, or null when any part of it isn't what this code can show. */
export function asComparisonSnapshot(json: unknown): ComparisonSnapshot | null {
  if (!obj(json) || json.v !== COMPARISON_SNAPSHOT_VERSION) return null;
  const { developer: d, salesperson: s, units } = json;
  if (!obj(d) || !str(d.nameAr) || !strOrNull(d.logoUrl) || !strOrNull(d.hotline)) return null;
  if (!obj(s) || !str(s.nameAr) || !str(s.phone) || !strOrNull(s.whatsapp) || !strOrNull(s.email)) return null;
  if (!Array.isArray(units) || units.length < COMPARE_MIN || units.length > COMPARE_MAX || !units.every(unitOk)) return null;
  return json as unknown as ComparisonSnapshot;
}

/** The client's link to a comparison. */
export const comparisonUrl = (token: string) => `${SITE_URL}/c/${token}`;

/** The WhatsApp message: each unit and its price. The link goes on its own line after it (share.ts whatsappShareUrl). */
// The message goes to the client, in Arabic.
export function comparisonMessage(units: Pick<ComparisonUnit, "label" | "project" | "price" | "currency">[]): string {
  return [
    `مقارنة بين ${countAr(units.length, UNITS_NOUN)}:`, // i18n-skip: to the client
    ...units.map((u) => `• ${isolate(u.label)}، ${isolate(u.project)}: ${formatMoney(u.price, "ar", u.currency)}`),
    "التفاصيل وخطط السداد على الرابط:", // i18n-skip: to the client
  ].join("\n");
}
