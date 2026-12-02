/**
 * Where the visitor's light/dark choice is saved, as a cookie and in localStorage under the same name.
 * Without a choice the public site is light; the developers' page, the portal, Sales and the admin
 * area are dark.
 */
export const THEME_KEY = "theme";

export type Theme = "light" | "dark";

/** Public paths that start dark: the developers' landing page. */
const DARK_PUBLIC_PATH = /^\/(ar|en)\/dev(\/|$)/;

export const defaultTheme = (pathname: string): Theme =>
  /^\/(admin|portal|sales)(\/|$)/.test(pathname) || DARK_PUBLIC_PATH.test(pathname) ? "dark" : "light";

/** The saved choice: the cookie, or localStorage (where choices were kept before the cookie). */
export function savedTheme(cookie: string, stored: string | null): Theme | null {
  const fromCookie = new RegExp(`(?:^|; )${THEME_KEY}=(light|dark)(?:;|$)`).exec(cookie)?.[1];
  const value = fromCookie ?? stored;
  return value === "light" || value === "dark" ? value : null;
}

// The two scripts below run in <head>, before the first paint, so neither the other theme nor the
// other language ever flashes. They repeat savedTheme/defaultTheme in plain script.

const READ_THEME = `var c=document.cookie,m=/(?:^|; )${THEME_KEY}=(light|dark)(?:;|$)/.exec(c),s=null;try{s=localStorage.getItem("${THEME_KEY}")}catch(e){}var v=m?m[1]:s;`;

/** The public site (language in the path; light unless chosen otherwise, dark on the developers' page). */
export const THEME_INIT_SCRIPT = `try{${READ_THEME}if(v==="dark"||(v!=="light"&&${DARK_PUBLIC_PATH}.test(location.pathname)))document.documentElement.dataset.theme="dark"}catch(e){}`;

/** The admin, portal and Sales: dark unless light was chosen; English unless Arabic was chosen. */
export const UI_INIT_SCRIPT = `try{var d=document.documentElement;${READ_THEME}d.dataset.theme=v==="light"?"light":"dark";if(/(?:^|; )NEXT_LOCALE=ar(?:;|$)/.test(c)){d.lang="ar";d.dir="rtl"}}catch(e){}`;
