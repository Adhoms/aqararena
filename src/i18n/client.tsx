"use client";

import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from "react";
import { directionOf, type Locale } from "./config";
import { translator, UI_DEFAULT_LOCALE, type T } from "./ui";

const UiLocaleContext = createContext<Locale>(UI_DEFAULT_LOCALE);

/** Hands the request's language to client components. The area's root layout sets it. */
export function UiLocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <UiLocaleContext.Provider value={locale}>{children}</UiLocaleContext.Provider>;
}

/** Keeps <html lang and dir> in step with the language the page was written in (React resets them on a development remount). */
export function LangSync({ locale }: { locale: Locale }) {
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
  }, [locale]);
  return null;
}

/** The wording picker in client components (server components use getT from ./server). */
export function useT(): T {
  const locale = useContext(UiLocaleContext);
  return useMemo(() => translator(locale), [locale]);
}
