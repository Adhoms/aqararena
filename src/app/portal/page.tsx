import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAccount } from "@/lib/portal/session";
import { statsFor } from "@/lib/stats";
import { StatsTable } from "@/components/stats/stats-table";
import { PortalShell } from "@/components/portal/portal-shell";
import { SubmissionStatusBadge } from "@/components/portal/status-badge";
import { editProfile, editProject, newProject } from "./actions";
import { formatDateUi } from "@/lib/format";
import { getT } from "@/i18n/server";

export default async function PortalHome({ searchParams }: PageProps<"/portal">) {
  const t = await getT();
  const when = (d: Date) => formatDateUi(d, t.locale, "long");
  const me = await requireAccount();
  const { password } = await searchParams;
  const [projects, submissions] = await Promise.all([
    db.project.findMany({
      where: { developerId: me.developerId },
      orderBy: { nameAr: "asc" },
      select: { id: true, nameAr: true, nameEn: true, slug: true, published: true, _count: { select: { typologies: true } } },
    }),
    db.submission.findMany({
      where: { developerId: me.developerId },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: { id: true, kind: true, status: true, title: true, projectId: true, reviewNote: true, updatedAt: true },
    }),
  ]);
  const shown = projects.filter((p) => p.published && p._count.typologies > 0);
  const stats = await statsFor(shown.map((p) => p.id));
  const openFor = new Map(submissions.filter((s) => s.projectId && s.status !== "APPROVED").map((s) => [s.projectId!, s]));

  return (
    <PortalShell
      company={nameIn(t, me.developer.nameAr, me.developer.nameEn)}
      title={t("My projects", "مشروعاتي")}
      actions={
        <div className="flex flex-wrap gap-2">
          <form action={editProfile}>
            <button type="submit" className="admin-btn-ghost">
              {t("Company details and contact numbers", "بيانات الشركة وأرقام التواصل")}
            </button>
          </form>
          <form action={newProject}>
            <button type="submit" className="admin-btn">
              {t("+ New project", "+ مشروع جديد")}
            </button>
          </form>
        </div>
      }
    >
      {password && <p className="admin-panel admin-ok">{t("Password changed ✓", "تم تغيير كلمة المرور ✓")}</p>}

      <section className="admin-panel flex flex-col gap-2 text-sm">
        <p className="font-medium">{t("How the portal works", "إزاي البوابة بتشتغل")}</p>
        <ol className="list-inside list-decimal text-muted">
          <li>{t("Add a new project or open an existing one to edit, fill in the details and prices, and upload photos.", "أضف مشروع جديد أو افتح تعديل لمشروع موجود، واملا البيانات والأسعار وارفع الصور.")}</li>
          <li>{t("You can save a draft and finish later. When you're done, press \"Send for review\".", "تقدر تحفظ مسودة وتكمّل بعدين. لما تخلص اضغط «إرسال للمراجعة».")}</li>
          <li>{t("The AqarArena team reviews the data, and once we approve it, it shows on the site. If something needs changing you'll find our note here.", "فريق AqarArena بيراجع البيانات، وأول ما نوافق بتظهر على الموقع. لو محتاجة تعديل هتلاقي ملاحظتنا هنا.")}</li>
          <li>{t("Unit status (available / reserved / sold) is edited from \"Inventory\" and reaches your sales team straight away, without review.", "حالة الوحدات (متاحة / محجوزة / مباعة) بتتعدّل من «المخزون» وبتوصل لفريق مبيعاتك على طول من غير مراجعة.")}</li>
        </ol>
      </section>

      {submissions.length > 0 && (
        <section className="admin-panel overflow-x-auto">
          <h2 className="mb-3 font-display text-xl">{t("Your requests (", "طلباتك (")}{submissions.length})</h2>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Request", "الطلب")}</th>
                <th>{t("Status", "الحالة")}</th>
                <th>{t("Last edited", "آخر تعديل")}</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/portal/submissions/${s.id}`}>{s.kind === "DEVELOPER_PROFILE" ? t("Company details", "بيانات الشركة") : s.title}</Link>
                    {!s.projectId && s.kind === "PROJECT" && s.status !== "APPROVED" && <span className="admin-badge ms-2">{t("New project", "مشروع جديد")}</span>}
                    {s.status === "REJECTED" && s.reviewNote && <p className="mt-1 text-xs text-danger">{t("Review note:", "ملاحظة المراجعة:")} {s.reviewNote}</p>}
                  </td>
                  <td>
                    <SubmissionStatusBadge status={s.status} />
                  </td>
                  <td className="text-muted">{when(s.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="admin-panel overflow-x-auto">
        <h2 className="mb-3 font-display text-xl">{t("Your projects on the site (", "مشروعاتك على الموقع (")}{projects.length})</h2>
        {projects.length === 0 ? (
          <p className="text-sm text-muted">{t("No projects yet. Press \"+ New project\" to start.", "لسه مافيش مشروعات. اضغط «+ مشروع جديد» عشان تبدأ.")}</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Project", "المشروع")}</th>
                <th>{t("On the site", "على الموقع")}</th>
                <th>{t("Inventory and editing", "المخزون والتعديل")}</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const open = openFor.get(p.id);
                const live = p.published && p._count.typologies > 0;
                return (
                  <tr key={p.id}>
                    <td>
                      {nameIn(t, p.nameAr, p.nameEn)}
                      {live && (
                        <a href={`/${t.locale}/projects/${p.slug}`} target="_blank" rel="noreferrer" className="ms-2 text-xs">
                          {t("View ↗", "عرض ↗")}
                        </a>
                      )}
                    </td>
                    <td>{live ? <span className="admin-badge">{t("Visible", "ظاهر")}</span> : <span className="admin-badge-off">{t("Not visible", "مش ظاهر")}</span>}</td>
                    <td className="flex flex-wrap gap-2">
                      {p._count.typologies > 0 && (
                        <Link href={`/portal/projects/${p.id}/units`} className="admin-btn-ghost">
                          {t("Inventory", "المخزون")}
                        </Link>
                      )}
                      <form action={editProject}>
                        <input type="hidden" name="projectId" value={p.id} />
                        <button type="submit" className="admin-btn-ghost">
                          {open ? t("Continue editing", "كمّل التعديل") : t("Edit", "تعديل")}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {shown.length > 0 && (
        <section className="admin-panel" id="stats">
          <h2 className="mb-3 font-display text-xl">{t("Visitors to your projects", "زوار مشروعاتك")}</h2>
          <StatsTable rows={shown.map((p) => ({ id: p.id, name: nameIn(t, p.nameAr, p.nameEn), href: `/${t.locale}/projects/${p.slug}`, stats: stats.get(p.id)! }))} />
        </section>
      )}
    </PortalShell>
  );
}
