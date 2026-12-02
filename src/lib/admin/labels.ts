import ar from "@/app/[lang]/dictionaries/ar.json";
import en from "@/app/[lang]/dictionaries/en.json";
import type { T } from "@/i18n/ui";
import {
  AMENITIES,
  FINISHING_TYPES,
  INSTALLMENT_FREQUENCIES,
  ORIENTATIONS,
  PHOTO_GROUPS,
  PROJECT_STATUSES,
  PROPERTY_CATEGORIES,
  SUB_TYPES,
  UNIT_AVAILABILITY,
  UNIT_VIEWS,
  ZONE_KINDS,
} from "@/lib/property";

// Labels for the admin dropdowns, in the reader's language, reusing the public site's dictionaries
// where they have them.

export const MEDIA_KINDS = ["IMAGE", "BROCHURE", "MASTER_PLAN", "VIDEO", "VIRTUAL_TOUR", "FLOOR_PLAN_2D", "LAYOUT_SKETCH", "MODEL_3D"] as const;
export type MediaKindValue = (typeof MEDIA_KINDS)[number];

const dictionaries = { ar, en };

/** The dropdown lists, labelled in the reader's language (Arabic ones also show the code, as before). */
export function adminOptions(t: T) {
  const dict = dictionaries[t.locale];
  const opts = <V extends string>(list: readonly V[], labels: Partial<Record<V, string>>) =>
    list.map((value) => ({ value, label: labels[value] ? (t.locale === "ar" ? `${labels[value]} (${value})` : labels[value]!) : value }));

  return {
    categories: opts(PROPERTY_CATEGORIES, dict.categories),
    subTypes: opts(SUB_TYPES, dict.subTypes),
    finishing: opts(FINISHING_TYPES, dict.finishing),
    status: opts(PROJECT_STATUSES, dict.status),
    frequency: opts(INSTALLMENT_FREQUENCIES, dict.frequency),
    amenities: AMENITIES.map((value) => ({ value, label: dict.amenities[value] ?? value })),
    photoGroups: opts(PHOTO_GROUPS, dict.photoGroups),
    availability: UNIT_AVAILABILITY.map((value) => ({ value, label: dict.availability[value] })),
    unitViews: UNIT_VIEWS.map((value) => ({ value, label: dict.unitViews[value] })),
    orientations: ORIENTATIONS.map((value) => ({ value, label: dict.orientations[value] })),
    currency: [
      { value: "EGP", label: t("Egyptian pound", "جنيه مصري") },
      { value: "USD", label: t("US dollar", "دولار أمريكي") },
    ],
    zoneKinds: opts(ZONE_KINDS, {
      RESIDENTIAL: t("Residential", "سكني"),
      VILLAS: t("Villas", "فيلات"),
      GREEN: t("Green spaces", "مساحات خضراء"),
      AMENITY: t("Amenities", "خدمات"),
      COMMERCIAL: t("Commercial", "تجاري"),
      ADMINISTRATIVE: t("Administrative", "إداري"),
    }),
    mediaKinds: opts(MEDIA_KINDS, {
      IMAGE: t("Image", "صورة"),
      BROCHURE: t("PDF brochure", "بروشور PDF"),
      MASTER_PLAN: t("Master plan", "ماستر بلان"),
      VIDEO: t("Video", "فيديو"),
      VIRTUAL_TOUR: t("Virtual tour", "جولة افتراضية"),
      FLOOR_PLAN_2D: t("2D floor plan", "مسقط أفقي"),
      LAYOUT_SKETCH: t("Layout sketch", "رسم توزيع"),
      MODEL_3D: t("3D model", "نموذج ثلاثي الأبعاد"),
    }),
  };
}

export type AdminOptions = ReturnType<typeof adminOptions>;

export const statusLabel = (t: T, s: string) => (dictionaries[t.locale].status as Record<string, string>)[s] ?? s;

/** The currency's name beside a figure's label: "جنيه" / "EGP". */
export const currencyName = (t: T, currency: "EGP" | "USD") => (t.locale === "ar" ? (currency === "USD" ? "دولار" : "جنيه") : currency); // i18n-skip: the Arabic name
