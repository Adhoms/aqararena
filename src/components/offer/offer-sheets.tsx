import type { ReactNode } from "react";
import { currencyAr, fill } from "@/lib/format";
import { addMonths, monthsBetween, pageRows, type ScheduleRow } from "@/lib/catalog/schedule";
import { INSTALLMENTS_PER_YEAR } from "@/lib/property";
import { scheduleDate } from "@/lib/sales/offer-copy";
import type { OfferLanguage } from "@/lib/sales/offers";
import { Logo, isDiscounted, typeTitle } from "./brochure-sheets";
import type { OfferCtx } from "./context";
import { Amount, Ltr, Sheet } from "./sheet";

// The offer's payment schedule (spec section 7): the plan's terms, the figures, and the rows over as many
// sheets as they need. The sheets before it are in brochure-sheets.tsx.

/** The payment due at handover, on plans laid out from their terms. */
const DELIVERY_PAYMENT: Record<OfferLanguage, string> = { ar: "دفعة الاستلام", en: "Delivery payment" };

/** The plan's name as the client reads it. */
const planName = (ctx: OfferCtx) =>
  ctx.pick(ctx.snap.plan.nameAr, ctx.snap.plan.nameEn) || (ctx.snap.plan.custom ? ctx.c.customPlan : ctx.label("frequency", ctx.snap.plan.frequency));

/**
 * Rows per schedule sheet, measured on a 297 mm sheet: the first also has the plan's terms and totals, and
 * the last one the totals row and the cheque count, which fit under a full sheet of rows with room to spare.
 */
export const FIRST_SHEET_ROWS = 13;
export const NEXT_SHEET_ROWS = 18;

/**
 * The schedule's rows by sheet: as few sheets as hold them, the rows shared as evenly as the first
 * sheet's smaller size allows (14 rows: 7 and 7, not 13 and 1).
 */
export function scheduleSheets<T>(rows: T[]): T[][] {
  if (rows.length <= FIRST_SHEET_ROWS) return [rows];
  const sheets = 1 + Math.ceil((rows.length - FIRST_SHEET_ROWS) / NEXT_SHEET_ROWS);
  const first = Math.min(FIRST_SHEET_ROWS, Math.ceil(rows.length / sheets));
  return pageRows(rows, first, Math.ceil((rows.length - first) / (sheets - 1)));
}

export type NamedRow = { row: ScheduleRow; name: string };

/**
 * Each schedule row with its name: the down payment (or the cash payment), the installments numbered
 * in order, the payment due at handover, and maintenance on its own. The snapshot doesn't mark the
 * handover payment, so on a plan laid out from its terms it is the row in the handover month that is
 * off the installments' rhythm, or larger than an installment, or after the last one.
 */
export function namedRows(ctx: OfferCtx): NamedRow[] {
  const { snap, c } = ctx;
  const rows = snap.schedule.rows;
  const every = 12 / INSTALLMENTS_PER_YEAR[snap.plan.frequency];
  const handover = snap.plan.cash || snap.plan.custom ? -1 : monthsBetween(ctx.issuedIso, snap.project.deliveryDate);
  const regular = rows.filter((r) => r.installment && r.monthOffset !== handover && r.monthOffset % every === 0).map((r) => r.pct);
  const installmentPct = regular.length ? regular.sort((a, b) => a - b)[Math.floor(regular.length / 2)] : null;
  const isHandover = (r: ScheduleRow) =>
    r.monthOffset === handover &&
    r.monthOffset > 0 &&
    r.amount > 0 &&
    (r.monthOffset % every !== 0 || r.monthOffset > snap.plan.years * 12 || (installmentPct !== null && r.pct > installmentPct + 1e-6));
  let n = 0;
  return rows.map((row) => {
    let name: string;
    if (row.installment === null) name = c.maintenanceOnly;
    else if (row.installment === 0) name = snap.plan.cash ? c.cashPayment : c.downPayment;
    else if (isHandover(row)) name = DELIVERY_PAYMENT[ctx.language];
    else name = fill(c.installment, { n: ctx.num(++n) });
    return { row, name };
  });
}

