import type { OfferCopy } from "./offer-copy";

/** "2 Bedroom" / "غرفتين نوم": the unit's bedrooms as a title line. Null when the count isn't known. */
export function bedroomsLine(n: number | null, words: OfferCopy["brochure"]["bedrooms"]): string | null {
  if (n === null) return null;
  if (n === 0) return words.studio;
  if (n === 1) return words.one;
  if (n === 2) return words.two;
  return (n <= 10 ? words.few : words.many).replace("{n}", String(n));
}
