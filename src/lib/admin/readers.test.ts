import assert from "node:assert/strict";
import { test } from "node:test";
import { AR } from "@/i18n/ui";
import { FormReader } from "./form";
import { FEDDAN_M2, keepLandArea, landFeddanOf, readDeveloper } from "./readers";

/** A developer form with the two names it needs, plus `extra`. */
const developerForm = (extra: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries({ nameAr: "مطور", nameEn: "Developer", ...extra })) data.set(k, v);
  return new FormReader(data, AR);
};

test("a developer's colours are saved as #rrggbb, or left empty", () => {
  const f = developerForm({ brandColor: " #0B3A44 ", accentColor: "" });
  const values = readDeveloper(f);
  assert.ok(f.ok);
  assert.equal(values.brandColor, "#0b3a44");
  assert.equal(values.accentColor, null);
});

test("a colour that isn't one is refused, naming the field", () => {
  const f = developerForm({ brandColor: "teal", accentColor: "#12" });
  readDeveloper(f);
  assert.equal(f.ok, false);
  assert.deepEqual(Object.keys(f.errors).sort(), ["accentColor", "brandColor"]);
});

/** What the form posts for a stored area, read back. */
const resaved = (m2: number) => Math.round(landFeddanOf(m2) * FEDDAN_M2 * 100) / 100;

test("a save that doesn't touch the land area keeps it exactly", () => {
  assert.notEqual(resaved(357071), 357071, "the rounding through feddans would move it");
  assert.equal(keepLandArea(resaved(357071), 357071), 357071);
  assert.equal(keepLandArea(resaved(840166), 840166), 840166);
});

test("a new area, an emptied one and one not in the sheet are saved as given", () => {
  assert.equal(keepLandArea(420083, 357071), 420083);
  assert.equal(keepLandArea(null, 357071), null);
  assert.equal(keepLandArea(undefined, 357071), undefined);
  assert.equal(keepLandArea(420083, null), 420083);
});
