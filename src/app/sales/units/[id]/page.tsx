import { nameIn } from "@/i18n/ui";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import ar from "@/app/[lang]/dictionaries/ar.json";
import en from "@/app/[lang]/dictionaries/en.json";
import { Panel } from "@/components/admin/fields";
import { PaymentCalculator } from "@/components/project/payment-calculator";
import { CompareToggle } from "@/components/sales/compare-tray";
import { HoldPanel } from "@/components/sales/hold-panel";
import { MarkedPlan } from "@/components/sales/marked-plan";
import { Money } from "@/components/sales/money";
import { PriceHistory } from "@/components/sales/price-history";
import { SalesShell } from "@/components/sales/sales-shell";
import { StateBadge } from "@/components/sales/state-badge";
import { formatNumber } from "@/lib/format";
import { planLabel, plansForType } from "@/lib/sales/budget";
import { myClientOptions } from "@/lib/sales/client-service";
import { loadSalesUnit, salesPlans } from "@/lib/sales/inventory";
import { finishingLabel, floorLabel, orientationLabel, subTypeSingular, viewLabel } from "@/lib/sales/labels";
import { loadPriceTrend } from "@/lib/sales/price-trend-service";
import { requireSales } from "@/lib/sales/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Unit", "وحدة") };
}

const isPdf = (url: string) => /\.pdf(\?|$)/i.test(url);

