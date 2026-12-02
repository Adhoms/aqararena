import { nameIn } from "@/i18n/ui";
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { OfferForm } from "@/components/sales/offer-form";
import { SalesShell } from "@/components/sales/sales-shell";
import { planLabel, plansForType } from "@/lib/sales/budget";
import { myClientOptions } from "@/lib/sales/client-service";
import { loadSalesUnit, salesPlans } from "@/lib/sales/inventory";
import { requireSales } from "@/lib/sales/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New price offer", "عرض سعر جديد") };
}
// An offer's PDF is made after the form's action (a headless Chromium): give it time.
export const maxDuration = 60;

// A new price offer for one unit. Only an available unit, or one held by this salesperson, can get one
// (the service checks it again when the form is sent).
export default async function NewOfferPage({ params }: PageProps<"/sales/units/[id]/offer">) {
  const t = await getT();
  const me = await requireSales();
  const { id } = await params;
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const unit = /^[a-z0-9]{10,40}$/i.test(id) ? await loadSalesUnit(actor, id) : null;
  if (!unit) notFound();
  const [plansByProject, developer, { clients }] = await Promise.all([
    salesPlans(me.developer.id, [unit.project.id]),
    db.developer.findUniqueOrThrow({ where: { id: me.developer.id }, select: { offerValidityDays: true, agentDiscountPct: true, leadDiscountPct: true } }),
    myClientOptions(actor),
  ]);
  const plans = plansForType(plansByProject.get(unit.project.id) ?? [], unit.typologyId);
  const mine = unit.state === "HELD" && unit.hold?.salesAccountId === me.id;
  // Held by this salesperson for one of their clients: the offer starts with that client.
  const heldFor = mine ? unit.hold?.client?.id : undefined;
  const clientId = clients.some((c) => c.id === heldFor) ? heldFor : undefined;
  const blocked =
    unit.state === "AVAILABLE" || mine
      ? null
      : unit.state === "HELD"
        ? t(`The unit is temporarily held for ${unit.hold?.holder ?? t("a colleague", "زميل")}, so an offer can't be made on it now.`, `الوحدة محجوزة مؤقتًا لـ ${unit.hold?.holder ?? t("a colleague", "زميل")}، فمينفعش يتعمل عليها عرض دلوقتي.`)
        : t("This unit isn't available, so an offer can't be made on it.", "الوحدة دي مش متاحة، فمينفعش يتعمل عليها عرض.");
  return (
    <SalesShell
      me={me}
      title={
        <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-balance">
          <span>{t("Price offer", "عرض سعر")}</span>
          <span className="text-xl text-muted sm:text-2xl">
            <bdi dir="ltr">{unit.label}</bdi> · {nameIn(t, unit.project.nameAr, unit.project.nameEn)}
          </span>
        </span>
      }
    >
      <Link href={`/sales/units/${unit.id}`} className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">{t("←", "→")}</span> {t("Unit", "الوحدة")}
      </Link>
      {blocked ? (
        <p className="admin-panel m-0 text-sm">
          {blocked} <Link href={`/sales/units/${unit.id}`}>{t("Back to the unit", "ارجع للوحدة")}</Link>
        </p>
      ) : plans.length === 0 ? (
        <p className="admin-panel m-0 text-sm text-muted">{t("There are no payment plans valid for this unit, so an offer can't be made.", "مفيش خطط سداد سارية للوحدة دي، فمينفعش يتعمل عرض.")}</p>
      ) : (
        <section aria-label={t("Offer details", "بيانات العرض")} className="admin-panel flex max-w-3xl flex-col gap-5">
          <p className="m-0 text-sm leading-relaxed text-pretty text-muted">
            {t("The offer is saved with today's prices and plans, and once it goes out you'll find the share buttons. The offer doesn't hold the unit", "العرض بيتحفظ بأسعار وخطط النهارده، وبعد ما يطلع هتلاقي أزرار المشاركة. العرض مش بيحجز الوحدة")}{mine ? t(", and your temporary hold stays as it is", "، والحجز المؤقت بتاعك فاضل زي ما هو") : ""}.
          </p>
          <OfferForm
            key={`${unit.id}-${clientId ?? ""}`}
            unitId={unit.id}
            plans={plans.map((p) => ({ id: p.id, label: planLabel(p, t) }))}
            validityDays={developer.offerValidityDays}
            limits={{ agentDiscountPct: Number(developer.agentDiscountPct), leadDiscountPct: Number(developer.leadDiscountPct) }}
            role={me.role}
            price={unit.price}
            currency={unit.project.currency}
            clients={clients}
            clientId={clientId}
          />
        </section>
      )}
    </SalesShell>
  );
}
