// A developer's two brand colours, and the palette a client's offer is drawn with from them. Pure, so
// the admin form, the portal and the offer share one check, and every pair reads well whatever the
// developer picked: text on the primary colour is white or dark by contrast, and the accent is moved
// only as far as each background needs.

/** AqarArena's own deep green and brass, used while a developer has set none. */
export const DEFAULT_PRIMARY = "#0d221e";
export const DEFAULT_ACCENT = "#e2a84a";

const INK = "#10231e";
const WHITE = "#ffffff";
/** WCAG's minimum for normal text. */
const READABLE = 4.5;

type Rgb = [number, number, number];

/** "#rrggbb" from "#rgb", "#rrggbb" or the same without the "#", in any case; null for anything else. */
export function parseHex(input: string | null | undefined): string | null {
  const v = (input ?? "").trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(v)) return `#${[...v].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/.test(v) ? `#${v}` : null;
}

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (rgb: Rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

/** `a` moved `t` (0 to 1) of the way to `b`. */
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex(x.map((n, i) => n * (1 - t) + y[i] * t) as Rgb);
};

function luminance(hex: string) {
  const [r, g, b] = toRgb(hex).map((n) => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `fg`, moved toward `toward` in small steps until it reads on `bg`; unchanged when it already does. */
function readableOn(fg: string, bg: string, toward: string) {
  for (let t = 0; t <= 1; t += 0.04) {
    const c = mix(fg, toward, t);
    if (contrast(c, bg) >= READABLE) return c;
  }
  return toward;
}

export type BrandPalette = {
  /** The cover, the closing page and the table's header. */
  deep: string;
  /** Text on `deep`. */
  onDeep: string;
  onDeepMuted: string;
  /** Text on a light page: the primary colour when it is dark enough, else AqarArena's ink. */
  ink: string;
  /** Titles and figures on a light page. */
  accent: string;
  /** The accent where it sits on `deep`. */
  accentOnDeep: string;
  /** Pale panels, and the stronger band of a table. */
  tint: string;
  tintStrong: string;
  /** Hairlines. */
  line: string;
};

export function brandPalette(primary: string | null | undefined, accent: string | null | undefined): BrandPalette {
  const deep = parseHex(primary) ?? DEFAULT_PRIMARY;
  const base = parseHex(accent) ?? DEFAULT_ACCENT;
  const onDeep = contrast(WHITE, deep) >= contrast(INK, deep) ? WHITE : INK;
  return {
    deep,
    onDeep,
    onDeepMuted: mix(onDeep, deep, 0.32),
    ink: contrast(deep, WHITE) >= 7 ? deep : INK,
    accent: readableOn(base, WHITE, "#000000"),
    accentOnDeep: readableOn(base, deep, onDeep),
    tint: mix(base, WHITE, 0.88),
    tintStrong: mix(base, WHITE, 0.72),
    line: mix(base, WHITE, 0.55),
  };
}