// A salesperson's view of one unit: its hold, details, the type's floor plans, the master plan and
// the payment calculator on every active plan. Another company's unit id is "not found".
export default async function SalesUnitPage({ params }: PageProps<"/sales/units/[id]">) {
  const t = await getT();
  const me = await requireSales();
  const { id } = await params;
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const unit = /^[a-z0-9]{10,40}$/i.test(id) ? await loadSalesUnit(actor, id) : null;
  if (!unit) notFound();
  const [plansByProject, { clients, more: moreClients }, trend] = await Promise.all([
    salesPlans(me.developer.id, [unit.project.id]),
    myClientOptions(actor),
    loadPriceTrend(me.developer.id, unit.typologyId),
  ]);
  const plans = plansForType(plansByProject.get(unit.project.id) ?? [], unit.typologyId);
  const ty = unit.type;
  /** A number left to right inside the line. */
  const num = (value: number) => <bdi dir="ltr">{formatNumber(value, t.locale)}</bdi>;
  /** Areas can have a fraction (112.5 m²); Western digits, as prices are written. */
  const area = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  const m2 = (v: number | null) =>
    v ? (
      <>
        <bdi dir="ltr">{area.format(v)}</bdi> {t("m²", "م²")}
      </>
    ) : null;
  const facts: [string, ReactNode][] = [
    [
      t("Model", "النموذج"),
      <>
        <bdi dir="ltr">{ty.code}</bdi>
        {nameIn(t, ty.nameAr, ty.nameEn) && <> · {nameIn(t, ty.nameAr, ty.nameEn)}</>}
      </>,
    ],
    [t("Type", "النوع"), subTypeSingular(ty.subType, t)],
    [t("Finishing", "التشطيب"), finishingLabel(ty.finishing, t)],
    [t("Area", "المساحة"), m2(ty.buaM2)],
    [t("Net", "الصافي"), m2(ty.netM2)],
    [t("Garden", "الحديقة"), m2(ty.gardenM2)],
    [t("Roof", "الروف"), m2(ty.roofM2)],
    [t("Terrace", "التراس"), m2(ty.terraceM2)],
    [t("Bedrooms", "غرف النوم"), ty.bedrooms === null ? null : num(ty.bedrooms)],
    [t("Bathrooms", "الحمامات"), ty.bathrooms === null ? null : num(ty.bathrooms)],
    [t("Floor", "الدور"), unit.floor === null ? null : <bdi>{floorLabel(unit.floor, t)}</bdi>],
    [t("View", "الإطلالة"), unit.view ? viewLabel(unit.view, t) : null],
    [t("Orientation", "الاتجاه"), unit.orientation ? orientationLabel(unit.orientation, t) : null],
    [t("Delivery", "التسليم"), <bdi key="delivery" dir="ltr">{unit.project.deliveryYear}</bdi>],
  ];

  return (
    <SalesShell
      me={me}
      title={
        // The unit's label already has a dot in it (B1 · 101), so the project is set apart by size and colour.
        <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-balance">
          <bdi dir="ltr">{unit.label}</bdi>
          <span className="text-xl text-muted sm:text-2xl">{nameIn(t, unit.project.nameAr, unit.project.nameEn)}</span>
        </span>
      }
      actions={<StateBadge state={unit.state} className="text-sm" />}
    >
      <Link href="/sales" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">{t("←", "→")}</span> {t("Inventory", "المخزون")}
      </Link>

      {/* On a phone the hold box comes first. From a wide screen it has its own column beside everything
          else (details, calculator, plans), so it stays in view while the salesperson reads. */}
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="lg:order-last lg:w-80 lg:shrink-0">
          <div className="lg:sticky lg:top-20">
            <HoldPanel me={me} unitId={unit.id} state={unit.state} hold={unit.hold} hours={unit.project.holdHours} clients={clients} moreClients={moreClients} />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <section aria-labelledby={`details-title-${unit.id}`} className="admin-panel flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div className="flex flex-col gap-0.5">
                <h2 id={`details-title-${unit.id}`} className="font-display text-xl">
                  {t("Unit details", "تفاصيل الوحدة")}
                </h2>
                <p className="m-0 text-sm text-muted">
                  {subTypeSingular(ty.subType, t)} {t("in", "في")} {nameIn(t, unit.project.nameAr, unit.project.nameEn)}
                </p>
              </div>
              <div className="flex flex-col items-start gap-0.5 sm:items-end">
                <span className="text-xs text-muted">{t("Price", "السعر")}</span>
                <span className="font-display text-[28px] leading-tight font-light tabular-nums"><Money value={unit.price} currency={unit.project.currency} /></span>
                {ty.buaM2 > 0 && <span className="text-xs text-muted tabular-nums">{t("Price per m²", "سعر المتر")} <Money value={unit.price / ty.buaM2} currency={unit.project.currency} /></span>}
              </div>
            </div>
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-divider pt-5 text-sm sm:grid-cols-3 xl:grid-cols-4">
              {facts
                .filter(([, v]) => v !== null)
                .map(([label, value]) => (
                  <div key={label} className="flex min-w-0 flex-col gap-0.5">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="m-0 font-medium break-words tabular-nums">{value}</dd>
                  </div>
                ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3 border-t border-divider pt-5">
              {unit.state === "AVAILABLE" || (unit.state === "HELD" && unit.hold?.salesAccountId === me.id) ? (
                <Link href={`/sales/units/${unit.id}/offer`} className="press admin-btn min-h-11 sm:min-h-9">
                  {t("Price offer", "عرض سعر")}
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center text-sm text-muted sm:min-h-9">
                  {unit.state === "HELD" ? t("An offer can't be made while a colleague holds it", "مينفعش عرض سعر وهي محجوزة لزميل") : t("An offer can't be made on a unit that isn't available", "مينفعش عرض سعر على وحدة مش متاحة")}
                </span>
              )}
              <CompareToggle owner={me.id} unitId={unit.id} label={unit.label} canAdd={unit.state === "AVAILABLE" || unit.state === "HELD"} />
              <a
                href={`/${t.locale}/projects/${unit.project.slug}`}
                target="_blank"
                rel="noreferrer"
                className="press admin-btn-ghost min-h-11 sm:min-h-9"
              >
                {t("Project page on AqarArena", "صفحة المشروع على AqarArena")} <span aria-hidden="true">↗</span>
                <span className="sr-only">{t("(opens in a new tab)", "(بتفتح في تبويب جديد)")}</span>
              </a>
            </div>
          </section>

          {plans.length > 0 ? (
            <PaymentCalculator
              units={[{ code: unit.id, name: unit.label, price: unit.price }]}
              // Each plan with its own maintenance %, as on the offer made from it.
              plans={plans}
              locale={t.locale}
              currency={unit.project.currency}
              labels={{
                ...(t.locale === "ar" ? ar : en).calculator,
                title: t("Payment calculator", "حاسبة السداد"),
                sub: t("Pick the plan and see the down payment and instalments on this unit's price.", "اختار الخطة وشوف المقدم والأقساط على سعر الوحدة دي."),
                unit: t("Unit", "الوحدة"),
                note: t("The figures come from the unit's price and the payment plans valid today, rounded: large amounts to the nearest thousand and instalments to the nearest 100.", "الأرقام من سعر الوحدة وخطط السداد السارية النهارده، ومقرّبة: المبالغ الكبيرة لأقرب ألف والأقساط لأقرب ١٠٠."),
                frequencyPer: (t.locale === "ar" ? ar : en).frequencyPer,
                planNames: plans.map((p) => planLabel(p, t)),
              }}
            />
          ) : (
            <p className="admin-panel m-0 text-sm text-muted">{t("There are no payment plans valid for this unit right now.", "مفيش خطط سداد سارية للوحدة دي دلوقتي.")}</p>
          )}

          <PriceHistory trend={trend} currency={unit.project.currency} />

          {unit.floorPlans.length > 0 && (
            <Panel title={unit.floorPlansOfType ? t("Model floor plans", "مسقط النموذج") : t("Project floor plans", "مساقط المشروع")}>
              {!unit.floorPlansOfType && <p className="-mt-2 mb-4 text-xs text-muted">{t("There's no floor plan for this model; these are the whole project's floor plans.", "مفيش مسقط خاص بالنموذج ده، دي مساقط المشروع كله.")}</p>}
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4 p-0">
                {unit.floorPlans.map((f, i) => (
                  <li key={`${f.url}-${i}`} className="overflow-hidden rounded-xl border border-line">
                    <a href={f.url} target="_blank" rel="noreferrer" className="block">
                      {isPdf(f.url) ? (
                        <span className="flex h-56 flex-col items-center justify-center gap-1 px-4 text-center text-sm text-muted">
                          <span className="text-ink">{f.caption ?? t(`Floor plan ${i + 1}`, `مسقط ${i + 1}`)}</span>
                          <span>
                            {t("File", "ملف")} <bdi dir="ltr">PDF</bdi> <span aria-hidden="true">↗</span>
                          </span>
                        </span>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- uploaded plans of unknown size, as on the project page
                        <img src={f.url} alt={f.caption ?? t(`Floor plan ${i + 1}`, `مسقط ${i + 1}`)} loading="lazy" decoding="async" className="h-56 w-full bg-white object-contain p-2" />
                      )}
                      <span className="sr-only">{t("(opens in a new tab)", "(بتفتح في تبويب جديد)")}</span>
                    </a>
                    {f.caption && <p className="m-0 border-t border-divider px-4 py-2 text-[13px] text-ink">{f.caption}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {unit.masterPlan && (
            <Panel title={t("Master plan", "الماستر بلان")}>
              <p className="-mt-2 mb-4 text-xs text-muted">
                {unit.zone ? <>{t("The unit is in \"", "الوحدة في «")}{unit.zone.label}{t("\", marked on the master plan.", "»، متعلّمة على الماستر بلان.")}</> : t("The unit's place on the master plan isn't set.", "مكان الوحدة مش متحدد على الماستر بلان.")}
              </p>
              <a href={unit.masterPlan} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line bg-plan">
                {/* The frame hugs the height-capped image, so the zone lands where the admin measured it. */}
                <MarkedPlan
                  image={unit.masterPlan}
                  zone={unit.zone}
                  alt={t(`Master plan: ${nameIn(t, unit.project.nameAr, unit.project.nameEn)}`, `الماستر بلان: ${nameIn(t, unit.project.nameAr, unit.project.nameEn)}`)}
                />
                <span className="sr-only">{t("(opens in a new tab)", "(بتفتح في تبويب جديد)")}</span>
              </a>
            </Panel>
          )}
        </div>
      </div>
    </SalesShell>
  );
}
