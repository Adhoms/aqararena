import { Suspense, type ReactNode } from "react";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import { LangSync, UiLocaleProvider } from "@/i18n/client";
import { directionOf } from "@/i18n/config";
import { getUiLocale } from "@/i18n/server";
import { UI_DEFAULT_LOCALE } from "@/i18n/ui";
import { UI_INIT_SCRIPT } from "@/lib/theme";
import { ThemeSync } from "./theme-toggle";

const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic", "latin"], weight: ["400", "500", "600"] });
const alexandria = Alexandria({ variable: "--font-alexandria", subsets: ["arabic", "latin"], weight: ["300", "400", "500"] });

/**
 * The document shared by the admin, portal and Sales root layouts. The shell is written in the default
 * language and theme; the script in <head> applies the saved ones before anything is painted. Every
 * page reads the session cookie, so the content streams in behind one Suspense boundary.
 */
export function UiDocument({ children, bodyClassName = "" }: { children: ReactNode; bodyClassName?: string }) {
  return (
    <html
      lang={UI_DEFAULT_LOCALE}
      dir={directionOf(UI_DEFAULT_LOCALE)}
      data-theme="dark"
      className={`${plexArabic.variable} ${alexandria.variable} h-full antialiased`}
      // The script below changes lang, dir and data-theme before React loads.
      suppressHydrationWarning
    >
      {/* eslint-disable-next-line @next/next/no-head-element -- the app router has no <Head>: the script must run before the first paint */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_INIT_SCRIPT }} />
      </head>
      <body className={`min-h-full font-sans leading-relaxed ${bodyClassName}`}>
        <ThemeSync />
        <Suspense
          fallback={
            // Written before the request is known: both lines are sent and <html lang> shows one.
            <p className="p-8 text-muted">
              <span className="[html[lang=ar]_&]:hidden">Loading…</span>
              <span lang="ar" className="hidden [html[lang=ar]_&]:inline">
                جارٍ التحميل…
              </span>
            </p>
          }
        >
          <Localized>{children}</Localized>
        </Suspense>
      </body>
    </html>
  );
}

async function Localized({ children }: { children: ReactNode }) {
  const locale = await getUiLocale();
  return (
    <UiLocaleProvider locale={locale}>
      <LangSync locale={locale} />
      {children}
    </UiLocaleProvider>
  );
}
