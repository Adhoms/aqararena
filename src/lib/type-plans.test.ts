import assert from "node:assert/strict";
import { test } from "node:test";
import { followRenamedCodes, isTypePlan, plansOfUnit } from "./type-plans";

test("only floor plans and layout sketches belong to a unit type", () => {
  assert.equal(isTypePlan("FLOOR_PLAN_2D"), true);
  assert.equal(isTypePlan("LAYOUT_SKETCH"), true);
  for (const kind of ["IMAGE", "MASTER_PLAN", "BROCHURE", "VIDEO", ""]) assert.equal(isTypePlan(kind), false);
});

test("a unit shows its type's plans; otherwise the project's own, never another type's", () => {
  const own = [{ url: "a" }];
  const project = [{ url: "b", typologyId: "other" }, { url: "c", typologyId: null }];
  assert.deepEqual(plansOfUnit(own, project), { ofType: true, plans: [{ url: "a" }] });
  assert.deepEqual(plansOfUnit([], project), { ofType: false, plans: [{ url: "c", typologyId: null }] });
  assert.deepEqual(plansOfUnit([], [{ url: "b", typologyId: "other" }]), { ofType: false, plans: [] });
});

const m = (typologyCode?: string) => ({ url: "u", typologyCode });
const t = (...codes: string[]) => codes.map((code) => ({ code }));

test("renaming a type's code in the editor carries its plans along", () => {
  assert.deepEqual(followRenamedCodes([m("A"), m("B"), m(""), m()], t("A", "B"), t("A2", "B")), [m("A2"), m("B"), m(""), m()]);
});

test("nothing moves while a code is empty or the same as another type's, or when rows are added or removed", () => {
  const media = [m("A-1"), m("A-10"), m("")];
  assert.equal(followRenamedCodes(media, t("A-1", "A-10"), t("A-1", "")), media);
  assert.equal(followRenamedCodes(media, t("A-1", ""), t("A-1", "X")), media);
  assert.equal(followRenamedCodes(media, t("A-1", "A-10"), t("A-1", "A-1")), media);
  assert.equal(followRenamedCodes(media, t("A-1", "A-1"), t("A-1", "A-12")), media);
  assert.equal(followRenamedCodes(media, t("A-1", "A-10"), t("A-10")), media);
  assert.equal(followRenamedCodes(media, t("A-1", "A-10"), t("A-10", "A-1")), media, "two changed at once (a reorder)");
});

test("codes are the same whatever their case or spaces", () => {
  assert.deepEqual(followRenamedCodes([m("a-1 ")], t("A-1"), t("B-1")), [m("B-1")]);
});
