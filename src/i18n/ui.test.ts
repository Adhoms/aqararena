import assert from "node:assert/strict";
import { test } from "node:test";
import { AR, EN, nameIn, translator, uiLocale } from "./ui";

test("English is the default language of the signed-in screens", () => {
  assert.equal(uiLocale(undefined), "en");
  assert.equal(uiLocale(""), "en");
  assert.equal(uiLocale("fr"), "en");
  assert.equal(uiLocale("ar"), "ar");
  assert.equal(uiLocale("en"), "en");
});

test("t picks the wording for the reader's language", () => {
  assert.equal(EN("Save", "حفظ"), "Save");
  assert.equal(AR("Save", "حفظ"), "حفظ");
  assert.equal(translator("ar").locale, "ar");
  // Anything with two versions, not only text.
  assert.deepEqual(EN([1], [2]), [1]);
});

test("a name typed in both languages shows the English one in English, where there is one", () => {
  assert.equal(nameIn(EN, "ريفان", "Reevan"), "Reevan");
  assert.equal(nameIn(EN, "ريفان", null), "ريفان");
  assert.equal(nameIn(EN, "ريفان", "  "), "ريفان");
  assert.equal(nameIn(AR, "ريفان", "Reevan"), "ريفان");
  assert.equal(nameIn(AR, null, "Reevan"), "Reevan");
  assert.equal(nameIn(EN, null, null), "");
});
