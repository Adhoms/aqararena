import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { SalesCard } from "@/components/sales/sales-shell";
import { requireSales } from "@/lib/sales/session";
import { changeSalesPassword } from "../actions";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Password", "كلمة المرور") };
}

export default async function SalesPasswordPage() {
  const t = await getT();
  const me = await requireSales({ allowTemporaryPassword: true });
  return (
    <SalesCard
      title={me.mustChangePassword ? t("Choose a new password", "اختار كلمة مرور جديدة") : t("Change password", "تغيير كلمة المرور")}
      subtitle={me.mustChangePassword ? t("Your current password is temporary. Choose a password of your own before you continue.", "كلمة المرور اللي معاك مؤقتة. اختار كلمة مرور خاصة بيك قبل ما تكمّل.") : t(`Account: ${me.username}`, `الحساب: ${me.username}`)}
    >
      <AdminForm action={changeSalesPassword} submitLabel={t("Save", "حفظ")}>
        {/* Lets password managers link the new password to this account; the action ignores it. */}
        <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
        <TextField
          name="current"
          type="password"
          label={me.mustChangePassword ? t("Temporary password", "كلمة المرور المؤقتة") : t("Current password", "كلمة المرور الحالية")}
          autoComplete="current-password"
          required
        />
        <TextField name="password" type="password" label={t("New password", "كلمة المرور الجديدة")} hint={t("At least 10 characters", "10 حروف على الأقل")} autoComplete="new-password" required />
        <TextField name="confirm" type="password" label={t("Confirm the new password", "تأكيد كلمة المرور الجديدة")} autoComplete="new-password" required />
      </AdminForm>
      {me.mustChangePassword ? (
        <form action="/sales/logout" method="post">
          <button type="submit" className="admin-btn-ghost">
            {t("Sign out", "خروج")}
          </button>
        </form>
      ) : (
        <Link href="/sales/me" className="text-sm">
          <span aria-hidden="true">{t("←", "→")}</span> {t("Back", "رجوع")}
        </Link>
      )}
    </SalesCard>
  );
}
