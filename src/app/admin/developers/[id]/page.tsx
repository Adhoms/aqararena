import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { DAYS_NOUN, HOLDS_NOUN, countUi, formatCountUi, formatDateUi } from "@/lib/format";
import { freeYearState } from "@/lib/sales/free-year";
import { liveHoldWhere } from "@/lib/sales/hold-service";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteDeveloper, saveSalesFreeUntil, setDeveloperSales } from "@/app/admin/actions";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminForm, DeleteButton } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { isoDate } from "@/components/admin/project-form";
import { DeveloperForm } from "@/components/admin/developer-form";
import { getT } from "@/i18n/server";

export default async function EditDeveloperPage({ params, searchParams }: PageProps<"/admin/developers/[id]">) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  const developer = await db.developer.findUnique({
    where: { id },
    include: { projects: { select: { id: true, nameAr: true, nameEn: true, published: true }, orderBy: { nameEn: "asc" } } },
  });
  if (!developer) notFound();
  const [team, liveHolds] = await Promise.all([
    db.salesAccount.count({ where: { developerId: id, status: "ACTIVE" } }),
    db.unitHold.count({ where: { ...liveHoldWhere(), salesAccount: { developerId: id } } }),
  ]);
  const salesOn = developer.salesEnabled;
  const free = freeYearState(developer.salesFreeUntil, new Date());

  return (
    <AdminShell
      title={nameIn(t, developer.nameAr, developer.nameEn)}
      back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/${t.locale}/developers/${developer.slug}`} target="_blank" rel="noreferrer" className="admin-btn-ghost">
            {t("Developer page ↗", "صفحة المطور ↗")}
          </a>
          <Link href={`/admin/projects/new?developer=${developer.id}`} className="admin-btn">
            {t("+ Project for this developer", "+ مشروع لهذا المطور")}
          </Link>
        </div>
      }
    >
      {created && <p className="admin-panel admin-ok">{t("Developer added ✓ Now add their projects.", "تمت إضافة المطور ✓ أضف الآن مشروعاته.")}</p>}
      <DeveloperForm developer={developer} />
      <section className="admin-panel">
        <h2 className="mb-3 font-display text-xl">{t("Their projects (", "مشروعاته (")}{developer.projects.length})</h2>
        <ul className="flex flex-col gap-1.5">
          {developer.projects.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/projects/${p.id}`}>{nameIn(t, p.nameAr, p.nameEn)}</Link> {!p.published && <span className="admin-badge-off">{t("Draft", "مسودة")}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="admin-panel flex flex-col gap-3">
        <h2 className="flex flex-wrap items-center gap-3 font-display text-xl">
          AqarArena Sales <span className={salesOn ? "admin-badge" : "admin-badge-off"}>{salesOn ? t("On", "مفعّل") : t("Off", "متوقف")}</span>
        </h2>
        <p className="text-sm text-muted">
          {salesOn
            ? t("The company's sales team can sign in and work. Turning it off signs them out of every device and cancels their temporary holds; it deletes nothing. Links already sent to clients keep working.", "فريق مبيعات الشركة يقدر يدخل ويشتغل. الإيقاف بيخرّجهم من كل الأجهزة ويلغي حجوزاتهم المؤقتة، ومابيمسحش حاجة. الروابط اللي اتبعتت للعملاء بتفضل شغالة.")
            : t("Nobody from the company's team can sign in to AqarArena Sales. The team's accounts, clients and offers are kept and come back when it is turned on.", "محدش من فريق الشركة يقدر يدخل AqarArena Sales. حسابات الفريق وعملاؤه وعروضه محفوظين وبيرجعوا مع التفعيل.")}
        </p>
        <p className="text-sm">
          {t("Active accounts:", "حسابات شغالة:")} <b>{formatCountUi(team, t.locale)}</b> {t("· Live temporary holds:", "· حجوزات مؤقتة سارية:")} <b>{formatCountUi(liveHolds, t.locale)}</b>
        </p>
        <AdminForm
          action={setDeveloperSales}
          submitLabel={salesOn ? t("Turn Sales off for the company", "إيقاف Sales للشركة") : t("Turn Sales on for the company", "تفعيل Sales للشركة")}
          pendingLabel={salesOn ? t("Turning off…", "جارٍ الإيقاف…") : t("Turning on…", "جارٍ التفعيل…")}
          submitClassName={salesOn ? "admin-btn-danger" : "admin-btn"}
          confirmText={
            salesOn
              ? t(`Turn off AqarArena Sales for "${nameIn(t, developer.nameAr, developer.nameEn)}"? The team will be signed out of every device${liveHolds ? t(`, and ${countUi(liveHolds, HOLDS_NOUN, t.locale)} will be cancelled`, `، وهيتلغى ${countUi(liveHolds, HOLDS_NOUN, t.locale)}`) : ""}.`, `إيقاف AqarArena Sales لـ «${nameIn(t, developer.nameAr, developer.nameEn)}»؟ الفريق هيخرج من كل الأجهزة${liveHolds ? t(`, and ${countUi(liveHolds, HOLDS_NOUN, t.locale)} will be cancelled`, `، وهيتلغى ${countUi(liveHolds, HOLDS_NOUN, t.locale)}`) : ""}.`)
              : undefined
          }
        >
          <input type="hidden" name="id" value={developer.id} />
          <input type="hidden" name="enabled" value={salesOn ? "off" : "on"} />
        </AdminForm>
        <div className="flex flex-col gap-3 border-t border-divider pt-4">
          <p className="text-sm">
            {free === null || !developer.salesFreeUntil
              ? t("The first year is free, counted from the first activation.", "أول سنة مجانًا، وبتبدأ من أول تفعيل.")
              : free.over
                ? t(`The free year ended on ${formatDateUi(developer.salesFreeUntil, t.locale, "long")}.`, `السنة المجانية خلصت يوم ${formatDateUi(developer.salesFreeUntil, t.locale, "long")}.`)
                : t(`The free year runs until ${formatDateUi(developer.salesFreeUntil, t.locale, "long")} (${free.days === 0 ? t("last day", "آخر يوم") : t(`${countUi(free.days, DAYS_NOUN, t.locale)} left`, `فاضل ${countUi(free.days, DAYS_NOUN, t.locale)}`)}).`, `السنة المجانية لحد ${formatDateUi(developer.salesFreeUntil, t.locale, "long")} (${free.days === 0 ? t("last day", "آخر يوم") : t(`${countUi(free.days, DAYS_NOUN, t.locale)} left`, `فاضل ${countUi(free.days, DAYS_NOUN, t.locale)}`)}).`)}{" "}
            <span className="text-muted">{t("The service doesn't stop by itself after that.", "الخدمة مش بتقف لوحدها بعدها.")}</span>
          </p>
          <AdminForm key={isoDate(developer.salesFreeUntil)} action={saveSalesFreeUntil} submitLabel={t("Change the date", "تغيير التاريخ")} submitClassName="admin-btn-ghost">
            <input type="hidden" name="id" value={developer.id} />
            <TextField name="salesFreeUntil" type="date" label={t("Last day of the free year", "آخر يوم في السنة المجانية")} defaultValue={isoDate(developer.salesFreeUntil)} />
          </AdminForm>
        </div>
      </section>
      <section className="admin-panel flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t("Deleting the developer deletes all their projects and data.", "حذف المطور يحذف كل مشروعاته وبياناتها.")}</p>
        <DeleteButton
          action={deleteDeveloper}
          fields={{ id: developer.id }}
          label={t("Delete developer", "حذف المطور")}
          confirmText={t(`Delete "${nameIn(t, developer.nameAr, developer.nameEn)}" and ${developer.projects.length} projects? This can't be undone.`, `حذف «${nameIn(t, developer.nameAr, developer.nameEn)}» و${developer.projects.length} مشروع؟ لا يمكن التراجع.`)}
        />
      </section>
    </AdminShell>
  );
}
