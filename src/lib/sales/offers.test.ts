import { AR } from "@/i18n/ui";
import assert from "node:assert/strict";
import { test } from "node:test";
import { FormReader } from "@/lib/admin/form";
import {
  canCancelOffer,
  canDecideOffer,
  canSeeOffer,
  canShareOffer,
  canShareOfferNow,
  parsePct,
  clientBanner,
  discountDecision,
  offerState,
  offerValidUntil,
  readOfferForm,
  readOfferSettings,
  type OfferActor,
  type OfferFacts,
  type OfferStateFacts,
} from "./offers";

const NOW = new Date("2026-11-18T10:00:00Z");
const limits = { agentDiscountPct: 2, leadDiscountPct: 5 };
const agent: OfferActor = { id: "a1", role: "AGENT", developerId: "devX" };
const other: OfferActor = { id: "a2", role: "AGENT", developerId: "devX" };
const lead: OfferActor = { id: "l1", role: "LEAD", developerId: "devX" };
const leadY: OfferActor = { id: "lY", role: "LEAD", developerId: "devY" };
const offer = (over: Partial<OfferFacts> = {}): OfferFacts => ({ salesAccountId: "a1", developerId: "devX", status: "ISSUED", ...over });
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return new FormReader(data, AR);
};

test("discount within the role's limit goes out at once, above it waits for a lead", () => {
  assert.deepEqual(discountDecision("AGENT", 0, limits), { ok: true, status: "ISSUED" });
  assert.deepEqual(discountDecision("AGENT", 2, limits), { ok: true, status: "ISSUED" });
  assert.deepEqual(discountDecision("AGENT", 2.01, limits), { ok: true, status: "PENDING_APPROVAL" });
  assert.deepEqual(discountDecision("AGENT", 5, limits), { ok: true, status: "PENDING_APPROVAL" });
  assert.deepEqual(discountDecision("LEAD", 5, limits), { ok: true, status: "ISSUED" });
});

test("above the lead's limit is refused for everyone", () => {
  for (const role of ["AGENT", "LEAD"] as const) {
    const d = discountDecision(role, 5.5, limits);
    assert.equal(d.ok, false);
    assert.match(!d.ok ? d.message : "", /أقصى خصم 5%/);
  }
  const none = discountDecision("AGENT", 1, { agentDiscountPct: 0, leadDiscountPct: 0 });
  assert.match(!none.ok ? none.message : "", /ماحددتش خصم/);
  assert.equal(discountDecision("AGENT", -1, limits).ok, false);
  assert.equal(discountDecision("LEAD", 25, { agentDiscountPct: 20, leadDiscountPct: 20 }).ok, false);
});

test("who sees, shares, decides and cancels", () => {
  assert.equal(canSeeOffer(agent, offer()), true);
  assert.equal(canSeeOffer(other, offer()), false);
  assert.equal(canSeeOffer(lead, offer()), true);
  assert.equal(canSeeOffer(leadY, offer()), false);
  assert.equal(canShareOffer(agent, offer()), true);
  assert.equal(canShareOffer(lead, offer()), false, "only the salesperson sends their offer");
  assert.equal(canShareOffer(agent, offer({ status: "PENDING_APPROVAL" })), false);
  assert.equal(canDecideOffer(lead, offer({ status: "PENDING_APPROVAL" })), true);
  assert.equal(canDecideOffer(agent, offer({ status: "PENDING_APPROVAL" })), false);
  assert.equal(canDecideOffer(lead, offer()), false);
  assert.equal(canDecideOffer(leadY, offer({ developerId: "devX", status: "PENDING_APPROVAL" })), false);
  assert.equal(canCancelOffer(agent, offer()), true);
  assert.equal(canCancelOffer(lead, offer()), true);
  assert.equal(canCancelOffer(other, offer()), false);
  assert.equal(canCancelOffer(agent, offer({ status: "CANCELLED" })), false);
});

