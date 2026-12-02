import type { ReactNode } from "react";
import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { UiSwitches } from "@/components/ui-switches";
import { getT } from "@/i18n/server";

/** Header and frame for every signed-in portal page. */
export async function PortalShell({
  company,
  title,
  children,
  actions,
  back,
}: {
  company: string;
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  back?: boolean;
}) {
  const t = await getT();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Link href="/portal" className="font-display text-lg text-ink no-underline">
            <span dir="ltr" className="tracking-[0.18em]">
              AQAR <span className="font-light text-brass">ARENA</span>
            </span>{" "}
            <span className="text-sm text-muted">{t("· Developer portal", "· بوابة المطورين")}</span>
          </Link>
          <span className="admin-badge">{company}</span>
          <nav className="flex flex-wrap gap-4 text-sm">
            <Link href="/portal">{t("My projects", "مشروعاتي")}</Link>
            <Link href="/portal/team">{t("Sales team", "فريق المبيعات")}</Link>
            <Link href="/portal/activity">{t("Sales activity", "نشاط المبيعات")}</Link>
            <Link href="/portal/password">{t("Password", "كلمة المرور")}</Link>
            <a href={`/${t.locale}`} target="_blank" rel="noreferrer">
              {t("Site ↗", "الموقع ↗")}
            </a>
          </nav>
          {/* A plain POST to a route: the browser does a full page load, so no client state outlives the session. */}
          <div className="ms-auto flex items-center gap-2">
            <UiSwitches />
            <form action="/portal/logout" method="post">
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
              <Link href="/portal" className="text-sm">
                {t("← My projects", "→ مشروعاتي")}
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

/** The centred card used by the sign-in, request and password pages. */
export async function PortalCard({ title, subtitle, children, wide }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean }) {
  const t = await getT();
  return (
    <AuthPage wide={wide}>
      <div className="admin-panel flex w-full flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Link href={`/${t.locale}`} className="font-display text-sm text-muted no-underline">
            {t("AqarArena · Developer portal", "AqarArena · بوابة المطورين")}
          </Link>
          <h1 className="font-display text-2xl font-light">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {children}
      </div>
    </AuthPage>
  );
}
