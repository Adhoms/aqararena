import assert from "node:assert/strict";
import { test } from "node:test";
import { OFFER_COPY } from "./offer-copy";
import { bedroomsLine } from "./offer-bedrooms";

test("English: the number, then Bedroom, as the brochure writes it", () => {
  const c = OFFER_COPY.en.brochure.bedrooms;
  assert.equal(bedroomsLine(0, c), "Studio");
  assert.equal(bedroomsLine(1, c), "1 Bedroom");
  assert.equal(bedroomsLine(3, c), "3 Bedroom");
});

test("Arabic: one, two, a few (3–10), many (11 and over)", () => {
  const c = OFFER_COPY.ar.brochure.bedrooms;
  assert.equal(bedroomsLine(0, c), "ستوديو");
  assert.equal(bedroomsLine(1, c), "غرفة نوم واحدة");
  assert.equal(bedroomsLine(2, c), "غرفتين نوم");
  assert.equal(bedroomsLine(4, c), "4 غرف نوم");
  assert.equal(bedroomsLine(12, c), "12 غرفة نوم");
});

test("no count, no line", () => {
  assert.equal(bedroomsLine(null, OFFER_COPY.en.brochure.bedrooms), null);
});
