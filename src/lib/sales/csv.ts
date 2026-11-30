import { cairoDate } from "@/lib/catalog/schedule";
import { toCairoLocal } from "./cairo-time";
import { STAGE_LABELS, type ClientStageValue } from "./clients";

// A team lead's export of the team's clients (spec section 9; phase-4 decision 8), as pure functions.

/** Excel reads a UTF-8 file as UTF-8 (Arabic included) only when it starts with a byte-order mark. */
export const CSV_BOM = "\uFEFF";

/**
 * One cell. A value starting with = + - @, a tab or a carriage return could run as a formula in Excel
 * or Sheets (CSV injection), so it gets a leading apostrophe. A cell with a comma, a semicolon (the
 * separator Excel uses in some regions, which would split the cell there), a quote or a line
 * break is quoted, its quotes doubled.
 */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A whole file: the mark, then one CRLF-ended line per row. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return CSV_BOM + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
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

export const CLIENT_CSV_HEADER = ["الاسم", "السيلز", "المرحلة", "الموبايل", "الإيميل", "المتابعة الجاية", "اتضاف"];

/** The team's clients, one row each; times and dates on Cairo's clock. */
export function clientsCsv(rows: ClientExportRow[]): string {
  return toCsv(
    CLIENT_CSV_HEADER,
    rows.map((c) => [
      c.name,
      c.owner.nameAr,
      STAGE_LABELS[c.stage],
      c.phone,
      c.email,
      c.nextFollowUpAt ? toCairoLocal(c.nextFollowUpAt).replace("T", " ") : "",
      cairoDate(c.createdAt),
    ]),
  );
}
