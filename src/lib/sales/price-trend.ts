import type { PricePoint } from "@/lib/catalog/types";

// Which price history the Sales unit page shows, and its changes, as pure functions so they are tested.
// A point is a starting price per m² on the day it changed (lib/price-history.ts); a price holds until the next.

/**
 * The unit type's own history when its price has changed; otherwise the project's average, when that has;
 * otherwise nothing to draw, only the day the current price is recorded from.
 */
export type PriceTrend =
  | { of: "type"; points: PricePoint[] }
  | { of: "project"; points: PricePoint[]; typeSince: string | null }
  | { of: "none"; since: string | null };

export function pickTrend(type: PricePoint[], project: PricePoint[]): PriceTrend {
  if (type.length >= 2) return { of: "type", points: type };
  const since = type[0]?.date ?? null;
  return project.length >= 2 ? { of: "project", points: project, typeSince: since } : { of: "none", since };
}

export type PriceStep = PricePoint & { pct: number | null };

/** Each change with its percent against the one before (one decimal; null for the first), the latest first. */
export function priceSteps(points: PricePoint[]): PriceStep[] {
  return points
    .map((p, i) => {
      const before = points[i - 1]?.perM2;
      return { ...p, pct: before ? Math.round(((p.perM2 - before) / before) * 1000) / 10 : null };
    })
    .reverse();
}
