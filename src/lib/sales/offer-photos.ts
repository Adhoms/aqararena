// Which of a project's photos an offer prints: one for the cover, and a few more as full pages.

export type PhotoRow = { kind: string; group: string | null; url: string };

/** Full-page photos after the project's own page. */
export const GALLERY_MAX = 4;

/** The order a brochure reads them in: the building from outside, then inside, then the rest. */
const ORDER: Record<string, number> = { EXTERIOR: 0, INTERIOR: 1 };
const rank = (p: PhotoRow) => (p.group && p.group in ORDER ? ORDER[p.group] : 2);

/**
 * The cover (the first exterior photo, else the first photo) and the gallery: what is left, exterior
 * first, at most GALLERY_MAX, each file once. Construction progress is for the project's page, never an
 * offer, unless there is nothing else (then it is the cover only). `media` comes in the developer's order.
 */
export function offerPhotos(media: PhotoRow[]): { cover: string | null; gallery: string[] } {
  const images = media.filter((m) => m.kind === "IMAGE" && m.url);
  const wanted = images.filter((m) => m.group !== "CONSTRUCTION");
  const sorted = wanted.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map(({ m }) => m.url);
  const cover = sorted[0] ?? images[0]?.url ?? null;
  const gallery = [...new Set(sorted.filter((url) => url !== cover))].slice(0, GALLERY_MAX);
  return { cover, gallery };
}
