import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { describeActivity, type ActivityEvent } from "./client-activity";

/** A line for a client's file: who did it, what it is about (an offer, hold or comparison id) and the event. */
export type ActivityEntry = { clientId: string; salesAccountId: string; refId?: string | null; event: ActivityEvent };

/**
 * Writes lines on clients' files: the only place ClientActivity rows are made. Call it inside the
 * transaction of the event it records (phase-4 decision 4), after the event's own writes. It first
 * share-locks the clients' rows (FOR KEY SHARE), so a team lead deleting one of them at this moment
 * waits for this transaction; a client deleted a moment earlier simply gets no line.
 */
export async function logActivity(tx: Prisma.TransactionClient, entries: ActivityEntry[]): Promise<void> {
  if (!entries.length) return;
  const ids = [...new Set(entries.map((e) => e.clientId))];
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Client" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR KEY SHARE`;
  const alive = new Set(rows.map((r) => r.id));
  const data = entries
    .filter((e) => alive.has(e.clientId))
    .map((e) => ({ clientId: e.clientId, salesAccountId: e.salesAccountId, refId: e.refId ?? null, ...describeActivity(e.event) }));
  if (data.length) await tx.clientActivity.createMany({ data });
}
