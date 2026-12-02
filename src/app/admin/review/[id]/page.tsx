import { nameIn } from "@/i18n/ui";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminForm } from "@/components/admin/admin-form";
import { Checkbox, TextArea } from "@/components/admin/fields";
import { SubmissionStatusBadge } from "@/components/portal/status-badge";
import { parseProfileDraft, parseProjectDraft } from "@/lib/portal/drafts";
import { profileReview, projectReview, type MediaDiff } from "@/lib/portal/review";
import { approveSubmission, rejectSubmission } from "../../portal-actions";
import { getT } from "@/i18n/server";

const isImage = (url: string) => /\.(webp|jpe?g|png|avif|gif|svg)(\?|$)/i.test(url);

async function Thumbs({ title, urls, labels, tone }: { title: string; urls: string[]; labels: Record<string, string>; tone: "add" | "remove" | "keep" }) {
  const t = await getT();
  if (!urls.length) return null;
  const border = { add: "border-brand", remove: "border-red-600 opacity-70", keep: "border-line" }[tone];
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">
        {title} ({urls.length})
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {urls.map((u) => (
          <li key={u} className={`flex flex-col gap-1 rounded-lg border-2 p-1 text-xs ${border}`}>
            <a href={u} target="_blank" rel="noreferrer">
              {isImage(u) ? (
                // eslint-disable-next-line @next/next/no-img-element -- review thumbnail
                <img src={u} alt="" loading="lazy" className="aspect-[4/3] w-full rounded object-cover" />
              ) : (
                <span className="flex aspect-[4/3] items-center justify-center rounded bg-divider">{t("File ↗", "ملف ↗")}</span>
              )}
            </a>
            <span className="text-muted">{labels[u]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function MediaPanel({ media, labels }: { media: MediaDiff; labels: Record<string, string> }) {
  const t = await getT();
  if (!media.added.length && !media.removed.length && !media.kept.length) return null;
  return (
    <section className="admin-panel flex flex-col gap-4">
      <h2 className="font-display text-xl">{t("Photos and files", "الصور والملفات")}</h2>
      <Thumbs title={t("New", "جديد")} urls={media.added} labels={labels} tone="add" />
      <Thumbs title={t("Will be removed", "هيتشال")} urls={media.removed} labels={labels} tone="remove" />
      <details>
        <summary className="cursor-pointer text-sm text-link">{t("Unchanged (", "زي ما هو (")}{media.kept.length})</summary>
        <div className="mt-3">
          <Thumbs title={t("Unchanged", "زي ما هو")} urls={media.kept} labels={labels} tone="keep" />
        </div>
      </details>
    </section>
  );
}

export default async function ReviewPage({ params }: PageProps<"/admin/review/[id]">) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const sub = await db.submission.findUnique({
    where: { id },
    include: { developer: { select: { nameAr: true, nameEn: true } }, account: { select: { username: true, contactName: true, phone: true } } },
  });
  if (!sub) notFound();

  const isProject = sub.kind === "PROJECT";
  const review = isProject ? await projectReview(sub.projectId, parseProjectDraft(sub.data), t) : await profileReview(sub.developerId, parseProfileDraft(sub.data), t);
  const live = review.live;
  const unitsLost: { code: string; units: number }[] = "unitsLost" in review ? (review.unitsLost as { code: string; units: number }[]) : [];
  const changedCount = review.sections.reduce((n, s) => n + s.rows.filter((r) => r.changed).length, 0) + review.media.added.length + review.media.removed.length;

  return (
    <AdminShell
      title={isProject ? sub.title : t(`Company details: ${nameIn(t, sub.developer.nameAr, sub.developer.nameEn)}`, `بيانات الشركة: ${nameIn(t, sub.developer.nameAr, sub.developer.nameEn)}`)}
      back={{ href: "/admin/review", label: t("Review", "المراجعة") }}
      actions={<SubmissionStatusBadge status={sub.status} />}
    >
      <p className="text-sm text-muted">
        {nameIn(t, sub.developer.nameAr, sub.developer.nameEn)} · <span dir="ltr">{sub.account.username}</span>
        {sub.account.contactName && ` · ${sub.account.contactName}`}
        {sub.account.phone && (
          <>
            {" · "}
            <span dir="ltr">{sub.account.phone}</span>
          </>
        )}
        {" · "}
        {isProject ? (sub.projectId ? t("Edit to an existing project", "تعديل مشروع موجود") : t("New project", "مشروع جديد")) : t("Edit to company details", "تعديل بيانات الشركة")} · {changedCount} {t("Change", "تغيير")}
        {live && (
          <>
            {" · "}
            <a href={`/${t.locale}/projects/${live.slug}`} target="_blank" rel="noreferrer">
              {t("Current page ↗", "الصفحة الحالية ↗")}
            </a>
          </>
        )}
      </p>

      {unitsLost.length > 0 && (
        <p className="admin-panel border-red-600/50 text-sm text-danger">
          <b>{t("Warning:", "تنبيه:")}</b> {t("This request removes models that have units, and those units will be deleted if you approve:", "الطلب ده بيشيل نماذج عليها وحدات، والوحدات دي هتتمسح لو وافقت:")}{" "}
          {unitsLost.map((ty) => t(`${ty.code} (${ty.units} units)`, `${ty.code} (${ty.units} وحدة)`)).join(t(",", "، "))}{t(". If the developer only changed the code, they should edit the model itself instead of deleting it and adding a new one.", ". لو المطور غيّر الكود بس، المفروض يعدّل النموذج نفسه بدل ما يمسحه ويضيف واحد جديد.")}
        </p>
      )}

      {review.sections.map((section) => {
        const rows = section.rows.filter((r) => r.before || r.after);
        if (!rows.length) return null;
        const changed = rows.filter((r) => r.changed).length;
        return (
          <section key={section.title} className="admin-panel overflow-x-auto">
            <h2 className="mb-3 font-display text-xl">
              {section.title} <span className="text-sm text-muted">({changed ? t(`${changed} changes`, `${changed} تغيير`) : t("No changes", "مافيش تغيير")})</span>
            </h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-40"></th>
                  <th>{sub.projectId || !isProject ? t("Currently on the site", "الحالي على الموقع") : ""}</th>
                  <th>{t("Proposed", "المقترح")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={r.changed ? "bg-brass-soft/40" : ""}>
                    <td className="font-medium">{r.label}</td>
                    <td className={r.changed && r.before ? "text-danger line-through decoration-danger/40" : "text-muted"}>{r.before || "—"}</td>
                    <td className={r.changed ? "font-medium" : ""}>{r.after || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      <MediaPanel media={review.media} labels={review.mediaLabels} />

      {sub.status === "PENDING" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="admin-panel border-brand/40">
            <h2 className="mb-3 font-display text-xl">{t("Approve", "موافقة")}</h2>
            <AdminForm action={approveSubmission} submitLabel={t("Approve and publish the changes", "موافقة ونشر التغييرات")}>
              <input type="hidden" name="id" value={sub.id} />
              {isProject && (
                <Checkbox
                  name="publish"
                  label={sub.projectId ? (live?.published ? t("The project is published on the site", "المشروع منشور على الموقع") : t("Publish the project on the site", "انشر المشروع على الموقع")) : t("Publish the project on the site right away", "انشر المشروع على الموقع فورًا")}
                  defaultChecked={sub.projectId ? live?.published ?? true : true}
                />
              )}
            </AdminForm>
          </section>
          <section className="admin-panel">
            <h2 className="mb-3 font-display text-xl">{t("Send back to the developer", "رجّعه للمطور")}</h2>
            <AdminForm action={rejectSubmission} submitLabel={t("Send the note", "إرسال الملاحظة")}>
              <input type="hidden" name="id" value={sub.id} />
              <TextArea name="note" label={t("What needs to change?", "إيه اللي محتاج يتعدّل؟")} hint={t("The developer will see this note and can edit and send again.", "المطور هيشوف الملاحظة دي ويقدر يعدّل ويبعت تاني.")} />
            </AdminForm>
          </section>
        </div>
      ) : (
        sub.reviewNote && <p className="admin-panel text-sm">{t("Note:", "الملاحظة:")} {sub.reviewNote}</p>
      )}
    </AdminShell>
  );
}