export function ScheduleSheet({ ctx, rows, first, last, page, pages }: { ctx: OfferCtx; rows: NamedRow[]; first: boolean; last: boolean; page: number; pages: number }) {
  const { snap, c } = ctx;
  const s = snap.schedule;
  const col = c.columns;
  const meta = c.brochure.planMeta;
  const currency = ctx.language === "ar" ? currencyAr(snap.currency) : snap.currency;
  const title = first ? c.schedule : c.continued;
  const n = (v: number) => <Ltr>{ctx.num(v)}</Ltr>;
  const p = (v: number) => <Ltr>{ctx.pct(v)}</Ltr>;
  const term = snap.plan.cash ? meta.cash : snap.plan.custom ? c.customPlan : ctx.label("frequency", snap.plan.frequency);
  const facts: [string, ReactNode][] = [
    [meta.plan, planName(ctx)],
    [meta.term, term],
    ...(snap.plan.years > 0 ? ([[meta.duration, fill(meta.years, { n: ctx.num(snap.plan.years) })]] as [string, ReactNode][]) : []),
    [meta.issuance, ctx.issued],
  ];
  const figures: [string, ReactNode][] = [
    [isDiscounted(snap) ? c.netPrice : c.price, <Amount key="price" ctx={ctx} value={s.price} />],
    [c.maintenanceOnly, s.maintenance > 0 ? <Amount key="maintenance" ctx={ctx} value={s.maintenance} /> : "—"],
    [
      col.total,
      <span key="total" style={{ color: "var(--o-accent)" }}>
        <Amount ctx={ctx} value={s.total} />
      </span>,
    ],
  ];
  return (
    <Sheet label={pages > 1 ? `${title} (${page}/${pages})` : title} className="flex flex-col gap-[1.4cqw] p-[3.4cqw]">
      <div className="flex items-start justify-between gap-[3cqw]">
        <div className="flex min-w-0 flex-col gap-[0.4cqw]">
          <p className="o-label m-0">
            {title}
            {pages > 1 && (
              <>
                {" "}
                · <Ltr>{`${page}/${pages}`}</Ltr>
              </>
            )}
          </p>
          <h2 className="o-display o-caps t-lg m-0" style={{ color: "var(--o-ink)" }}>
            {typeTitle(ctx)} <Ltr>{snap.unit.label}</Ltr> · {ctx.pick(snap.project.nameAr, snap.project.nameEn)}
          </h2>
        </div>
        <Logo ctx={ctx} className="h-[4cqw] min-h-9 w-[11cqw] min-w-24 rounded-[0.7cqw] p-[0.5cqw] ring-1 ring-[var(--o-line)]" />
      </div>
      {first && (
        <>
          <dl className="m-0 grid grid-cols-2 gap-x-[3cqw] gap-y-[0.8cqw] sm:grid-cols-4">
            {facts.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-[0.2cqw]">
                <dt className="o-label">{label}</dt>
                <dd className="t-sm m-0 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <dl className="m-0 grid grid-cols-2 gap-[1.2cqw] rounded-[1.2cqw] p-[1.4cqw_2cqw] sm:grid-cols-3" style={{ background: "var(--o-tint)" }}>
            {figures.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-[0.2cqw]">
                <dt className="o-label">{label}</dt>
                <dd className="t-md m-0 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <div className="overflow-x-auto md:overflow-visible">
        <table className="offer-table t-xs min-w-[640px] md:min-w-0">
          <thead>
            <tr>
              <th scope="col">{col.no}</th>
              <th scope="col">{col.date}</th>
              <th scope="col">{`${col.amount} (${currency})`}</th>
              <th scope="col">{col.pct}</th>
              <th scope="col">{col.cumulative}</th>
              <th scope="col">{`${col.maintenance} (${currency})`}</th>
              <th scope="col">{`${col.total} (${currency})`}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ row: r, name }) => (
              <tr key={r.monthOffset}>
                <th scope="row" className="font-medium">
                  {name}
                </th>
                <td>{scheduleDate(addMonths(ctx.issuedIso, r.monthOffset), ctx.language)}</td>
                <td>{r.amount ? n(r.amount) : "—"}</td>
                <td>{r.amount ? p(r.pct) : "—"}</td>
                <td style={{ color: "var(--o-accent)" }}>{p(r.cumulativePct)}</td>
                <td>{r.maintenance ? n(r.maintenance) : "—"}</td>
                <td className="font-medium">{n(r.total)}</td>
              </tr>
            ))}
          </tbody>
          {last && (
            <tfoot>
              <tr>
                <th scope="row">{c.totals}</th>
                <td />
                <td>{n(s.price)}</td>
                <td>{p(100)}</td>
                <td />
                <td>{s.maintenance ? n(s.maintenance) : "—"}</td>
                <td>{n(s.total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <div className="t-xs mt-auto flex flex-wrap items-end justify-between gap-x-[3cqw]" style={{ color: "var(--o-muted)" }}>
        <p className="m-0">{last && fill(c.cheques, { payments: ctx.num(s.payments), maintenance: ctx.num(s.maintenancePayments), all: ctx.num(s.payments + s.maintenancePayments) })}</p>
        <p className="m-0">{c.by}</p>
      </div>
    </Sheet>
  );
}
