import { paymentBreakdown } from "@/lib/catalog/payment";
import { UNITS_NOUN, countAr, formatMoney } from "@/lib/format";
import type { Currency, SubType } from "@/lib/property";
import { SITE_URL } from "@/lib/site";
import { planLabel, type SalesPlan } from "./budget";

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

/** One plan of a unit, as compared: the first payment and, with installments, the monthly figure (an average on a custom schedule). */
export type ComparisonPlan = { name: string; cash: boolean; custom: boolean; down: number; monthly: number | null; years: number };

/** One unit as a comparison freezes it. */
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
  /** The unit's price in its project's currency. */
  price: number;
  currency: Currency;
  plans: ComparisonPlan[];
};

export const COMPARISON_SNAPSHOT_VERSION = 1;

/** Everything a comparison shows, as of when it was made (Comparison.snapshot). */
export type ComparisonSnapshot = {
  v: typeof COMPARISON_SNAPSHOT_VERSION;
  developer: { nameAr: string; logoUrl: string | null; hotline: string | null };
  salesperson: { nameAr: string; phone: string; whatsapp: string | null; email: string | null };
  units: ComparisonUnit[];
};

/** Each plan's figures on this price, from catalog/payment.ts (the calculator and offers use the same), whole pounds or dollars. */
export function planFigures(price: number, plans: SalesPlan[]): ComparisonPlan[] {
  return plans.map((p) => {
    const b = paymentBreakdown(price, p);
    return {
      name: planLabel(p),
      cash: b.cash,
      custom: b.custom,
      down: Math.round(b.down),
      monthly: b.cash || b.installmentsTotal <= 0 ? null : Math.round(b.monthly),
      years: p.years,
    };
  });
}

/** A stored snapshot, or null when it isn't one this code can read. */
export function asComparisonSnapshot(json: unknown): ComparisonSnapshot | null {
  if (!json || typeof json !== "object") return null;
  const s = json as Partial<ComparisonSnapshot>;
  if (s.v !== COMPARISON_SNAPSHOT_VERSION || !Array.isArray(s.units) || s.units.length < COMPARE_MIN || !s.developer || !s.salesperson) return null;
  return s as ComparisonSnapshot;
}

/** The client's link to a comparison. */
export const comparisonUrl = (token: string) => `${SITE_URL}/c/${token}`;

/** The WhatsApp message: each unit and its price. The link goes on its own line after it (share.ts whatsappShareUrl). */
export function comparisonMessage(units: Pick<ComparisonUnit, "label" | "project" | "price" | "currency">[]): string {
  return [
    `مقارنة بين ${countAr(units.length, UNITS_NOUN)}:`,
    ...units.map((u) => `• ${u.label}، ${u.project}: ${formatMoney(u.price, "ar", u.currency)}`),
    "التفاصيل وخطط السداد على الرابط:",
  ].join("\n");
}
