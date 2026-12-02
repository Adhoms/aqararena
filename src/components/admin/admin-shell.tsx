import type { ReactNode } from "react";
import Link from "next/link";
import { UiSwitches } from "@/components/ui-switches";
import { getT } from "@/i18n/server";

/** Header and page frame for every signed-in admin page. */
export async function AdminShell({ title, children, actions, back }: { title: ReactNode; children: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  const t = await getT();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-display text-lg text-ink no-underline">
            <span dir="ltr" className="tracking-[0.18em]">
              AQAR <span className="font-light text-brass">ARENA</span>
            </span>{" "}
            <span className="text-sm text-muted">· {t("Admin", "لوحة التحكم")}</span>
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            <Link href="/admin">{t("Home", "الرئيسية")}</Link>
            <Link href="/admin/developers/new">{t("+ Developer", "+ مطور")}</Link>
            <Link href="/admin/projects/new">{t("+ Project", "+ مشروع")}</Link>
            <Link href="/admin/import">{t("Excel import", "استيراد Excel")}</Link>
            <Link href="/admin/review">{t("Developer review", "مراجعة المطورين")}</Link>
            <Link href="/admin/accounts">{t("Accounts", "الحسابات")}</Link>
            <Link href="/admin/messages">{t("Messages", "الرسائل")}</Link>
            <Link href="/admin/alerts">{t("Subscribers", "المشتركين")}</Link>
            <Link href="/admin/stats">{t("Statistics", "الإحصائيات")}</Link>
            <a href={`/${t.locale}`} target="_blank" rel="noreferrer">
              {t("View site ↗", "عرض الموقع ↗")}
            </a>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <UiSwitches />
            <form action="/admin/logout" method="post">
              <button type="submit" className="admin-btn-ghost min-h-11">
                {t("Sign out", "خروج")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            {back && (
              <Link href={back.href} className="text-sm">
                {t("←", "→")} {back.label}
              </Link>
            )}
            <h1 className="font-display text-3xl font-light">{title}</h1>
          </div>
          {actions}
        </div>
        {children}
      </main>
    </div>
  );
}
