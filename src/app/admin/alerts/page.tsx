import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { DeleteButton } from "@/components/admin/admin-form";
import { deletePriceAlert } from "../portal-actions";
import { formatDateUi } from "@/lib/format";
import { getT } from "@/i18n/server";

export default async function AlertsPage({ searchParams }: PageProps<"/admin/alerts">) {
  const t = await getT();
  await requireAdmin();
  const when = (d: Date) => formatDateUi(d, t.locale);
  const { project } = await searchParams;
  const filter = typeof project === "string" && project ? project : undefined;
  const [byProject, alerts] = await Promise.all([
    db.priceAlert.groupBy({ by: ["projectId"], where: { confirmedAt: { not: null } }, _count: { _all: true } }),
    db.priceAlert.findMany({
      where: filter ? { projectId: filter } : {},
      include: { project: { select: { id: true, nameAr: true, nameEn: true, slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);
  const names = new Map(
    (await db.project.findMany({ where: { id: { in: byProject.map((b) => b.projectId) } }, select: { id: true, nameAr: true, nameEn: true } })).map((p) => [p.id, p.nameAr]),
  );
  const confirmed = alerts.filter((a) => a.confirmedAt).length;

  return (
    <AdminShell
      title={t("Price-alert subscribers", "المشتركين في تنبيهات الأسعار")}
      back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}
      actions={
        <a href={`/admin/alerts/export${filter ? `?project=${filter}` : ""}`} className="admin-btn">
          {t("Download Excel (CSV)", "تحميل Excel (CSV)")}
        </a>
      }
    >
      <p className="text-sm text-muted">
        {t("Visitors who left their name and email to hear when a project's prices change. Only confirmed subscribers get emails. Anyone who unsubscribes from the email is removed from here.", "الزوار اللي سابوا اسمهم وإيميلهم عشان يعرفوا لما أسعار مشروع تتغيّر. المؤكَّد بس هو اللي بيوصله إيميل. ولما أي حد يوقف التنبيهات من الإيميل بيتمسح من هنا.")}
      </p>
      {byProject.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/alerts" className={filter ? "admin-btn-ghost" : "admin-btn"}>
            {t("All", "الكل")}
          </Link>
          {byProject
            .sort((a, b) => b._count._all - a._count._all)
            .map((b) => (
              <Link key={b.projectId} href={`/admin/alerts?project=${b.projectId}`} className={filter === b.projectId ? "admin-btn" : "admin-btn-ghost"}>
                {names.get(b.projectId)} ({b._count._all})
              </Link>
            ))}
        </div>
      )}
      {alerts.length === 0 ? (
        <p className="admin-panel text-sm text-muted">{t("No subscribers yet.", "لسه مافيش مشتركين.")}</p>
      ) : (
        <div className="admin-panel overflow-x-auto p-0">
          <p className="px-5 pt-4 text-sm text-muted">
            {alerts.length} {t("subscribers ·", "مشترك ·")} {confirmed} {t("confirmed", "مؤكَّد")}
          </p>
          <table className="w-full text-sm">
            <thead className="text-start text-muted">
              <tr>
                <th className="px-5 py-3 text-start font-medium">{t("Name", "الاسم")}</th>
                <th className="px-5 py-3 text-start font-medium">{t("Email", "البريد")}</th>
                <th className="px-5 py-3 text-start font-medium">{t("Mobile", "الموبايل")}</th>
                <th className="px-5 py-3 text-start font-medium">{t("Project", "المشروع")}</th>
                <th className="px-5 py-3 text-start font-medium">{t("Status", "الحالة")}</th>
                <th className="px-5 py-3 text-start font-medium">{t("Date", "التاريخ")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-5 py-3">{a.name}</td>
                  <td className="px-5 py-3" dir="ltr">
                    <a href={`mailto:${a.email}`}>{a.email}</a>
                  </td>
                  <td className="px-5 py-3" dir="ltr">
                    {a.phone ?? "-"}
                  </td>
                  <td className="px-5 py-3">
                    <Link href={`/admin/projects/${a.project.id}`}>{nameIn(t, a.project.nameAr, a.project.nameEn)}</Link>
                  </td>
                  <td className="px-5 py-3">{a.confirmedAt ? <span className="admin-badge">{t("Confirmed", "مؤكَّد")}</span> : <span className="admin-badge-off">{t("Waiting for confirmation", "مستني التأكيد")}</span>}</td>
                  <td className="px-5 py-3 text-muted">{when(a.createdAt)}</td>
                  <td className="px-5 py-3">
                    <DeleteButton action={deletePriceAlert} fields={{ id: a.id }} confirmText={t("Delete this subscriber?", "مسح المشترك ده؟")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
