import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { loadPublicComparison } from "@/lib/sales/comparison-service";
import { isComparisonToken } from "@/lib/sales/offer-token";

/** The comparison behind a client's link, read once per request; null for a token that isn't one or an unknown one. */
export const publicComparison = cache(async (token: string) => {
  if (!isComparisonToken(token)) return null;
  await connection();
  return loadPublicComparison(token);
});
