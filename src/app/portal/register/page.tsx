import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Row, TextArea, TextField } from "@/components/admin/fields";
import { PortalCard } from "@/components/portal/portal-shell";
import { requestAccount } from "../actions";
import { getT } from "@/i18n/server";

export default async function RegisterPage() {
  const t = await getT();
  return (
    <PortalCard
      wide
      title={t("Request a developer account", "اطلب حساب مطور")}
      subtitle={t("Once we've reviewed the request and confirmed the company, we'll activate the account, and you can add your projects, prices and photos. Everything you add is reviewed before it shows on the site.", "بعد ما نراجع الطلب ونتأكد من الشركة هنفعّل الحساب، وتقدر تضيف مشروعاتك وأسعارك وصورك. كل اللي بتضيفه بيتراجع قبل ما يظهر على الموقع.")}
    >
      <AdminForm action={requestAccount} submitLabel={t("Send the request", "إرسال الطلب")} resetOnSuccess>
        <Row>
          <TextField name="companyNameAr" label={t("Company name (Arabic) *", "اسم الشركة بالعربية *")} />
          <TextField name="companyNameEn" label={t("Company name (English)", "اسم الشركة بالإنجليزية")} dir="ltr" />
        </Row>
        <Row cols={3}>
          <TextField name="contactName" label={t("Contact person *", "اسم المسؤول *")} />
          <TextField name="phone" type="tel" label={t("Mobile number *", "رقم الموبايل *")} />
          <TextField name="email" type="email" label={t("Email", "البريد الإلكتروني")} />
        </Row>
        <Row cols={3}>
          <TextField name="username" label={t("Username *", "اسم المستخدم *")} dir="ltr" hint={t("Lowercase English letters and digits", "حروف إنجليزية صغيرة وأرقام")} />
          <TextField name="password" type="password" label={t("Password *", "كلمة المرور *")} hint={t("At least 10 characters", "10 حروف على الأقل")} />
          <TextField name="confirm" type="password" label={t("Confirm password *", "تأكيد كلمة المرور *")} />
        </Row>
        <TextArea name="note" label={t("Notes", "ملاحظات")} hint={t("For example: the company's website or project names", "مثلًا: الموقع الإلكتروني للشركة أو أسماء المشروعات")} />
        {/* Left empty by people; filled by bots. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      </AdminForm>
      <p className="border-t border-divider pt-4 text-sm">
        {t("Already have an account?", "عندك حساب؟")} <Link href="/portal/login">{t("Sign in here", "ادخل من هنا")}</Link>
      </p>
    </PortalCard>
  );
}
