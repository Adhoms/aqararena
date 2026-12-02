import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { ClearTray } from "@/components/sales/compare-tray";
import { ComparisonShare } from "@/components/sales/comparison-share";
import { SalesShell } from "@/components/sales/sales-shell";
import { UNITS_NOUN, countUi, formatDateTimeUi } from "@/lib/format";
import { comparisonMessage, comparisonUrl } from "@/lib/sales/comparison";
import { loadComparison } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber, whatsappShareUrl } from "@/lib/sales/share";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Compare", "مقارنة") };
}

// One comparison, for its salesperson or a team lead: the frozen figures and, for its salesperson, the
// WhatsApp button and the link. Comparisons don't expire. Arriving from the compare page (?new=1) empties the tray.
export default async function SalesComparisonPage({ params, searchParams }: PageProps<"/sales/comparisons/[id]">) {
  const t = await getT();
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
    [t("Units", "الوحدات"), countUi(c.snap.units.length, UNITS_NOUN, t.locale)],
    [
      t("Client", "العميل"),
      c.client ? (
        <Link href={`/sales/clients/${c.client.id}`} className="inline-flex min-h-11 items-center sm:min-h-0">
          <bdi>{c.client.name}</bdi>
        </Link>
      ) : (
        t("Without a client", "من غير عميل")
      ),
    ],
    [t("Salesperson", "السيلز"), c.mine ? null : c.owner],
    [t("Made", "اتعملت"), formatDateTimeUi(c.createdAt, t.locale)],
    [t("Sent on WhatsApp", "اتبعتت على واتساب"), c.sharedAt ? formatDateTimeUi(c.sharedAt, t.locale) : null],
  ];
  return (
    <SalesShell me={me} title={t("Comparison", "مقارنة")}>
      {fresh && <ClearTray owner={me.id} comparisonId={c.id} unitIds={c.snap.units.map((u) => u.id)} />}
      <Link href="/sales/compare" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">{t("←", "→")}</span> {t("Compare", "المقارنة")}
      </Link>
      <section aria-labelledby={`facts-title-${c.id}`} className="admin-panel flex flex-col gap-4">
        <h2 id={`facts-title-${c.id}`} className="font-display text-xl">
          {fresh ? t("Link ready ✓", "الرابط جاهز ✓") : t("Comparison details", "تفاصيل المقارنة")}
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
          warning={gone === 0 ? null : gone === units.length ? t("All the units in this comparison are no longer available. Make a new comparison.", "وحدات المقارنة دي كلها مبقتش متاحة. اعمل مقارنة جديدة.") : t("One or more units are no longer available, and the client will see them marked on their page.", "فيه وحدة أو أكتر مبقتش متاحة، والعميل هيشوفها متعلّمة في صفحته.")}
        />
      )}
      <section aria-label={t("Units", "الوحدات")} className="admin-panel">
        <ComparisonTable t={t} units={units} />
      </section>
    </SalesShell>
  );
}