test("validity is whole days from issue", () => {
  assert.deepEqual(offerValidUntil(NOW, 7), new Date("2026-11-25T10:00:00Z"));
});

const facts = (over: Partial<OfferStateFacts> = {}): OfferStateFacts => ({
  status: "ISSUED",
  validUntil: new Date("2026-11-25T10:00:00Z"),
  unitNow: "AVAILABLE",
  priceChanged: false,
  ...over,
});

test("the state an offer shows in Sales lists", () => {
  assert.equal(offerState(facts(), NOW), "VALID");
  assert.equal(offerState(facts({ status: "PENDING_APPROVAL" }), NOW), "PENDING");
  assert.equal(offerState(facts({ status: "CANCELLED", unitNow: "TAKEN" }), NOW), "CANCELLED", "cancelled wins");
  assert.equal(offerState(facts({ unitNow: "TAKEN" }), NOW), "UNIT_TAKEN");
  assert.equal(offerState(facts({ unitNow: "HELD_BY_OTHER" }), NOW), "UNIT_TAKEN", "a colleague's hold blocks it too");
  assert.equal(offerState(facts({ validUntil: NOW }), NOW), "EXPIRED", "over at the exact moment");
  assert.equal(offerState(facts({ validUntil: NOW, priceChanged: true }), NOW), "EXPIRED");
  assert.equal(offerState(facts({ priceChanged: true }), NOW), "PRICE_CHANGED");
});

test("the banner over the client's page", () => {
  const f = { status: "ISSUED" as const, validUntil: new Date("2026-11-25T10:00:00Z"), unitTaken: false };
  assert.equal(clientBanner(f, NOW), null);
  assert.equal(clientBanner({ ...f, status: "CANCELLED" }, NOW), "CANCELLED");
  assert.equal(clientBanner({ ...f, unitTaken: true }, NOW), "SOLD");
  assert.equal(clientBanner({ ...f, unitTaken: true, boughtByClient: true }, NOW), "BOUGHT", "the buyer is not told to ask about another unit");
  assert.equal(clientBanner({ ...f, boughtByClient: true }, NOW), null, "available again: the offer stands");
  assert.equal(clientBanner({ ...f, status: "CANCELLED", unitTaken: true, boughtByClient: true }, NOW), "CANCELLED");
  assert.equal(clientBanner({ ...f, validUntil: NOW }, NOW), "EXPIRED");
});

test("developer settings: validity 1 to 30 days, discounts 0 to 20, the agent's no higher than the lead's", () => {
  const ok = form({ offerValidityDays: "10", agentDiscountPct: "1.5", leadDiscountPct: "3" });
  assert.deepEqual(readOfferSettings(ok), { offerValidityDays: 10, agentDiscountPct: 1.5, leadDiscountPct: 3 });
  assert.equal(ok.ok, true);
  const days = form({ offerValidityDays: "31", agentDiscountPct: "0", leadDiscountPct: "0" });
  readOfferSettings(days);
  assert.match(days.errors.offerValidityDays, /من 1 لـ 30/);
  const order = form({ offerValidityDays: "7", agentDiscountPct: "4", leadDiscountPct: "3" });
  readOfferSettings(order);
  assert.match(order.errors.agentDiscountPct, /مايعدّيش/);
  const cap = form({ offerValidityDays: "7", agentDiscountPct: "0", leadDiscountPct: "21" });
  readOfferSettings(cap);
  assert.match(cap.errors.leadDiscountPct, /من 0 لـ 20/);
  const decimals = form({ offerValidityDays: "7", agentDiscountPct: "1.255", leadDiscountPct: "3" });
  readOfferSettings(decimals);
  assert.match(decimals.errors.agentDiscountPct, /رقمين/);
});

