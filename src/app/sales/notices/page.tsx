import { nameIn } from "@/i18n/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Panel } from "@/components/admin/fields";
import { NoticeLink } from "@/components/sales/notice-link";
import { SalesShell } from "@/components/sales/sales-shell";
import { NOTICES_NOUN, formatCountUi, countUi, formatDateTimeUi } from "@/lib/format";
import { unitLabel } from "@/lib/sales/labels";
import { myNotices, NOTICE_LIST_LIMIT } from "@/lib/sales/notice-service";
import { noticeHref, noticeLabel } from "@/lib/sales/notices";
import { requireSales } from "@/lib/sales/session";
import { markAllNoticesRead } from "../notice-actions";
import { getT } from "@/i18n/server";
import { unpackText } from "@/lib/sales/bilingual";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Notices", "التنبيهات") };
}

// Holds about to end, then the salesperson's notices, newest first. Opening one marks it read.
// It reads the session on every request, so it renders per request (the Sales layout's Suspense holds it).
export default async function SalesNoticesPage() {
  const t = await getT();
  const me = await requireSales();
  const { soon, notices, more, unread } = await myNotices({ id: me.id, role: me.role, developerId: me.developer.id });

  return (
    <SalesShell me={me} title={t("Notices", "التنبيهات")}>
      {soon.length > 0 && (
        <Panel title={t(`Holds about to end (${formatCountUi(soon.length, t.locale)})`, `حجوزات قرّبت تخلص (${formatCountUi(soon.length, t.locale)})`)}>
          <p className="mb-3 text-sm text-muted">{t("Confirm the hold before its time runs out, or the unit goes back to available for the whole team.", "أكّد الحجز قبل ما وقته يخلص، وإلا الوحدة هترجع متاحة لكل الفريق.")}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {soon.map((h) => (
              <li key={h.id} className="border-b border-divider last:border-0">
                <Link href={`/sales/units/${h.unitId}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-ink no-underline hover:underline">
                  <span className="font-medium">
                    <bdi dir="ltr">{unitLabel(h.unit, t)}</bdi> · <bdi>{nameIn(t, h.unit.typology.project.nameAr, h.unit.typology.project.nameEn)}</bdi>
                  </span>
                  <span className="text-sm text-brass-dark">{t("until", "لحد")} {formatDateTimeUi(h.expiresAt, t.locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title={unread > 0 ? t(`New (${formatCountUi(unread, t.locale)})`, `الجديد (${formatCountUi(unread, t.locale)})`) : t("Notices", "التنبيهات")}>
        {notices.length === 0 ? (
          <p className="text-sm text-muted">{t("No notices. Here you'll hear when an offer waits for your approval or is approved, and when your hold ends or a client is moved to you.", "مفيش تنبيهات. هنا هتعرف لما عرض يستنى موافقتك أو يتوافق عليه، ولما حجزك يخلص أو يتنقلّك عميل.")}</p>
        ) : (
          <>
            {unread > 0 && (
              <div className="mb-4">
                <AdminForm action={markAllNoticesRead} submitLabel={t(`Mark ${countUi(unread, NOTICES_NOUN, t.locale)} as read`, `علّم ${countUi(unread, NOTICES_NOUN, t.locale)} كمقروء`)} submitClassName="admin-btn-ghost min-h-11 sm:min-h-0" pendingLabel={t("Marking…", "جارٍ التعليم…")}>
                  {null}
                </AdminForm>
              </div>
            )}
            <ul className="m-0 flex list-none flex-col p-0">
              {notices.map((n) => (
                <li key={n.id} className="border-b border-divider last:border-0">
                  <NoticeLink id={n.id} href={noticeHref(n.kind, n.refId)} unread={n.readAt === null}>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {n.readAt === null && (
                        <>
                          <span aria-hidden="true" className="size-2 flex-none rounded-full bg-brass" />
                          <span className="sr-only">{t("New:", "جديد:")} </span>
                        </>
                      )}
                      <span className="admin-badge">{noticeLabel(n.kind, t)}</span>
                      <span className="text-xs text-muted">{formatDateTimeUi(n.createdAt, t.locale)}</span>
                    </span>
                    <span className={n.readAt === null ? "font-medium text-ink" : "text-body"}>{unpackText(n.text, t.locale)}</span>
                  </NoticeLink>
                </li>
              ))}
            </ul>
            {more && <p className="mt-3 text-sm text-muted">{t("Showing the latest", "بيظهر آخر")} {formatCountUi(NOTICE_LIST_LIMIT, t.locale)} {t("notices.", "تنبيه.")}</p>}
          </>
        )}
      </Panel>
    </SalesShell>
  );
}
