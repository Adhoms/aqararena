import type { Schedule } from "@/lib/catalog/schedule";
import type { Currency, InstallmentFrequency } from "@/lib/property";
import { DELETED_CLIENT_NAME } from "./clients";

// Everything an offer prints, as of issue (spec 7: "the offer keeps its numbers"). Stored as JSON on
// SalesOffer.snapshot; /o/[token], the PDF, the share message and the email read only this. Dates of
// the schedule are not stored: they follow the offer's issue date (an approval re-issues it).

export const SNAPSHOT_VERSION = 1;

export type ZoneBoxSnapshot = { x: number; y: number; w: number; h: number; nameAr: string; nameEn: string };

/** A zone of the master plan with its number in the plan's legend (1, 2, 3… in the developer's order). */
export type ZoneSnapshot = ZoneBoxSnapshot & { n: number };

// The fields marked "missing in offers from before" were added with the brochure layout: an offer issued
// earlier keeps the sheets it had, and a sheet whose data is missing is left out.

export type OfferSnapshot = {
  v: typeof SNAPSHOT_VERSION;
  currency: Currency;
  validityDays: number;
  developer: {
    nameAr: string;
    nameEn: string;
    logoUrl: string | null;
    hotline: string | null;
    website: string | null;
    /** "#rrggbb", or none: AqarArena's own. Missing in offers from before. */
    brandColor?: string | null;
    accentColor?: string | null;
  };
  project: {
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string;
    descriptionAr: string | null;
    descriptionEn: string | null;
    placeAr: string;
    placeEn: string;
    /** "YYYY-MM-DD". */
    deliveryDate: string;
    landFeddan: number | null;
    unitsCount: number | null;
    photo: string | null;
    /** Full-page photos after the cover (offer-photos.ts). Missing in offers from before. */
    gallery?: string[];
    masterPlan: string | null;
    /** The unit's zone, with its number and description. `n` and the descriptions are missing in offers from before. */
    zone: (ZoneBoxSnapshot & { n?: number; descriptionAr?: string | null; descriptionEn?: string | null }) | null;
    /** Every zone of the master plan, for its legend. Missing in offers from before. */
    zones?: ZoneSnapshot[];
  };
  unit: {
    id: string;
    /** Building, then number: "B1 · 101". */
    label: string;
    floor: number | null;
    view: string | null;
    orientation: string | null;
    typeCode: string;
    typeNameAr: string | null;
    typeNameEn: string | null;
    subType: string;
    finishing: string;
    buaM2: number;
    gardenM2: number | null;
    roofM2: number | null;
    terraceM2: number | null;
    bedrooms: number | null;
    bathrooms: number | null;
    floorPlan: string | null;
    /** Whether that plan is the unit type's own, not the whole project's. Missing in offers from before. */
    floorPlanOfType?: boolean;
  };
  plan: {
    nameAr: string | null;
    nameEn: string | null;
    frequency: InstallmentFrequency;
    years: number;
    cash: boolean;
    custom: boolean;
    cashDiscountPct: number | null;
    maintenancePct: number | null;
    /** catalog/schedule.ts planFingerprint: compared with the current plans for «السعر اتغيّر». */
    fingerprint: string;
  };
  /** The unit's price at issue, whole; the offer's discount; the price the schedule is paid on. */
  listPrice: number;
  discountPct: number;
  price: number;
  schedule: Schedule;
  client: { name: string; phone: string | null };
  salesperson: {
    nameAr: string;
    nameEn: string | null;
    phone: string;
    whatsapp: string | null;
    email: string | null;
    /** Missing in offers from before. */
    role?: "AGENT" | "LEAD";
  };
};

/** A stored snapshot, or null when it isn't one this code can read. */
export function asSnapshot(json: unknown): OfferSnapshot | null {
  if (!json || typeof json !== "object") return null;
  const s = json as Partial<OfferSnapshot>;
  if (s.v !== SNAPSHOT_VERSION || typeof s.listPrice !== "number" || typeof s.price !== "number") return null;
  if (!s.schedule || !Array.isArray(s.schedule.rows) || !s.plan || typeof s.plan.fingerprint !== "string") return null;
  return s as OfferSnapshot;
}

/**
 * A stored snapshot with its client erased (a privacy request): the name becomes «عميل محذوف», the phone
 * goes; everything else stays as issued. Works on any stored shape, readable by asSnapshot or not.
 */
export function eraseSnapshotClient(json: unknown): unknown {
  if (!json || typeof json !== "object" || Array.isArray(json)) return json;
  return { ...(json as Record<string, unknown>), client: { name: DELETED_CLIENT_NAME, phone: null } };
}
