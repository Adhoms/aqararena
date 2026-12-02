import { AR, type T } from "@/i18n/ui";

// Addresses typed with a well-known mistake in the domain (gamil.com). They pass the usual check, and the
// email goes nowhere or to a stranger, so the forms refuse them and say what was probably meant.

const TYPOS: Record<string, string> = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhaoo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "outlok.com": "outlook.com",
  "outloo.com": "outlook.com",
  "outlook.con": "outlook.com",
  "iclod.com": "icloud.com",
  "icloud.con": "icloud.com",
};

/** The domain probably meant, when an address has a well-known mistake in it; null otherwise. */
export function meantDomain(email: string): string | null {
  const domain = email.slice(email.lastIndexOf("@") + 1).trim().toLowerCase();
  return Object.hasOwn(TYPOS, domain) ? TYPOS[domain] : null;
}

/** What is wrong with a typed address, for the form (`pattern`: the form's own check). Null when it looks right. */
export function emailProblem(email: string, pattern: RegExp, t: T = AR): string | null {
  if (!pattern.test(email)) return t("Invalid email address", "بريد إلكتروني غير صالح");
  const meant = meantDomain(email);
  return meant ? t(`Check the email: did you mean ${meant}?`, `راجع الإيميل: قصدك ${meant}؟`) : null;
}
