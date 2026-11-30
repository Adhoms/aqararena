import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Panel } from "@/components/admin/fields";
import { PortalShell } from "@/components/portal/portal-shell";
import { OFFERS_NOUN, countAr, formatCountAr as num, formatDateAr, formatDateTimeAr } from "@/lib/format";
import { requireAccount } from "@/lib/portal/session";
import { ROLE_LABELS } from "@/lib/sales/fields";
import { unitLabel } from "@/lib/sales/labels";
import { ACTIVITY_DAYS, readActivityDays, teamTotals, type TeamFigures } from "@/lib/sales/team";
import { ACTIVITY_LIST_LIMIT, companyActivity } from "@/lib/sales/team-service";

export const metadata: Metadata = { title: "نشاط المبيعات | بوابة المطورين" };

const FIGURES: [keyof TeamFigures, string][] = [
  ["offers", "عروض طلعت"],
  ["holds", "حجوزات مؤقتة"],
  ["sales", "بيعات"],
  ["live", "حجوزات سارية"],
];

/** The same in a table, short enough for five columns on a phone. */
const SHORT: Record<keyof TeamFigures, string> = { offers: "عروض", holds: "حجوزات", sales: "بيعات", live: "سارية" };

function FigureTable({ label, first, rows }: { label: string; first: string; rows: ({ id: string; name: ReactNode } & TeamFigures)[] }) {
  return (
    <div className="relative overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="admin-table max-sm:[&_td]:px-1.5! max-sm:[&_th]:px-1.5!">
        <thead>
          <tr>
            <th scope="col">{first}</th>
            {FIGURES.map(([key, name]) => (
              <th key={key} scope="col">
                <span aria-hidden="true">{SHORT[key]}</span>
                <span className="sr-only">{name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="font-medium! text-ink!">
                {r.name}
              </th>
              {FIGURES.map(([key]) => (
                <td key={key} className="tabular-nums">
                  {num(r[key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ListedUnit = { building: string | null; unitNumber: string | null; typology: { project: { nameAr: string } } };
function UnitName({ unit }: { unit: ListedUnit }) {
  return (
    <span className="font-medium">
      <bdi dir="ltr">{unitLabel(unit)}</bdi> · <bdi>{unit.typology.project.nameAr}</bdi>
    </span>
  );
}

const row = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-divider py-2.5 text-sm first:pt-0 last:border-0 last:pb-0";
const cut = (n: number, what: string) => n >= ACTIVITY_LIST_LIMIT && <p className="mt-3 text-sm text-muted">بيظهر {num(ACTIVITY_LIST_LIMIT)} {what} بالكتير.</p>;

// What a company's sales team did in AqarArena Sales, for the company's own account: figures, units and
// the salespeople's names. Clients stay with the team: nothing of theirs is read here.
export default async function PortalActivityPage({ searchParams }: PageProps<"/portal/activity">) {
  const me = await requireAccount();
  // Without AqarArena Sales, the team page says so.
  if (!me.developer.salesEnabled) redirect("/portal/team");
  const days = readActivityDays((await searchParams).days);
  const a = await companyActivity(me.developerId, days);
  const totals = teamTotals(a.rows);

  return (
    <PortalShell company={me.developer.nameAr} title="نشاط المبيعات" back>
      <nav aria-label="الفترة" className="flex flex-wrap gap-2">
        {ACTIVITY_DAYS.map((d) => (
          <Link
            key={d}
            href={`/portal/activity?days=${d}`}
            aria-current={d === days ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm no-underline sm:min-h-9 ${d === days ? "bg-brass-soft font-medium text-brass-dark hover:text-brass-dark" : "border border-line text-body hover:text-ink"}`}
          >
            آخر {num(d)} {d <= 10 ? "أيام" : "يوم"}
          </Link>
        ))}
      </nav>

      <section aria-label="الإجمالي" className="admin-panel">
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          {FIGURES.map(([key, name]) => (
            <div key={key} className="flex flex-col gap-0.5">
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="m-0 font-display text-3xl font-light tabular-nums">{num(totals[key])}</dd>
              <dd className="m-0 text-xs text-muted">{key === "live" ? "دلوقتي" : `الفترة اللي قبلها: ${num(a.before[key])}`}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 border-t border-divider pt-4 text-sm text-pretty text-muted">
          «بيعة» يعني حجز مؤقت السيلز أكّده والوحدة بقت محجوزة. الوحدات اللي بتغيّر حالتها بنفسك من المخزون مش محسوبة هنا.
          {a.pending > 0 && ` مستني موافقة قائد الفريق دلوقتي: ${countAr(a.pending, OFFERS_NOUN)}.`}
        </p>
      </section>

      <Panel title="الفريق">
        {a.rows.length === 0 ? (
          <p className="text-sm text-muted">
            لسه مفيش فريق. ضيفه من <Link href="/portal/team">فريق المبيعات</Link>.
          </p>
        ) : (
          <FigureTable
            label="أرقام الفريق"
            first="السيلز"
            rows={a.rows.map((r) => ({
              ...r,
              name: (
                <span className="flex flex-wrap items-center gap-2">
                  <bdi>{r.nameAr}</bdi>
                  <span className="admin-badge">{ROLE_LABELS[r.role]}</span>
                  {r.status !== "ACTIVE" && <span className="admin-badge-off">موقوف</span>}
                </span>
              ),
            }))}
          />
        )}
      </Panel>

      {a.projects.length > 0 && (
        <Panel title="المشروعات">
          <FigureTable label="أرقام المشروعات" first="المشروع" rows={a.projects.map((p) => ({ ...p, name: <bdi>{p.name}</bdi> }))} />
        </Panel>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="حجوزات سارية دلوقتي">
          {a.liveHolds.length === 0 ? (
            <p className="text-sm text-muted">مفيش حجوزات سارية.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {a.liveHolds.map((h) => (
                <li key={h.id} className={row}>
                  <UnitName unit={h.unit} />
                  <span className="text-muted">
                    <bdi>{h.salesAccount.nameAr}</bdi> · لحد {formatDateTimeAr(h.expiresAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {cut(a.liveHolds.length, "حجز")}
        </Panel>
        <Panel title="آخر البيعات">
          {a.recentSales.length === 0 ? (
            <p className="text-sm text-muted">مفيش بيعات في الفترة دي.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {a.recentSales.map((s) => (
                <li key={s.id} className={row}>
                  <UnitName unit={s.unit} />
                  <span className="text-muted">
                    <bdi>{s.salesAccount.nameAr}</bdi> · {formatDateAr(s.convertedAt ?? s.updatedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {cut(a.recentSales.length, "بيعة")}
        </Panel>
      </div>
    </PortalShell>
  );
}
