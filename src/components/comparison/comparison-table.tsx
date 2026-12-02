import type { CSSProperties, ReactNode } from "react";
import { Money } from "@/components/sales/money";
import { planLines, type ComparisonPlan, type ComparisonUnit } from "@/lib/sales/comparison";
import { AR, type T } from "@/i18n/ui";
import { floorLabel, subTypeSingular, viewLabel } from "@/lib/sales/labels";

/** A unit as the table shows it: from a snapshot (without its id on the client's page), with its live availability there. */
export type TableUnit = Omit<ComparisonUnit, "id"> & { available?: boolean };

/** Areas can have a fraction (112.5 م²); Western digits, as prices are written. */
const area = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 1 });
const areaEn = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const m2 = (v: number | null, t: T) =>
  v ? (
    <>
      <bdi dir="ltr">{(t.locale === "ar" ? area : areaEn).format(v)}</bdi> {t("m²", "م²")}
    </>
  ) : (
    "—"
  );
/** The pinned row names need an opaque background: the panel's own colour (surface over ground). */
const PINNED: CSSProperties = { background: "linear-gradient(var(--color-surface), var(--color-surface)), var(--color-ground)" };

/** When the table is wider than its frame: the line that says to swipe it. Two units fit a 360 px phone. */
const SWIPE: Record<number, string> = { 2: "@max-[17.5rem]:block", 3: "@max-[29.5rem]:block", 4: "@max-[38.5rem]:block" };

function Plans({ plans, currency, t }: { plans: ComparisonPlan[]; currency: TableUnit["currency"]; t: T }) {
  if (!plans.length) return <span className="text-muted">{t("No valid plans", "مفيش خطط سارية")}</span>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {plans.map((p, i) => (
        <li key={i} className="flex flex-col gap-0.5">
          <bdi className="text-xs text-muted">{p.name}</bdi>
          {planLines(p, t).map((l) => (
            <span key={l.label} className={l.quiet ? "text-xs text-muted" : ""}>
              {l.label}{" "}
              {l.value !== null && (
                <span className="whitespace-nowrap">
                  <Money value={l.value} currency={currency} />
                </span>
              )}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

/**
 * Units side by side, phone first: a column per unit, a row per figure, the row names pinned. On a narrow
 * screen the table scrolls sideways inside its own frame (`relative`, so texts hidden for screen readers
 * stay inside it too); the page itself never does. `top` adds rows before the figures (the compare page's
 * state and «شيل»).
 */
export function ComparisonTable<U extends TableUnit>({ units, top = [], t = AR }: { units: U[]; top?: { label: string; cell: (unit: U) => ReactNode }[]; /** The reader's language; the client's own page leaves it Arabic. */ t?: T }) {
  const rows: [string, (u: U) => ReactNode][] = [
    ...top.map((x): [string, (u: U) => ReactNode] => [x.label, x.cell]),
    [t("Project", "المشروع"), (u) => <bdi>{u.project}</bdi>],
    [
      t("Model", "النموذج"),
      (u) => (
        <>
          <bdi dir="ltr">{u.typeCode}</bdi> · <bdi>{u.typeName ?? subTypeSingular(u.subType, t)}</bdi>
        </>
      ),
    ],
    [t("Rooms", "الغرف"), (u) => (u.bedrooms === null ? "—" : <bdi dir="ltr">{u.bedrooms}</bdi>)],
    [t("Floor", "الدور"), (u) => <bdi>{floorLabel(u.floor, t)}</bdi>],
    [t("Area", "المساحة"), (u) => m2(u.buaM2, t)],
  ];
  if (units.some((u) => u.gardenM2)) rows.push([t("Garden", "الحديقة"), (u) => m2(u.gardenM2, t)]);
  if (units.some((u) => u.roofM2)) rows.push([t("Roof", "الروف"), (u) => m2(u.roofM2, t)]);
  rows.push(
    [t("View", "الإطلالة"), (u) => (u.view ? viewLabel(u.view, t) : "—")],
    [t("Delivery", "التسليم"), (u) => <bdi dir="ltr">{u.deliveryYear}</bdi>],
    [
      t("Price", "السعر"),
      (u) => (
        <span className="font-display text-sm font-medium @sm:text-base">
          <Money value={u.price} currency={u.currency} />
        </span>
      ),
    ],
    [t("Price per m²", "سعر المتر"), (u) => (u.buaM2 > 0 ? <Money value={u.price / u.buaM2} currency={u.currency} /> : "—")],
    [t("Payment plans", "خطط السداد"), (u) => <Plans plans={u.plans} currency={u.currency} t={t} />],
  );
  return (
    <div className="@container">
      <p className={`m-0 mb-3 hidden text-xs text-muted ${SWIPE[units.length] ?? ""}`}>{t("Swipe the table to see the other units", "اسحب الجدول عشان تشوف باقي الوحدات")}</p>
      <div role="region" aria-label={t("Comparison table", "جدول المقارنة")} tabIndex={0} className="relative overflow-x-auto rounded-xl">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <td style={PINNED} className="sticky start-0 z-10 border-b border-line" />
              {units.map((u, i) => (
                <th key={i} scope="col" className="min-w-[7.25rem] border-b border-line px-2 pb-3 @sm:min-w-[8.75rem] @sm:px-2.5 text-start align-top font-normal">
                  <span className="flex flex-col items-start gap-1.5">
                    <bdi dir="ltr" className="font-semibold text-ink">
                      {u.label}
                    </bdi>
                    {u.available === false && (
                      <span className="rounded-xl px-2 py-0.5 text-xs leading-snug font-semibold text-balance text-muted ring-1 ring-inset ring-line-strong">{t("This unit is no longer available", "الوحدة دي مبقتش متاحة")}</span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="last:*:border-b-0">
                <th scope="row" style={PINNED} className="sticky start-0 z-10 border-b border-divider py-3 pe-2 text-start align-top text-xs font-normal text-muted">
                  {label}
                </th>
                {units.map((u, i) => (
                  <td key={i} className={`border-b border-divider px-2 py-3 align-top tabular-nums @sm:px-2.5 ${u.available === false ? "text-muted" : ""}`}>
                    {cell(u)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
