import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { PortalCard } from "@/components/portal/portal-shell";
import { currentAccount } from "@/lib/portal/session";
import { portalLogin } from "../actions";
import { getT } from "@/i18n/server";

export default async function PortalLoginPage() {
  const t = await getT();
  if (await currentAccount()) redirect("/portal");
  return (
    <PortalCard title={t("Developer sign-in", "دخول المطورين")} subtitle={t("Sign in with your company's username and password.", "ادخل باسم المستخدم وكلمة المرور الخاصين بشركتك.")}>
      <AdminForm action={portalLogin} submitLabel={t("Sign in", "دخول")}>
        <TextField name="username" label={t("Username", "اسم المستخدم")} dir="ltr" required />
        <TextField name="password" type="password" label={t("Password", "كلمة المرور")} required />
      </AdminForm>
      <p className="-mt-2 text-sm">
        <Link href="/portal/forgot">{t("Forgot your password?", "نسيت كلمة المرور؟")}</Link>
      </p>
      <p className="border-t border-divider pt-4 text-sm">
        {t("Don't have an account?", "معندكش حساب؟")} <Link href="/portal/register">{t("Request an account for your company", "اطلب حساب لشركتك")}</Link>
      </p>
    </PortalCard>
  );
}
