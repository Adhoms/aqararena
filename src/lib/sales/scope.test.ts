import assert from "node:assert/strict";
import { test } from "node:test";
import { leavingSales, nothingLeaves } from "@/lib/admin/import/leaving";
import {
  holdInSales,
  projectLeavesSales,
  openOfferWhere,
  salesClientWhere,
  salesComparisonWhere,
  salesOfferWhere,
  salesUnitWhere,
  teamAccountWhere,
  teamClientWhere,
  teamHoldWhere,
  transferTargetWhere,
  type HoldScopeFacts,
  type ScopeActor,
} from "./scope";

test("Sales shows a developer's units in published projects, of priced types", () => {
  assert.deepEqual(salesUnitWhere("devA"), { typology: { priceFrom: { not: null }, project: { developerId: "devA", published: true } } });
});

test("Sales reads a developer's own offers, made by its own salespeople", () => {
  assert.deepEqual(salesOfferWhere("devA"), { developerId: "devA", salesAccount: { developerId: "devA" } });
});

test("the offers a salesperson may open: an agent their own, a team lead the team's", () => {
  assert.deepEqual(openOfferWhere({ id: "a1", role: "AGENT", developerId: "devA" }), { ...salesOfferWhere("devA"), salesAccountId: "a1" });
  assert.deepEqual(openOfferWhere({ id: "l1", role: "LEAD", developerId: "devA" }), salesOfferWhere("devA"));
});

const facts = (over: Partial<HoldScopeFacts> = {}): HoldScopeFacts => ({ holderDeveloperId: "devA", unitDeveloperId: "devA", published: true, priced: true, ...over });

test("a hold stays while its unit is visible to the holder's own developer", () => {
  assert.equal(holdInSales(facts()), true);
});

test("a hold is released when its unit leaves the holder's Sales inventory", () => {
  assert.equal(holdInSales(facts({ unitDeveloperId: "devB" })), false, "project moved to another developer");
  assert.equal(holdInSales(facts({ published: false })), false, "project unpublished");
  assert.equal(holdInSales(facts({ priced: false })), false, "type lost its starting price");
});

test("saving a project takes it out of Sales when it changes developer or ends up unpublished", () => {
  const before = { developer: "dev-a", published: true };
  assert.equal(projectLeavesSales(before, { developer: "dev-a", published: true }), false);
  assert.equal(projectLeavesSales(before, { developer: "dev-a" }), false, "no published column: stays published");
  assert.equal(projectLeavesSales(before, { developer: "dev-b", published: true }), true);
  assert.equal(projectLeavesSales(before, { developer: "dev-a", published: false }), true);
  // Already unpublished: nothing of it is in Sales, but releasing again is harmless (and cleans up).
  assert.equal(projectLeavesSales({ developer: "dev-a", published: false }, { developer: "dev-a" }), true);
});

test("an import warns about existing things only: projects moved or unpublished, unpriced types, units off the market", () => {
  const before = { id: "p1", developer: "dev-a", published: true };
  const leaving = leavingSales({
    projects: [
      { before, developer: "dev-b" },
      { before: { ...before, id: "p2" }, developer: "dev-a", published: false },
      { before: { ...before, id: "p3" }, developer: "dev-a", published: true },
      { developer: "dev-a", published: false },
    ],
    types: [
      { existingId: "t1", priceFrom: null },
      { existingId: "t2", priceFrom: 2_000_000 },
      { priceFrom: null },
    ],
    units: [
      { existingId: "u1", availability: "SOLD" },
      { existingId: "u2", availability: "RESERVED" },
      { existingId: "u3", availability: "AVAILABLE" },
      { availability: "SOLD" },
    ],
  });
  assert.deepEqual(leaving, { projectIds: ["p1", "p2"], typeIds: ["t1"], unitIds: ["u1", "u2"] });
  assert.equal(nothingLeaves(leaving), false);
  assert.equal(nothingLeaves(leavingSales({ units: [{ existingId: "u3", availability: "AVAILABLE" }] })), true);
});

const agentX: ScopeActor = { id: "a1", role: "AGENT", developerId: "devX" };
const colleagueX: ScopeActor = { id: "a2", role: "AGENT", developerId: "devX" };
const leadX: ScopeActor = { id: "l1", role: "LEAD", developerId: "devX" };
const leadY: ScopeActor = { id: "lY", role: "LEAD", developerId: "devY" };

/**
 * Applies one of these where clauses to plain rows: equality, nested relation objects. Enough for the
 * scope helpers, which use nothing else, so the tests below show which rows each salesperson gets.
 */
