"use server";

import { getT } from "@/i18n/server";
import type { T } from "@/i18n/ui";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { FormReader, type FormState } from "@/lib/admin/form";
import { generatePassword, hashPassword, normalizeUsername } from "@/lib/portal/password";
import { requireAccount } from "@/lib/portal/session";
import { SITE_URL } from "@/lib/site";
import { readSalesPerson, readSalesRole } from "@/lib/sales/fields";
import { HOURS_NOUN, countUi } from "@/lib/format";
import { releaseHoldsOfAccount } from "@/lib/sales/hold-service";
import { readHoldHours } from "@/lib/sales/holds";
import { readOfferSettings } from "@/lib/sales/offers";

// The developer's portal account manages its own sales team. Temporary passwords are shown once,
// in the form's reply, to be handed to the salesperson, who must choose their own at first sign-in.
// Only the hash is stored; the password is never logged or put in a URL.

/** The signed-in portal account of a company that has AqarArena Sales; without it, the team page says so. */
async function requireSalesCompany() {
  const me = await requireAccount();
  if (!me.developer.salesEnabled) redirect("/portal/team");
  return me;
}

const taken = (t: T): FormState => ({ ok: false, message: t("Username already taken", "اسم المستخدم مستخدم"), errors: { username: t("Choose another one", "اختار اسم تاني") } });

/** A sales account that belongs to the signed-in developer, or null. */
async function ownMember(developerId: string, id: string | null) {
  return id ? db.salesAccount.findFirst({ where: { id, developerId }, select: { id: true, username: true } }) : null;
}

export async function createSalesAccount(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSalesCompany();
  const f = new FormReader(data, t);
  const values = { ...readSalesPerson(f), role: readSalesRole(f) };
  const username = normalizeUsername(String(data.get("username") ?? ""));
  if (!username) f.errors.username = t("Lowercase English letters, digits and . _ - (3 to 32)", "حروف إنجليزية صغيرة وأرقام و . _ - (3 لـ 32)");
  if (!f.ok || !username) return f.result();
  // Usernames are unique across every developer's sales accounts.
  if (await db.salesAccount.findUnique({ where: { username }, select: { id: true } })) return taken(t);
  const password = generatePassword();
  try {
    await db.salesAccount.create({ data: { ...values, username, developerId: me.developerId, passwordHash: await hashPassword(password) } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return taken(t);
    throw e;
  }
  revalidatePath("/portal/team");
  return {
    ok: true,
    message: t(`Account created ✓ Username: ${username}. Copy the temporary password now; it won't be shown again. Sign in at ${SITE_URL}/sales`, `اتعمل الحساب ✓ اسم المستخدم: ${username}. انسخ كلمة المرور المؤقتة دلوقتي، مش هتظهر تاني. الدخول من ${SITE_URL}/sales`),
    secret: password,
  };
}

export async function updateSalesAccount(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSalesCompany();
  const f = new FormReader(data, t);
  const member = await ownMember(me.developerId, f.id("id"));
  if (!member) return { ok: false, message: t("This account isn't in your team", "الحساب ده مش في فريقك") };
  const values = { ...readSalesPerson(f), role: readSalesRole(f) };
  if (!f.ok) return f.result();
  await db.salesAccount.update({ where: { id: member.id }, data: values });
  revalidatePath("/portal/team");
  return { ok: true, message: t("Saved ✓", "اتحفظ ✓") };
}

export async function resetSalesPassword(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSalesCompany();
  const member = await ownMember(me.developerId, new FormReader(data, t).id("id"));
  if (!member) return { ok: false, message: t("This account isn't in your team", "الحساب ده مش في فريقك") };
  const password = generatePassword();
  await db.salesAccount.update({
    where: { id: member.id },
    data: { passwordHash: await hashPassword(password), mustChangePassword: true, sessionVersion: { increment: 1 } },
  });
  revalidatePath("/portal/team");
  return { ok: true, message: t(`Temporary password for ${member.username}: copy it now; it won't be shown again.`, `كلمة المرور المؤقتة لـ ${member.username}: انسخها دلوقتي، مش هتظهر تاني.`), secret: password };
}

export async function setSalesStatus(data: FormData) {
  const t = await getT();
  const me = await requireSalesCompany();
  const member = await ownMember(me.developerId, new FormReader(data, t).id("id"));
  if (!member) notFound();
  const status = data.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED";
  await db.$transaction(async (tx) => {
    await tx.salesAccount.update({ where: { id: member.id }, data: { status, sessionVersion: { increment: 1 } } });
    // A disabled salesperson's holds end with the account, so the units go back to the team.
    if (status === "DISABLED") await releaseHoldsOfAccount(tx, member.id);
  });
  revalidatePath("/portal/team");
  redirect("/portal/team");
}

/** How long a salesperson's temporary hold lasts, for the whole company (a project can override it). Applies to new holds. */
export async function saveHoldHours(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSalesCompany();
  const f = new FormReader(data, t);
  const holdHours = readHoldHours(f, "holdHours", { required: true });
  if (!f.ok || holdHours === null) return f.result();
  await db.developer.update({ where: { id: me.developerId }, data: { holdHours } });
  revalidatePath("/portal/team");
  return { ok: true, message: t(`Saved ✓ Temporary hold ${countUi(holdHours, HOURS_NOUN, t.locale)}`, `اتحفظ ✓ الحجز المؤقت ${countUi(holdHours, HOURS_NOUN, t.locale)}`) };
}

/** How long offers stay valid by default, and the discount each role may give (spec section 4). Applies to new offers. */
export async function saveOfferSettings(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSalesCompany();
  const f = new FormReader(data, t);
  const values = readOfferSettings(f);
  if (!f.ok) return f.result();
  await db.developer.update({ where: { id: me.developerId }, data: values });
  revalidatePath("/portal/team");
  return { ok: true, message: t("Saved ✓ Applies to new offers", "اتحفظ ✓ بيسري على العروض الجديدة") };
}