test("the new-offer form: a new client typed in it, or one of my clients", () => {
  const f = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientName: "أحمد علي", clientPhone: "٠١٠١٢٣٤٥٦٧٨", language: "en", validityDays: "5", discountPct: "" });
  assert.deepEqual(readOfferForm(f), {
    unitId: "cunit0000000000001",
    planId: "cplan0000000000001",
    client: { new: { name: "أحمد علي", phone: "01012345678", phoneKey: "201012345678", email: null } },
    language: "en",
    validityDays: 5,
    discountPct: 0,
  });
  assert.equal(f.ok, true);
  // A client picked from the list: the new-client fields are not read (the form hides them).
  const picked = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientId: "cclient00000000001", clientName: "", language: "ar", validityDays: "7" });
  assert.deepEqual(readOfferForm(picked).client, { id: "cclient00000000001" });
  assert.equal(picked.ok, true);
  const bad = form({ clientName: "", clientPhone: "12", clientEmail: "x@", language: "fr", validityDays: "40", discountPct: "3" });
  readOfferForm(bad);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["clientEmail", "clientName", "clientPhone", "language", "planId", "unitId", "validityDays"]);
  const badUnit = form({ unitId: "../x", planId: "cplan0000000000001", clientName: "x", language: "ar", validityDays: "7" });
  readOfferForm(badUnit);
  assert.deepEqual(Object.keys(badUnit.errors), ["unitId"]);
  const badClient = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientId: "../x", language: "ar", validityDays: "7" });
  readOfferForm(badClient);
  assert.deepEqual(Object.keys(badClient.errors), ["clientId"]);
});

test("a percentage as typed: Western or Arabic-Indic digits, a dot or the Arabic decimal separator", () => {
  assert.deepEqual(parsePct("2.5"), { value: 2.5, decimals: 1 });
  assert.deepEqual(parsePct(" 12 "), { value: 12, decimals: 0 });
  assert.deepEqual(parsePct("\u0662\u066B\u0665\u0660"), { value: 2.5, decimals: 2 });
  assert.deepEqual(parsePct("1.255"), { value: 1.255, decimals: 3 });
  for (const bad of ["1,5", "0x2", "1e1", "-1", "+2", "2.", ".5", "2 5", "Infinity", "NaN", "\u0662,\u0665"]) assert.equal(parsePct(bad), null, bad);
});

test("discount fields refuse separators and hex instead of reading them as other numbers", () => {
  for (const [typed, message] of [["1,5", /من 0 لـ 20/], ["0x2", /من 0 لـ 20/], ["1.255", /رقمين/], ["20.01", /من 0 لـ 20/], ["-1", /من 0 لـ 20/]] as const) {
    const f = form({ offerValidityDays: "7", agentDiscountPct: typed, leadDiscountPct: "20" });
    readOfferSettings(f);
    assert.match(f.errors.agentDiscountPct ?? "", message, typed);
  }
  const arabic = form({ offerValidityDays: "7", agentDiscountPct: "\u0661\u066B\u0665", leadDiscountPct: "\u0663" });
  assert.deepEqual(readOfferSettings(arabic), { offerValidityDays: 7, agentDiscountPct: 1.5, leadDiscountPct: 3 });
  assert.equal(arabic.ok, true);
  const empty = form({ offerValidityDays: "7", agentDiscountPct: "", leadDiscountPct: "" });
  assert.deepEqual(readOfferSettings(empty), { offerValidityDays: 7, agentDiscountPct: 0, leadDiscountPct: 0 });
});

test("an offer is sent only while it is worth sending", () => {
  assert.equal(canShareOfferNow(agent, offer(), "VALID"), true);
  assert.equal(canShareOfferNow(agent, offer(), "PRICE_CHANGED"), true);
  for (const state of ["EXPIRED", "UNIT_TAKEN", "CANCELLED", "PENDING"] as const) assert.equal(canShareOfferNow(agent, offer(), state), false, state);
  assert.equal(canShareOfferNow(lead, offer(), "VALID"), false);
});
