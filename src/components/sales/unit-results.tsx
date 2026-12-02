import Link from "next/link";
import { formatDateTimeUi } from "@/lib/format";
import { basisLabel, type BudgetBasis } from "@/lib/sales/budget";
import type { SalesUnitRow } from "@/lib/sales/inventory";
import { floorLabel, subTypeSingular, viewLabel } from "@/lib/sales/labels";
import { CompareToggle } from "./compare-tray";
import { Money } from "./money";
import { StateBadge } from "./state-badge";
import { getT } from "@/i18n/server";
import { nameIn } from "@/i18n/ui";

// Unit | project and type | bedrooms | floor | view | price | state.
// On a phone the figure's name sits quietly before it; from tablet up the column head says it.
const label = "font-sans text-xs font-normal text-muted md:sr-only";
const COLS = "md:grid-cols-[minmax(4.5rem,1fr)_minmax(0,1.7fr)_minmax(2.5rem,0.5fr)_minmax(3rem,0.6fr)_minmax(0,1fr)_minmax(7rem,1.4fr)_9rem]";

async function HoldNote({ hold }: { hold: NonNullable<SalesUnitRow["hold"]> }) {
  const t = await getT();
  return (
    <>
      {hold.mine ? t("Held by you", "محجوزة ليك") : t(`Held for ${nameIn(t, hold.name, hold.nameEn)}`, `محجوزة لـ ${nameIn(t, hold.name, hold.nameEn)}`)} {t("until", "لحد")} {formatDateTimeUi(hold.expiresAt, t.locale)}
    </>
  );
}

/** Search results: a card per unit on a phone, a dense row from tablet width up. The row opens the unit; the ＋ beside it puts the unit in the compare tray (`owner`: whose). */
export async function UnitResults({ rows, basis, showProject, owner }: { rows: SalesUnitRow[]; basis: BudgetBasis | null; showProject: boolean; owner: string }) {
  const t = await getT();
  const figureHead = basis && basis !== "total" ? basisLabel(basis, t) : null;
  return (
    <ul className="m-0 flex list-none flex-col p-0 text-sm">
      <li aria-hidden="true" className="hidden items-end gap-2 border-b border-line pb-2.5 md:flex">
        <span className={`grid min-w-0 flex-1 gap-3 px-3 text-xs font-semibold text-muted lg:gap-4 ${COLS}`}>
          <span>{t("Unit", "الوحدة")}</span>
          <span>{showProject ? t("Project and model", "المشروع والنموذج") : t("Model", "النموذج")}</span>
          <span>{t("Rooms", "الغرف")}</span>
          <span>{t("Floor", "الدور")}</span>
          <span>{t("View", "الإطلالة")}</span>
          <span>{figureHead ?? t("Price", "السعر")}</span>
          <span className="text-end">{t("Status", "الحالة")}</span>
        </span>
        <span className="w-11 shrink-0" />
      </li>
      {rows.map((r) => (
        <li key={r.id} className="flex items-start gap-2 border-b border-divider last:border-0 md:items-center">
          <Link
            href={`/sales/units/${r.id}`}
            className={`-ms-3 flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl px-3 py-3.5 no-underline transition-colors hover:bg-ground md:ms-0 md:grid md:items-center md:gap-3 lg:gap-4 ${COLS} ${r.state === "SOLD" ? "text-muted" : "text-ink"}`}
          >
            {/* Phone: the unit and its state share the top line. Tablet up: two columns, the state last. */}
            <span className="flex items-start justify-between gap-3 md:contents">
              <bdi dir="ltr" className="min-w-0 font-semibold break-words">
                {r.label}
              </bdi>
              <span className="flex flex-col items-end gap-1 md:order-last">
                <StateBadge state={r.state} />
                {r.hold && (
                  <span className="hidden text-end text-xs leading-snug text-brass-dark md:block">
                    <HoldNote hold={r.hold} />
                  </span>
                )}
              </span>
            </span>
            <span className="flex min-w-0 flex-col">
              {showProject && <span className="text-body">{nameIn(t, r.projectName, r.projectNameEn)}</span>}
              <span className={showProject ? "text-muted" : "text-body"}>
                <bdi dir="ltr">{r.typeCode}</bdi> · {nameIn(t, r.typeName, r.typeNameEn) || subTypeSingular(r.subType, t)}
              </span>
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-muted md:contents">
              <span className={r.bedrooms === null ? "max-md:hidden" : ""}>
                <span className="md:sr-only">{t("Bedrooms", "غرف النوم")} </span>
                {r.bedrooms === null ? "—" : <bdi dir="ltr">{r.bedrooms}</bdi>}
              </span>
              <span className={r.floor === null ? "max-md:hidden" : ""}>
                <span className="md:sr-only">{t("Floor", "الدور")} </span>
                <bdi dir="ltr">{floorLabel(r.floor, t)}</bdi>
              </span>
              <span className={r.view === null ? "max-md:hidden" : ""}>
                <span className="md:sr-only">{t("View", "الإطلالة")} </span>
                {viewLabel(r.view, t)}
              </span>
            </span>
            <span className="font-display text-[15px] font-medium">
              {r.figure !== null ? (
                <>
                  <span className={label}>{figureHead} </span>
                  <Money value={r.figure} currency={r.currency} />
                  <span className="block font-sans text-xs font-normal text-muted">
                    {t("Price", "السعر")} <Money value={r.price} currency={r.currency} />
                  </span>
                </>
              ) : (
                <>
                  <span className={label}>{t("Price", "السعر")} </span>
                  <Money value={r.price} currency={r.currency} />
                </>
              )}
            </span>
            {r.hold && (
              <span className="text-xs leading-snug text-brass-dark md:hidden">
                <HoldNote hold={r.hold} />
              </span>
            )}
          </Link>
          {/* Beside the link, never inside it. Only units a client could still take go in; any can come out. */}
          <span className="w-11 shrink-0 pt-2.5 md:pt-0">
            <CompareToggle owner={owner} unitId={r.id} label={r.label} canAdd={r.state === "AVAILABLE" || r.state === "HELD"} compact />
          </span>
        </li>
      ))}
    </ul>
  );
}
