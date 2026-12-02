import type { ReactNode } from "react";
import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { CompareTray } from "@/components/sales/compare-tray";
import { SalesNav } from "@/components/sales/sales-nav";
import { UiSwitches } from "@/components/ui-switches";
import { getT } from "@/i18n/server";
import { nameIn } from "@/i18n/ui";
import { dueFollowUpCount } from "@/lib/sales/client-service";
import { roleLabel } from "@/lib/sales/fields";
import { noticeCount } from "@/lib/sales/notice-service";
import type { SalesUser } from "@/lib/sales/session";

const brand = (
  <span dir="ltr" className="font-display text-lg tracking-[0.18em] text-ink">
    AQAR <span className="font-light text-brass">ARENA</span>
    <span className="ms-2 rounded-full bg-brand px-2 py-0.5 align-middle font-sans text-[11px] font-medium tracking-normal text-white">Sales</span>
  </span>
);

/** Header and frame for every signed-in /sales page. Reads today's follow-ups and the notices for the menu's badges. `comparing`: the units the page itself compares. */
export async function SalesShell({ me, title, children, actions, comparing }: { me: SalesUser; title: ReactNode; children: ReactNode; actions?: ReactNode; comparing?: string[] }) {
  const t = await getT();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [due, notices] = await Promise.all([dueFollowUpCount(actor), noticeCount(actor)]);
  return (
    <div className="min-h-screen">
      <header className="sm:sticky sm:top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Link href="/sales" className="inline-flex min-h-11 items-center no-underline sm:min-h-0">
            {brand}
          </Link>
          <span className="admin-badge">{nameIn(t, me.developer.nameAr, me.developer.nameEn)}</span>
          <nav aria-label={t("Sales menu", "قائمة المبيعات")} className="flex flex-wrap gap-1 text-sm">
            <SalesNav role={me.role} counts={{ due, notices }} />
          </nav>
          <div className="ms-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="text-muted">
              {nameIn(t, me.nameAr, me.nameEn)} · {roleLabel(me.role, t)}
            </span>
            <UiSwitches />
            <form action="/sales/logout" method="post">
              <button type="submit" className="admin-btn-ghost min-h-11">
                {t("Sign out", "خروج")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-3xl font-light">{title}</h1>
          {actions}
        </div>
        {children}
      </main>
      <CompareTray owner={me.id} shown={comparing} />
    </div>
  );
}

/** The centred card used by the sign-in and password pages. */
export function SalesCard({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <AuthPage>
      <div className="admin-panel flex w-full flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span className="self-start">{brand}</span>
          <h1 className="font-display text-2xl font-light">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {children}
      </div>
    </AuthPage>
  );
}
