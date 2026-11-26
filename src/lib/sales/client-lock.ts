import "server-only";
import type { Prisma } from "@/generated/prisma/client";

// The client row lock, shared by client-service.ts and hold-service.ts (which can't import each other:
// client-service.ts imports hold-service.ts). Take it first, then read the client through its scope
// (scope.ts salesClientWhere), so what the scope saw can't change before the transaction ends.

export const CLIENT_GONE = "العميل ده مش موجود";

/**
 * Locks `developerId`'s client `id` until the transaction ends: KEY SHARE to point at it (a team lead
 * deleting it waits), UPDATE to change it. False when there is no such client (deleted a moment ago, or
 * another developer's): nothing is locked then, and the caller answers CLIENT_GONE.
 */
export async function lockClient(tx: Prisma.TransactionClient, developerId: string, id: string, mode: "KEY SHARE" | "UPDATE"): Promise<boolean> {
  const rows =
    mode === "UPDATE"
      ? await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Client" WHERE "id" = ${id} AND "developerId" = ${developerId} FOR UPDATE`
      : await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Client" WHERE "id" = ${id} AND "developerId" = ${developerId} FOR KEY SHARE`;
  return rows.length > 0;
}
