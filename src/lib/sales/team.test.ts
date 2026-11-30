import assert from "node:assert/strict";
import { test } from "node:test";
import { sinceDays, soldSince, teamRows, teamTotals, type TeamMember } from "./team";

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
