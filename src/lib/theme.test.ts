import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_INIT_SCRIPT, UI_INIT_SCRIPT, defaultTheme, savedTheme } from "./theme";

test("the admin, portal, Sales and the developers' page start dark; the rest of the public site starts light", () => {
  for (const path of ["/admin", "/admin/projects/x", "/portal/login", "/sales", "/sales/offers/1", "/ar/dev", "/en/dev", "/en/dev/"]) assert.equal(defaultTheme(path), "dark", path);
  for (const path of ["/ar", "/en/projects", "/en/developers", "/en/developers/x", "/ar/devices", "/o/abc", "/c/abc"]) assert.equal(defaultTheme(path), "light", path);
});

test("a saved choice is read from the cookie, then from localStorage", () => {
  assert.equal(savedTheme("a=1; theme=light; b=2", null), "light");
  assert.equal(savedTheme("theme=dark", "light"), "dark");
  assert.equal(savedTheme("", "dark"), "dark");
  assert.equal(savedTheme("", null), null);
  assert.equal(savedTheme("theme=blue", "mauve"), null);
  assert.equal(savedTheme("xtheme=light", null), null);
});

// The scripts run in <head>, before the first paint: run them against a small fake page.
function run(script: string, { cookie = "", stored = null as string | null, pathname = "/" }) {
  const root = { dataset: {} as Record<string, string>, lang: "en", dir: "ltr" };
  const document = { documentElement: root, cookie };
  const localStorage = { getItem: () => stored };
  new Function("document", "localStorage", "location", script)(document, localStorage, { pathname });
  return root;
}

test("the signed-in screens' script gives English and dark to a first-time visitor", () => {
  const root = run(UI_INIT_SCRIPT, {});
  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.lang, "en");
  assert.equal(root.dir, "ltr");
});

test("the signed-in screens' script applies a saved language and theme before the first paint", () => {
  const root = run(UI_INIT_SCRIPT, { cookie: "NEXT_LOCALE=ar; theme=light" });
  assert.equal(root.dataset.theme, "light");
  assert.equal(root.lang, "ar");
  assert.equal(root.dir, "rtl");
  assert.equal(run(UI_INIT_SCRIPT, { cookie: "NEXT_LOCALE=en" }).dir, "ltr");
});

test("the public site's script keeps light unless dark was chosen, and starts the developers' page dark", () => {
  assert.equal(run(THEME_INIT_SCRIPT, { pathname: "/en/projects" }).dataset.theme, undefined);
  assert.equal(run(THEME_INIT_SCRIPT, { pathname: "/en/projects", cookie: "theme=dark" }).dataset.theme, "dark");
  assert.equal(run(THEME_INIT_SCRIPT, { pathname: "/en/projects", stored: "dark" }).dataset.theme, "dark");
  assert.equal(run(THEME_INIT_SCRIPT, { pathname: "/en/dev" }).dataset.theme, "dark");
  assert.equal(run(THEME_INIT_SCRIPT, { pathname: "/en/dev", cookie: "theme=light" }).dataset.theme, undefined);
});
