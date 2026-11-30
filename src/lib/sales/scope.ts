import type { Prisma } from "@/generated/prisma/client";

// The one rule for what AqarArena Sales shows a developer's salespeople: a unit of that developer's,
// in a published project, of a unit type with a starting price (the public catalog's rule too).
// Every Sales read and the hold actions go through these, and a unit that stops matching loses its
// holds (src/lib/sales/hold-service.ts releaseHoldsOutOfSales). Pure, so it is unit-tested.

/** A unit type visible to Sales for `developerId`. */
export function salesTypologyWhere(developerId: string): Prisma.TypologyWhereInput {
  return { priceFrom: { not: null }, project: { developerId, published: true } };
}

/** A unit visible to Sales for `developerId`. */
export function salesUnitWhere(developerId: string): Prisma.UnitWhereInput {
  return { typology: salesTypologyWhere(developerId) };
}

/**
 * A price offer `developerId`'s Sales may read or change: one of that developer's, made by one of its
 * own salespeople. Offers are history, so they stay with the developer that issued them even when the
 * unit later leaves its Sales inventory (the offer then shows the unit as taken).
 */
export function salesOfferWhere(developerId: string): Prisma.SalesOfferWhereInput {
  return { developerId, salesAccount: { developerId } };
}

/** Offers `me` may open: an agent their own, a team lead the team's. */
export function openOfferWhere(me: ScopeActor): Prisma.SalesOfferWhereInput {
  return me.role === "LEAD" ? salesOfferWhere(me.developerId) : { ...salesOfferWhere(me.developerId), salesAccountId: me.id };
}

/** What decides whether a hold still belongs in Sales. */
export type HoldScopeFacts = {
  /** The developer of the salesperson who holds the unit. */
  holderDeveloperId: string;
  /** The developer of the held unit's project, and whether the project is published and the type priced. */
  unitDeveloperId: string;
  published: boolean;
  priced: boolean;
};

/** A hold counts only while its unit is visible to Sales for the holder's own developer. */
export const holdInSales = (h: HoldScopeFacts) => h.holderDeveloperId === h.unitDeveloperId && h.published && h.priced;

/**
 * Whether saving a project takes its units out of Sales: it moves to another developer, or ends up
 * unpublished. `published` undefined means the save leaves it as it was (e.g. an import without the column).
 */
export const projectLeavesSales = (before: { developer: string; published: boolean }, after: { developer: string; published?: boolean }) =>
  after.developer !== before.developer || (after.published ?? before.published) === false;

/** The signed-in salesperson, as the scope rules need them (the same shape as HoldActor and OfferActor). */
export type ScopeActor = { id: string; role: "AGENT" | "LEAD"; developerId: string };

/**
 * Clients `me` may read or change (spec section 3): an agent their own, a team lead every client of the
 * team. Always one developer's, owned by one of its own salespeople: nothing crosses developers.
 */
export function salesClientWhere(me: ScopeActor): Prisma.ClientWhereInput {
  const team: Prisma.ClientWhereInput = { developerId: me.developerId, owner: { developerId: me.developerId } };
  return me.role === "LEAD" ? team : { ...team, ownerId: me.id };
}

/**
 * Every client of `me`'s team, whoever owns it, agent or lead. Only for the one-client-per-phone check (a
 * phone typed for a new client is looked up across the team, to say whose client it is); lists, pages and
 * actions use salesClientWhere.
 */
export function teamClientWhere(me: ScopeActor): Prisma.ClientWhereInput {
  return { developerId: me.developerId, owner: { developerId: me.developerId } };
}

/** Comparisons `me` may open in Sales: an agent their own, a team lead the team's. */
export function salesComparisonWhere(me: ScopeActor): Prisma.ComparisonWhereInput {
  const team: Prisma.ComparisonWhereInput = { developerId: me.developerId, salesAccount: { developerId: me.developerId } };
  return me.role === "LEAD" ? team : { ...team, salesAccountId: me.id };
}

/** Holds made by a company's salespeople, live or not. `developerId` is the signed-in account's own, never a form's. */
export function companyHoldWhere(developerId: string): Prisma.UnitHoldWhereInput {
  return { salesAccount: { developerId } };
}

/** The same for a salesperson: holds made by the salespeople of `me`'s developer. */
export function teamHoldWhere(me: ScopeActor): Prisma.UnitHoldWhereInput {
  return companyHoldWhere(me.developerId);
}

/** Every salesperson of `me`'s developer, active or not (the erasure never matches a client by one of their emails). */
export function teamAccountWhere(me: ScopeActor): Prisma.SalesAccountWhereInput {
  return { developerId: me.developerId };
}

/** Who a team lead (`me`) may hand a client to: an active salesperson of the same developer. */
export function transferTargetWhere(me: ScopeActor): Prisma.SalesAccountWhereInput {
  return { ...teamAccountWhere(me), status: "ACTIVE" };
}
