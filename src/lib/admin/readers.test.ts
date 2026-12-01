import assert from "node:assert/strict";
import { test } from "node:test";
import { FEDDAN_M2, keepLandArea, landFeddanOf } from "./readers";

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
