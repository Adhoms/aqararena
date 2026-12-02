"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "@phosphor-icons/react";
import { THEME_KEY, defaultTheme, savedTheme, type Theme } from "@/lib/theme";

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** Re-renders whenever <html data-theme> changes. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => "light");
}

function readSaved(): Theme | null {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    // Private mode: only the cookie can say.
  }
  return savedTheme(document.cookie, stored);
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/**
 * Keeps <html data-theme> right after the first paint: pages differ in their default (the developers'
 * page starts dark, the rest of the public site light), so moving between them without a reload
 * applies it again, as does a development remount that resets <html>.
 */
export function ThemeSync() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    apply(readSaved() ?? defaultTheme(pathname));
  }, [pathname]);
  return null;
}

/** Switches between light and dark, and remembers the choice. */
export function ThemeToggle({ toDark, toLight }: { toDark: string; toLight: string }) {
  const theme = useTheme();
  const label = theme === "dark" ? toLight : toDark;

  function toggle() {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    apply(next);
    document.cookie = `${THEME_KEY}=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: the cookie keeps the choice.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="press inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-line-strong hover:bg-ink/5"
    >
      {/* Both icons are in the page and the theme shows one, so the right one is there from the first paint. */}
      <Sun size={20} aria-hidden="true" className="hidden dark:block" />
      <Moon size={20} aria-hidden="true" className="dark:hidden" />
    </button>
  );
}
