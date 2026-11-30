import "server-only";
import type { PricePoint } from "@/lib/catalog/types";
import { db } from "@/lib/db";
import { pickTrend, type PriceTrend } from "./price-trend";
import { salesTypologyWhere } from "./scope";

/** The latest changes read; a price list changes a few times a year. */
const POINTS_LIMIT = 60;

/** A unit type's price history for Sales, or its project's (price-trend.ts). Only a type Sales shows `developerId`. */
export async function loadPriceTrend(developerId: string, typologyId: string): Promise<PriceTrend> {
  const type = await db.typology.findFirst({ where: { id: typologyId, ...salesTypologyWhere(developerId) }, select: { id: true, projectId: true } });
  if (!type) return { of: "none", since: null };
  const read = async (of: string | null): Promise<PricePoint[]> => {
    const rows = await db.priceHistory.findMany({
      where: { projectId: type.projectId, typologyId: of },
      orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
      take: POINTS_LIMIT,
      select: { recordedAt: true, pricePerM2: true },
    });
    return rows.reverse().map((r) => ({ date: r.recordedAt.toISOString().slice(0, 10), perM2: Number(r.pricePerM2) }));
  };
  const [own, project] = await Promise.all([read(type.id), read(null)]);
  return pickTrend(own, project);
}
