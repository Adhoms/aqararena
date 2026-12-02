import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { createClientAction } from "@/app/sales/client-actions";
import { ClientDetailsFields, ClientStatusFields } from "@/components/sales/client-fields";
import { SalesShell } from "@/components/sales/sales-shell";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New client", "عميل جديد") };
}

// A new client, owned by the salesperson who adds it. A phone already in the team is refused with whose client it is.
export default async function NewClientPage() {
  const t = await getT();
  const me = await requireSales();
  return (
    <SalesShell me={me} title={t("New client", "عميل جديد")}>
      <Link href="/sales/clients" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">{t("←", "→")}</span> {me.role === "LEAD" ? t("Clients", "العملاء") : t("My clients", "عملائي")}
      </Link>
      <section aria-label={t("Client details", "بيانات العميل")} className="admin-panel flex max-w-3xl flex-col gap-5">
        <AdminForm action={createClientAction} startOver submitLabel={t("Register the client", "سجّل العميل")} pendingLabel={t("Registering…", "جارٍ التسجيل…")} submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
          <ClientDetailsFields prefix="new" />
          <div aria-hidden="true" className="border-t border-divider" />
          <ClientStatusFields prefix="new" />
        </AdminForm>
      </section>
    </SalesShell>
  );
}
