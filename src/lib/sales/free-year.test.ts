import assert from "node:assert/strict";
import { test } from "node:test";
import { freeYearEnd, freeYearState } from "./free-year";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("the free year ends a year after the day it starts, on Cairo's calendar", () => {
  assert.equal(iso(freeYearEnd(new Date("2026-12-01T10:00:00Z"))), "2027-12-01");
  assert.equal(iso(freeYearEnd(new Date("2026-12-31T23:30:00Z"))), "2028-01-01", "already the next day in Cairo");
  assert.equal(iso(freeYearEnd(new Date("2028-02-29T10:00:00Z"))), "2029-02-28", "no 29 February that year");
});

test("days left are whole days; the last day still counts, and the day after is over", () => {
  const until = new Date("2027-12-01T00:00:00Z");
  assert.deepEqual(freeYearState(until, new Date("2027-11-01T10:00:00Z")), { over: false, days: 30 });
  assert.deepEqual(freeYearState(until, new Date("2027-12-01T20:00:00Z")), { over: false, days: 0 });
  assert.deepEqual(freeYearState(until, new Date("2027-12-01T22:30:00Z")), { over: true, days: -1 });
  assert.equal(freeYearState(null, new Date()), null);
});
