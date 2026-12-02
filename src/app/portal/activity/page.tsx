import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Panel } from "@/components/admin/fields";
import { PortalShell } from "@/components/portal/portal-shell";
import { OFFERS_NOUN, SALES_NOUN, formatCountUi, countUi, formatDateTimeUi, formatDateUi, moneyUi } from "@/lib/format";
import { requireAccount } from "@/lib/portal/session";
import { roleLabel } from "@/lib/sales/fields";
import { unitLabel } from "@/lib/sales/labels";
import { NO_VALUE, type SalesValue } from "@/lib/sales/sale-price";
import { ACTIVITY_DAYS, readActivityDays, teamTotals, type TeamFigures } from "@/lib/sales/team";
import { ACTIVITY_LIST_LIMIT, companyActivity } from "@/lib/sales/team-service";
import { getT } from "@/i18n/server";
import { nameIn, type T } from "@/i18n/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Sales activity", "نشاط المبيعات")} | ${t("Developer portal", "بوابة المطورين")}` };
}

const figures = (t: T): [keyof TeamFigures, string][] => [
  ["offers", t("Offers sent", "عروض طلعت")],
  ["holds", t("Temporary holds", "حجوزات مؤقتة")],
  ["sales", t("Sales", "بيعات")],
  ["live", t("Live holds", "حجوزات سارية")],
];

/** The same in a table, short enough for five columns on a phone. */
const shortFigures = (t: T): Record<keyof TeamFigures, string> => ({ offers: t("Offers", "عروض"), holds: t("Holds", "حجوزات"), sales: t("Sales", "بيعات"), live: t("Live", "سارية") });

/** Sales value: pounds and dollars on lines of their own; sales with no stored price are counted, never shown as zero. */
async function Value({ value, sales }: { value: SalesValue; sales: number }) {
  const t = await getT();
  if (!sales) return "\u2014";
  return (
    <span className="flex flex-col">
      {value.EGP > 0 && <span className="whitespace-nowrap">{moneyUi(value.EGP, "EGP", t.locale)}</span>}
      {value.USD > 0 && <span className="whitespace-nowrap">{moneyUi(value.USD, "USD", t.locale)}</span>}
      {value.unpriced > 0 && <span className="font-sans text-xs text-muted">{countUi(value.unpriced, SALES_NOUN, t.locale)} {t("without a recorded price", "من غير سعر مسجّل")}</span>}
    </span>
  );
}

async function FigureTable({ label, first, rows }: { label: string; first: string; rows: ({ id: string; name: ReactNode; value: SalesValue } & TeamFigures)[] }) {
  const t = await getT();
  return (
    <div className="relative overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="admin-table max-sm:[&_td]:px-1.5! max-sm:[&_th]:px-1.5!">
        <thead>
          <tr>
            <th scope="col">{first}</th>
            {figures(t).map(([key, name]) => (
              <th key={key} scope="col">
                <span aria-hidden="true">{shortFigures(t)[key]}</span>
                <span className="sr-only">{name}</span>
              </th>
            ))}
            <th scope="col" className="max-sm:hidden">
              {t("Sales value", "قيمة البيعات")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="font-medium! text-ink!">
                {r.name}
                {r.sales > 0 && (
                  <span className="mt-1 block text-xs font-normal sm:hidden">
                    <span className="sr-only">{t("Sales value:", "قيمة البيعات:")} </span>
                    <Value value={r.value} sales={r.sales} />
                  </span>
                )}
              </th>
              {figures(t).map(([key]) => (
                <td key={key} className="tabular-nums">
                  {formatCountUi(r[key], t.locale)}
                </td>
              ))}
              <td className="tabular-nums max-sm:hidden">
                <Value value={r.value} sales={r.sales} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ListedUnit = { building: string | null; unitNumber: string | null; typology: { project: { nameAr: string; nameEn: string | null } } };
async function UnitName({ unit }: { unit: ListedUnit }) {
  const t = await getT();
  return (
    <span className="font-medium">
      <bdi dir="ltr">{unitLabel(unit, t)}</bdi> · <bdi>{nameIn(t, unit.typology.project.nameAr, unit.typology.project.nameEn)}</bdi>
    </span>
  );
}

const row = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-divider py-2.5 text-sm first:pt-0 last:border-0 last:pb-0";
const cut = (t: T, n: number, what: string) =>
  n >= ACTIVITY_LIST_LIMIT && (
    <p className="mt-3 text-sm text-muted">
      {t("Shows", "بيظهر")} {formatCountUi(ACTIVITY_LIST_LIMIT, t.locale)} {what} {t("at most.", "بالكتير.")}
    </p>
  );

// What a company's sales team did in AqarArena Sales, for the company's own account: figures, units and
// the salespeople's names. Clients stay with the team: nothing of theirs is read here.
export default async function PortalActivityPage({ searchParams }: PageProps<"/portal/activity">) {
  const t = await getT();
  const me = await requireAccount();
  // Without AqarArena Sales, the team page says so.
  if (!me.developer.salesEnabled) redirect("/portal/team");
  const days = readActivityDays((await searchParams).days);
  const a = await companyActivity(me.developerId, days);
  const totals = teamTotals(a.rows);

  return (
    <PortalShell company={nameIn(t, me.developer.nameAr, me.developer.nameEn)} title={t("Sales activity", "نشاط المبيعات")} back>
      <nav aria-label={t("Period", "الفترة")} className="flex flex-wrap gap-2">
        {ACTIVITY_DAYS.map((d) => (
          <Link
            key={d}
            href={`/portal/activity?days=${d}`}
            aria-current={d === days ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm no-underline sm:min-h-9 ${d === days ? "bg-brass-soft font-medium text-brass-dark hover:text-brass-dark" : "border border-line text-body hover:text-ink"}`}
          >
            {t("Last", "آخر")} {formatCountUi(d, t.locale)} {d <= 10 ? t("days", "أيام") : t("day", "يوم")}
          </Link>
        ))}
      </nav>

      <section aria-label={t("Total", "الإجمالي")} className="admin-panel">
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          {figures(t).map(([key, name]) => (
            <div key={key} className="flex flex-col gap-0.5">
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="m-0 font-display text-3xl font-light tabular-nums">{formatCountUi(totals[key], t.locale)}</dd>
              <dd className="m-0 text-xs text-muted">{key === "live" ? t("now", "دلوقتي") : t(`Previous period: ${formatCountUi(a.before[key], t.locale)}`, `الفترة اللي قبلها: ${formatCountUi(a.before[key], t.locale)}`)}</dd>
            </div>
          ))}
        </dl>
        <dl className="m-0 mt-5 grid gap-4 border-t border-divider pt-4 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted">{t("Sales value", "قيمة البيعات")}</dt>
            <dd className="m-0 font-display text-2xl font-light tabular-nums">
              <Value value={a.value.total} sales={totals.sales} />
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted">{t("Sales value of the previous period", "قيمة بيعات الفترة اللي قبلها")}</dt>
            <dd className="m-0 font-display text-2xl font-light tabular-nums">
              <Value value={a.value.before} sales={a.before.sales} />
            </dd>
          </div>
        </dl>
        <p className="mt-5 border-t border-divider pt-4 text-sm text-pretty text-muted">
          {t("\"Sale\" means a temporary hold the salesperson confirmed, so the unit became reserved. Units whose status you change yourself from Inventory aren't counted here. A sale's value is the price after discount in the client's last valid offer at the moment of confirmation, or the unit's price at the time if there's no offer.", "«بيعة» يعني حجز مؤقت السيلز أكّده والوحدة بقت محجوزة. الوحدات اللي بتغيّر حالتها بنفسك من المخزون مش محسوبة هنا. قيمة البيعة هي السعر بعد الخصم في آخر عرض ساري للعميل ساعة التأكيد، ولو مفيش عرض يبقى سعر الوحدة وقتها.")}
          {a.pending > 0 && t(`${countUi(a.pending, OFFERS_NOUN, t.locale)} waiting for the team lead's approval now.`, ` مستني موافقة قائد الفريق دلوقتي: ${countUi(a.pending, OFFERS_NOUN, t.locale)}.`)}
        </p>
      </section>

      <Panel title={t("Team", "الفريق")}>
        {a.rows.length === 0 ? (
          <p className="text-sm text-muted">
            {t("No team yet. Add one from", "لسه مفيش فريق. ضيفه من")} <Link href="/portal/team">{t("Sales team", "فريق المبيعات")}</Link>.
          </p>
        ) : (
          <FigureTable
            label={t("Team figures", "أرقام الفريق")}
            first={t("Salesperson", "السيلز")}
            rows={a.rows.map((r) => ({
              ...r,
              value: a.value.byAccount.get(r.id) ?? NO_VALUE,
              name: (
                <span className="flex flex-wrap items-center gap-2">
                  <bdi>{nameIn(t, r.nameAr, r.nameEn)}</bdi>
                  <span className="admin-badge">{roleLabel(r.role as "AGENT" | "LEAD", t)}</span>
                  {r.status !== "ACTIVE" && <span className="admin-badge-off">{t("Suspended", "موقوف")}</span>}
                </span>
              ),
            }))}
          />
        )}
      </Panel>

      {a.projects.length > 0 && (
        <Panel title={t("Projects", "المشروعات")}>
          <FigureTable label={t("Project figures", "أرقام المشروعات")} first={t("Project", "المشروع")} rows={a.projects.map((p) => ({ ...p, value: a.value.byProject.get(p.id) ?? NO_VALUE, name: <bdi>{p.name}</bdi> }))} />
        </Panel>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title={t("Live holds right now", "حجوزات سارية دلوقتي")}>
          {a.liveHolds.length === 0 ? (
            <p className="text-sm text-muted">{t("No live holds.", "مفيش حجوزات سارية.")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {a.liveHolds.map((h) => (
                <li key={h.id} className={row}>
                  <UnitName unit={h.unit} />
                  <span className="text-muted">
                    <bdi>{nameIn(t, h.salesAccount.nameAr, h.salesAccount.nameEn)}</bdi> {t("· until", "· لحد")} {formatDateTimeUi(h.expiresAt, t.locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {cut(t, a.liveHolds.length, t("holds", "حجز"))}
        </Panel>
        <Panel title={t("Latest sales", "آخر البيعات")}>
          {a.recentSales.length === 0 ? (
            <p className="text-sm text-muted">{t("No sales in this period.", "مفيش بيعات في الفترة دي.")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {a.recentSales.map((s) => (
                <li key={s.id} className={row}>
                  <UnitName unit={s.unit} />
                  <span className="text-muted">
                    <bdi>{nameIn(t, s.salesAccount.nameAr, s.salesAccount.nameEn)}</bdi> · {formatDateUi(s.convertedAt ?? s.updatedAt, t.locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {cut(t, a.recentSales.length, t("sales", "بيعة"))}
        </Panel>
      </div>
    </PortalShell>
  );
}
