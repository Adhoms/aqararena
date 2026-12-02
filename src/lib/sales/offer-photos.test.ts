import assert from "node:assert/strict";
import { test } from "node:test";
import { GALLERY_MAX, offerPhotos, type PhotoRow } from "./offer-photos";

const photo = (url: string, group: PhotoRow["group"] = null, kind = "IMAGE"): PhotoRow => ({ kind, group, url });

test("the cover is the first exterior photo; the gallery reads exterior, then interior, then the rest", () => {
  const { cover, gallery } = offerPhotos([photo("i1", "INTERIOR"), photo("x", null), photo("e1", "EXTERIOR"), photo("e2", "EXTERIOR"), photo("i2", "INTERIOR")]);
  assert.equal(cover, "e1");
  assert.deepEqual(gallery, ["e2", "i1", "i2", "x"]);
});

test("without an exterior photo the first photo is the cover", () => {
  assert.deepEqual(offerPhotos([photo("i1", "INTERIOR"), photo("i2", "INTERIOR")]), { cover: "i1", gallery: ["i2"] });
});

test("construction progress, plans and photos without a file are left out", () => {
  const rows = [photo("c1", "CONSTRUCTION"), photo("plan", null, "MASTER_PLAN"), photo("", "EXTERIOR"), photo("e1", "EXTERIOR")];
  assert.deepEqual(offerPhotos(rows), { cover: "e1", gallery: [] });
});

test("a project with only construction photos still has a cover, and no gallery", () => {
  assert.deepEqual(offerPhotos([photo("c1", "CONSTRUCTION"), photo("c2", "CONSTRUCTION")]), { cover: "c1", gallery: [] });
});

test("the gallery has at most GALLERY_MAX photos, each once", () => {
  const rows = Array.from({ length: 9 }, (_, i) => photo(`e${i}`, "EXTERIOR"));
  const { cover, gallery } = offerPhotos([...rows, photo("e0", "EXTERIOR")]);
  assert.equal(cover, "e0");
  assert.equal(gallery.length, GALLERY_MAX);
  assert.equal(new Set([cover, ...gallery]).size, GALLERY_MAX + 1);
});

test("no photos at all", () => {
  assert.deepEqual(offerPhotos([]), { cover: null, gallery: [] });
});
