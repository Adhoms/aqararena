import type { Choice } from "@/lib/admin/import/columns";
import { adminOptions } from "@/lib/admin/labels";
import { AR, type T } from "@/i18n/ui";

// The fields a developer fills in the portal, with their labels in the reader's language (so each list is a
// function of `t`). Used by the portal
// editor (to draw the form) and by the admin review page (to label the differences).
// Field keys are the same names the admin forms use, so lib/admin/readers.ts can check them.

export type FieldType = "text" | "textarea" | "number" | "date" | "url" | "image" | "choice" | "choices" | "area" | "schedule";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  choices?: Choice[];
  hint?: string;
  dir?: "ltr";
  /** Grid columns on wide screens (out of 4). */
  span?: 1 | 2 | 4;
};

export const projectFields = (t: T): { title: string; fields: FieldDef[] }[] => {
  const o = adminOptions(t);
  return [
  {
    title: t("Basic details", "البيانات الأساسية"),
    fields: [
      { key: "nameAr", label: t("Project name (Arabic)", "اسم المشروع بالعربية"), type: "text", required: true, span: 2 },
      { key: "nameEn", label: t("Project name (English)", "اسم المشروع بالإنجليزية"), type: "text", required: true, dir: "ltr", span: 2 },
      { key: "areaId", label: t("Area", "المنطقة"), type: "area", required: true },
      { key: "districtAr", label: t("District (Arabic)", "الحي بالعربية"), type: "text" },
      { key: "districtEn", label: t("District (English)", "الحي بالإنجليزية"), type: "text", dir: "ltr" },
      { key: "categories", label: t("Property categories", "أنواع المساحات"), type: "choices", choices: o.categories, span: 4 },
      { key: "descriptionAr", label: t("Description (Arabic)", "الوصف بالعربية"), type: "textarea", span: 2 },
      { key: "descriptionEn", label: t("Description (English)", "الوصف بالإنجليزية"), type: "textarea", dir: "ltr", span: 2 },
    ],
  },
  {
    title: t("Status and dates", "الحالة والمواعيد"),
    fields: [
      { key: "status", label: t("Status", "الحالة"), type: "choice", required: true, choices: o.status },
      { key: "deliveryDate", label: t("Delivery date", "موعد التسليم"), type: "date", required: true },
      { key: "launchDate", label: t("Launch date", "تاريخ الإطلاق"), type: "date" },
      { key: "progressPct", label: t("Construction progress %", "نسبة الإنشاء %"), type: "number" },
      { key: "bookingFee", label: t("Booking amount (project currency)", "مبلغ الحجز (بعملة المشروع)"), type: "number", hint: t("The booking deposit at launch", "مبلغ جدية الحجز عند الإطلاق") },
      { key: "currency", label: t("Currency", "العملة"), type: "choice", required: true, choices: o.currency, hint: t("All the project's prices use this currency", "كل أسعار المشروع بالعملة دي") },
    ],
  },
  {
    title: t("Land and location", "المساحة والموقع"),
    fields: [
      { key: "landFeddan", label: t("Land area (feddan)", "مساحة الأرض (فدان)"), type: "number" },
      { key: "footprintPct", label: t("Built-up share %", "نسبة المباني %"), type: "number", hint: t("The rest is green space", "الباقي مساحات خضراء") },
      { key: "unitsCount", label: t("Number of units", "عدد الوحدات"), type: "number" },
      { key: "latitude", label: t("Latitude", "خط العرض"), type: "number", hint: t("From Google Maps: right-click the location", "من خرائط جوجل: كليك يمين على الموقع") },
      { key: "longitude", label: t("Longitude", "خط الطول"), type: "number" },
      { key: "masterPlanUrl", label: t("Master plan image", "صورة الماستر بلان"), type: "image", span: 4 },
      { key: "amenities", label: t("Amenities", "الخدمات"), type: "choices", choices: o.amenities, span: 4 },
    ],
  },
];
};

export const typologyFields = (t: T): FieldDef[] => {
  const o = adminOptions(t);
  return [
  { key: "code", label: t("Code", "الكود"), type: "text", required: true, dir: "ltr", hint: t("For example A-150", "مثل A-150") },
  { key: "subType", label: t("Type", "النوع"), type: "choice", required: true, choices: o.subTypes },
  { key: "category", label: t("Category", "الفئة"), type: "choice", required: true, choices: o.categories },
  { key: "finishing", label: t("Finishing", "التشطيب"), type: "choice", required: true, choices: o.finishing },
  { key: "buaM2", label: t("Area (m²)", "المساحة (م²)"), type: "number", required: true },
  { key: "priceFrom", label: t("Price from (project currency)", "السعر يبدأ من (بعملة المشروع)"), type: "number", required: true },
  { key: "bedrooms", label: t("Bedrooms", "غرف النوم"), type: "number" },
  { key: "bathrooms", label: t("Bathrooms", "الحمامات"), type: "number" },
  { key: "gardenM2", label: t("Garden (m²)", "حديقة (م²)"), type: "number" },
  { key: "roofM2", label: t("Roof (m²)", "روف (م²)"), type: "number" },
  { key: "nameAr", label: t("Model name (Arabic)", "اسم النموذج بالعربية"), type: "text" },
  { key: "nameEn", label: t("Model name (English)", "اسم النموذج بالإنجليزية"), type: "text", dir: "ltr" },
];
};

