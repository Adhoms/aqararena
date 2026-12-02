import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { PortalCard } from "@/components/portal/portal-shell";
import { requireAccount } from "@/lib/portal/session";
import { changePassword } from "../actions";
import { getT } from "@/i18n/server";

export default async function PasswordPage() {
  const t = await getT();
  const me = await requireAccount({ allowTemporaryPassword: true });
  return (
    <PortalCard
      title={me.mustChangePassword ? t("Choose a new password", "اختار كلمة مرور جديدة") : t("Change password", "تغيير كلمة المرور")}
      subtitle={me.mustChangePassword ? t("Your current password is temporary. Choose a password of your own before you continue.", "كلمة المرور اللي معاك مؤقتة. اختار كلمة مرور خاصة بيك قبل ما تكمّل.") : t(`Account: ${me.username}`, `الحساب: ${me.username}`)}
    >
      <AdminForm action={changePassword} submitLabel={t("Save", "حفظ")}>
        <TextField name="current" type="password" label={t("Current password", "كلمة المرور الحالية")} />
        <TextField name="password" type="password" label={t("New password", "كلمة المرور الجديدة")} hint={t("At least 10 characters", "10 حروف على الأقل")} />
        <TextField name="confirm" type="password" label={t("Confirm the new password", "تأكيد كلمة المرور الجديدة")} />
      </AdminForm>
      {!me.mustChangePassword && (
        <Link href="/portal" className="text-sm">
          {t("← Back", "→ رجوع")}
        </Link>
      )}
    </PortalCard>
  );
}
