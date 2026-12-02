import { AR, type T } from "@/i18n/ui";
import "server-only";
import { Prisma } from "@/generated/prisma/client";

// The client row lock, shared by client-service.ts and hold-service.ts (which can't import each other:
// client-service.ts imports hold-service.ts). Take it first, then read the client through its scope
// (scope.ts salesClientWhere), so what the scope saw can't change before the transaction ends.

export const clientGone = (t: T = AR) => t("This client doesn't exist", "العميل ده مش موجود");
/** The client's row is locked by someone else's change right now. */
export const clientBusy = (t: T = AR) => t("This client is being edited right now, try again shortly", "العميل ده بيتعدّل دلوقتي، جرّب تاني بعد شوية");

/** KEY SHARE to point at the client, NO KEY UPDATE to change its fields, UPDATE to hand it over or delete it. */
export type ClientLock = "KEY SHARE" | "NO KEY UPDATE" | "UPDATE";
const CLAUSE: Record<ClientLock, Prisma.Sql> = {
  "KEY SHARE": Prisma.sql`FOR KEY SHARE`,
  "NO KEY UPDATE": Prisma.sql`FOR NO KEY UPDATE`,
  UPDATE: Prisma.sql`FOR UPDATE`,
};

/**
 * Locks `developerId`'s client `id` until the transaction ends: KEY SHARE to point at it (a team lead
 * deleting it waits), NO KEY UPDATE to change its fields (changes wait for each other; an offer, a hold or
 * a line pointing at it doesn't), UPDATE to transfer or delete it. False when there is no such client
 * (deleted a moment ago, or another developer's): nothing is locked then, and the caller answers CLIENT_GONE.
 */
export async function lockClient(tx: Prisma.TransactionClient, developerId: string, id: string, mode: ClientLock): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Client" WHERE "id" = ${id} AND "developerId" = ${developerId} ${CLAUSE[mode]}`;
  return rows.length > 0;
}
