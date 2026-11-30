import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { PDF_BATCH, blobPathname, deleteOfferPdfs } from "./offer-blob";

const pdf = (n: number) => `https://store.public.blob.vercel-storage.com/offers/${n}.pdf`;

test("the log names a file by its pathname", () => {
  assert.equal(blobPathname(pdf(7)), "offers/7.pdf");
  assert.equal(blobPathname("nonsense"), "(not a url)");
});

test("PDFs are deleted once each, in batches; nulls are skipped", async () => {
  const calls: string[][] = [];
  const urls = Array.from({ length: PDF_BATCH + 1 }, (_, i) => pdf(i));
  await deleteOfferPdfs([null, ...urls, urls[0]], async (batch) => void calls.push(batch), true);
  assert.deepEqual(calls.map((c) => c.length), [PDF_BATCH, 1]);
  await deleteOfferPdfs([null], async () => assert.fail("nothing to delete"), true);
  await deleteOfferPdfs([pdf(1)], async () => assert.fail("no store"), false);
});

test("a failed deletion is retried once, then logged with the file's name and never thrown", async () => {
  const log = mock.method(console, "error", () => {});
  let tries = 0;
  await deleteOfferPdfs([pdf(1)], async () => { if (++tries === 1) throw new Error("busy"); }, true);
  assert.equal(tries, 2);
  assert.equal(log.mock.callCount(), 0);
  tries = 0;
  await deleteOfferPdfs([pdf(1)], async () => { tries++; throw new Error("down"); }, true);
  assert.equal(tries, 2);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments[1], { files: ["offers/1.pdf"] });
  log.mock.restore();
});
