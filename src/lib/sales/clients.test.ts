import { AR } from "@/i18n/ui";
import assert from "node:assert/strict";
import { test } from "node:test";
import { FormReader } from "@/lib/admin/form";
import {
  canDeleteClient,
  canEditClient,
  canExportClients,
  canSeeClient,
  canTransferClient,
  followUpState,
  mergeEdit,
  mergeStatus,
  phoneKey,
  readClientFields,
  readClientForm,
  readClientStatus,
  readDetailsWas,
  readNote,
  readStatusWas,
  registeredWith,
  sameClientContact,
  statusText,
  typedPhoneMatch,
  type ClientActor,
  type DetailsText,
} from "./clients";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return new FormReader(data, AR);
};
const agent: ClientActor = { id: "a1", role: "AGENT", developerId: "devX" };
const colleague: ClientActor = { id: "a2", role: "AGENT", developerId: "devX" };
const lead: ClientActor = { id: "l1", role: "LEAD", developerId: "devX" };
const leadY: ClientActor = { id: "lY", role: "LEAD", developerId: "devY" };
const mine = { ownerId: "a1", developerId: "devX" };

test("one phone, one key: 01…, 1…, +20 1…, 0020… and +20 01… are the same Egyptian number", () => {
  for (const typed of ["01012345678", "1012345678", "+20 101 234 5678", "+201012345678", "00201012345678", "+20 01012345678", "٠١٠١٢٣٤٥٦٧٨", "(010) 1234-5678"]) {
    assert.equal(phoneKey(typed), "201012345678", typed);
  }
  assert.equal(phoneKey("0223456789"), "20223456789", "a Cairo landline");
  assert.equal(phoneKey("+971 50 123 4567"), "971501234567", "another country keeps its code");
  for (const bad of [null, undefined, "", "123", "phone", "+1234567890123456"]) assert.equal(phoneKey(bad), null, String(bad));
});

test("an Egyptian mobile has exactly 12 digits with its code: one digit short or long is refused", () => {
  for (const bad of ["0101234567", "010123456789", "+20 101 234 567", "00201012345678 9"]) assert.equal(phoneKey(bad), null, bad);
  const short = form({ name: "أحمد", phone: "0101234567" });
  assert.equal(readClientForm(short).phoneKey, null);
  assert.equal(short.errors.phone, "اكتب رقم موبايل كامل");
  const long = form({ clientName: "أحمد", clientPhone: "+20 1012345678 9" });
  readClientFields(long, { name: "clientName", phone: "clientPhone", email: "clientEmail" });
  assert.equal(long.errors.clientPhone, "اكتب رقم موبايل كامل");
});

test("a client's details: name required, phone dialable, email valid", () => {
  const ok = form({ name: " أحمد علي ", phone: "٠١٠١٢٣٤٥٦٧٨", email: "a@b.co", notes: "عايز ٣ غرف" });
  assert.deepEqual(readClientForm(ok), { name: "أحمد علي", phone: "01012345678", phoneKey: "201012345678", email: "a@b.co", notes: "عايز ٣ غرف" });
  assert.equal(ok.ok, true);
  const bare = form({ name: "منى" });
  assert.deepEqual(readClientForm(bare), { name: "منى", phone: null, phoneKey: null, email: null, notes: null });
  const bad = form({ name: "", phone: "12", email: "x@" });
  readClientForm(bad);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["email", "name", "phone"]);
});

test("the new-offer form names the same fields its own way", () => {
  const f = form({ clientName: "أحمد", clientPhone: "+20 101 234 5678" });
  assert.deepEqual(readClientFields(f, { name: "clientName", phone: "clientPhone", email: "clientEmail" }), {
    name: "أحمد",
    phone: "+20 101 234 5678",
    phoneKey: "201012345678",
    email: null,
  });
});

test("stage and next follow-up: the time is typed on Cairo's clock, empty clears it", () => {
  const now = new Date("2026-11-25T10:00:00Z");
  assert.deepEqual(readClientStatus(form({ stage: "CONTACTED", nextFollowUpAt: "2026-11-26T11:00" }), now), {
    stage: "CONTACTED",
    nextFollowUpAt: new Date("2026-11-26T09:00:00Z"),
  });
  assert.deepEqual(readClientStatus(form({ stage: "WON", nextFollowUpAt: "" }), now), { stage: "WON", nextFollowUpAt: null });
  const bad = form({ stage: "MAYBE", nextFollowUpAt: "2026-11-26" });
  readClientStatus(bad, now);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["nextFollowUpAt", "stage"]);
  const far = form({ stage: "NEW", nextFollowUpAt: "2028-01-01T10:00" });
  readClientStatus(far, now);
  assert.match(far.errors.nextFollowUpAt ?? "", /سنة/);
});

