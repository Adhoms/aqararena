import assert from "node:assert/strict";
import { test } from "node:test";
import { cairoDate } from "@/lib/catalog/schedule";
import { cairoDayEnd, fromCairoLocal, toCairoLocal } from "./cairo-time";

test("a datetime-local value is read and written on Cairo's clock, winter and summer", () => {
  assert.equal(fromCairoLocal("2026-01-15T10:30")?.toISOString(), "2026-01-15T08:30:00.000Z");
  assert.equal(fromCairoLocal("2026-07-15T10:30")?.toISOString(), "2026-07-15T07:30:00.000Z");
  assert.equal(toCairoLocal(new Date("2026-01-15T08:30:00Z")), "2026-01-15T10:30");
  assert.equal(toCairoLocal(new Date("2026-07-15T21:30:00Z")), "2026-07-16T00:30");
});

test("a time that isn't one, or doesn't exist that day, reads as null", () => {
  // 00:30 on Friday 24 April 2026 is skipped: the clocks jump from 00:00 to 01:00.
  for (const bad of ["", "tomorrow", "2026-01-15", "2026-13-01T10:00", "2026-02-30T10:00", "2026-01-15T24:00", "2026-04-24T00:30"]) {
    assert.equal(fromCairoLocal(bad), null, bad);
  }
});

test("the autumn hour that happens twice reads as its first time", () => {
  // Thursday 29 October 2026: at midnight the clocks go back to 23:00.
  assert.equal(fromCairoLocal("2026-10-29T23:30")?.toISOString(), "2026-10-29T20:30:00.000Z");
});

test("today ends at Cairo's next midnight: 22:00 UTC in winter, 21:00 in summer", () => {
  assert.equal(cairoDayEnd(new Date("2026-01-15T10:00:00Z")).toISOString(), "2026-01-15T22:00:00.000Z");
  assert.equal(cairoDayEnd(new Date("2026-07-15T10:00:00Z")).toISOString(), "2026-07-15T21:00:00.000Z");
  // 23:00 UTC on the 15th is already the 16th in Cairo.
  assert.equal(cairoDayEnd(new Date("2026-01-15T23:00:00Z")).toISOString(), "2026-01-16T22:00:00.000Z");
});

test("on the days the clocks change, today ends when the next Cairo day starts", () => {
  // Thursday 23 April: Friday starts at 22:00 UTC (the clocks jump to 01:00 then).
  assert.equal(cairoDayEnd(new Date("2026-04-23T12:00:00Z")).toISOString(), "2026-04-23T22:00:00.000Z");
  // Thursday 29 October: 21:00 UTC is midnight on summer time, but the clocks go back to 23:00; Friday starts at 22:00 UTC.
  assert.equal(cairoDayEnd(new Date("2026-10-29T12:00:00Z")).toISOString(), "2026-10-29T22:00:00.000Z");
});

test("every day of the year ends exactly where the next Cairo day starts", () => {
  for (let t = Date.UTC(2026, 0, 1, 9); t < Date.UTC(2027, 0, 1); t += 86_400_000) {
    const now = new Date(t);
    const end = cairoDayEnd(now);
    assert.equal(cairoDate(new Date(end.getTime() - 1)), cairoDate(now), now.toISOString());
    assert.notEqual(cairoDate(end), cairoDate(now), now.toISOString());
  }
});

test("seconds and milliseconds (some browsers send them) are accepted and ignored", () => {
  assert.equal(fromCairoLocal("2026-01-15T10:30:00")?.toISOString(), "2026-01-15T08:30:00.000Z");
  assert.equal(fromCairoLocal("2026-01-15T10:30:45")?.toISOString(), "2026-01-15T08:30:00.000Z");
  assert.equal(fromCairoLocal("2026-07-15T10:30:45.123")?.toISOString(), "2026-07-15T07:30:00.000Z");
  for (const bad of ["2026-01-15T10:30:", "2026-01-15T10:30:5", "2026-01-15T10:30:00.", "2026-01-15T10:30:60", "2026-04-24T00:30:00"]) {
    assert.equal(fromCairoLocal(bad), null, bad);
  }
});
