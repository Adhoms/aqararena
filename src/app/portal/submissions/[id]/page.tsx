import { nameIn } from "@/i18n/ui";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAccount } from "@/lib/portal/session";
import { parseProfileDraft, parseProjectDraft } from "@/lib/portal/drafts";
import { DeleteButton } from "@/components/admin/admin-form";
import { PortalShell } from "@/components/portal/portal-shell";
import { SubmissionStatusBadge } from "@/components/portal/status-badge";
import { ProfileEditor, ProjectEditor } from "@/components/portal/editor";
import { discardSubmission, withdrawSubmission } from "../../actions";
import { getT } from "@/i18n/server";

export default async function SubmissionPage({ params }: PageProps<"/portal/submissions/[id]">) {
  const t = await getT();
  const me = await requireAccount();
  const { id } = await params;
  const sub = await db.submission.findFirst({ where: { id, developerId: me.developerId } });
  if (!sub) notFound();
  const areas = await db.area.findMany({ select: { id: true, nameAr: true, nameEn: true }, orderBy: { nameAr: "asc" } });

  const editable = sub.status === "DRAFT" || sub.status === "REJECTED";
  const folder = `portal/${me.developerId}/${sub.id}`;
  const isProfile = sub.kind === "DEVELOPER_PROFILE";
  const title = isProfile ? t("Company details", "بيانات الشركة") : sub.projectId ? t(`Edit: ${sub.title}`, `تعديل: ${sub.title}`) : sub.title === t("New project", "مشروع جديد") ? t("New project", "مشروع جديد") : t(`New project: ${sub.title}`, `مشروع جديد: ${sub.title}`);

  return (
    <PortalShell
      company={nameIn(t, me.developer.nameAr, me.developer.nameEn)}
      title={title}
      back
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <SubmissionStatusBadge status={sub.status} />
          {editable && (
            <DeleteButton
              action={discardSubmission}
              fields={{ id: sub.id }}
              label={sub.projectId || isProfile ? t("Discard the changes", "إلغاء التعديلات") : t("Delete the draft", "حذف المسودة")}
              confirmText={sub.projectId || isProfile ? t("Discard these changes permanently? What's on the site stays as it is.", "تلغي التعديلات دي نهائي؟ اللي على الموقع هيفضل زي ما هو.") : t("Delete this draft with all its data and photos permanently?", "تحذف المسودة دي بكل بياناتها وصورها نهائي؟")}
            />
          )}
        </div>
      }
    >
      {sub.status === "REJECTED" && (
        <div className="admin-panel border-red-600/40">
          <p className="font-medium text-danger">{t("Needs changes before publishing", "محتاج تعديل قبل النشر")}</p>
          {sub.reviewNote && <p className="mt-1 text-sm">{sub.reviewNote}</p>}
          <p className="mt-2 text-sm text-muted">{t("Make the changes that are needed and press \"Send for review\" again.", "عدّل اللي محتاج تعديل واضغط «إرسال للمراجعة» تاني.")}</p>
        </div>
      )}
      {sub.status === "PENDING" && (
        <div className="admin-panel flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{t("Sent for review. It will show on the site once we approve it. If you want to change something, withdraw it first.", "اتبعت للمراجعة. هيظهر على الموقع أول ما نوافق عليه. لو عايز تغيّر حاجة اسحبه الأول.")}</p>
          <form action={withdrawSubmission}>
            <input type="hidden" name="id" value={sub.id} />
            <button type="submit" className="admin-btn-ghost">
              {t("Withdraw to edit", "سحب للتعديل")}
            </button>
          </form>
        </div>
      )}
      {sub.status === "APPROVED" && <p className="admin-panel admin-ok">{t("This request was approved and published. For any new change, open \"Edit\" from My projects.", "اتوافق على الطلب ده واتنشر. لأي تعديل جديد افتح «تعديل» من صفحة مشروعاتي.")}</p>}

      <fieldset disabled={!editable} className="min-w-0 disabled:opacity-80">
        {isProfile ? (
          <ProfileEditor id={sub.id} initial={parseProfileDraft(sub.data)} folder={folder} />
        ) : (
          <ProjectEditor id={sub.id} initial={parseProjectDraft(sub.data)} areas={areas.map((a) => ({ value: a.id, label: nameIn(t, a.nameAr, a.nameEn) }))} folder={folder} />
        )}
      </fieldset>
    </PortalShell>
  );
}
