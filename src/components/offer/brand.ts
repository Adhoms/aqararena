import type { CSSProperties } from "react";
import { brandPalette } from "@/lib/catalog/brand";
import type { PublicSnapshot } from "@/lib/sales/offer-service";

/**
 * The developer's colours as the --o-* variables the offer's sheets are drawn with (offer.css). Without
 * colours (or in an offer issued before they existed) they are AqarArena's own.
 */
export function brandStyle(developer: PublicSnapshot["developer"]): CSSProperties {
  const p = brandPalette(developer.brandColor, developer.accentColor);
  return {
    "--o-deep": p.deep,
    "--o-on-deep": p.onDeep,
    "--o-on-deep-muted": p.onDeepMuted,
    "--o-ink": p.ink,
    "--o-accent": p.accent,
    "--o-accent-deep": p.accentOnDeep,
    "--o-tint": p.tint,
    "--o-tint-strong": p.tintStrong,
    "--o-line": p.line,
  } as CSSProperties;
}
