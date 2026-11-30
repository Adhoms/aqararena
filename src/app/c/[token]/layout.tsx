import type { Metadata } from "next";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import "../../globals.css";

// The site's own faces, self-hosted by the build (as the offer page).
const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic", "latin"], weight: ["400", "500", "600"] });
const alexandria = Alexandria({ variable: "--font-alexandria", subsets: ["arabic", "latin"], weight: ["300", "400", "500"] });

// Every comparison is read from the database per request, and the page waits for it, as /o does.
export const instant = false;

export const metadata: Metadata = {
  title: "مقارنة وحدات · AqarArena",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * A root layout under a dynamic segment needs one value at build time (as /o): "-" is never a token, so
 * it prerenders the not-found page and touches no database; every real link renders when asked for.
 */
export function generateStaticParams() {
  return [{ token: "-" }];
}

// The client's comparison is its own root layout: Arabic, right to left, no site header or footer, and
// always light (no theme switch here).
export default function ComparisonLayout({ children }: LayoutProps<"/c/[token]">) {
  return (
    <html lang="ar" dir="rtl" className={`${plexArabic.variable} ${alexandria.variable} antialiased`}>
      <body className="min-h-dvh bg-ground font-sans leading-relaxed text-ink">{children}</body>
    </html>
  );
}
