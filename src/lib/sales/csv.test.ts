import assert from "node:assert/strict";
import { test } from "node:test";
import { CLIENT_CSV_HEADER, CSV_BOM, clientsCsv, csvCell, cutRow, sheetPhone, toCsv } from "./csv";

test("a cell that could run as a formula gets a leading apostrophe", () => {
  assert.equal(csvCell("=SUM(A1:A9)"), "'=SUM(A1:A9)");
  assert.equal(csvCell("+201012345678"), "'+201012345678");
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell("\tx"), "'\tx");
  assert.equal(csvCell("\rx"), "\"'\rx\"", "a carriage return is also quoted");
  assert.equal(csvCell("a=b"), "a=b", "only the first character counts");
  for (const wide of ["\uFF1D", "\uFF0B", "\uFF0D", "\uFF20"]) assert.equal(csvCell(`${wide}1+1`), `'${wide}1+1`, "full-width = + - @");
});

test("cells with a comma, a quote or a line break are quoted, quotes doubled", () => {
  assert.equal(csvCell("أحمد، علي"), "أحمد، علي", "the Arabic comma is not a separator");
  assert.equal(csvCell("a,b"), "\"a,b\"");
  assert.equal(csvCell("say \"hi\""), "\"say \"\"hi\"\"\"");
  assert.equal(csvCell("two\nlines"), "\"two\nlines\"");
  assert.equal(csvCell("=1,2"), "\"'=1,2\"");
  assert.equal(csvCell("x;=1+1"), '"x;=1+1"', "a semicolon too: Excel splits on it in some regions, and the rest would run");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(42), "42");
});

test("a file: UTF-8 byte-order mark first, CRLF lines, a CRLF at the end", () => {
  assert.equal(CSV_BOM, "\uFEFF");
  assert.equal(toCsv(["a", "b"], [["1", null]]), "\uFEFFa,b\r\n1,\r\n");
});

test("a phone is text a spreadsheet keeps: spaces in it, no + and no apostrophe", () => {
  for (const typed of ["01012345678", "+20 101 234 5678", "00201012345678", "1012345678"]) assert.equal(sheetPhone(typed), "010 1234 5678", typed);
  assert.equal(sheetPhone("+971 50 123 4567"), "00971 50 123 4567");
  assert.equal(sheetPhone("+1 202 555 0123"), "001 202 555 0123");
  assert.equal(sheetPhone("+44 20 7946 0958"), "0044 207 946 0958");
  assert.equal(sheetPhone("02 2345 6789"), "0020 22 345 6789", "a Cairo landline");
  assert.equal(sheetPhone("12"), "12", "not a number: its digits");
  assert.equal(sheetPhone(null), "");
  for (const typed of ["+96512345678", "+7 901 234 56 78", "+86 138 0013 8000", "+201012345678"]) assert.match(csvCell(sheetPhone(typed)), /^0[\d]* [\d ]*\d{4}$/, typed);
});

test("a file cut at its limit says so in a last row", () => {
  const row = { name: "أ", phone: null, email: null, stage: "NEW" as const, nextFollowUpAt: null, createdAt: new Date("2026-11-24T10:00:00Z"), owner: { nameAr: "سارة" } };
  const lines = clientsCsv([row, row], true).trimEnd().split("\r\n");
  assert.equal(lines.length, 4);
  assert.equal(lines[3], cutRow(2));
  assert.equal(clientsCsv([row, row]).trimEnd().split("\r\n").length, 3);
});

test("the team's clients: owner, stage, phone, email, next follow-up and created date on Cairo's clock", () => {
  const csv = clientsCsv([
    {
      name: "أحمد علي",
      phone: "+20 101 234 5678",
      email: null,
      stage: "NEGOTIATING",
      nextFollowUpAt: new Date("2026-11-26T09:00:00Z"),
      createdAt: new Date("2026-11-24T23:30:00Z"),
      owner: { nameAr: "سارة" },
    },
  ]);
  const [header, row] = csv.slice(1).split("\r\n");
  assert.equal(header, CLIENT_CSV_HEADER.join(","));
  assert.equal(row, "أحمد علي,سارة,بنتفاوض,010 1234 5678,,2026-11-26 11:00,2026-11-25");
});