export const planFields = (t: T): FieldDef[] => {
  const o = adminOptions(t);
  return [
  { key: "downPaymentPct", label: t("Down payment %", "المقدم %"), type: "number", hint: t("Required when there is no custom schedule", "مطلوب لو مفيش جدول مخصص") },
  { key: "years", label: t("Number of years", "عدد السنوات"), type: "number", hint: t("0 = cash. Required when there is no custom schedule", "0 = كاش. مطلوب لو مفيش جدول مخصص") },
  { key: "frequency", label: t("Instalments", "الأقساط"), type: "choice", required: true, choices: o.frequency },
  // The editor draws this one with its live check and its help (components/admin/schedule-field.tsx).
  { key: "steps", label: t("Custom payment schedule", "جدول سداد مخصص"), type: "schedule", dir: "ltr", span: 4 },
  { key: "deliveryPaymentPct", label: t("Delivery payment %", "دفعة الاستلام %"), type: "number" },
  { key: "cashDiscountPct", label: t("Cash discount %", "خصم الكاش %"), type: "number" },
  { key: "maintenancePct", label: t("Maintenance deposit %", "وديعة الصيانة %"), type: "number" },
  { key: "garageFee", label: t("Garage (project currency)", "الجراج (بعملة المشروع)"), type: "number" },
  { key: "clubFee", label: t("Club (project currency)", "النادي (بعملة المشروع)"), type: "number" },
  { key: "validUntil", label: t("Valid until", "ساري حتى"), type: "date" },
  { key: "typologyCode", label: t("Applies to model", "يخص نموذج"), type: "text", dir: "ltr", hint: t("The model's code, or empty for all models", "كود النموذج، أو فاضي لكل النماذج") },
  { key: "nameAr", label: t("Plan name (Arabic)", "اسم النظام بالعربية"), type: "text" },
  { key: "nameEn", label: t("Plan name (English)", "اسم النظام بالإنجليزية"), type: "text", dir: "ltr" },
];
};

export const distanceFields = (t: T): FieldDef[] => {
  return [
  { key: "placeAr", label: t("Place (Arabic)", "المكان بالعربية"), type: "text", required: true },
  { key: "placeEn", label: t("Place (English)", "المكان بالإنجليزية"), type: "text", required: true, dir: "ltr" },
  { key: "minutes", label: t("Distance by car (minutes)", "المسافة بالسيارة (دقيقة)"), type: "number", required: true },
];
};

export const profileFields = (t: T): { title: string; fields: FieldDef[] }[] => {
  return [
  {
    title: t("Company details", "بيانات الشركة"),
    fields: [
      { key: "nameAr", label: t("Name (Arabic)", "الاسم بالعربية"), type: "text", required: true, span: 2 },
      { key: "nameEn", label: t("Name (English)", "الاسم بالإنجليزية"), type: "text", required: true, dir: "ltr", span: 2 },
      { key: "foundedYear", label: t("Year founded", "سنة التأسيس"), type: "number" },
      { key: "logoUrl", label: t("Logo", "الشعار"), type: "image", span: 4 },
      { key: "brandColor", label: t("Primary colour", "اللون الأساسي"), type: "text", dir: "ltr", span: 2, hint: t("The colour of the price offers' cover, like #0B3A44", "لون غلاف عروض الأسعار، مثل #0B3A44") },
      { key: "accentColor", label: t("Accent colour", "اللون المميّز"), type: "text", dir: "ltr", span: 2, hint: t("The colour of headings and figures in the offer, like #C9A36B", "لون العناوين والأرقام في العرض، مثل #C9A36B") },
      { key: "aboutAr", label: t("About (Arabic)", "نبذة بالعربية"), type: "textarea", span: 2 },
      { key: "aboutEn", label: t("About (English)", "نبذة بالإنجليزية"), type: "textarea", dir: "ltr", span: 2 },
    ],
  },
  {
    title: t("Official contact numbers", "أرقام التواصل الرسمية"),
    fields: [
      { key: "hotline", label: t("Hotline", "الخط الساخن"), type: "text", dir: "ltr" },
      { key: "salesPhone", label: t("Sales phone", "هاتف المبيعات"), type: "text", dir: "ltr" },
      { key: "whatsapp", label: t("WhatsApp", "واتساب"), type: "text", dir: "ltr" },
      { key: "email", label: t("Email", "البريد الإلكتروني"), type: "text", dir: "ltr" },
      { key: "website", label: t("Website", "الموقع الإلكتروني"), type: "url", span: 2 },
      { key: "hqAddressAr", label: t("Head office address (Arabic)", "عنوان المقر بالعربية"), type: "text", span: 2 },
      { key: "hqAddressEn", label: t("Head office address (English)", "عنوان المقر بالإنجليزية"), type: "text", dir: "ltr", span: 2 },
    ],
  },
];
};

/** Media kinds a developer can upload, labelled in the reader's language. */
export const portalMediaKinds = (t: T) =>
  adminOptions(t)
    .mediaKinds.filter((k) => ["IMAGE", "FLOOR_PLAN_2D", "MASTER_PLAN", "LAYOUT_SKETCH", "BROCHURE", "VIDEO"].includes(k.value))
    .map((k) => ({ value: k.value, label: k.label.split(" (")[0] }));
export const portalPhotoGroups = (t: T) => adminOptions(t).photoGroups.map((g) => ({ value: g.value, label: g.label.split(" (")[0] }));

export const allProjectFields = (t: T) => projectFields(t).flatMap((s) => s.fields);
export const allProfileFields = (t: T) => profileFields(t).flatMap((s) => s.fields);

/** The fields' keys: the same in every language. */
export const PROJECT_KEYS = allProjectFields(AR).map((f) => f.key);
export const PROFILE_KEYS = allProfileFields(AR).map((f) => f.key);
export const TYPOLOGY_KEYS = typologyFields(AR).map((f) => f.key);
export const PLAN_KEYS = planFields(AR).map((f) => f.key);
export const DISTANCE_KEYS = distanceFields(AR).map((f) => f.key);
