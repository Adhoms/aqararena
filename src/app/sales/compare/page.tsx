import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Panel } from "@/components/admin/fields";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { createComparisonAction } from "@/app/sales/comparison-actions";
import { DropFromTray, RemoveFromCompare } from "@/components/sales/compare-tray";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { SalesShell } from "@/components/sales/sales-shell";
import { UNITS_NOUN, countAr, formatDateAr } from "@/lib/format";
import { myClientOptions } from "@/lib/sales/client-service";
import { COMPARE_MIN, readUnitIds } from "@/lib/sales/comparison";
import { comparisonUnits, myComparisons } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";

export const metadata: Metadata = { title: "المقارنة" };

// The units in the address (?u=a,b,c, built by the tray) side by side at today's figures, and a button
// that freezes them into a link for the client. Another company's unit id drops out.
export default async function SalesComparePage({ searchParams }: PageProps<"/sales/compare">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const asked = readUnitIds((await searchParams).u);
  const [units, clients, recent] = await Promise.all([comparisonUnits(actor, asked), myClientOptions(actor), myComparisons(actor)]);
  const ids = units.map((u) => u.id);
  const gone = asked.filter((id) => !ids.includes(id));
  // A comparison left behind stays mounted, hidden (cacheComponents): its ids carry its units, so a label
  // here never points at the other page's field.
  const key = ids.join("-");
  const clientField = `compare-client-${key}`;
  return (
    <SalesShell me={me} title="المقارنة">
      {gone.length > 0 && (
        <>
          <p className="admin-panel m-0 text-sm">فيه وحدات مش في مخزون شركتك أو اتشالت، فمش ظاهرة هنا.</p>
          <DropFromTray owner={me.id} unitIds={gone} />
        </>
      )}
      {units.length >= COMPARE_MIN ? (
        <>
          <section aria-labelledby={`compare-title-${key}`} className="admin-panel flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id={`compare-title-${key}`} className="font-display text-xl">
                {countAr(units.length, UNITS_NOUN)} جنب بعض
              </h2>
              <p className="m-0 text-sm text-pretty text-muted">أسعار وخطط النهارده. لما تعمل الرابط بتتحفظ زي ما هي، والعميل بيشوف لو وحدة مبقتش متاحة.</p>
            </div>
            <ComparisonTable units={units} head={(u) => <RemoveFromCompare owner={me.id} unitId={u.id} label={u.label} rest={ids.filter((x) => x !== u.id)} />} />
          </section>
          <section aria-labelledby={`link-title-${key}`} className="admin-panel flex max-w-3xl flex-col gap-4">
            <h2 id={`link-title-${key}`} tabIndex={-1} className="font-display text-xl">
              رابط للعميل
            </h2>
            <AdminForm action={createComparisonAction} startOver submitLabel="اعمل رابط المقارنة" pendingLabel="بنجهّز الرابط…" submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
              <input type="hidden" name="units" value={ids.join(",")} />
              <Field name="clientId" id={clientField} label="العميل (اختياري)" hint="لو اخترت عميل، المقارنة وإرسالها بيتسجّلوا في ملفه.">
                <select id={clientField} name="clientId" defaultValue="" aria-describedby={describedBy(clientField)} className={SALES_INPUT}>
                  <option value="">من غير عميل</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </AdminForm>
          </section>
        </>
      ) : (
        <p className="admin-panel m-0 text-sm leading-relaxed text-pretty">
          اختار من وحدتين لـ ٤ وحدات: اضغط «إضافة للمقارنة» في صفحة الوحدة، أو ＋ جنب الوحدة في <Link href="/sales">المخزون</Link>، وبعدين «قارن».
        </p>
      )}
      {recent.length > 0 && (
        <Panel title="آخر مقارناتي">
          <ul className="m-0 flex list-none flex-col p-0">
            {recent.map((c) => (
              <li key={c.id} className="border-b border-divider py-3 first:pt-0 last:border-0 last:pb-0">
                <Link href={`/sales/comparisons/${c.id}`} className="inline-flex min-h-11 flex-wrap items-center gap-x-2 no-underline hover:underline sm:min-h-0">
                  <span className="font-medium text-ink">
                    {c.units.map((label, i) => (
                      <span key={i}>
                        {i > 0 && "، "}
                        <bdi dir="ltr">{label}</bdi>
                      </span>
                    ))}
                  </span>
                  <span className="text-sm text-muted">
                    {c.client ? <bdi>{c.client}</bdi> : "من غير عميل"} · {formatDateAr(c.createdAt)}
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
