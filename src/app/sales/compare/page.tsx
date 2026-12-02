import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Panel } from "@/components/admin/fields";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { createComparisonAction } from "@/app/sales/comparison-actions";
import { DropFromTray, FocusAfterRemove, RemoveFromCompare } from "@/components/sales/compare-tray";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { SalesShell } from "@/components/sales/sales-shell";
import { StateBadge } from "@/components/sales/state-badge";
import { UNITS_NOUN, countUi, formatDateTimeUi, formatDateUi } from "@/lib/format";
import { myClientOptions } from "@/lib/sales/client-service";
import { COMPARE_MIN, readUnitIds, takenMessage } from "@/lib/sales/comparison";
import { comparisonRows, myComparisons, type ComparisonRow } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Compare", "المقارنة") };
}

/** A unit's state now, and a live hold's holder: for the salesperson only, never on the client's page. */
async function UnitState({ row }: { row: ComparisonRow }) {
  const t = await getT();
  return (
    <span className="flex flex-col items-start gap-1">
      <StateBadge state={row.state} />
      {row.state === "HELD" && row.hold && (
        <span className="text-xs leading-snug text-brass-dark">
          {row.hold.mine ? (
            t("Held by you", "محجوزة ليك")
          ) : (
            <>
              {t("Held for", "محجوزة لـ")} <bdi>{row.hold.name}</bdi>
            </>
          )}{" "}
          {t("until", "لحد")} {formatDateTimeUi(row.hold.expiresAt, t.locale)}
        </span>
      )}
    </span>
  );
}

// The units in the address (?u=a,b,c, built by the tray) side by side at today's figures, and a button
// that freezes them into a link for the client (not while one is reserved or sold). Another company's unit
// id drops out.
export default async function SalesComparePage({ searchParams }: PageProps<"/sales/compare">) {
  const t = await getT();
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const asked = readUnitIds((await searchParams).u);
  const [rows, { clients }, recent] = await Promise.all([comparisonRows(actor, asked), myClientOptions(actor), myComparisons(actor)]);
  const units = rows.map((r) => r.unit);
  const rowOf = new Map(rows.map((r) => [r.unit.id, r]));
  const taken = takenMessage(rows);
  const ids = units.map((u) => u.id);
  const gone = asked.filter((id) => !ids.includes(id));
  // A comparison left behind stays mounted, hidden (cacheComponents): its ids carry its units, so a label
  // here never points at the other page's field.
  const key = ids.join("-");
  const clientField = `compare-client-${key}`;
  const ready = units.length >= COMPARE_MIN;
  const start = ready ? `compare-title-${key}` : `compare-empty-${key}`;
  return (
    <SalesShell me={me} title={t("Compare", "المقارنة")} comparing={ready ? ids : undefined}>
      <FocusAfterRemove target={start} />
      {gone.length > 0 && (
        <>
          <p className="admin-panel m-0 text-sm">{t("Some units aren't in your company's inventory or were removed, so they aren't shown here.", "فيه وحدات مش في مخزون شركتك أو اتشالت، فمش ظاهرة هنا.")}</p>
          <DropFromTray owner={me.id} unitIds={gone} />
        </>
      )}
      {ready ? (
        <>
          <section aria-labelledby={start} className="admin-panel flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id={start} tabIndex={-1} className="font-display text-xl">
                {countUi(units.length, UNITS_NOUN, t.locale)} {t("side by side", "جنب بعض")}
              </h2>
              <p className="m-0 text-sm text-pretty text-muted">{t("Today's prices and plans, without the maintenance deposit. When you make the link it's saved as it is, and the client sees if a unit is no longer available.", "أسعار وخطط النهارده، من غير وديعة الصيانة. لما تعمل الرابط بتتحفظ زي ما هي، والعميل بيشوف لو وحدة مبقتش متاحة.")}</p>
            </div>
            <ComparisonTable t={t}
              units={units}
              top={[
                { label: t("Status", "الحالة"), cell: (u) => <UnitState row={rowOf.get(u.id)!} /> },
                { label: t("Comparison", "المقارنة"), cell: (u) => <RemoveFromCompare owner={me.id} unitId={u.id} label={u.label} rest={ids.filter((x) => x !== u.id)} /> },
              ]}
            />
          </section>
          <section aria-labelledby={`link-title-${key}`} className="admin-panel flex max-w-3xl flex-col gap-4">
            <h2 id={`link-title-${key}`} tabIndex={-1} className="font-display text-xl">
              {t("Link for the client", "رابط للعميل")}
            </h2>
            {taken ? (
              <p role="alert" className="m-0 text-sm text-pretty text-danger">
                {taken}.
              </p>
            ) : (
              <AdminForm action={createComparisonAction} startOver submitLabel={t("Make the comparison link", "اعمل رابط المقارنة")} pendingLabel={t("Preparing the link…", "بنجهّز الرابط…")} submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
                <input type="hidden" name="units" value={ids.join(",")} />
                <Field name="clientId" id={clientField} label={t("Client (optional)", "العميل (اختياري)")} hint={t("If you pick a client, the comparison and sending it are recorded in their file.", "لو اخترت عميل، المقارنة وإرسالها بيتسجّلوا في ملفه.")}>
                  <select id={clientField} name="clientId" defaultValue="" aria-describedby={describedBy(clientField)} className={SALES_INPUT}>
                    <option value="">{t("Without a client", "من غير عميل")}</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </AdminForm>
            )}
          </section>
        </>
      ) : (
        <p id={start} tabIndex={-1} className="admin-panel m-0 text-sm leading-relaxed text-pretty">
          {t("Choose from 2 to 4 units: press \"Add to comparison\" on the unit's page, or ＋ next to the unit in", "اختار من وحدتين لـ ٤ وحدات: اضغط «إضافة للمقارنة» في صفحة الوحدة، أو ＋ جنب الوحدة في")} <Link href="/sales">{t("Inventory", "المخزون")}</Link>{t(", then \"Compare\".", "، وبعدين «قارن».")}
        </p>
      )}
      {recent.length > 0 && (
        <Panel title={t("My latest comparisons", "آخر مقارناتي")}>
          <ul className="m-0 flex list-none flex-col p-0">
            {recent.map((c) => (
              <li key={c.id} className="border-b border-divider py-3 first:pt-0 last:border-0 last:pb-0">
                <Link href={`/sales/comparisons/${c.id}`} className="inline-flex min-h-11 flex-wrap items-center gap-x-2 no-underline hover:underline sm:min-h-0">
                  <span className="font-medium text-ink">
                    {c.units.map((label, i) => (
                      <span key={i}>
                        {i > 0 && t(",", "، ")}
                        <bdi dir="ltr">{label}</bdi>
                      </span>
                    ))}
                  </span>
                  <span className="text-sm text-muted">
                    {c.client ? <bdi>{c.client}</bdi> : t("Without a client", "من غير عميل")} · {formatDateUi(c.createdAt, t.locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </SalesShell>
  );
}