test("a note: required, at most 2000 characters", () => {
  assert.equal(readNote(form({ text: " كلّمته، هيرد بكرة " })), "كلّمته، هيرد بكرة");
  const empty = form({ text: "  " });
  assert.equal(readNote(empty), null);
  assert.ok(empty.errors.text);
  const long = form({ text: "x".repeat(2001) });
  readNote(long);
  assert.ok(long.errors.text);
});

test("an agent sees and edits only their own clients; a lead the team's; nobody another developer's", () => {
  assert.equal(canSeeClient(agent, mine), true);
  assert.equal(canSeeClient(colleague, mine), false, "a colleague's client");
  assert.equal(canSeeClient(lead, mine), true);
  assert.equal(canSeeClient(leadY, mine), false, "another developer's lead");
  assert.equal(canEditClient(colleague, mine), false);
  assert.equal(canEditClient(leadY, mine), false);
});

test("only a team lead of the same developer transfers, deletes or exports", () => {
  assert.equal(canTransferClient(agent, mine), false);
  assert.equal(canTransferClient(lead, mine), true);
  assert.equal(canTransferClient(leadY, mine), false);
  assert.equal(canDeleteClient(agent, mine), false, "agents use the stage LOST");
  assert.equal(canDeleteClient(lead, mine), true);
  assert.equal(canDeleteClient(leadY, mine), false);
  assert.equal(canExportClients(agent), false);
  assert.equal(canExportClients(lead), true);
});

test("a follow-up is overdue, today (until Cairo's midnight) or later", () => {
  const now = new Date("2026-11-25T10:00:00Z"); // 12:00 in Cairo
  assert.equal(followUpState(null, now), null);
  assert.equal(followUpState(new Date("2026-11-25T09:59:00Z"), now), "OVERDUE");
  assert.equal(followUpState(new Date("2026-11-25T21:59:00Z"), now), "TODAY", "23:59 in Cairo");
  assert.equal(followUpState(new Date("2026-11-25T22:00:00Z"), now), "LATER", "midnight in Cairo");
});

test("a phone already in the team says whose client it is", () => {
  assert.equal(registeredWith("سارة", false), "العميل ده مسجّل عند سارة");
  assert.match(registeredWith("أحمد", true), /عندك/);
});

test("a phone typed for a new client that is already the team's: an agent reuses their own, a team lead any of the team's", () => {
  const ofAgent = { ownerId: "a1", developerId: "devX", ownerName: "منى" };
  assert.deepEqual(typedPhoneMatch(agent, ofAgent), { reuse: true });
  assert.deepEqual(typedPhoneMatch(colleague, ofAgent), { reuse: false, message: "العميل ده مسجّل عند منى" });
  // The same as picking it by id (salesClientWhere): a team lead may use any client of the team.
  assert.deepEqual(typedPhoneMatch(lead, ofAgent), { reuse: true });
  // Never across developers.
  assert.deepEqual(typedPhoneMatch(leadY, ofAgent), { reuse: false, message: "العميل ده مسجّل عند منى" });
});

test("an offer from before clients is the erased client's when its phone or email is the client's", () => {
  const client = { phoneKey: "201012345678", email: "Ahmed@Example.com" };
  assert.equal(sameClientContact(client, { clientPhone: "+20 101 234 5678", clientEmail: null }), true);
  assert.equal(sameClientContact(client, { clientPhone: null, clientEmail: " ahmed@example.COM " }), true);
  assert.equal(sameClientContact(client, { clientPhone: "01099999999", clientEmail: "other@example.com" }), false);
  assert.equal(sameClientContact(client, { clientPhone: null, clientEmail: null }), false);
  // A client without a phone or an email matches nothing through it.
  assert.equal(sameClientContact({ phoneKey: null, email: null }, { clientPhone: "12", clientEmail: null }), false);
  assert.equal(sameClientContact({ phoneKey: null, email: null }, { clientPhone: null, clientEmail: null }), false);
});

test("an email match counts only when the phones don't say it is someone else", () => {
  const client = { phoneKey: "201012345678", email: "home@example.com" };
  // A couple sharing one address: the other phone is another person.
  assert.equal(sameClientContact(client, { clientPhone: "01199999999", clientEmail: "home@example.com" }), false);
  // One of the two phones is missing, or can't be read as a number: the email decides.
  assert.equal(sameClientContact({ ...client, phoneKey: null }, { clientPhone: "01199999999", clientEmail: "home@example.com" }), true);
  assert.equal(sameClientContact(client, { clientPhone: "12", clientEmail: "home@example.com" }), true);
});

test("an offer whose number is another client's of the developer is never taken", () => {
  const known = { otherPhoneKeys: new Set(["201199999999"]), staffEmails: new Set<string>() };
  const client = { phoneKey: null, email: "home@example.com" };
  assert.equal(sameClientContact(client, { clientPhone: "01199999999", clientEmail: "home@example.com" }, known), false);
  assert.equal(sameClientContact(client, { clientPhone: "01188888888", clientEmail: "home@example.com" }, known), true);
});

