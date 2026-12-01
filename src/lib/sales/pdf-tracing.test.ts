import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
// @ts-expect-error The matcher `next build` itself uses on these globs; Next ships no types for it.
import picomatch from "next/dist/compiled/picomatch";
import nextConfig from "../../../next.config";

// The routes that can start the PDF browser (offerPdf in ./offer-pdf.ts): the download route, the
// offer's page (its email action attaches the PDF), and every page that posts an action after which an
// offer goes out and its PDF is made (createOfferAction, approveOfferAction). A server action runs in
// the function of the page that posts it.
const PDF_ROUTES = [
  "/sales/offers/[id]/pdf",
  "/sales/offers/[id]",
  "/sales/units/[id]/offer",
  "/sales/offers",
  "/sales/team",
];
/** Pages that never print: shipping the browser with them would only make them heavier. */
const OTHER_ROUTES = ["/sales", "/sales/me", "/sales/clients/[id]", "/sales/units/[id]", "/o/[token]"];
/** @sparticuz/chromium opens its packed browser by path at run time, so only this include ships it. */
const BROWSER = "./node_modules/@sparticuz/chromium/bin/**";

/** The files `next build` adds to a route's trace: every include whose glob matches the route. */
const included = (route: string) =>
  Object.entries(nextConfig.outputFileTracingIncludes ?? {})
    .filter(([glob]) => picomatch(glob, { dot: true, contains: true })(route) as boolean)
    .flatMap(([, files]) => files);

/** The source of a route's page or route handler. */
const source = (route: string) => {
  const dir = join(import.meta.dirname, "../../app", route);
  const file = ["page.tsx", "route.ts"].map((name) => join(dir, name)).find((path) => existsSync(path));
  assert.ok(file, `no page or route handler for ${route}`);
  return readFileSync(file, "utf8");
};

for (const route of PDF_ROUTES) {
  test(`${route} is deployed with Chromium's packed browser`, () => {
    assert.ok(included(route).includes(BROWSER), `next.config.ts: outputFileTracingIncludes ships no browser with ${route}`);
  });

  test(`${route} gives a print the time it needs`, () => {
    assert.match(source(route), /^export const maxDuration = 60;/m);
  });
}

for (const route of OTHER_ROUTES) {
  test(`${route} is deployed without the browser`, () => {
    assert.ok(!included(route).includes(BROWSER), `next.config.ts: ${route} ships a browser it never starts`);
  });
}
