import { cairoDate } from "@/lib/catalog/schedule";
import { formatCountUi } from "@/lib/format";
import { toCairoLocal } from "./cairo-time";
import { AR, type T } from "@/i18n/ui";
import { phoneKey, stageLabel, type ClientStageValue } from "./clients";
import { normalizePhone } from "./fields";

// A team lead's export of the team's clients (spec section 9; phase-4 decision 8), as pure functions.

/** Excel reads a UTF-8 file as UTF-8 (Arabic included) only when it starts with a byte-order mark. */
export const CSV_BOM = "\uFEFF";

/**
 * One cell. A value starting with = + - @ (or their full-width forms, which Excel reads the same in some
 * regions), a tab or a carriage return could run as a formula in Excel or Sheets (CSV injection), so it
 * gets a leading apostrophe. A cell with a comma, a semicolon (the
 * separator Excel uses in some regions, which would split the cell there), a quote or a line
 * break is quoted, its quotes doubled.
 */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/.test(s)) s = `'${s}`;
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A whole file: the mark, then one CRLF-ended line per row. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return CSV_BOM + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Country codes of two digits; 1 and 7 have one, the rest three. */
const TWO_DIGIT_CODES = new Set("20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98".split(" "));
const codeLength = (key: string) => (/^[17]/.test(key) ? 1 : TWO_DIGIT_CODES.has(key.slice(0, 2)) ? 2 : 3);

/** A number in groups with spaces: four digits last (so no region's Excel reads it as thousands), threes before. */
function grouped(digits: string): string {
  const head = digits.slice(0, -4);
  const first = head.length % 3;
  return [head.slice(0, first), ...(head.slice(first).match(/.{3}/g) ?? []), digits.slice(-4)].filter(Boolean).join(" ");
}

/**
 * A phone as text a spreadsheet keeps as it is: with spaces, so it isn't turned into a number (losing its
 * leading 0), and never starting with + or an apostrophe. An Egyptian mobile as it is written here
 * (010 1234 5678), any other number with its code after 00 (00971 50 123 4567).
 */
export function sheetPhone(phone: string | null): string {
  if (!phone) return "";
  const key = phoneKey(phone);
  if (!key) return grouped(normalizePhone(phone).replace(/\D/g, ""));
  const mobile = /^20(1\d)(\d{4})(\d{4})$/.exec(key);
  if (mobile) return `0${mobile[1]} ${mobile[2]} ${mobile[3]}`;
  const n = codeLength(key);
  return `00${key.slice(0, n)} ${grouped(key.slice(n))}`;
}

export type ClientExportRow = {
  name: string;
  phone: string | null;
  email: string | null;
  stage: ClientStageValue;
  nextFollowUpAt: Date | null;
  createdAt: Date;
  owner: { nameAr: string };
};

export const clientCsvHeader = (t: T = AR) => [t("Name", "الاسم"), t("Salesperson", "السيلز"), t("Stage", "المرحلة"), t("Mobile", "الموبايل"), t("Email", "الإيميل"), t("Next follow-up", "المتابعة الجاية"), t("Added", "اتضاف")];

/** The last row of a file cut at `n` clients. */
export const cutRow = (n: number, t: T = AR) => t(`The file is incomplete: it has only the first ${formatCountUi(n, "en")} clients, and the rest of the team's clients aren't in it`, `الملف مش كامل: فيه أول ${formatCountUi(n, "ar")} عميل بس، وباقي عملاء الفريق مش فيه`);

/** The team's clients, one row each; times and dates on Cairo's clock. `truncated`: more clients than the file holds, said in a last row. */
export function clientsCsv(rows: ClientExportRow[], truncated = false, t: T = AR): string {
  return toCsv(clientCsvHeader(t), [
    ...rows.map((c) => [
      c.name,
      c.owner.nameAr,
      stageLabel(c.stage, t),
      sheetPhone(c.phone),
      c.email,
      c.nextFollowUpAt ? toCairoLocal(c.nextFollowUpAt).replace("T", " ") : "",
      cairoDate(c.createdAt),
    ]),
    ...(truncated ? [[cutRow(rows.length, t)]] : []),
  ]);
}
