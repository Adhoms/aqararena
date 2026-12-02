"use client";

import { LOCALE_COOKIE } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { ThemeToggle } from "./theme-toggle";

/** The language and light/dark switches of the admin, portal and Sales screens. */
export function UiSwitches({ className = "" }: { className?: string }) {
  const t = useT();
  const target = t.locale === "ar" ? "en" : "ar";

  function switchLanguage() {
    document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
    // A full load: <html lang and dir> and every server-written line change together.
    window.location.reload();
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={switchLanguage}
        lang={target}
        aria-label={t("التبديل إلى العربية", "Switch to English")}
        className="press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-line px-3 font-display text-sm text-ink hover:border-line-strong hover:bg-ink/5"
      >
        {t("العربية", "English")}
      </button>
      <ThemeToggle toDark={t("Switch to dark mode", "الوضع الداكن")} toLight={t("Switch to light mode", "الوضع الفاتح")} />
    </div>
  );
}
