"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/admin/form";
import { db } from "@/lib/db";
import { markNoticesRead } from "@/lib/sales/notice-service";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

/** A notice was opened. Only the salesperson's own; any other id changes nothing. */
export async function markNoticeRead(id: string): Promise<void> {
  const me = await requireSales();
  if (typeof id !== "string" || !/^[a-z0-9]{10,40}$/i.test(id)) return;
  await markNoticesRead(me, id);
  revalidatePath("/sales", "layout");
}

export async function markAllNoticesRead(): Promise<FormState> {
  const me = await requireSales();
  await markNoticesRead(me);
  revalidatePath("/sales", "layout");
  return { ok: true };
}

/** Whether the important notices are emailed too; each salesperson's own choice. */
export async function saveNoticeEmails(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const emailNotices = data.get("emailNotices") === "on";
  await db.salesAccount.update({ where: { id: me.id }, data: { emailNotices } });
  revalidatePath("/sales/me");
  return { ok: true, message: emailNotices ? t("Saved ✓ You'll get an email", "اتحفظ ✓ هيوصلك إيميل") : t("Saved ✓ You won't get emails, and the notices stay here", "اتحفظ ✓ مش هيوصلك إيميلات، والتنبيهات هتفضل هنا") };
}
