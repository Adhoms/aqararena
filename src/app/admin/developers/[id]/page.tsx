import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { DAYS_NOUN, HOLDS_NOUN, countAr, formatCountAr, formatDateAr } from "@/lib/format";
import { freeYearState } from "@/lib/sales/free-year";
import { liveHoldWhere } from "@/lib/sales/hold-service";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteDeveloper, saveSalesFreeUntil, setDeveloperSales } from "@/app/admin/actions";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminForm, DeleteButton } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { isoDate } from "@/components/admin/project-form";
import { DeveloperForm } from "@/components/admin/developer-form";

export default async function EditDeveloperPage({ params, searchParams }: PageProps<"/admin/developers/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  const developer = await db.developer.findUnique({
    where: { id },
    include: { projects: { select: { id: true, nameAr: true, published: true }, orderBy: { nameEn: "asc" } } },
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
      title={developer.nameAr}
      back={{ href: "/admin", label: "لوحة التحكم" }}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/ar/developers/${developer.slug}`} target="_blank" rel="noreferrer" className="admin-btn-ghost">
            صفحة المطور ↗
          </a>
          <Link href={`/admin/projects/new?developer=${developer.id}`} className="admin-btn">
            + مشروع لهذا المطور
          </Link>
        </div>
      }
    >
      {created && <p className="admin-panel text-brand">تمت إضافة المطور ✓ أضف الآن مشروعاته.</p>}
      <DeveloperForm developer={developer} />
      <section className="admin-panel">
        <h2 className="mb-3 font-display text-xl">مشروعاته ({developer.projects.length})</h2>
        <ul className="flex flex-col gap-1.5">
          {developer.projects.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/projects/${p.id}`}>{p.nameAr}</Link> {!p.published && <span className="admin-badge-off">مسودة</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="admin-panel flex flex-col gap-3">
        <h2 className="flex flex-wrap items-center gap-3 font-display text-xl">
          AqarArena Sales <span className={salesOn ? "admin-badge" : "admin-badge-off"}>{salesOn ? "مفعّل" : "متوقف"}</span>
        </h2>
        <p className="text-sm text-muted">
          {salesOn
            ? "فريق مبيعات الشركة يقدر يدخل ويشتغل. الإيقاف بيخرّجهم من كل الأجهزة ويلغي حجوزاتهم المؤقتة، ومابيمسحش حاجة. الروابط اللي اتبعتت للعملاء بتفضل شغالة."
            : "محدش من فريق الشركة يقدر يدخل AqarArena Sales. حسابات الفريق وعملاؤه وعروضه محفوظين وبيرجعوا مع التفعيل."}
        </p>
        <p className="text-sm">
          حسابات شغالة: <b>{formatCountAr(team)}</b> · حجوزات مؤقتة سارية: <b>{formatCountAr(liveHolds)}</b>
        </p>
        <AdminForm
          action={setDeveloperSales}
          submitLabel={salesOn ? "إيقاف Sales للشركة" : "تفعيل Sales للشركة"}
          pendingLabel={salesOn ? "جارٍ الإيقاف…" : "جارٍ التفعيل…"}
          submitClassName={salesOn ? "admin-btn-danger" : "admin-btn"}
          confirmText={
            salesOn
              ? `إيقاف AqarArena Sales لـ «${developer.nameAr}»؟ الفريق هيخرج من كل الأجهزة${liveHolds ? `، وهيتلغى ${countAr(liveHolds, HOLDS_NOUN)}` : ""}.`
              : undefined
          }
        >
          <input type="hidden" name="id" value={developer.id} />
          <input type="hidden" name="enabled" value={salesOn ? "off" : "on"} />
        </AdminForm>
        <div className="flex flex-col gap-3 border-t border-divider pt-4">
          <p className="text-sm">
            {free === null || !developer.salesFreeUntil
              ? "أول سنة مجانًا، وبتبدأ من أول تفعيل."
              : free.over
                ? `السنة المجانية خلصت يوم ${formatDateAr(developer.salesFreeUntil, "long")}.`
                : `السنة المجانية لحد ${formatDateAr(developer.salesFreeUntil, "long")} (${free.days === 0 ? "آخر يوم" : `فاضل ${countAr(free.days, DAYS_NOUN)}`}).`}{" "}
            <span className="text-muted">الخدمة مش بتقف لوحدها بعدها.</span>
          </p>
          <AdminForm key={isoDate(developer.salesFreeUntil)} action={saveSalesFreeUntil} submitLabel="تغيير التاريخ" submitClassName="admin-btn-ghost">
            <input type="hidden" name="id" value={developer.id} />
            <TextField name="salesFreeUntil" type="date" label="آخر يوم في السنة المجانية" defaultValue={isoDate(developer.salesFreeUntil)} />
          </AdminForm>
        </div>
      </section>
      <section className="admin-panel flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">حذف المطور يحذف كل مشروعاته وبياناتها.</p>
        <DeleteButton
          action={deleteDeveloper}
          fields={{ id: developer.id }}
          label="حذف المطور"
          confirmText={`حذف «${developer.nameAr}» و${developer.projects.length} مشروع؟ لا يمكن التراجع.`}
        />
      </section>
    </AdminShell>
  );
}
