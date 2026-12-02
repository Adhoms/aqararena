import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { PortalCard } from "@/components/portal/portal-shell";
import { requestPasswordReset } from "../actions";
import { getT } from "@/i18n/server";

export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <PortalCard
      title={t("Forgot your password", "نسيت كلمة المرور")}
      subtitle={t("Enter your username and the mobile number on file. We'll check the details and get in touch with a temporary password, which you change when you sign in.", "اكتب اسم المستخدم ورقم الموبايل المسجّل. هنتأكد من البيانات ونتواصل معاك بكلمة مرور مؤقتة تغيّرها أول ما تدخل.")}
    >
      <AdminForm action={requestPasswordReset} submitLabel={t("Send the request", "إرسال الطلب")} resetOnSuccess>
        <TextField name="username" label={t("Username", "اسم المستخدم")} dir="ltr" />
        <TextField name="phone" type="tel" label={t("Mobile number", "رقم الموبايل")} />
      </AdminForm>
      <Link href="/portal/login" className="text-sm">
        {t("← Back to sign-in", "→ رجوع للدخول")}
      </Link>
    </PortalCard>
  );
}
