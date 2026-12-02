import type { ProjectStats } from "@/lib/stats";
import { getT } from "@/i18n/server";
import { formatCountUi } from "@/lib/format";
import { changePct, CONTACT_EVENTS, SHOWN_STAT_EVENTS, statLabel, type StatEvent } from "@/lib/stats-events";

// Visitor statistics for a list of projects, for the admin and the developer portal.

/** A number with its change from the period before, e.g. "120 ↑ 20%". */
async function Figure({ now, before }: { now: number; before: number }) {
  const t = await getT();
  const num = (n: number) => formatCountUi(n, t.locale);
  const pct = changePct({ now, before });
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="font-semibold">{num(now)}</span>
      {pct !== null && pct !== 0 && (
        <span className={`text-xs ${pct > 0 ? "admin-ok" : "text-danger"}`}>
          {pct > 0 ? "↑" : "↓"} {num(Math.abs(pct))}{t("%", "٪")}
        </span>
      )}
    </span>
  );
}

const sum = (s: ProjectStats, events: StatEvent[]) =>
  events.reduce((acc, e) => ({ now: acc.now + s.totals[e].now, before: acc.before + s.totals[e].before }), { now: 0, before: 0 });

export async function StatsTable({ rows, days = 30 }: { rows: { id: string; name: string; href?: string; stats: ProjectStats }[]; days?: number }) {
  const t = await getT();
  const num = (n: number) => formatCountUi(n, t.locale);
  if (rows.length === 0) return <p className="text-sm text-muted">{t("No projects published yet.", "مافيش مشروعات منشورة لسه.")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {t(`Last ${num(days)} days; the arrow compares with the ${num(days)} days before. Each visitor is counted once per session for everything they did. The figures are estimates and don't identify visitors.`, `آخر ${num(days)} يوم، والسهم بيقارن بالـ ${num(days)} يوم اللي قبلهم. كل زائر بيتحسب مرة واحدة في الجلسة لكل حاجة عملها. الأرقام تقديرية ومش بتعرّف الزوار.`)}
      </p>
      <div className="overflow-x-auto">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Project", "المشروع")}</th>
              <th>{statLabel("VIEW", t)}</th>
              <th>{t("Contact taps", "ضغطات التواصل")}</th>
              <th>{statLabel("FAVORITE", t)}</th>
              <th>{statLabel("COMPARE", t)}</th>
              <th>{t("Alert subscribers", "مشتركين التنبيهات")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, href, stats }) => (
              <tr key={id}>
                <td>
                  <details>
                    <summary className="cursor-pointer font-medium">{href ? <a href={href}>{name}</a> : name}</summary>
                    <dl className="mt-2 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-xs">
                      {SHOWN_STAT_EVENTS.map((e) => (
                        <div key={e} className="contents">
                          <dt className="text-muted">{statLabel(e, t)}</dt>
                          <dd>
                            <Figure {...stats.totals[e]} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </td>
                <td>
                  <Figure {...stats.totals.VIEW} />
                </td>
                <td>
                  <Figure {...sum(stats, CONTACT_EVENTS)} />
                </td>
                <td>
                  <Figure {...stats.totals.FAVORITE} />
                </td>
                <td>
                  <Figure {...stats.totals.COMPARE} />
                </td>
                <td className="font-semibold">{num(stats.subscribers)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
