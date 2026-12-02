import { hasLocale, type Locale } from "./config";

// The language of the screens people work in: the admin area, AqarArena Sales and the developer
// portal. They have no /ar or /en in their paths: the saved choice (the same cookie the public
// site remembers) decides, and English is the default.

export const UI_DEFAULT_LOCALE: Locale = "en";

export const uiLocale = (saved: string | undefined): Locale => (saved && hasLocale(saved) ? saved : UI_DEFAULT_LOCALE);

/**
 * Picks the wording for the reader's language: t("Save", "حفظ"). English comes first, as the default.
 * Works for anything with two versions (text, JSX, a list); `t.locale` is for numbers, dates and names.
 */
export type T = {
  <V>(en: V, ar: V): V;
  readonly locale: Locale;
};

export function translator(locale: Locale): T {
  const pick = <V>(en: V, ar: V): V => (locale === "ar" ? ar : en);
  return Object.assign(pick, { locale });
}

export const EN = translator("en");
export const AR = translator("ar");

/**
 * A name people typed in both languages, in the reader's: the English one where there is one,
 * otherwise as stored.
 */
export const nameIn = (t: T, ar: string | null | undefined, en: string | null | undefined): string => (t.locale === "en" ? en?.trim() || ar || "" : ar || en?.trim() || "");
