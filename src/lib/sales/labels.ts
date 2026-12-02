import ar from "@/app/[lang]/dictionaries/ar.json";
import en from "@/app/[lang]/dictionaries/en.json";
import { AR, type T } from "@/i18n/ui";
import { SALES_NOUN, UNITS_NOUN, countOneUi, countUi, formatDateTimeUi } from "@/lib/format";
import type { HoldReleaseReasonValue, HoldStatusValue, SalesState } from "./holds";

// Wording for the Sales screens in the reader's language, reusing the public site's dictionaries where
// they have it. `t` comes last and defaults to Arabic, which is what the client's offer and comparison
// pages (always Arabic) call these with; the screens pass the reader's.

const dictionaries = { ar, en };

export const stateLabel = (state: SalesState, t: T = AR): string =>
  ({
    AVAILABLE: dictionaries[t.locale].availability.AVAILABLE,
    HELD: t("Temporarily held", "محجوزة مؤقتًا"),
    RESERVED: dictionaries[t.locale].availability.RESERVED,
    SOLD: dictionaries[t.locale].availability.SOLD,
  })[state];

export const unitLabel = (u: { building: string | null; unitNumber: string | null }, t: T = AR) =>
  [u.building, u.unitNumber].filter(Boolean).join(" · ") || t("Unit without a number", "وحدة بدون رقم");

export const floorLabel = (floor: number | null, t: T = AR) =>
  floor === null ? "—" : floor === 0 ? t("Ground", "أرضي") : floor < 0 ? t("Basement", "بدروم") : String(floor);

const fromDict = (map: Record<string, string>, key: string | null | undefined) => (key ? (map[key] ?? key) : "—");
export const viewLabel = (v: string | null | undefined, t: T = AR) => fromDict(dictionaries[t.locale].unitViews, v);
export const orientationLabel = (v: string | null | undefined, t: T = AR) => fromDict(dictionaries[t.locale].orientations, v);
export const subTypeLabel = (v: string | null | undefined, t: T = AR) => fromDict(dictionaries[t.locale].subTypes, v);

/** One unit's type, singular (the plural `subTypeLabel` names a category, for the filter). */
export function subTypeSingular(v: string | null | undefined, t: T = AR) {
  if (!v) return "—";
  const names: Record<string, string> = {
    APARTMENT: t("Apartment", "شقة"),
    STUDIO: t("Studio", "استوديو"),
    DUPLEX: t("Duplex", "دوبلكس"),
    PENTHOUSE: t("Penthouse", "بنتهاوس"),
    TOWNHOUSE: t("Townhouse", "تاون هاوس"),
    TWIN_HOUSE: t("Twin house", "توين هاوس"),
    VILLA: t("Villa", "فيلا"),
    MANSION: t("Mansion", "قصر"),
    OFFICE: t("Office", "مكتب"),
    CLINIC: t("Clinic", "عيادة"),
    RETAIL: t("Shop", "محل"),
    FOOD_AND_BEVERAGE: t("Restaurant or café", "مطعم أو كافيه"),
    PHARMACY: t("Pharmacy", "صيدلية"),
    BANK: t("Bank", "بنك"),
    CHALET: t("Chalet", "شاليه"),
    CABIN: t("Cabin", "كابينة"),
    SERVICED_APARTMENT: t("Serviced apartment", "شقة فندقية"),
  };
  return names[v] ?? v;
}
export const finishingLabel = (v: string | null | undefined, t: T = AR) => fromDict(dictionaries[t.locale].finishing, v);

/** How a hold ended, for the holds list. */
export function holdOutcome(h: { status: HoldStatusValue; releaseReason: HoldReleaseReasonValue | null }, t: T = AR): string {
  if (h.status === "CONVERTED") return t("Confirmed: the unit is now reserved", "اتأكد: الوحدة بقت محجوزة");
  if (h.status === "RELEASED") {
    const released: Record<HoldReleaseReasonValue, string> = {
      EXPIRED: t("Ran out of time without confirmation", "خلص وقته من غير تأكيد"),
      CANCELLED: t("Cancelled", "اتلغى"),
      PORTAL_STATUS_CHANGE: t("Cancelled: the company changed the unit's status", "اتلغى: الشركة غيّرت حالة الوحدة"),
      ADMIN_STATUS_CHANGE: t("Cancelled: AqarArena changed the unit's status", "اتلغى: AqarArena غيّرت حالة الوحدة"),
      OUT_OF_SALES: t("Cancelled: the unit is no longer offered to the sales team", "اتلغى: الوحدة مبقتش معروضة لفريق المبيعات"),
      ACCOUNT_DISABLED: t("Cancelled: the account was suspended", "اتلغى: الحساب اتوقف"),
    };
    return h.releaseReason ? released[h.releaseReason] : t("Cancelled", "اتلغى");
  }
  return t("Active", "ساري");
}

/** A live hold as the admin and portal unit pages show it: who holds the unit, and until when. */
export type HoldBadge = { expiresAt: Date; salesAccount: { nameAr: string; nameEn?: string | null } };
export const holdText = (hold: HoldBadge | undefined, t: T = AR) =>
  hold && t(`${hold.salesAccount.nameEn?.trim() || hold.salesAccount.nameAr} until ${formatDateTimeUi(hold.expiresAt, "en")}`, `${hold.salesAccount.nameAr} لحد ${formatDateTimeUi(hold.expiresAt, "ar")}`);

/** An import's warning before saving, when the file takes held units out of Sales (or off the market). */
export const holdsLeavingWarning = (units: number, t: T = AR) =>
  units
    ? t(
        `This file takes ${countUi(units, UNITS_NOUN, "en")} that have a temporary hold for the sales team out of sale, and the hold will be cancelled.`,
        `الملف ده هيخرّج من البيع ${countUi(units, UNITS_NOUN, "ar")} عليها حجز مؤقت لفريق المبيعات، والحجز هيتلغي.`,
      )
    : undefined;

/** Added to the question before deleting units with confirmed sales: the sales go with them. */
export const salesGoneNote = (sales: number, t: T = AR) =>
  t(
    `This also permanently removes ${countOneUi(sales, SALES_NOUN, "en")} in AqarArena Sales from "Sales activity".`,
    `ده هيشيل كمان ${countOneUi(sales, SALES_NOUN, "ar")} في AqarArena Sales من «نشاط المبيعات» نهائي.`,
  );
