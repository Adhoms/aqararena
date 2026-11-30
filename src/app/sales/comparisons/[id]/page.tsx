import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { ClearTray } from "@/components/sales/compare-tray";
import { ComparisonShare } from "@/components/sales/comparison-share";
import { SalesShell } from "@/components/sales/sales-shell";
import { UNITS_NOUN, countAr, formatDateTimeAr } from "@/lib/format";
import { comparisonMessage, comparisonUrl } from "@/lib/sales/comparison";
import { loadComparison } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber, whatsappShareUrl } from "@/lib/sales/share";

export const metadata: Metadata = { title: "مقارنة" };

// One comparison, for its salesperson or a team lead: the frozen figures and, for its salesperson, the
// WhatsApp button and the link. Comparisons don't expire. Arriving from the compare page (?new=1) empties the tray.
export default async function SalesComparisonPage({ params, searchParams }: PageProps<"/sales/comparisons/[id]">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const { id } = await params;
  const c = /^[a-z0-9]{10,40}$/i.test(id) ? await loadComparison(actor, id) : null;
  if (!c) notFound();
  // Live: which units are still for sale. The figures stay as frozen.
  const units = c.snap.units.map((u) => ({ ...u, available: c.open.has(u.id) }));
  const gone = units.filter((u) => !u.available).length;
  const fresh = (await searchParams).new === "1";
  const url = comparisonUrl(c.token);
  const number = whatsappNumber(c.client?.phone);
  const facts: [string, ReactNode][] = [
    ["الوحدات", countAr(c.snap.units.length, UNITS_NOUN)],
    [
      "العميل",
      c.client ? (
        <Link href={`/sales/clients/${c.client.id}`} className="inline-flex min-h-11 items-center sm:min-h-0">
          <bdi>{c.client.name}</bdi>
        </Link>
      ) : (
        "من غير عميل"
      ),
    ],
    ["السيلز", c.mine ? null : c.owner],
    ["اتعملت", formatDateTimeAr(c.createdAt)],
    ["اتبعتت على واتساب", c.sharedAt ? formatDateTimeAr(c.sharedAt) : null],
  ];
  return (
    <SalesShell me={me} title="مقارنة">
      {fresh && <ClearTray owner={me.id} comparisonId={c.id} unitIds={c.snap.units.map((u) => u.id)} />}
      <Link href="/sales/compare" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">→</span> المقارنة
      </Link>
      <section aria-labelledby={`facts-title-${c.id}`} className="admin-panel flex flex-col gap-4">
        <h2 id={`facts-title-${c.id}`} className="font-display text-xl">
          {fresh ? "الرابط جاهز ✓" : "تفاصيل المقارنة"}
        </h2>
        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 text-sm min-[420px]:grid-cols-2 lg:grid-cols-3">
          {facts
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="m-0 font-medium break-words">{value}</dd>
              </div>
            ))}
        </dl>
      </section>
      {c.mine && (
        <ComparisonShare
          id={c.id}
          url={url}
          whatsappUrl={gone < units.length ? whatsappShareUrl(comparisonMessage(c.snap.units), url, number) : null}
          toClient={number !== null}
          warning={gone === 0 ? null : gone === units.length ? "وحدات المقارنة دي كلها مبقتش متاحة. اعمل مقارنة جديدة." : "فيه وحدة أو أكتر مبقتش متاحة، والعميل هيشوفها متعلّمة في صفحته."}
        />
      )}
      <section aria-label="الوحدات" className="admin-panel">
        <ComparisonTable units={units} />
      </section>
    </SalesShell>
  );
}
