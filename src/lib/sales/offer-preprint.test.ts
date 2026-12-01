import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { preprintOfferPdf, type PreprintOffer } from "./offer-preprint";

const offer = (over: Partial<PreprintOffer> = {}): PreprintOffer => ({ id: "o1", token: "tok", status: "ISSUED", state: "VALID", pdfUrl: null, ...over });

/** What was handed to the printer for an offer that reads as `found`. */
const printed = async (found: PreprintOffer | null) => {
  const calls: unknown[] = [];
  await preprintOfferPdf("o1", async () => found, async (o) => void calls.push(o));
  return calls;
};

test("an offer that went out is printed", async () => {
  assert.deepEqual(await printed(offer()), [{ id: "o1", token: "tok", pdfUrl: null }]);
});

test("an offer waiting for approval is never printed", async () => {
  assert.deepEqual(await printed(offer({ status: "PENDING_APPROVAL", state: "PENDING" })), []);
});

test("an offer that no longer holds is not printed", async () => {
  assert.deepEqual(await printed(offer({ status: "CANCELLED", state: "CANCELLED" })), []);
  assert.deepEqual(await printed(offer({ state: "EXPIRED" })), []);
  assert.deepEqual(await printed(offer({ state: "UNIT_TAKEN" })), []);
  assert.deepEqual(await printed(offer({ token: null })), []);
  assert.deepEqual(await printed(null), []);
});

test("a failure to read or print the offer is logged with its id and never thrown", async () => {
  const log = mock.method(console, "error", () => {});
  const down = new Error("down");
  await preprintOfferPdf("o1", async () => offer(), async () => { throw down; });
  await preprintOfferPdf("o2", async () => { throw down; }, async () => assert.fail("nothing to print"));
  assert.deepEqual(
    log.mock.calls.map((c) => c.arguments),
    [["[offer-pdf-preprint]", { offer: "o1" }, down], ["[offer-pdf-preprint]", { offer: "o2" }, down]],
  );
  log.mock.restore();
});