test("an email of one of the developer's own salespeople matches nothing", () => {
  const known = { otherPhoneKeys: new Set<string>(), staffEmails: new Set(["sara@developer.com"]) };
  const client = { phoneKey: "201012345678", email: " Sara@Developer.com" };
  assert.equal(sameClientContact(client, { clientPhone: null, clientEmail: "sara@developer.com" }, known), false);
  assert.equal(sameClientContact(client, { clientPhone: "01012345678", clientEmail: "sara@developer.com" }, known), true, "the phone still does");
});

test("saving a form opened a while ago writes only what the user changed", () => {
  const was: DetailsText = { name: "أحمد", phone: "01012345678", email: null, notes: "سطر\nتاني" };
  // Nothing changed here; a lead changed the phone meanwhile: it stays the lead's.
  assert.deepEqual(mergeEdit(was, { ...was }, { ...was, phone: "01199999999" }), { data: {}, clash: [] });
  // The user changed the email, a lead the phone: only the email is written.
  assert.deepEqual(mergeEdit(was, { ...was, email: "a@b.co" }, { ...was, phone: "01199999999" }), { data: { email: "a@b.co" }, clash: [] });
  // Both changed the phone: a clash, and what else the user changed is still in data for the caller to drop.
  assert.deepEqual(mergeEdit(was, { ...was, phone: "01000000000", name: "سارة" }, { ...was, phone: "01199999999" }), { data: { name: "سارة" }, clash: ["phone"] });
  // Both to the same value: nothing left to write.
  assert.deepEqual(mergeEdit(was, { ...was, phone: "01199999999" }, { ...was, phone: "01199999999" }), { data: {}, clash: [] });
  // Emptying a field is a change too.
  assert.deepEqual(mergeEdit(was, { ...was, phone: null }, was), { data: { phone: null }, clash: [] });
  assert.deepEqual(mergeEdit(was, { ...was, phone: null }, { ...was, phone: "01199999999" }).clash, ["phone"]);
  // A browser posts a text area's line breaks as \r\n: not a change.
  assert.deepEqual(mergeEdit(was, { ...was, notes: "سطر\r\nتاني" }, was), { data: {}, clash: [] });
});

test("the stage and follow-up: a stale form never undoes a newer one", () => {
  const was = { stage: "NEW", nextFollowUpAt: "2026-12-01T10:00" };
  // A lead moved the client to «اشترى» while the agent, with the old page open, set a follow-up.
  assert.deepEqual(mergeStatus(was, { stage: "NEW", nextFollowUpAt: "2026-12-05T10:00" }, { stage: "WON", nextFollowUpAt: "2026-12-01T10:00" }), { data: { nextFollowUpAt: "2026-12-05T10:00" }, clash: [] });
  assert.deepEqual(mergeStatus(was, { ...was, stage: "CONTACTED" }, { ...was, stage: "WON" }).clash, ["stage"]);
});

test("moving to «اشترى» or «مكمّلش» clears the old follow-up unless the save sets one", () => {
  const was = { stage: "NEGOTIATING", nextFollowUpAt: "2026-12-01T10:00" };
  for (const stage of ["WON", "LOST"]) {
    assert.deepEqual(mergeStatus(was, { ...was, stage }, was), { data: { stage, nextFollowUpAt: null }, clash: [] });
    assert.deepEqual(mergeStatus(was, { stage, nextFollowUpAt: "2027-01-10T10:00" }, was), { data: { stage, nextFollowUpAt: "2027-01-10T10:00" }, clash: [] });
  }
  assert.deepEqual(mergeStatus(was, { ...was, stage: "CONTACTED" }, was), { data: { stage: "CONTACTED" }, clash: [] });
  // No follow-up: nothing to clear. One a lead set meanwhile, or set on a closed client later, stays.
  const none = { ...was, nextFollowUpAt: null };
  assert.deepEqual(mergeStatus(none, { ...none, stage: "WON" }, none), { data: { stage: "WON" }, clash: [] });
  assert.deepEqual(mergeStatus(none, { ...none, stage: "WON" }, was), { data: { stage: "WON" }, clash: [] });
  const won = { stage: "WON", nextFollowUpAt: null };
  assert.deepEqual(mergeStatus(won, { ...won, nextFollowUpAt: "2027-01-10T10:00" }, won), { data: { nextFollowUpAt: "2027-01-10T10:00" }, clash: [] });
});

test("the forms' own opening values are read back, on Cairo's clock", () => {
  const f = form({ stageWas: "NEW", nextFollowUpAtWas: "", nameWas: "أحمد", notesWas: "" });
  assert.deepEqual(readStatusWas(f), { stage: "NEW", nextFollowUpAt: null });
  assert.deepEqual(readDetailsWas(f), { name: "أحمد", phone: null, email: null, notes: null });
  assert.deepEqual(statusText({ stage: "NEW", nextFollowUpAt: new Date("2026-12-01T08:00:00Z") }), { stage: "NEW", nextFollowUpAt: "2026-12-01T10:00" });
});
