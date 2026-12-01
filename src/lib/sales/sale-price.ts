import type { Currency } from "@/lib/property";
import { asSnapshot } from "./offer-snapshot";
import type { OfferStatusValue } from "./offers";

// What a sale is worth, as pure functions: the price stored when a hold is confirmed, and the totals of
// several sales. Pounds and dollars are never added together.

export type SalePrice = { price: number; currency: Currency };
export type OfferForSale = { id: string; clientId: string | null; status: OfferStatusValue; issuedAt: Date; validUntil: Date; snapshot: unknown };
type UnitForSale = { price: number | null; typePrice: number | null; currency: Currency };

/**
 * The price of a sale: the net price, as issued, of the latest usable offer, else the unit's list price
 * now. `offers` are the confirming salesperson's own on this unit; usable means out (within limits or
 * approved), not cancelled and not expired. A hold for a client counts that client's offers only. A hold
 * with no client counts them only when they are all for one client; otherwise nothing says which of them
 * was the deal. A list price that moved since doesn't matter: an offer stands as issued (offers.ts clientBanner).
 */
export function salePriceOf(holdClientId: string | null, offers: OfferForSale[], unit: UnitForSale, now: Date): SalePrice | null {
  const usable = offers
    .filter((o) => o.status === "ISSUED" && now.getTime() < o.validUntil.getTime())
    .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime() || (a.id < b.id ? 1 : -1));
  const clients = new Set(usable.map((o) => o.clientId));
  const clientId = holdClientId ?? (clients.size === 1 ? usable[0].clientId : null);
  if (clientId !== null) {
    for (const o of usable) {
      const snap = o.clientId === clientId ? asSnapshot(o.snapshot) : null;
      if (snap) return { price: snap.price, currency: snap.currency };
    }
  }
  const list = unit.price ?? unit.typePrice;
  return list === null ? null : { price: Math.round(list), currency: unit.currency };
}

/** Sales in pounds and in dollars, apart, and how many have no stored price. */
export type SalesValue = { EGP: number; USD: number; unpriced: number };
/** Some sales in one currency (null: no stored price): their total and how many. */
export type SaleGroup = { currency: Currency | null; total: number; sales: number };

export const NO_VALUE: SalesValue = { EGP: 0, USD: 0, unpriced: 0 };

function plus(v: SalesValue, g: SaleGroup): SalesValue {
  return g.currency === null ? { ...v, unpriced: v.unpriced + g.sales } : { ...v, [g.currency]: v[g.currency] + g.total };
}

export const salesValue = (groups: SaleGroup[]): SalesValue => groups.reduce(plus, NO_VALUE);

/** The same per salesperson or project; a group without a key counts for none. */
export function salesValueBy<G extends SaleGroup>(groups: G[], keyOf: (g: G) => string | null | undefined): Map<string, SalesValue> {
  const out = new Map<string, SalesValue>();
  for (const g of groups) {
    const key = keyOf(g);
    if (key) out.set(key, plus(out.get(key) ?? NO_VALUE, g));
  }
  return out;
}
