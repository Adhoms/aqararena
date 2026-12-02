/**
 * Proves the client scope rules against a real database (phase 4, decision 10): an agent can't read or
 * change a colleague's client, nobody crosses developers, one client per phone within a developer,
 * holds, offers and comparisons write the client's file, deleting a client erases its name, phone and
 * email from every row (offers renamed «عميل محذوف» and cancelled, snapshots included, older offers with
 * its phone, or its email and no other phone, and its holds' notes too), and deleting a developer still removes everything in one
 * cascade. Runs the real services. It refuses any database that isn't on this machine, so it can't touch
 * the live one.
 *
 *   node --conditions=react-server --env-file=.env --import tsx scripts/client-scope.ts
 *
 * Needs `npx prisma migrate deploy` and `npm run db:seed` first. Cleans up after itself. On the local
 * PGlite database run it alone (no `next start` serving requests at the same time).
 */
import assert from "node:assert/strict";
import type { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/lib/db";
import { logActivity } from "../src/lib/sales/activity-log";
import { plansForType } from "../src/lib/sales/budget";
import { deleteClient, erasedMessage } from "../src/lib/sales/client-erasure";
import { clientGone } from "../src/lib/sales/client-lock";
import { addClientNote, createClient, dueFollowUps, exportClients, listClients, loadClient, transferClient, updateClient, updateClientStatus } from "../src/lib/sales/client-service";
import { DELETED_CLIENT_NAME, detailsText, phoneKey, statusText, type ClientActor, type ClientStageValue } from "../src/lib/sales/clients";
import { comparisonRows, createComparison, loadComparison } from "../src/lib/sales/comparison-service";
import { cancelHold, createHold, releaseExpired, releaseHoldsOfAccount, salesOff, TX_OPTIONS } from "../src/lib/sales/hold-service";
import { salesPlans } from "../src/lib/sales/inventory";
import { approveOffer, cancelOffer, createOffer, loadOffer, pendingApprovals, recordShare } from "../src/lib/sales/offer-service";
import { newOfferToken } from "../src/lib/sales/offer-token";
import { recipientKey } from "../src/lib/sales/recipient-key";
import { markNoticesRead, myNotices, noticeCount } from "../src/lib/sales/notice-service";
import { setSalesEnabled } from "../src/lib/sales/sales-switch";
import { companyActivity, teamActivity } from "../src/lib/sales/team-service";

const HOUR = 3_600_000;
const GONE = { ok: false, message: clientGone() };

/** Only a database on this machine: the host in the address, and no `host` option that would replace it. */
function refuseRemote() {
  const raw = process.env.DATABASE_URL;
  const url = raw ? new URL(raw) : null;
  if (!url || !["localhost", "127.0.0.1"].includes(url.hostname) || url.searchParams.has("host")) {
    throw new Error("client-scope: DATABASE_URL must point at a throwaway database on this machine.");
  }
}

async function main() {
  refuseRemote();
  const tag = `scope-${Date.now()}`;
  let devY: string | null = null;
  let devXWas: { id: string; salesEnabled: boolean } | null = null;
  let devXLimits: { agentDiscountPct: Prisma.Decimal; leadDiscountPct: Prisma.Decimal } | null = null;
  try {
    const units = await db.unit.findMany({
      where: { availability: "AVAILABLE", holds: { none: { status: "ACTIVE" } }, typology: { priceFrom: { not: null }, project: { published: true } } },
      select: { id: true, typology: { select: { project: { select: { developerId: true } } } } },
      take: 200,
    });
    const devX = units[0]?.typology.project.developerId;
    assert.ok(devX, "no available unit in a published project: run npm run db:seed first");
    const [u1, u2] = units.filter((u) => u.typology.project.developerId === devX).map((u) => u.id);
    assert.ok(u1 && u2, "need two available units of one developer");
    devXWas = await db.developer.findUniqueOrThrow({ where: { id: devX }, select: { id: true, salesEnabled: true } });
    await db.developer.update({ where: { id: devX }, data: { salesEnabled: true } });
    devY = (await db.developer.create({ data: { slug: tag, nameAr: tag, nameEn: tag, salesEnabled: true }, select: { id: true } })).id;
    const account = async (developerId: string, suffix: string, role: "AGENT" | "LEAD"): Promise<ClientActor> => {
      const a = await db.salesAccount.create({
        data: { developerId, username: `${tag}-${suffix}`, passwordHash: "x", nameAr: `${tag}-${suffix}`, phone: "01000000000", role, mustChangePassword: false },
        select: { id: true },
      });
      return { id: a.id, role, developerId };
    };
    const agent1 = await account(devX, "a1", "AGENT");
    const agent2 = await account(devX, "a2", "AGENT");
    const lead = await account(devX, "lead", "LEAD");
    const leadY = await account(devY, "leadY", "LEAD");

    // The switch (sales-switch.ts): off, the team's live holds end, everyone is signed out, and no hold,
    // offer or comparison is made, also by a request that was already past the session check. Another
    // company's team isn't touched. On again, everything works.
    const version = async (a: ClientActor) => (await db.salesAccount.findUniqueOrThrow({ where: { id: a.id }, select: { sessionVersion: true } })).sessionVersion;
    const [before, beforeY] = [await version(agent1), await version(leadY)];
    assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: null })).ok, true);
    assert.deepEqual(await setSalesEnabled(devX, false), { ok: true, message: "AqarArena Sales اتوقف للشركة ✓", released: 1 });
    assert.equal(await db.unitHold.count({ where: { unitId: u1, status: "ACTIVE" } }), 0, "the hold ended with the switch");
    assert.equal(await version(agent1), before + 1, "signed out everywhere");
    assert.equal(await version(leadY), beforeY, "another company's team stays signed in");
    assert.deepEqual(await createHold({ account: agent1, unitId: u1, clientNote: null }), { ok: false, message: salesOff() });
    const planOff = await db.paymentPlan.findFirst({ where: { project: { typologies: { some: { units: { some: { id: u1 } } } } } }, select: { id: true } });
    assert.ok(planOff, "the unit's project needs a payment plan");
    const offOffer = await createOffer(agent1, { unitId: u1, planId: planOff.id, client: { new: { name: tag, phone: null, phoneKey: null, email: null } }, discountPct: 0, language: "ar", validityDays: 7 });
    assert.equal(offOffer.ok ? "" : offOffer.message, "حسابك اتوقف. كلّم الشركة", "no offer while Sales is off");
    const offCompare = await createComparison(agent1, { unitIds: [u1, u2], clientId: null });
    assert.equal(offCompare.ok ? "" : offCompare.message, "حسابك اتوقف. كلّم الشركة", "no comparison while Sales is off");
    assert.equal((await setSalesEnabled("nosuchdeveloperid", false)).ok, false);
    assert.equal((await setSalesEnabled(devX, true)).ok, true);
    assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: null })).ok, true, "on again");
    await db.unitHold.deleteMany({ where: { salesAccountId: agent1.id } });
    assert.equal(await db.salesNotice.count({ where: { salesAccountId: agent1.id } }), 0, "a hold that ended with the company's Sales is no notice");

    {
      // Notices (notify.ts): the team's leads hear of an offer waiting for them, its salesperson of the
      // decision, a holder of an end that wasn't theirs; nobody of another company, and no client's name.
      const limits = await db.developer.findUniqueOrThrow({ where: { id: devX }, select: { agentDiscountPct: true, leadDiscountPct: true } });
      devXLimits = limits;
      await db.developer.update({ where: { id: devX }, data: { agentDiscountPct: 0, leadDiscountPct: 5 } });
      const kinds = async (a: ClientActor) => (await db.salesNotice.findMany({ where: { salesAccountId: a.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })).map((n) => `${n.kind}${n.readAt ? " read" : ""}`);
      const plansOf = plansForType((await salesPlans(devX, [(await db.unit.findUniqueOrThrow({ where: { id: u1 }, select: { typology: { select: { projectId: true } } } })).typology.projectId])).values().next().value ?? [], (await db.unit.findUniqueOrThrow({ where: { id: u1 } })).typologyId);
      const secret = `سري ${tag}`;
      const ask = async () => {
        const made = await createOffer(agent1, { unitId: u1, planId: plansOf[0].id, client: { new: { name: secret, phone: null, phoneKey: null, email: null } }, discountPct: 3, language: "ar", validityDays: 7 });
        assert.equal(made.ok && made.status, "PENDING_APPROVAL", JSON.stringify(made));
        return made.ok ? made.id : "";
      };
      const [yes, no] = [await ask(), await ask()];
      assert.deepEqual(await kinds(lead), ["OFFER_PENDING", "OFFER_PENDING"]);
      assert.deepEqual([await kinds(agent1), await kinds(agent2), await kinds(leadY)], [[], [], []], "nobody else hears of the request");
      assert.equal((await approveOffer(lead, yes)).ok, true);
      assert.equal((await cancelOffer(lead, no)).ok, true);
      assert.deepEqual(await kinds(agent1), ["OFFER_APPROVED", "OFFER_REJECTED"]);
      assert.deepEqual(await kinds(lead), ["OFFER_PENDING read", "OFFER_PENDING read"], "a decided request needs nobody's eyes");
      assert.equal((await cancelOffer(agent1, yes)).ok, true);
      assert.equal((await kinds(agent1)).length, 2, "their own cancel is no news to them");
      assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: secret })).ok, true);
      const held = await db.unitHold.findFirstOrThrow({ where: { salesAccountId: agent1.id, status: "ACTIVE" } });
      assert.equal((await cancelHold(lead, held.id)).ok, true);
      assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: null })).ok, true);
      const own = await db.unitHold.findFirstOrThrow({ where: { salesAccountId: agent1.id, status: "ACTIVE" } });
      assert.equal((await cancelHold(agent1, own.id)).ok, true);
      assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: null })).ok, true);
      await db.unitHold.updateMany({ where: { salesAccountId: agent1.id, status: "ACTIVE" }, data: { expiresAt: new Date(Date.now() - HOUR) } });
      assert.equal(await noticeCount(agent1), 4, "two decisions, the lead's cancel, and the hold that ran out unseen");
      const page = await myNotices(agent1);
      assert.deepEqual(page.notices.map((n) => n.kind).reverse(), ["OFFER_APPROVED", "OFFER_REJECTED", "HOLD_ENDED", "HOLD_ENDED"]);
      assert.equal(page.notices.some((n) => n.text.includes(secret)), false, "no client's name in a notice");
      // The company's own page (portal): one approved offer (cancelled later, it went out), three holds, no sale; and nothing of it for another company.
      const mine = await companyActivity(devX, 7);
      assert.deepEqual(mine.rows.filter((r) => r.id === agent1.id).map((r) => [r.offers, r.holds, r.sales, r.live]), [[1, 3, 0, 0]]);
      assert.equal(mine.projects.length, 1);
      assert.equal(JSON.stringify(mine).includes(secret), false, "no client's name on the company's page");
      const other = await companyActivity(devY as string, 7);
      assert.deepEqual([other.rows.map((r) => r.id), other.projects, other.liveHolds, other.recentSales], [[leadY.id], [], [], []]);
      await markNoticesRead(agent2, page.notices[0].id);
      await markNoticesRead(agent2);
      assert.equal((await myNotices(agent1)).unread, 4, "nobody marks a colleague's notices read");
      await markNoticesRead(agent1);
      assert.equal((await myNotices(agent1)).unread, 0);
      // A handover tells its new owner; the next one takes that notice away; an erasure leaves none.
      const handed = await createClient(agent1, { name: secret, phone: null, phoneKey: null, email: null, stage: "NEW", nextFollowUpAt: null, notes: null });
      assert.ok(handed.ok);
      assert.equal((await transferClient(lead, handed.id, agent2.id)).ok, true);
      assert.deepEqual(await kinds(agent2), ["CLIENT_RECEIVED"]);
      assert.equal((await transferClient(lead, handed.id, agent1.id)).ok, true);
      assert.deepEqual(await kinds(agent2), []);
      assert.equal((await deleteClient(lead, handed.id)).ok, true);
      assert.equal(await db.salesNotice.count({ where: { refId: handed.id } }), 0);
      await db.salesNotice.deleteMany({ where: { salesAccount: { username: { startsWith: tag } } } });
      await db.salesOffer.deleteMany({ where: { salesAccountId: agent1.id } });
      await db.unitHold.deleteMany({ where: { OR: [{ salesAccountId: agent1.id }, { releasedById: lead.id }] } });
      await db.client.deleteMany({ where: { ownerId: agent1.id } });
      await db.developer.update({ where: { id: devX }, data: limits });
    }

    const due = { stage: "NEW" as const, nextFollowUpAt: new Date(Date.now() - 60_000), notes: null };
    const person = (name: string, phone: string | null, email: string | null = null) => ({ name, phone, phoneKey: phoneKey(phone), email, ...due });
    const create = async (me: ClientActor, p: ReturnType<typeof person>) => {
      const made = await createClient(me, p);
      if (!made.ok) throw new Error(made.message);
      return made.id;
    };
    // `was`: the client as it was when the form was opened.
    const setStage = (me: ClientActor, id: string, stage: ClientStageValue, was: { stage: string; nextFollowUpAt: Date | null }) =>
      updateClientStatus(me, id, { stage, nextFollowUpAt: null }, statusText(was));
    // This run's client: a name, a mobile and an email no other row has, so the erasure check below can search for them.
    const NAME = `عميل ${tag}`;
    const PHONE = `010${String(Date.now()).slice(-8)}`;
    const EMAIL = `${tag}@example.test`;

    // One client per phone within a developer; another developer may have the same person.
    const c1 = await create(agent1, person(NAME, PHONE, EMAIL));
    const byColleague = await createClient(agent2, person("نفس الرقم", `+20 ${PHONE.slice(1)}`));
    assert.equal(byColleague.ok, false, "a colleague's phone is refused");
    assert.match(byColleague.ok ? "" : byColleague.message, new RegExp(`مسجّل عند ${tag}-a1$`));
    const again = await createClient(agent1, person("تاني", `0020 ${PHONE.slice(1)}`));
    assert.match(again.ok ? "" : again.message, /عندك/);
    const inY = await create(leadY, person("عميل المطور التاني", PHONE));

    // A colleague can't read or change it; agents never delete, transfer or export.
    assert.equal(await loadClient(agent2, c1), null);
    assert.deepEqual(await setStage(agent2, c1, "LOST", due), GONE);
    const details = { name: "x", phone: null, phoneKey: null, email: null, notes: null };
    assert.deepEqual(await updateClient(agent2, c1, details, detailsText(details)), GONE);
    assert.deepEqual(await addClientNote(agent2, c1, "x"), GONE);
    assert.equal((await listClients(agent2)).rows.some((c) => c.id === c1), false);
    assert.equal((await dueFollowUps(agent2)).some((c) => c.id === c1), false);
    assert.deepEqual(await deleteClient(agent2, c1), GONE);
    assert.deepEqual(await deleteClient(agent1, c1), GONE, "not even its owner, an agent");
    assert.deepEqual(await transferClient(agent1, c1, agent2.id), GONE);
    assert.equal((await exportClients(agent1)).rows.length, 0);

    // Its owner and the team's lead see it; another developer's lead doesn't.
    assert.ok(await loadClient(agent1, c1));
    assert.ok(await loadClient(lead, c1));
    assert.ok((await dueFollowUps(lead)).some((c) => c.id === c1));
    const exported = (await exportClients(lead)).rows;
    assert.ok(exported.some((c) => c.name === NAME));
    assert.equal(exported.some((c) => c.name === "عميل المطور التاني"), false, "an export never has another developer's client");
    assert.equal(await loadClient(leadY, c1), null);
    assert.equal(await loadClient(lead, inY), null);
    assert.equal((await listClients(leadY)).rows.some((c) => c.id === c1), false);
    assert.deepEqual((await exportClients(leadY)).rows.map((c) => c.name), ["عميل المطور التاني"]);
    assert.deepEqual(await setStage(leadY, c1, "LOST", due), GONE);
    assert.deepEqual(await addClientNote(leadY, c1, "x"), GONE);
    assert.deepEqual(await transferClient(leadY, c1, leadY.id), GONE);
    assert.deepEqual(await deleteClient(leadY, c1), GONE);

    // A stage change; a transfer only to the team's own active salespeople.
    assert.ok((await setStage(agent1, c1, "CONTACTED", due)).ok);
    assert.equal((await transferClient(lead, c1, leadY.id)).ok, false, "never to another developer's salesperson");
    assert.ok((await transferClient(lead, c1, agent2.id)).ok);
    assert.equal(await loadClient(agent1, c1), null, "the old owner no longer sees it");

    // A hold for the client, only by someone who may see it; with no note typed, the note is the client's name.
    assert.deepEqual(await createHold({ account: agent1, unitId: u1, clientNote: null, clientId: c1 }), GONE);
    const held = await createHold({ account: agent2, unitId: u1, clientNote: null, clientId: c1 });
    assert.ok(held.ok, held.message);
    const hold = await db.unitHold.findFirstOrThrow({ where: { unitId: u1, status: "ACTIVE" }, select: { id: true, clientNote: true } });
    assert.equal(hold.clientNote, NAME);

    // The team page: the live hold counts for its holder, and only for that developer's lead.
    const teamRow = async (me: ClientActor) => (await teamActivity(me)).find((r) => r.id === agent2.id);
    assert.deepEqual(await teamActivity(agent1), [], "an agent gets no team figures");
    assert.deepEqual(await pendingApprovals(agent1), { offers: [], total: 0 });
    assert.equal(await teamRow(leadY), undefined, "nor another developer's lead");
    const figures = await teamRow(lead);
    assert.deepEqual([figures?.offers, figures?.holds, figures?.sales, figures?.live], [0, 1, 0, 1]);
    assert.ok((await cancelHold(agent2, hold.id)).ok);

    // An issued offer for the client, on the first active plan of the second unit (no discount: limits are 0 by default).
    const unit2 = await db.unit.findUniqueOrThrow({ where: { id: u2 }, select: { typologyId: true, typology: { select: { projectId: true } } } });
    const plan = plansForType((await salesPlans(devX, [unit2.typology.projectId])).get(unit2.typology.projectId) ?? [], unit2.typologyId)[0];
    assert.ok(plan, "the second unit needs an active plan: run npm run db:seed first");
    const offerInput = (clientId: string) => ({ unitId: u2, planId: plan.id, client: { id: clientId }, language: "ar" as const, validityDays: 7, discountPct: 0 });
    const offer = await createOffer(agent2, offerInput(c1));
    if (!offer.ok) throw new Error(offer.message);
    assert.equal(offer.status, "ISSUED");
    assert.equal(await loadOffer(agent1, offer.id), null);
    assert.equal(await loadOffer(leadY, offer.id), null);

    // A comparison: another company's units drop out; a colleague can't open it, the lead can.
    assert.deepEqual(await comparisonRows(leadY, [u1, u2]), []);
    assert.deepEqual(await createComparison(agent1, { unitIds: [u1, u2], clientId: c1 }), GONE);
    const comparison = await createComparison(agent2, { unitIds: [u1, u2], clientId: c1 });
    if (!comparison.ok) throw new Error(comparison.message);
    assert.equal(await loadComparison(agent1, comparison.id), null);
    assert.ok(await loadComparison(lead, comparison.id));
    assert.equal(await loadComparison(leadY, comparison.id), null);

    // The client's file has a line for each event, written with it.
    const file = await loadClient(agent2, c1);
    assert.deepEqual(file?.activity.map((a) => a.kind).sort(), ["COMPARISON", "HOLD", "HOLD", "OFFER", "STAGE", "TRANSFER"]);

    // logActivity itself: only on the acting developer's clients that still exist, without an error for the others.
    const c2 = await create(agent2, person(`تاني ${tag}`, `011${PHONE.slice(3)}`));
    const c3 = await create(agent2, person(`تالت ${tag}`, `012${PHONE.slice(3)}`));
    const note = (clientId: string) => ({ clientId, salesAccountId: agent2.id, event: { type: "NOTE" as const, text: `سطر ${tag}` } });
    await db.$transaction((tx) => logActivity(tx, devX, [note(c2), note(inY), note("no-such-client")]), TX_OPTIONS);
    const noted = await db.clientActivity.findMany({ where: { text: `سطر ${tag}` }, select: { clientId: true } });
    assert.deepEqual(noted, [{ clientId: c2 }], "one line, on the developer's own client");
    await db.client.delete({ where: { id: c3 } });
    await db.$transaction((tx) => logActivity(tx, devX, [note(c3)]), TX_OPTIONS);
    assert.equal(await db.clientActivity.count({ where: { text: `سطر ${tag}` } }), 1, "a client deleted just before gets no line");

    // Two sweeps over the same expired hold: ended once, one line on the client's file.
    const old = await createHold({ account: agent2, unitId: u1, clientNote: null, clientId: c2 }, { now: new Date(Date.now() - 400 * HOUR) });
    assert.ok(old.ok, old.message);
    const expired = await db.unitHold.findFirstOrThrow({ where: { unitId: u1, status: "ACTIVE" }, select: { id: true } });
    const sweep = () => db.$transaction((tx) => releaseExpired(tx, { id: expired.id }), TX_OPTIONS);
    assert.equal(await sweep(), 1);
    assert.equal(await sweep(), 0);
    assert.equal(await db.$transaction((tx) => releaseHoldsOfAccount(tx, agent2.id), TX_OPTIONS), 0);
    assert.equal(await db.unitHold.count({ where: { id: expired.id, status: "RELEASED", releaseReason: "EXPIRED" } }), 1);
    const endLines = await db.clientActivity.findMany({ where: { clientId: c2, refId: expired.id, text: { contains: "خلص وقته" } }, select: { kind: true } });
    assert.deepEqual(endLines, [{ kind: "HOLD" }]);

    // Offers from before clients existed (no clientId): two of this client's, by phone typed another way and by
    // email in other case, and one of somebody else's.
    const issued = await db.salesOffer.findUniqueOrThrow({ where: { id: offer.id } });
    const oldOffer = async (client: { name: string; phone: string | null; email: string | null }) => {
      const { unitId, paymentPlanId, currency, language, validUntil, status, wasIssued, discountPct, developerId, salesAccountId } = issued;
      const snapshot = { ...(issued.snapshot as Prisma.JsonObject), client: { name: client.name, phone: client.phone } };
      const data = { unitId, paymentPlanId, currency, language, validUntil, status, wasIssued, discountPct, developerId, salesAccountId, snapshot };
      const made = await db.salesOffer.create({
        data: { ...data, token: newOfferToken(), clientId: null, clientName: client.name, clientPhone: client.phone, clientEmail: client.email },
        select: { id: true },
      });
      return made.id;
    };
    const byPhone = await oldOffer({ name: NAME, phone: `+20 ${PHONE.slice(1)}`, email: null });
    const byEmail = await oldOffer({ name: NAME, phone: null, email: EMAIL.toUpperCase() });
    // Not this client's: the same email with another phone (a couple sharing an address), no phone of its own but
    // with another client's number, and a name only.
    const sharedEmail = await oldOffer({ name: `غيره ${tag}`, phone: `012${PHONE.slice(3).split("").reverse().join("")}`, email: EMAIL });
    const c2Phone = `011${PHONE.slice(3)}`;
    const c2Offer = await oldOffer({ name: `تاني ${tag}`, phone: c2Phone, email: EMAIL });
    const others = await oldOffer({ name: `غيره ${tag}`, phone: `015${PHONE.slice(3)}`, email: `other-${tag}@else.test` });
    const readOffer = (id: string) =>
      db.salesOffer.findUniqueOrThrow({ where: { id }, select: { clientId: true, clientName: true, clientPhone: true, clientEmail: true, status: true, pdfUrl: true, snapshot: true, sentVia: true } });
    const kept = [sharedEmail, c2Offer, others];
    const keptBefore = await Promise.all(kept.map(readOffer));
    // The counter of the address offers were emailed to, and somebody else's.
    const [counter, otherCounter] = [recipientKey(EMAIL)!, recipientKey(`other-${tag}@else.test`)!];
    const resetAt = new Date(Date.now() + HOUR);
    await db.authThrottle.createMany({ data: [counter, otherCounter].map((key) => ({ key, failures: 1, resetAt })) });

    // An emailed offer puts the address on the offer, never on the client's file.
    const sent = await createOffer(agent2, offerInput(c2));
    if (!sent.ok) throw new Error(sent.message);
    await recordShare(agent2, sent.id, "EMAIL", { email: `sent-${tag}@else.test` });
    assert.equal((await readOffer(sent.id)).clientEmail, `sent-${tag}@else.test`);
    assert.equal((await db.client.findUniqueOrThrow({ where: { id: c2 }, select: { email: true } })).email, null);

    // A client typed with a salesperson's own address takes none of the old offers carrying it.
    const staffEmail = `staff-${tag}@else.test`;
    await db.salesAccount.update({ where: { id: agent1.id }, data: { email: staffEmail } });
    const tryOut = await oldOffer({ name: `تجربة ${tag}`, phone: null, email: staffEmail });
    const tryOutBefore = await readOffer(tryOut);
    const c4 = await create(agent2, person(`رابع ${tag}`, null, staffEmail));
    assert.ok((await deleteClient(lead, c4)).ok);
    assert.deepEqual(await readOffer(tryOut), tryOutBefore, "a salesperson's address matches nothing");

    // A lead deletes it: a real erasure (decision 1, revised).
    assert.deepEqual(await deleteClient(lead, c1), { ok: true, message: erasedMessage() });
    assert.match(erasedMessage(), /مش بيتمسح: اسم مكتوب كملاحظة على حجز مش مربوط بملفه، وعرض قديم من غير رقمه أو إيميله/, "it says what stays");
    assert.equal(await db.client.count({ where: { id: c1 } }), 0);
    assert.equal(await db.clientActivity.count({ where: { clientId: c1 } }), 0);
    for (const id of [offer.id, byPhone, byEmail]) {
      const { snapshot, ...erased } = await readOffer(id);
      assert.deepEqual(
        erased,
        { clientId: null, clientName: DELETED_CLIENT_NAME, clientPhone: null, clientEmail: null, status: "CANCELLED", pdfUrl: null, sentVia: [] },
        "renamed and cancelled through the cancel path",
      );
      assert.deepEqual((snapshot as { client: unknown }).client, { name: DELETED_CLIENT_NAME, phone: null });
    }
    for (const [i, id] of kept.entries()) assert.deepEqual(await readOffer(id), keptBefore[i], "somebody else's old offer is untouched");
    assert.deepEqual((await db.authThrottle.findMany({ where: { key: { in: [counter, otherCounter] } } })).map((r) => r.key), [otherCounter], "its address's counter goes");
    await db.salesOffer.deleteMany({ where: { id: { in: [sharedEmail, c2Offer] } } });
    assert.deepEqual(await db.unitHold.findUniqueOrThrow({ where: { id: hold.id }, select: { clientId: true, clientNote: true } }), { clientId: null, clientNote: DELETED_CLIENT_NAME });
    assert.equal((await db.comparison.findUniqueOrThrow({ where: { id: comparison.id }, select: { clientId: true } })).clientId, null);

    // An email share that arrives after the erasure doesn't put the address back.
    await recordShare(agent2, offer.id, "EMAIL", { email: "back@example.com" });
    const late = await readOffer(offer.id);
    assert.equal(late.clientEmail, null);
    assert.deepEqual(late.sentVia, []);

    // A client deleted a moment ago answers «العميل ده مش موجود», never an error.
    assert.deepEqual(await createHold({ account: agent2, unitId: u1, clientNote: null, clientId: c1 }), GONE);
    assert.deepEqual(await createOffer(agent2, offerInput(c1)), GONE);
    assert.deepEqual(await setStage(agent2, c1, "LOST", { stage: "CONTACTED", nextFollowUpAt: null }), GONE);
    assert.deepEqual(await addClientNote(agent2, c1, "x"), GONE);

    // Deleting a developer still removes its accounts, clients and their lines in one cascade (ClientActivity cascades from its author too, Task 1).
    assert.ok((await addClientNote(leadY, inY, "ملاحظة")).ok);
    await db.developer.delete({ where: { id: devY } });
    devY = null;
    assert.equal(await db.client.count({ where: { id: inY } }), 0);
    assert.equal(await db.clientActivity.count({ where: { clientId: inY } }), 0);

    // Nothing of the erased client survives anywhere: its name, its phone (as typed and as a key, local
    // and international) and its email in any case, searched in every row of every table that ever held them.
    // (Developer Y's client with the same phone went with Y just above.)
    const traces = { name: [NAME], phone: [PHONE, PHONE.slice(1), phoneKey(PHONE) ?? PHONE], email: [EMAIL] };
    for (const table of ["Client", "ClientActivity", "SalesOffer", "UnitHold", "Comparison"]) {
      for (const [what, needles] of Object.entries(traces)) {
        for (const needle of needles) {
          const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "${table}" t WHERE row_to_json(t)::text ILIKE $1`, `%${needle}%`);
          assert.equal(n, 0, `${table} still holds the client's ${what}`);
        }
      }
    }

    console.log(
      "client-scope OK: agents see only their own clients, leads only their team's, nothing crosses developers; one client per phone; holds, offers and comparisons write the file; deleting a client erases it everywhere, older offers included.",
    );
  } finally {
    try {
      if (devXWas) await db.developer.update({ where: { id: devXWas.id }, data: { salesEnabled: devXWas.salesEnabled, ...devXLimits } });
      if (devY) await db.developer.delete({ where: { id: devY } });
      const accounts = { username: { startsWith: tag } };
      await db.comparison.deleteMany({ where: { salesAccount: accounts } });
      await db.salesOffer.deleteMany({ where: { salesAccount: accounts } });
      await db.unitHold.deleteMany({ where: { OR: [{ salesAccount: accounts }, { releasedBy: accounts }] } });
      await db.client.deleteMany({ where: { owner: accounts } });
      await db.clientActivity.deleteMany({ where: { salesAccount: accounts } });
      await db.salesAccount.deleteMany({ where: accounts });
      const tried = [recipientKey(`${tag}@example.test`), recipientKey(`other-${tag}@else.test`)].flatMap((k) => k ?? []);
      await db.authThrottle.deleteMany({ where: { key: { in: tried } } });
    } catch (e) {
      console.error("client-scope: cleanup failed", e);
    }
    await db.$disconnect();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
