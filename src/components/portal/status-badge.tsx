import { getT } from "@/i18n/server";

export async function SubmissionStatusBadge({ status }: { status: string }) {
  const t = await getT();
  const labels: Record<string, { text: string; className: string }> = {
    DRAFT: { text: t("Draft", "مسودة"), className: "admin-badge-off" },
    PENDING: { text: t("In review", "قيد المراجعة"), className: "admin-badge" },
    APPROVED: { text: t("Approved ✓", "اتوافق عليه ✓"), className: "inline-flex items-center rounded-full bg-brand/10 px-2.5 py-0.5 text-xs text-brand dark:text-on-dark" },
    REJECTED: { text: t("Needs changes", "محتاج تعديل"), className: "inline-flex items-center rounded-full bg-danger/10 px-2.5 py-0.5 text-xs text-danger" },
  };
  const s = labels[status] ?? { text: status, className: "admin-badge-off" };
  return <span className={s.className}>{s.text}</span>;
}
