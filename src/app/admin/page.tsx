import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { statusLabel } from "@/lib/admin/labels";
import { AdminShell } from "@/components/admin/admin-shell";
import { getT } from "@/i18n/server";

export default async function AdminHome() {
  const t = await getT();
  await requireAdmin();
  const [pendingReviews, pendingAccounts, resetRequests, newMessages] = await Promise.all([
    db.submission.count({ where: { status: "PENDING" } }),
    db.developerAccount.count({ where: { status: "PENDING" } }),
    db.developerAccount.count({ where: { resetRequestedAt: { not: null } } }),
    db.contactMessage.count({ where: { status: "NEW" } }),
  ]);
  const [developers, projects] = await Promise.all([
    db.developer.findMany({ orderBy: { nameEn: "asc" }, include: { _count: { select: { projects: true } } } }),
    db.project.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        developer: { select: { nameAr: true, nameEn: true } },
        area: { select: { nameAr: true, nameEn: true } },
        _count: { select: { typologies: true, paymentPlans: true } },
      },
    }),
  ]);

  return (
    <AdminShell
      title={t("Admin", "لوحة التحكم")}
      actions={
        <div className="flex gap-2">
          <Link href="/admin/developers/new" className="admin-btn-ghost">
            {t("+ New developer", "+ مطور جديد")}
          </Link>
          <Link href="/admin/projects/new" className="admin-btn">
            {t("+ New project", "+ مشروع جديد")}
          </Link>
        </div>
      }
    >
      {(pendingReviews > 0 || pendingAccounts > 0 || resetRequests > 0 || newMessages > 0) && (
        <section className="admin-panel flex flex-wrap items-center gap-3 border-brass">
          <strong>{t("Waiting for your approval:", "مستني موافقتك:")}</strong>
          {pendingReviews > 0 && (
            <Link href="/admin/review" className="admin-btn">
              {pendingReviews} {t("edit requests from developers", "طلب تعديل من المطورين")}
            </Link>
          )}
          {pendingAccounts > 0 && (
            <Link href="/admin/accounts" className="admin-btn-ghost">
              {pendingAccounts} {t("new account requests", "طلب حساب جديد")}
            </Link>
          )}
          {newMessages > 0 && (
            <Link href="/admin/messages" className="admin-btn-ghost">
              {newMessages} {t("new messages from visitors", "رسالة جديدة من الزوار")}
            </Link>
          )}
          {resetRequests > 0 && (
            <Link href="/admin/accounts" className="admin-btn-ghost">
              {resetRequests} {t("new password requests", "طلب كلمة مرور جديدة")}
            </Link>
          )}
        </section>
      )}
      <section className="admin-panel overflow-x-auto">
        <h2 className="mb-3 font-display text-xl">{t("Projects (", "المشروعات (")}{projects.length})</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Project", "المشروع")}</th>
              <th>{t("Developer", "المطور")}</th>
              <th>{t("Area", "المنطقة")}</th>
              <th>{t("Status", "الحالة")}</th>
              <th>{t("Models / plans", "النماذج / الأنظمة")}</th>
              <th>{t("Published", "النشر")}</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/projects/${p.id}`}>{nameIn(t, p.nameAr, p.nameEn)}</Link>
                  <div className="text-xs text-muted" dir="ltr">
                    {p.slug}
                  </div>
                </td>
                <td>{nameIn(t, p.developer.nameAr, p.developer.nameEn)}</td>
                <td>{nameIn(t, p.area.nameAr, p.area.nameEn)}</td>
                <td>{statusLabel(t, p.status)}</td>
                <td>
                  {p._count.typologies} / {p._count.paymentPlans}
                  {p._count.typologies === 0 && <div className="text-xs text-danger">{t("Won't show without a model that has a price", "لن يظهر بدون نموذج له سعر")}</div>}
                </td>
                <td>
                  {p.published ? <span className="admin-badge">{t("Published", "منشور")}</span> : <span className="admin-badge-off">{t("Draft", "مسودة")}</span>}
                  {p.isFeatured && <span className="admin-badge ms-1">{t("Featured", "مميز")}</span>}
                </td>
              </tr>
            ))}
            {projects.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">
                  {t("No projects yet.", "لا توجد مشروعات بعد.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="admin-panel overflow-x-auto">
        <h2 className="mb-3 font-display text-xl">{t("Developers (", "المطورون (")}{developers.length})</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Developer", "المطور")}</th>
              <th>{t("Hotline", "الخط الساخن")}</th>
              <th>{t("Projects", "المشروعات")}</th>
              <th>{t("Verified", "موثّق")}</th>
              <th>Sales</th>
            </tr>
          </thead>
          <tbody>
            {developers.map((d) => (
              <tr key={d.id}>
                <td>
                  <Link href={`/admin/developers/${d.id}`}>{nameIn(t, d.nameAr, d.nameEn)}</Link>
                  <div className="text-xs text-muted">{d.nameEn}</div>
                </td>
                <td dir="ltr" className="text-end">
                  {d.hotline ?? "—"}
                </td>
                <td>{d._count.projects}</td>
                <td>{d.verified ? "✓" : "—"}</td>
                <td>{d.salesEnabled ? "✓" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AdminShell>
  );
}
