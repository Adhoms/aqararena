import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY, brandPalette, contrast, parseHex } from "./brand";

test("a colour is read as #rrggbb, whatever its case or length", () => {
  assert.equal(parseHex("#0B3A44"), "#0b3a44");
  assert.equal(parseHex(" #ABC "), "#aabbcc");
  assert.equal(parseHex("0b3a44"), "#0b3a44");
  for (const bad of ["", "#12", "#12345", "#gggggg", "teal", "#1234567", null, undefined]) assert.equal(parseHex(bad), null, String(bad));
});

test("contrast follows WCAG: black on white is 21, a colour with itself is 1", () => {
  assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
  assert.equal(contrast("#336699", "#336699"), 1);
});

test("without colours the palette is AqarArena's own", () => {
  const p = brandPalette(null, null);
  assert.equal(p.deep, DEFAULT_PRIMARY);
  assert.equal(p.accentOnDeep, DEFAULT_ACCENT);
  assert.equal(brandPalette("nonsense", "").deep, DEFAULT_PRIMARY);
});

test("a developer's primary colour is the deep one, and its text stays readable on it", () => {
  for (const primary of ["#0b3a44", "#7a1f2b", "#1b1b1b", "#f2e6c9", "#ffd400"]) {
    const p = brandPalette(primary, null);
    assert.equal(p.deep, primary);
    assert.ok(contrast(p.onDeep, p.deep) >= 4.5, `${primary}: ${contrast(p.onDeep, p.deep)}`);
  }
  assert.equal(brandPalette("#f2e6c9", null).onDeep, "#10231e", "dark text on a pale primary");
  assert.equal(brandPalette("#0b3a44", null).onDeep, "#ffffff");
});

test("text on a light page is the primary colour only when that reads on white", () => {
  assert.equal(brandPalette("#0b3a44", null).ink, "#0b3a44");
  assert.equal(brandPalette("#ffd400", null).ink, "#10231e");
  assert.equal(brandPalette(null, null).ink, DEFAULT_PRIMARY);
  for (const primary of ["#0b3a44", "#7a1f2b", "#f2e6c9", "#4a90d9"]) assert.ok(contrast(brandPalette(primary, null).ink, "#ffffff") >= 7, primary);
});

test("the accent is moved only as far as each background needs", () => {
  for (const [primary, accent] of [["#0b3a44", "#c9a36b"], ["#0b3a44", "#ffe14a"], ["#f2e6c9", "#1d3557"], ["#7a1f2b", "#7a1f2b"]]) {
    const p = brandPalette(primary, accent);
    assert.ok(contrast(p.accent, "#ffffff") >= 4.5, `${accent} on white: ${contrast(p.accent, "#ffffff")}`);
    assert.ok(contrast(p.accentOnDeep, p.deep) >= 4.5, `${accent} on ${primary}: ${contrast(p.accentOnDeep, p.deep)}`);
  }
  // Already readable on both: left alone.
  const same = brandPalette("#0b3a44", "#8c5a0e");
  assert.equal(same.accent, "#8c5a0e");
});

test("the light tints are pale enough to carry dark text", () => {
  const p = brandPalette("#0b3a44", "#c9a36b");
  assert.ok(contrast("#10231e", p.tint) >= 7, p.tint);
  assert.ok(contrast("#10231e", p.tintStrong) >= 4.5, p.tintStrong);
});
