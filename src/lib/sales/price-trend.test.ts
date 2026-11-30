import assert from "node:assert/strict";
import { test } from "node:test";
import { priceSteps, pickTrend } from "./price-trend";

const p = (date: string, perM2: number) => ({ date, perM2 });
const type = [p("2026-01-10", 40_000), p("2026-05-01", 44_000), p("2026-11-20", 43_000)];
const project = [p("2026-01-10", 41_000), p("2026-11-20", 42_500)];

test("the unit type's own history is shown when it has changed", () => {
  assert.deepEqual(pickTrend(type, project), { of: "type", points: type });
});

test("otherwise the project's average, and otherwise only since when the price stands", () => {
  assert.deepEqual(pickTrend([p("2026-03-01", 40_000)], project), { of: "project", points: project, typeSince: "2026-03-01" });
  assert.deepEqual(pickTrend([p("2026-03-01", 40_000)], [p("2026-03-01", 41_000)]), { of: "none", since: "2026-03-01" });
  assert.deepEqual(pickTrend([], project), { of: "project", points: project, typeSince: null });
  assert.deepEqual(pickTrend([], []), { of: "none", since: null });
});

test("each change against the one before it, the latest first", () => {
  assert.deepEqual(priceSteps(type), [
    { date: "2026-11-20", perM2: 43_000, pct: -2.3 },
    { date: "2026-05-01", perM2: 44_000, pct: 10 },
    { date: "2026-01-10", perM2: 40_000, pct: null },
  ]);
  assert.deepEqual(priceSteps([]), []);
  assert.deepEqual(priceSteps([p("2026-01-01", 0), p("2026-02-01", 5)]).map((s) => s.pct), [null, null], "nothing to compare with");
});
