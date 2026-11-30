import { Panel } from "@/components/admin/fields";
import { Money } from "@/components/sales/money";
import type { PricePoint } from "@/lib/catalog/types";
import { formatDateAr } from "@/lib/format";
import { changePct } from "@/lib/price-points";
import type { Currency } from "@/lib/property";
import { priceSteps, type PriceTrend } from "@/lib/sales/price-trend";

// Points are whole days: read at noon UTC, so they stay the same day on Cairo's calendar.
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
const fullDate = (iso: string) => formatDateAr(day(iso), "long");
const monthYear = (iso: string) => day(iso).toLocaleDateString("ar-EG", { month: "short", year: "numeric", timeZone: "Africa/Cairo" });
/** "+10%" / "−2.3%", sign first. */
const percent = (pct: number) => `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`;

/** A stepped line: a price holds until the developer changes it. Time runs left to right. */
function Chart({ points }: { points: PricePoint[] }) {
  // Positions in percent of the plot: x by date, y by price with a little room above and below.
  // The last change stops short of the edge, so today's price shows as a level and not only a jump.
  const LAST_X = 90;
  const [first, last] = [points[0], points[points.length - 1]];
  const t0 = Date.parse(first.date);
  const span = Math.max(1, Date.parse(last.date) - t0);
  const values = points.map((p) => p.perM2);
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const at = points.map((p) => ({ x: ((Date.parse(p.date) - t0) / span) * LAST_X, y: range ? 88 - ((p.perM2 - low) / range) * 76 : 50 }));
  const line = `${at.map((p, i) => (i === 0 ? `M${p.x},${p.y}` : `H${p.x}V${p.y}`)).join("")}H100`;
  return (
    // The list of changes below says the same in words.
    <div dir="ltr" aria-hidden="true" className="flex flex-col gap-2">
      <div className="relative h-36">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={`${line}V100H0Z`} className="fill-brass-soft" />
          <path d={line} fill="none" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-brass" />
        </svg>
        {at.map((p, i) => (
          <span key={points[i].date} style={{ left: `${p.x}%`, top: `${p.y}%` }} className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface bg-brass" />
        ))}
      </div>
      <div className="relative h-4 text-xs text-muted">
        <span dir="rtl">{monthYear(first.date)}</span>
        <span dir="rtl" style={{ left: `${LAST_X}%` }} className="absolute -translate-x-1/2 whitespace-nowrap">
          {monthYear(last.date)}
        </span>
      </div>
    </div>
  );
}

/** How the starting price per m² moved: the unit's type, or its project when the type's hasn't changed. */
export function PriceHistory({ trend, currency }: { trend: PriceTrend; currency: Currency }) {
  if (trend.of === "none") {
    if (!trend.since) return null;
    return (
      <Panel title="تطور سعر المتر">
        <p className="m-0 text-sm text-muted">سعر النموذج ماتغيّرش من {fullDate(trend.since)}، أول يوم متسجّل عندنا.</p>
      </Panel>
    );
  }
  const { points } = trend;
  const [first, last] = [points[0], points[points.length - 1]];
  const pct = changePct(points);
  return (
    <Panel title="تطور سعر المتر">
      <p className="-mt-2 mb-4 text-sm text-pretty text-muted">
        {trend.of === "type"
          ? "سعر البداية للمتر في نموذج الوحدة عند كل تغيير من الشركة. سعر الوحدة نفسها ممكن يكون أعلى."
          : `متوسط سعر البداية للمتر في المشروع كله${trend.typeSince ? `. سعر نموذج الوحدة نفسه ماتغيّرش من ${fullDate(trend.typeSince)}` : ""}.`}
      </p>
      <div className="grid gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:items-center">
        <div className="flex flex-col items-start gap-2">
          <span className="font-display text-[26px] leading-tight font-light tabular-nums">
            <Money value={last.perM2} currency={currency} /> <span className="text-base">للمتر</span>
          </span>
          <span className="admin-badge text-sm">
            {pct === 0 ? (
              <>زي ما كان في {fullDate(first.date)}</>
            ) : (
              // One flex item: the badge is a flex box, which drops the spaces between its items.
              <span>
                {pct > 0 ? "زاد" : "نزل"} <bdi dir="ltr">{Math.abs(pct)}%</bdi> من {fullDate(first.date)}
              </span>
            )}
          </span>
        </div>
        <Chart points={points} />
      </div>
      <ol aria-label="التغييرات، الأحدث الأول" className="m-0 mt-5 flex list-none flex-col border-t border-divider p-0 pt-2 text-sm">
        {priceSteps(points).map((s) => (
          <li key={s.date} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-divider py-2 last:border-0">
            <span className="text-muted">{fullDate(s.date)}</span>
            <span className="tabular-nums">
              <Money value={s.perM2} currency={currency} />{" "}
              <span className="inline-block min-w-14 text-end text-muted">{s.pct === null ? "البداية" : <bdi dir="ltr">{percent(s.pct)}</bdi>}</span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
