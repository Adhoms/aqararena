import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { ImportForm } from "@/components/admin/import-form";
import { getT } from "@/i18n/server";

export default async function ImportPage() {
  const t = await getT();
  await requireAdmin();
  return (
    <AdminShell title={t("Import from Excel", "استيراد من Excel")} back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}>
      <section className="admin-panel flex flex-col gap-4">
        <h2 className="font-display text-xl">{t("1. Download the file", "1. نزّل الملف")}</h2>
        <p className="text-sm text-muted">
          {t("An Excel file with five sheets: developers, projects, models, payment plans and units (optional). The cells have lists to pick from, and the first sheet explains every column.", "ملف Excel فيه خمس شيتات: المطورين، المشروعات، النماذج، أنظمة السداد، والوحدات (اختياري). الخانات فيها قوائم تختار منها، وأول شيت فيه شرح لكل عمود.")}
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/admin/import/template" className="admin-btn" download>
            {t("Download an empty file", "تنزيل ملف فاضي")}
          </a>
          <a href="/admin/import/template?data=1" className="admin-btn-ghost" download>
            {t("Download the current data (to edit)", "تنزيل البيانات الحالية (للتعديل)")}
          </a>
        </div>
      </section>
      <ImportForm />
    </AdminShell>
  );
}
