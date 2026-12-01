import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_VALUE, salePriceOf, salesValue, salesValueBy, type OfferForSale } from "./sale-price";

const NOW = new Date("2026-12-04T10:00:00Z");
const unit = { price: 5_000_000.4, typePrice: 4_000_000, currency: "EGP" as const };
const snapshot = (price: number, currency = "EGP") => ({ v: 1, currency, listPrice: 5_000_000, price, schedule: { rows: [] }, plan: { fingerprint: "x" } });
const offer = (o: Partial<OfferForSale> = {}): OfferForSale => ({
  id: "o1",
  clientId: "c1",
  status: "ISSUED",
  issuedAt: new Date("2026-12-01T10:00:00Z"),
  validUntil: new Date("2026-12-08T10:00:00Z"),
  snapshot: snapshot(4_750_000),
  ...o,
});
const LIST = { price: 5_000_000, currency: "EGP" };

test("a sale takes the net price of the client's offer, in the offer's currency", () => {
  assert.deepEqual(salePriceOf("c1", [offer()], unit, NOW), { price: 4_750_000, currency: "EGP" });
  assert.deepEqual(salePriceOf("c1", [offer({ snapshot: snapshot(90_000, "USD") })], unit, NOW), { price: 90_000, currency: "USD" });
});

test("of several, the latest issued that still counts", () => {
  const older = offer({ id: "o0", issuedAt: new Date("2026-11-30T10:00:00Z"), snapshot: snapshot(4_900_000) });
  const newer = offer({ id: "o2", issuedAt: new Date("2026-12-03T10:00:00Z"), snapshot: snapshot(4_600_000) });
  assert.equal(salePriceOf("c1", [older, newer, offer()], unit, NOW)?.price, 4_600_000);
  assert.equal(salePriceOf("c1", [older, { ...newer, status: "CANCELLED" }], unit, NOW)?.price, 4_900_000);
});

test("an offer that is waiting, cancelled, expired or unreadable doesn't count: the list price now", () => {
  assert.deepEqual(salePriceOf("c1", [], unit, NOW), LIST);
  for (const o of [offer({ status: "PENDING_APPROVAL" }), offer({ status: "CANCELLED" }), offer({ validUntil: NOW }), offer({ snapshot: { v: 99 } })]) {
    assert.deepEqual(salePriceOf("c1", [o], unit, NOW), LIST);
  }
});

test("another client's offer doesn't count, nor one with no client", () => {
  assert.deepEqual(salePriceOf("c2", [offer()], unit, NOW), LIST);
  assert.deepEqual(salePriceOf("c2", [offer({ clientId: null })], unit, NOW), LIST);
});

test("a hold with no client: the offers count only when they are all for one client", () => {
  assert.equal(salePriceOf(null, [offer()], unit, NOW)?.price, 4_750_000);
  assert.deepEqual(salePriceOf(null, [offer(), offer({ id: "o2", clientId: "c2" })], unit, NOW), LIST);
  assert.deepEqual(salePriceOf(null, [offer({ clientId: null })], unit, NOW), LIST);
});

test("without a price of its own the unit takes its type's; with neither, nothing is stored", () => {
  assert.deepEqual(salePriceOf(null, [], { ...unit, price: null }, NOW), { price: 4_000_000, currency: "EGP" });
  assert.equal(salePriceOf(null, [], { ...unit, price: null, typePrice: null }, NOW), null);
});

test("pounds and dollars are totalled apart; sales with no price are counted, not added as zero", () => {
  const groups = [
    { currency: "EGP" as const, total: 4_750_000, sales: 1, by: "a" },
    { currency: "EGP" as const, total: 10_000_000, sales: 2, by: "b" },
    { currency: "USD" as const, total: 90_000, sales: 1, by: "a" },
    { currency: null, total: 0, sales: 3, by: "a" },
    { currency: "EGP" as const, total: 1, sales: 1, by: null },
  ];
  assert.deepEqual(salesValue(groups), { EGP: 14_750_001, USD: 90_000, unpriced: 3 });
  assert.deepEqual(Object.fromEntries(salesValueBy(groups, (g) => g.by)), {
    a: { EGP: 4_750_000, USD: 90_000, unpriced: 3 },
    b: { EGP: 10_000_000, USD: 0, unpriced: 0 },
  });
  assert.deepEqual(salesValue([]), NO_VALUE);
});
