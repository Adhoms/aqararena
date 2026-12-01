// TEMPORARY, on the branch claude/pdf-check only: never merged.
//
// Measures server-made PDFs on a Vercel preview. It prints a client offer page of the live site (a
// public page, reached by its token) with this deployment's own Chromium and the server's renderer,
// and reports the time, the size and the function's weight. It reads and writes no database or Blob.
// Previews only, which Vercel Authentication keeps to the team.
import { existsSync, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { connection } from "next/server";
import { renderPdf } from "@/lib/sales/pdf";
import { isOfferToken } from "@/lib/sales/offer-token";

export const maxDuration = 60;

const SITE = "https://aqararena.com";
/** Renders this instance has made: 0 before the first, so the first one is the cold start. */
let renders = 0;

/** The bytes of every file in the deployed function (links not followed). */
function folderBytes(path: string): number {
  let total = 0;
  for (const name of readdirSync(path)) {
    const file = join(path, name);
    const stat = lstatSync(file);
    if (stat.isDirectory()) total += folderBytes(file);
    else if (stat.isFile()) total += stat.size;
  }
  return total;
}

const mb = (bytes: number) => Math.round((bytes / 1048576) * 10) / 10;

export async function GET(request: Request) {
  await connection();
  if (process.env.VERCEL_ENV !== "preview") return new Response("Not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const token = query.get("token") ?? "";
  if (!isOfferToken(token)) return new Response("token is missing", { status: 400 });

  const info = {
    renderOnThisInstance: renders++ + 1,
    instanceUpSeconds: Math.round(process.uptime()),
    region: process.env.VERCEL_REGION ?? null,
    node: process.version,
    memoryMB: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE ?? null,
    functionMB: mb(folderBytes(process.cwd())),
    browserShipped: existsSync(join(process.cwd(), "node_modules/@sparticuz/chromium/bin/chromium.br")),
  };
  const started = Date.now();
  try {
    const pdf = await renderPdf(`${SITE}/o/${token}`);
    const ms = Date.now() - started;
    const pages = (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
    const report = { ok: true, ms, bytes: pdf.byteLength, pages, ...info };
    console.info("[pdf-check]", report);
    if (query.get("file") !== "1") return Response.json(report);
    return new Response(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="offer-check.pdf"', "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("[pdf-check]", e);
    return Response.json({ ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message.replaceAll(token, "<token>") : "unknown", ...info }, { status: 500 });
  }
}
