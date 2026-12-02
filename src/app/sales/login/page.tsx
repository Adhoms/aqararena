import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { SalesCard } from "@/components/sales/sales-shell";
import { currentSalesAccount } from "@/lib/sales/session";
import { salesLogin } from "../actions";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Sales team sign-in", "دخول فريق المبيعات") };
}

export default async function SalesLoginPage() {
  const t = await getT();
  if (await currentSalesAccount()) redirect("/sales");
  return (
    <SalesCard title={t("Sales team sign-in", "دخول فريق المبيعات")} subtitle={t("Sign in with the username and password your company's account manager gave you.", "ادخل باسم المستخدم وكلمة المرور اللي اداهملك مدير الحساب في شركتك.")}>
      <AdminForm action={salesLogin} submitLabel={t("Sign in", "دخول")}>
        <TextField name="username" label={t("Username", "اسم المستخدم")} dir="ltr" autoComplete="username" required />
        <TextField name="password" type="password" label={t("Password", "كلمة المرور")} autoComplete="current-password" required />
      </AdminForm>
      <p className="border-t border-divider pt-4 text-sm text-muted">{t("Forgot your password? Your company's account manager can make you a new one from the developer portal.", "نسيت كلمة المرور؟ مدير الحساب في شركتك يقدر يعملك كلمة مرور جديدة من بوابة المطورين.")}</p>
    </SalesCard>
  );
}
