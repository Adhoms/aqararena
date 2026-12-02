import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { DeveloperForm } from "@/components/admin/developer-form";
import { getT } from "@/i18n/server";

export default async function NewDeveloperPage() {
  const t = await getT();
  await requireAdmin();
  return (
    <AdminShell title={t("New developer", "مطور جديد")} back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}>
      <DeveloperForm />
    </AdminShell>
  );
}
