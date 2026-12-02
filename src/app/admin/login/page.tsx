import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth-page";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { adminConfigured, isAdmin } from "@/lib/admin/auth";
import { login } from "../actions";
import { getT } from "@/i18n/server";

export default async function LoginPage() {
  const t = await getT();
  if (await isAdmin()) redirect("/admin");
  const configured = adminConfigured();

  return (
    <AuthPage>
      <div className="admin-panel flex w-full flex-col gap-5">
        <div>
          <h1 className="font-display text-2xl font-light">{t("Admin sign-in", "دخول لوحة التحكم")}</h1>
          <p className="text-sm text-muted">{t("AqarArena · administrator only", "AqarArena · للمسؤول فقط")}</p>
        </div>
        {configured ? (
          <AdminForm action={login} submitLabel={t("Sign in", "دخول")}>
            <TextField name="password" type="password" label={t("Password", "كلمة المرور")} required dir="ltr" />
          </AdminForm>
        ) : (
          <p className="text-sm text-danger">
            {t("The administrator password is not set. Add the variable", "لم يتم ضبط كلمة مرور المسؤول. أضف المتغير")} <code dir="ltr">ADMIN_PASSWORD</code> {t("to the environment settings, then restart.", "إلى إعدادات البيئة ثم أعد التشغيل.")}
          </p>
        )}
      </div>
    </AuthPage>
  );
}
