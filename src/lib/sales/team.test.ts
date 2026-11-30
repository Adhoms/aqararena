import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIVITY_DAYS, periodBefore, projectRows, readActivityDays, sinceDays, soldSince, teamRows, teamTotals, type TeamMember } from "./team";

const members: TeamMember[] = [
  { id: "a1", nameAr: "أحمد", role: "AGENT", status: "ACTIVE" },
  { id: "a2", nameAr: "سارة", role: "AGENT", status: "ACTIVE" },
  { id: "l1", nameAr: "منى", role: "LEAD", status: "ACTIVE" },
  { id: "off", nameAr: "كريم", role: "AGENT", status: "DISABLED" },
  { id: "gone", nameAr: "هالة", role: "AGENT", status: "DISABLED" },
];
const counts = {
  offers: new Map([["a1", 4], ["a2", 6], ["off", 1]]),
  holds: new Map([["a1", 3], ["a2", 2]]),
  sales: new Map([["a1", 2], ["a2", 1]]),
  live: new Map([["a2", 1]]),
};

test("one row per salesperson: the most sales first, then offers; zeros where nothing happened", () => {
  const rows = teamRows(members, counts);
  assert.deepEqual(rows.map((r) => r.id), ["a1", "a2", "l1", "off"]);
  assert.deepEqual(rows[2], { id: "l1", nameAr: "منى", role: "LEAD", status: "ACTIVE", offers: 0, holds: 0, sales: 0, live: 0 });
});

test("a disabled salesperson shows only with something in the period, after the active ones", () => {
  const rows = teamRows(members, counts);
  assert.equal(rows.at(-1)?.id, "off");
  assert.equal(rows.some((r) => r.id === "gone"), false);
});

test("totals add up the rows, and the period is the last 30 days", () => {
  assert.deepEqual(teamTotals(teamRows(members, counts)), { offers: 11, holds: 5, sales: 3, live: 1 });
  assert.equal(sinceDays(new Date("2026-11-25T10:00:00Z")).toISOString(), "2026-10-26T10:00:00.000Z");
});

test("sales of the period: by the confirming time, or by the last change when it wasn't recorded", () => {
  const since = new Date("2026-11-01T00:00:00Z");
  assert.deepEqual(soldSince(since), { status: "CONVERTED", OR: [{ convertedAt: { gte: since } }, { convertedAt: null, updatedAt: { gte: since } }] });
});

test("the portal's period is one of the offered ones, 30 days otherwise", () => {
  assert.deepEqual([...ACTIVITY_DAYS], [7, 30, 90]);
  assert.equal(readActivityDays("7"), 7);
  assert.equal(readActivityDays("90"), 90);
  for (const bad of [undefined, "", "8", "30.5", "-7", "1e9", ["7", "90"]]) assert.equal(readActivityDays(bad), 30);
});

test("the period before has the same length and ends where this one starts", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  assert.deepEqual(periodBefore(now, 7), { from: new Date("2026-11-17T10:00:00Z"), to: new Date("2026-11-24T10:00:00Z") });
});

test("project rows add up their units; the busiest first; a unit that is gone or a project with nothing is left out", () => {
  const units = [
    { id: "u1", projectId: "p1", project: "ألف" },
    { id: "u2", projectId: "p1", project: "ألف" },
    { id: "u3", projectId: "p2", project: "باء" },
  ];
  const rows = projectRows(units, {
    offers: new Map([["u1", 2], ["u2", 1], ["u3", 9], ["gone", 4]]),
    holds: new Map([["u1", 1]]),
    sales: new Map([["u2", 1]]),
    live: new Map(),
  });
  assert.deepEqual(rows, [
    { id: "p1", name: "ألف", offers: 3, holds: 1, sales: 1, live: 0 },
    { id: "p2", name: "باء", offers: 9, holds: 0, sales: 0, live: 0 },
  ]);
  assert.deepEqual(projectRows([], { offers: new Map(), holds: new Map(), sales: new Map(), live: new Map() }), []);
});
