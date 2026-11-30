import type { CSSProperties, ReactNode } from "react";
import { Money } from "@/components/sales/money";
import type { ComparisonPlan, ComparisonUnit } from "@/lib/sales/comparison";
import { floorLabel, subTypeSingular, viewLabel } from "@/lib/sales/labels";

/** A unit as the table shows it: from a snapshot (without its id on the client's page), with its live availability there. */
export type TableUnit = Omit<ComparisonUnit, "id"> & { available?: boolean };

/** Areas can have a fraction (112.5 م²); Western digits, as prices are written. */
const area = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 1 });
const m2 = (v: number | null) =>
  v ? (
    <>
      <bdi dir="ltr">{area.format(v)}</bdi> م²
    </>
  ) : (
    "—"
  );
/** The pinned row names need an opaque background: the panel's own colour (surface over ground). */
const PINNED: CSSProperties = { background: "linear-gradient(var(--color-surface), var(--color-surface)), var(--color-ground)" };

function Plans({ plans, currency }: { plans: ComparisonPlan[]; currency: TableUnit["currency"] }) {
  if (!plans.length) return <span className="text-muted">مفيش خطط سارية</span>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {plans.map((p, i) => (
        <li key={i} className="flex flex-col gap-0.5">
          <span className="text-xs text-muted">{p.name}</span>
          {p.cash ? (
            <span>
              كاش <Money value={p.down} currency={currency} />
            </span>
          ) : (
            <>
              <span>
                مقدم <Money value={p.down} currency={currency} />
              </span>
              {p.monthly !== null && (
                <span>
                  {p.custom ? "متوسط شهري" : "شهري"} <Money value={p.monthly} currency={currency} />
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Units side by side, phone first: a column per unit, a row per figure, the row names pinned. On a narrow
 * screen the table scrolls sideways inside its own frame (`relative`, so texts hidden for screen readers
 * stay inside it too); the page itself never does. `head` adds something under a unit's name (the compare
 * page's «شيل»).
 */
export function ComparisonTable<U extends TableUnit>({ units, head }: { units: U[]; head?: (unit: U) => ReactNode }) {
  const rows: [string, (u: U) => ReactNode][] = [
    ["المشروع", (u) => u.project],
    [
      "النموذج",
      (u) => (
        <>
          <bdi dir="ltr">{u.typeCode}</bdi> · {u.typeName ?? subTypeSingular(u.subType)}
        </>
      ),
    ],
    ["الغرف", (u) => (u.bedrooms === null ? "—" : <bdi dir="ltr">{u.bedrooms}</bdi>)],
    ["الدور", (u) => <bdi>{floorLabel(u.floor)}</bdi>],
    ["المساحة", (u) => m2(u.buaM2)],
  ];
  if (units.some((u) => u.gardenM2)) rows.push(["الحديقة", (u) => m2(u.gardenM2)]);
  if (units.some((u) => u.roofM2)) rows.push(["الروف", (u) => m2(u.roofM2)]);
  rows.push(
    ["الإطلالة", (u) => (u.view ? viewLabel(u.view) : "—")],
    ["التسليم", (u) => <bdi dir="ltr">{u.deliveryYear}</bdi>],
    [
      "السعر",
      (u) => (
        <span className="font-display text-base font-medium">
          <Money value={u.price} currency={u.currency} />
        </span>
      ),
    ],
    ["سعر المتر", (u) => (u.buaM2 > 0 ? <Money value={u.price / u.buaM2} currency={u.currency} /> : "—")],
    ["خطط السداد", (u) => <Plans plans={u.plans} currency={u.currency} />],
  );
  return (
    <div role="region" aria-label="جدول المقارنة" tabIndex={0} className="relative overflow-x-auto rounded-xl">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <td style={PINNED} className="sticky start-0 z-10 border-b border-line" />
            {units.map((u, i) => (
              <th key={i} scope="col" className="min-w-[8.75rem] border-b border-line px-2.5 pb-3 text-start align-bottom font-normal">
                <span className="flex flex-col items-start gap-1.5">
                  <bdi dir="ltr" className="font-semibold text-ink">
                    {u.label}
                  </bdi>
                  {u.available === false && (
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-muted ring-1 ring-inset ring-line-strong">الوحدة دي مبقتش متاحة</span>
                  )}
                  {head?.(u)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, cell]) => (
            <tr key={label} className="last:*:border-b-0">
              <th scope="row" style={PINNED} className="sticky start-0 z-10 border-b border-divider py-3 pe-2.5 text-start align-top text-xs font-normal text-muted">
                {label}
              </th>
              {units.map((u, i) => (
                <td key={i} className={`border-b border-divider px-2.5 py-3 align-top tabular-nums ${u.available === false ? "text-muted" : ""}`}>
                  {cell(u)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
