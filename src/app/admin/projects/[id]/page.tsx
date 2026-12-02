import { nameIn } from "@/i18n/ui";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteProject } from "@/app/admin/actions";
import { sendProjectAlerts } from "@/app/admin/portal-actions";
import { pendingAlert } from "@/lib/price-alerts";
import { confirmedSales, projectLiveHoldCount, projectSalesByType, projectUnitHolds } from "@/lib/sales/hold-service";
import { salesGoneNote } from "@/lib/sales/labels";
import { AdminShell } from "@/components/admin/admin-shell";
import { DeleteButton } from "@/components/admin/admin-form";
import { NewAreaForm, ProjectForm } from "@/components/admin/project-form";
import { DistanceList, MediaList, PaymentPlanList, TypologyList, UnitList, ZoneList } from "@/components/admin/project-parts";
import { getT } from "@/i18n/server";

/** Units listed on the page; a longer list is managed through the Excel import. */
const UNITS_SHOWN = 500;

export default async function EditProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const { created, alerts, unit } = await searchParams;
  // The unit picked with "تعديل" in the units table.
  const unitId = typeof unit === "string" && /^[a-z0-9]{10,40}$/i.test(unit) ? unit : null;
  // Each unit comes with its live AqarArena Sales hold, if any.
  const holds = projectUnitHolds(id);
  const withSales = { holds, _count: { select: { holds: { where: confirmedSales } } } };
  const [project, developers, areas, units, unitsTotal, editingUnit, heldTotal, salesByType] = await Promise.all([
    db.project.findUnique({
      where: { id },
      include: {
        typologies: { orderBy: { priceFrom: "asc" } },
        paymentPlans: { orderBy: { createdAt: "asc" }, include: { steps: { orderBy: { sortOrder: "asc" } } } },
        zones: { orderBy: { sortOrder: "asc" } },
        media: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] },
        distances: { orderBy: { sortOrder: "asc" } },
      },
    }),
    db.developer.findMany({ select: { id: true, nameAr: true, nameEn: true }, orderBy: { nameAr: "asc" } }),
    db.area.findMany({ select: { id: true, nameAr: true, nameEn: true }, orderBy: { nameAr: "asc" } }),
    db.unit.findMany({
      where: { typology: { projectId: id } },
      orderBy: [{ building: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
      take: UNITS_SHOWN,
      include: withSales,
    }),
    db.unit.count({ where: { typology: { projectId: id } } }),
    unitId ? db.unit.findFirst({ where: { id: unitId, typology: { projectId: id } }, include: withSales }) : null,
    projectLiveHoldCount(id),
    projectSalesByType(id),
  ]);
  if (!project) notFound();
  const alert = await pendingAlert(project.id);
  const CHANGE_AR = { start: t("Lowest price", "أقل سعر"), perM2: t("Price per m²", "سعر المتر"), down: t("Lowest down payment", "أقل مقدم"), years: t("Instalment period", "مدة التقسيط"), monthly: t("Lowest instalment", "أقل قسط"), cash: t("Cash discount", "خصم الكاش") } as const;

  const salesTotal = [...salesByType.values()].reduce((a, n) => a + n, 0);
  const pricedTypes = project.typologies.filter((ty) => ty.priceFrom !== null).length;
  const live = project.published && pricedTypes > 0;

  return (
    <AdminShell
      title={nameIn(t, project.nameAr, project.nameEn)}
      back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {live ? <span className="admin-badge">{t("Visible on the site", "ظاهر على الموقع")}</span> : <span className="admin-badge-off">{t("Not visible on the site", "غير ظاهر على الموقع")}</span>}
          {live && (
            <a href={`/${t.locale}/projects/${project.slug}`} target="_blank" rel="noreferrer" className="admin-btn-ghost">
              {t("Project page ↗", "صفحة المشروع ↗")}
            </a>
          )}
        </div>
      }
    >
      {alerts !== undefined && (
        <p className="admin-panel admin-ok">{Number(alerts) > 0 ? t(`Price alert sent to ${alerts} subscribers ✓`, `اتبعت تنبيه الأسعار لـ ${alerts} مشترك ✓`) : t("No alert sent (no change or no subscribers, or email isn't set up).", "مافيش تنبيه اتبعت (مافيش تغيير أو مشتركين، أو الإيميل مش متظبط).")}</p>
      )}
      {alert.subscribers > 0 && alert.changes.length > 0 && (
        <form action={sendProjectAlerts} className="admin-panel flex flex-wrap items-center justify-between gap-3 border-brass">
          <input type="hidden" name="id" value={project.id} />
          <span className="text-sm">
            <b>{t("Prices have changed since the last alert", "الأسعار اتغيّرت من آخر تنبيه")}</b> ({alert.changes.map((c) => CHANGE_AR[c.key]).join(t(",", "، "))}{t("). There are", "). فيه")} {alert.subscribers} {t("subscribers waiting to hear. Send the alert when you've finished all your edits.", "مشترك مستنيين يعرفوا. ابعت التنبيه لما تخلص كل تعديلاتك.")}
          </span>
          <button type="submit" className="admin-btn">
            {t("Send price alert", "ابعت تنبيه الأسعار")}
          </button>
        </form>
      )}
      {created && <p className="admin-panel admin-ok">{t("Project created ✓ Now add unit models and payment plans, then turn on \"Published\".", "تم إنشاء المشروع ✓ أضف الآن نماذج الوحدات وأنظمة السداد، ثم فعّل «منشور».")}</p>}
      {!live && (
        <p className="text-sm text-muted">
          {t("For the project to show:", "لكي يظهر المشروع:")} {!project.published && t("turn on \"Published on the site\"", "فعّل «منشور على الموقع»")}
          {!project.published && pricedTypes === 0 && t(" and ", " و")}
          {pricedTypes === 0 && t("add a unit model with a price", "أضف نموذج وحدة بسعر")}.
        </p>
      )}
      <nav className="sticky top-14 z-10 -mx-1 flex flex-wrap gap-1 rounded-full border border-line bg-ground/90 p-1 text-sm backdrop-blur">
        {(
          [
            ["#details", t("Details", "البيانات")],
            ["#typologies", t("Models", "النماذج")],
            ["#units", t("Units", "الوحدات")],
            ["#plans", t("Payment plans", "أنظمة السداد")],
            ["#zones", t("Master plan", "الماستر بلان")],
            ["#media", t("Photos", "الصور")],
            ["#distances", t("Distances", "المسافات")],
          ] as const
        ).map(([href, label]) => (
          <a key={href} href={href} className="rounded-full px-3 py-1 text-ink no-underline hover:bg-brass-soft">
            {label}
          </a>
        ))}
      </nav>

      <div id="details" className="scroll-mt-28">
        <ProjectForm project={project} developers={developers} areas={areas} />
      </div>
      <NewAreaForm />
      <TypologyList projectId={project.id} items={project.typologies.map((ty) => ({ ...ty, sales: salesByType.get(ty.id) ?? 0 }))} currency={project.currency} />
      <UnitList projectId={project.id} items={units} total={unitsTotal} typologies={project.typologies} editing={editingUnit} heldTotal={heldTotal} soldTotal={salesTotal} currency={project.currency} zones={project.zones} />
      <PaymentPlanList projectId={project.id} items={project.paymentPlans} typologies={project.typologies} currency={project.currency} />
      <ZoneList projectId={project.id} items={project.zones} />
      <MediaList projectId={project.id} items={project.media} typologies={project.typologies} />
      <DistanceList projectId={project.id} items={project.distances} />

      <section className="admin-panel flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t("Deleting the project deletes its models, payment plans and photos. To hide it for a while, turn off \"Published\" instead of deleting.", "حذف المشروع يحذف نماذجه وأنظمة السداد والصور. لإخفائه مؤقتًا ألغِ «منشور» بدلًا من الحذف.")}</p>
        <DeleteButton action={deleteProject} fields={{ id: project.id }} label={t("Delete project", "حذف المشروع")} confirmText={t(`Delete "${nameIn(t, project.nameAr, project.nameEn)}" permanently?${salesTotal ? ` ${salesGoneNote(salesTotal, t)}` : ""}`, `حذف «${nameIn(t, project.nameAr, project.nameEn)}» نهائيًا؟${salesTotal ? ` ${salesGoneNote(salesTotal, t)}` : ""}`)} />
      </section>
    </AdminShell>
  );
}
