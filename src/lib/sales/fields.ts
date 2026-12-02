import { AR, type T } from "@/i18n/ui";
import { emailProblem } from "@/lib/email-typo";
import type { FormReader } from "@/lib/admin/form";

// A salesperson's details as typed in the portal ("فريق المبيعات") or on their own profile page.
// The names and numbers here are printed on their offers, so the phone must be dialable.

export const SALES_ROLES = ["AGENT", "LEAD"] as const;
export type SalesRoleValue = (typeof SALES_ROLES)[number];

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic and Persian digits to 0-9, turns ( ) . into spaces, collapses spaces. */
export function normalizePhone(input: string): string {
  return input
    .replace(/[\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(PERSIAN.indexOf(d)))
    .replace(/[().]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const isDialable = (n: string) => /^\+?[\d\s-]+$/.test(n) && n.replace(/\D/g, "").length >= 8 && n.replace(/\D/g, "").length <= 15;

/** Normalises a phone field, records `message` on `name` when it is not dialable, and returns the normalised value. */
function readPhone(f: FormReader, name: "phone" | "whatsapp", raw: string | null, message: string): string | null { // message: already in the reader's language
  if (raw === null) return null;
  const n = normalizePhone(raw);
  if (!isDialable(n)) f.errors[name] ??= message;
  return n;
}

/** Name, phones and email of a salesperson. Used by the portal's sales team page and the salesperson's own profile. */
export function readSalesPerson(f: FormReader) {
  const phone = readPhone(f, "phone", f.text("phone", { required: true, max: 40 }), f.t("Enter a full mobile number", "اكتب رقم موبايل كامل"));
  const whatsapp = readPhone(f, "whatsapp", f.text("whatsapp", { max: 40 }), f.t("Enter a full WhatsApp number", "اكتب رقم واتساب كامل"));
  const email = f.text("email", { max: 200 });
  const wrong = email && emailProblem(email, /^\S+@\S+\.\S+$/, f.t);
  if (wrong) f.errors.email ??= wrong;
  return {
    nameAr: f.requiredText("nameAr", 100),
    nameEn: f.text("nameEn", { max: 100 }),
    phone: phone ?? "",
    whatsapp,
    email,
  };
}

/** A salesperson's role. Used only in the portal, where the company's account sets roles. */
export function readSalesRole(f: FormReader): SalesRoleValue {
  return f.oneOf("role", SALES_ROLES, { required: true }) ?? "AGENT";
}

export const ROLE_LABELS: Record<SalesRoleValue, string> = { AGENT: "سيلز", LEAD: "قائد فريق" }; // i18n-skip: Arabic for the offer; the screens use roleLabel

/** A role in the reader's language (the Arabic table above is what the client's pages use). */
export const roleLabel = (role: SalesRoleValue, t: T = AR) => (role === "LEAD" ? t("Team lead", "قائد فريق") : t("Salesperson", "سيلز"));
