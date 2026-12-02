"use server";

import { getT } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { FormReader, type FormState } from "@/lib/admin/form";
import { MIN_PASSWORD, UNMATCHABLE_HASH, hashPassword, normalizeUsername, verifyPassword } from "@/lib/portal/password";
import { readSalesPerson } from "@/lib/sales/fields";
import { salesOff } from "@/lib/sales/hold-service";
import { requireSales, startSalesSession } from "@/lib/sales/session";
import { clearFailures, clientIp, lockedMessage, lockedMinutes, recordFailure, signInAddressKey } from "@/lib/throttle";

const slow = () => new Promise((r) => setTimeout(r, 800));

export async function salesLogin(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const username = normalizeUsername(String(data.get("username") ?? ""));
  const password = String(data.get("password") ?? "");
  // Limit wrong tries both per address and per account.
  const keys = [signInAddressKey("sales", await clientIp()), ...(username ? [`sales-user:${username}`] : [])];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  const account = username ? await db.salesAccount.findUnique({ where: { username }, include: { developer: { select: { salesEnabled: true } } } }) : null;
  const matches = await verifyPassword(password, account?.passwordHash ?? UNMATCHABLE_HASH);
  if (!account || !matches) {
    await slow();
    await recordFailure(keys);
    return { ok: false, message: t("Wrong username or password", "اسم المستخدم أو كلمة المرور غير صحيحة") };
  }
  // Only the account counter is cleared; the address counter keeps counting so one login cannot reset it.
  await clearFailures(keys.filter((k) => k.startsWith("sales-user:")));
  if (account.status !== "ACTIVE") return { ok: false, message: t("This account is suspended. Talk to your company's account manager.", "الحساب ده موقوف. كلّم مدير الحساب في شركتك.") };
  if (!account.developer.salesEnabled) return { ok: false, message: salesOff(t) };
  await startSalesSession(account);
  await db.salesAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
  redirect(account.mustChangePassword ? "/sales/password" : "/sales");
}

export async function changeSalesPassword(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales({ allowTemporaryPassword: true });
  const keys = [`sales-pw:${me.id}`];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  const account = await db.salesAccount.findUniqueOrThrow({ where: { id: me.id } });
  const current = String(data.get("current") ?? "");
  const next = String(data.get("password") ?? "");
  const errors: Record<string, string> = {};
  if (!(await verifyPassword(current, account.passwordHash))) {
    errors.current = t("The current password is wrong", "كلمة المرور الحالية غير صحيحة");
    await recordFailure(keys);
  }
  if (next.length < MIN_PASSWORD) errors.password = t(`At least ${MIN_PASSWORD} characters`, `${MIN_PASSWORD} حروف على الأقل`);
  else if (next === current) errors.password = t("Choose a new password", "اختار كلمة مرور جديدة");
  if (next !== String(data.get("confirm") ?? "")) errors.confirm = t("The two passwords don't match", "كلمتين المرور مش زي بعض");
  if (Object.keys(errors).length) {
    if (errors.current) await slow();
    return { ok: false, message: t("Check the highlighted fields", "راجع الحقول المظللة"), errors };
  }
  const updated = await db.salesAccount.update({
    where: { id: account.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  await clearFailures(keys);
  await startSalesSession(updated);
  redirect("/sales?password=1");
}

/** A salesperson keeps their own name and numbers current; these go on their offers. The role is not theirs to change. */
export async function updateSalesProfile(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  // readSalesPerson has no role: only the company's portal account sets roles (readSalesRole).
  const values = readSalesPerson(f);
  if (!f.ok) return f.result();
  await db.salesAccount.update({ where: { id: me.id }, data: values });
  revalidatePath("/sales", "layout");
  return { ok: true, message: t("Saved ✓ These details will show on your offers", "اتحفظ ✓ البيانات دي هتظهر على عروضك") };
}
