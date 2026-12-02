import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { SubmissionStatusBadge } from "@/components/portal/status-badge";
import { getT } from "@/i18n/server";

export default async function ReviewList({ searchParams }: PageProps<"/admin/review">) {
  const t = await getT();
  await requireAdmin();
  const when = (d: Date | null) => (d ? d.toLocaleString(t.locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }) : "—");
  const { done } = await searchParams;
  const [pending, recent, requests] = await Promise.all([
    db.submission.findMany({
      where: { status: "PENDING" },
      orderBy: { submittedAt: "asc" },
      include: { developer: { select: { nameAr: true, nameEn: true } }, account: { select: { username: true } } },
    }),
    db.submission.findMany({
      where: { status: { in: ["APPROVED", "REJECTED"] } },
      orderBy: { reviewedAt: "desc" },
      take: 15,
      include: { developer: { select: { nameAr: true, nameEn: true } } },
    }),
    db.developerAccount.count({ where: { status: "PENDING" } }),
  ]);

  return (
    <AdminShell title={t("Review developer requests", "مراجعة طلبات المطورين")} back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}>
      {done === "approved" && <p className="admin-panel admin-ok">{t("Approved ✓ and the changes are live on the site.", "اتوافق ✓ والتغييرات ظاهرة على الموقع.")}</p>}
      {done === "returned" && <p className="admin-panel admin-ok">{t("Sent back to the developer with your note ✓", "اترجع للمطور بملاحظتك ✓")}</p>}
      {requests > 0 && (
        <p className="admin-panel">
          {t("There is", "فيه")} {requests} {t("new account request waiting for your approval.", "طلب حساب جديد مستني موافقتك.")} <Link href="/admin/accounts">{t("Review accounts", "راجع الحسابات")}</Link>
        </p>
      )}

      <section className="admin-panel overflow-x-auto">
        <h2 className="mb-3 font-display text-xl">{t("Waiting for your approval (", "مستني موافقتك (")}{pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">{t("No requests waiting right now.", "مافيش طلبات مستنية دلوقتي.")}</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Request", "الطلب")}</th>
                <th>{t("Developer", "المطور")}</th>
                <th>{t("Sent", "اتبعت")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pending.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.kind === "DEVELOPER_PROFILE" ? t("Company details", "بيانات الشركة") : s.title}
                    {s.kind === "PROJECT" && <span className="admin-badge ms-2">{s.projectId ? t("Edit project", "تعديل مشروع") : t("New project", "مشروع جديد")}</span>}
                  </td>
                  <td>
                    {nameIn(t, s.developer.nameAr, s.developer.nameEn)}
                    <div className="text-xs text-muted" dir="ltr">
                      {s.account.username}
                    </div>
                  </td>
                  <td className="text-muted">{when(s.submittedAt)}</td>
                  <td>
                    <Link href={`/admin/review/${s.id}`} className="admin-btn">
                      {t("Review", "راجع")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {recent.length > 0 && (
        <section className="admin-panel overflow-x-auto">
          <h2 className="mb-3 font-display text-xl">{t("Recently reviewed", "آخر اللي اتراجع")}</h2>
          <table className="admin-table">
            <tbody>
              {recent.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/admin/review/${s.id}`}>{s.kind === "DEVELOPER_PROFILE" ? t("Company details", "بيانات الشركة") : s.title}</Link>
                  </td>
                  <td>{nameIn(t, s.developer.nameAr, s.developer.nameEn)}</td>
                  <td>
                    <SubmissionStatusBadge status={s.status} />
                  </td>
                  <td className="text-muted">{when(s.reviewedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </AdminShell>
  );
}
