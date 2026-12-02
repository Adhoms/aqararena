import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, type Locale } from "./config";
import { translator, uiLocale, type T } from "./ui";

/** The signed-in screens' language for this request (admin, portal, Sales): the saved choice, else English. */
export const getUiLocale = cache(async (): Promise<Locale> => uiLocale((await cookies()).get(LOCALE_COOKIE)?.value));

/** The wording picker for this request, in server components, server actions and route handlers. */
export const getT = cache(async (): Promise<T> => translator(await getUiLocale()));
