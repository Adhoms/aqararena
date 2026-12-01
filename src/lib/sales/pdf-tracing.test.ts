import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error The matcher `next build` itself uses on these globs; Next ships no types for it.
import picomatch from "next/dist/compiled/picomatch";
import nextConfig from "../../../next.config";

// The routes that can start the PDF browser (offerPdf in ./offer-pdf.ts): the download route, and the
// offer's page, whose email action attaches the PDF. A server action runs in its page's function.
const PDF_ROUTES = ["/sales/offers/[id]/pdf", "/sales/offers/[id]"];
/** @sparticuz/chromium opens its packed browser by path at run time, so only this include ships it. */
const BROWSER = "./node_modules/@sparticuz/chromium/bin/**";

/** The files `next build` adds to a route's trace: every include whose glob matches the route. */
const included = (route: string) =>
  Object.entries(nextConfig.outputFileTracingIncludes ?? {})
    .filter(([glob]) => picomatch(glob, { dot: true, contains: true })(route) as boolean)
    .flatMap(([, files]) => files);

for (const route of PDF_ROUTES) {
  test(`${route} is deployed with Chromium's packed browser`, () => {
    assert.ok(included(route).includes(BROWSER), `next.config.ts: outputFileTracingIncludes ships no browser with ${route}`);
  });
}