const matches = (where: object, row: Record<string, unknown>): boolean =>
  Object.entries(where).every(([k, v]) => (v !== null && typeof v === "object" ? matches(v, (row[k] ?? {}) as Record<string, unknown>) : row[k] === v));

const clientRows = [
  { id: "mine", developerId: "devX", ownerId: "a1", owner: { developerId: "devX" } },
  { id: "colleague's", developerId: "devX", ownerId: "a2", owner: { developerId: "devX" } },
  { id: "lead's", developerId: "devX", ownerId: "l1", owner: { developerId: "devX" } },
  { id: "devY's", developerId: "devY", ownerId: "lY", owner: { developerId: "devY" } },
  // A row that should never exist (an owner of another company): no rule lets it through.
  { id: "stray", developerId: "devX", ownerId: "lY", owner: { developerId: "devY" } },
];
const visible = (me: ScopeActor) => clientRows.filter((c) => matches(salesClientWhere(me), c)).map((c) => c.id);

test("clients: an agent gets their own, a lead the whole team's, nobody another developer's", () => {
  assert.deepEqual(visible(agentX), ["mine"]);
  assert.deepEqual(visible(colleagueX), ["colleague's"], "a colleague's client never shows");
  assert.deepEqual(visible(leadX), ["mine", "colleague's", "lead's"]);
  assert.deepEqual(visible(leadY), ["devY's"]);
  assert.deepEqual(salesClientWhere(agentX), { developerId: "devX", owner: { developerId: "devX" }, ownerId: "a1" });
  assert.deepEqual(salesClientWhere(leadX), { developerId: "devX", owner: { developerId: "devX" } });
});

test("the phone check looks across one team, never another developer's", () => {
  const team = (me: ScopeActor) => clientRows.filter((c) => matches(teamClientWhere(me), c)).map((c) => c.id);
  assert.deepEqual(team(agentX), ["mine", "colleague's", "lead's"], "an agent's phone check sees the whole team");
  assert.deepEqual(team(leadX), ["mine", "colleague's", "lead's"]);
  assert.deepEqual(team(leadY), ["devY's"]);
});

test("comparisons: an agent opens their own, a lead the team's", () => {
  const rows = [
    { id: "mine", developerId: "devX", salesAccountId: "a1", salesAccount: { developerId: "devX" } },
    { id: "colleague's", developerId: "devX", salesAccountId: "a2", salesAccount: { developerId: "devX" } },
    { id: "devY's", developerId: "devY", salesAccountId: "lY", salesAccount: { developerId: "devY" } },
  ];
  const seen = (me: ScopeActor) => rows.filter((r) => matches(salesComparisonWhere(me), r)).map((r) => r.id);
  assert.deepEqual(seen(agentX), ["mine"]);
  assert.deepEqual(seen(leadX), ["mine", "colleague's"]);
  assert.deepEqual(seen(leadY), ["devY's"]);
});

test("team figures count holds by the developer's own salespeople, whoever's unit and whatever their state", () => {
  const rows = [
    { id: "mine, live", status: "ACTIVE", salesAccount: { developerId: "devX" } },
    { id: "colleague's, sold", status: "CONVERTED", salesAccount: { developerId: "devX" } },
    { id: "colleague's, ended", status: "RELEASED", salesAccount: { developerId: "devX" } },
    { id: "devY's", status: "ACTIVE", salesAccount: { developerId: "devY" } },
  ];
  const counted = (me: ScopeActor) => rows.filter((r) => matches(teamHoldWhere(me), r)).map((r) => r.id);
  assert.deepEqual(counted(leadX), ["mine, live", "colleague's, sold", "colleague's, ended"]);
  assert.deepEqual(counted(leadY), ["devY's"]);
  assert.deepEqual(teamHoldWhere(leadX), { salesAccount: { developerId: "devX" } });
});

test("a client goes only to an active salesperson of the same developer", () => {
  const rows = [
    { id: "a1", developerId: "devX", status: "ACTIVE" },
    { id: "a2", developerId: "devX", status: "ACTIVE" },
    { id: "off", developerId: "devX", status: "DISABLED" },
    { id: "lY", developerId: "devY", status: "ACTIVE" },
  ];
  const targets = (me: ScopeActor) => rows.filter((r) => matches(transferTargetWhere(me), r)).map((r) => r.id);
  assert.deepEqual(targets(leadX), ["a1", "a2"], "a disabled account and another developer's never");
  assert.deepEqual(targets(leadY), ["lY"]);
  assert.deepEqual(transferTargetWhere(leadX), { developerId: "devX", status: "ACTIVE" });
  assert.deepEqual(teamAccountWhere(leadX), { developerId: "devX" });
});
