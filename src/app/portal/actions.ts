"use server";

import { getT } from "@/i18n/server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyAdmin } from "@/lib/email";
import { emailProblem } from "@/lib/email-typo";
import { db } from "@/lib/db";
import { FormReader, type FormState } from "@/lib/admin/form";
import { deleteIfUnused } from "@/lib/admin/blob";
import { hashPassword, MIN_PASSWORD, normalizeUsername, UNMATCHABLE_HASH, verifyPassword } from "@/lib/portal/password";
import { requireAccount, startPortalSession } from "@/lib/portal/session";
import { emptyProjectDraft, type DraftErrors } from "@/lib/portal/draft-types";
import { clearFailures, clientIp, lockedMessage, lockedMinutes, recordFailure, signInAddressKey } from "@/lib/throttle";
import {
  checkProfileDraft,
  checkProjectDraft,
  draftFromDeveloper,
  draftFromProject,
  parseProfileDraft,
  parseProjectDraft,
  projectInclude,
} from "@/lib/portal/drafts";

const slow = () => new Promise((r) => setTimeout(r, 800));

// ─── Signing in ─────────────────────────────────────────────────────────

export async function portalLogin(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const username = normalizeUsername(String(data.get("username") ?? ""));
  const password = String(data.get("password") ?? "");
  // Limit wrong tries both per address and per account.
  const keys = [signInAddressKey("portal", await clientIp()), ...(username ? [`portal-user:${username}`] : [])];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  const account = username ? await db.developerAccount.findUnique({ where: { username } }) : null;
  // Unknown usernames are checked against a hash no password matches, so they take as long as wrong passwords.
  const matches = await verifyPassword(password, account?.passwordHash ?? UNMATCHABLE_HASH);
  if (!account || !matches) {
    await slow();
    await recordFailure(keys);
    return { ok: false, message: t("Wrong username or password", "اسم المستخدم أو كلمة المرور غير صحيحة") };
  }
  // Only the account counter is cleared; the address counter keeps counting so one login cannot reset it.
  await clearFailures(keys.filter((k) => k.startsWith("portal-user:")));
  if (account.status === "PENDING") return { ok: false, message: t("Your request is still under review. We'll let you know as soon as the account is activated.", "طلبك لسه قيد المراجعة. هنبلغك أول ما الحساب يتفعّل.") };
  if (account.status === "DISABLED" || !account.developerId) return { ok: false, message: t("This account is suspended. Contact us.", "الحساب ده موقوف. تواصل معانا.") };
  await db.developerAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
  await startPortalSession(account);
  redirect(account.mustChangePassword ? "/portal/password" : "/portal");
}

/**
 * "Forgot password": flags the account for the admin, who issues a temporary password from the
 * accounts page. The answer is the same whether or not the details match, so it can't be used
 * to find out which usernames exist.
 */
export async function requestPasswordReset(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const username = normalizeUsername(String(data.get("username") ?? ""));
  const phone = String(data.get("phone") ?? "").replace(/\D/g, "");
  if (!username || phone.length < 8) return { ok: false, message: t("Enter the username and mobile number", "اكتب اسم المستخدم ورقم الموبايل"), errors: { username: username ? "" : t("Required", "مطلوب"), phone: phone.length < 8 ? t("Required", "مطلوب") : "" } };
  const keys = [`reset-ip:${await clientIp()}`];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  await recordFailure(keys);
  const flagged = await db.developerAccount.updateMany({ where: { username, status: { not: "DISABLED" } }, data: { resetRequestedAt: new Date() } });
  if (flagged.count) {
    after(() => notifyAdmin(`طلب كلمة مرور جديدة: ${username} · AqarArena` /* i18n-skip:email */, [`اسم المستخدم: ${username}` /* i18n-skip:email */, `الموبايل اللي كتبه: ${phone}` /* i18n-skip:email */, "", "اتأكد من الرقم وطلّع كلمة مرور مؤقتة من لوحة التحكم ← الحسابات." /* i18n-skip:email */]));
  }
  return { ok: true, message: t("We got your request ✓ We'll check the details and contact you on your number with a temporary password.", "وصلنا طلبك ✓ هنتأكد من البيانات ونتواصل معاك على رقمك بكلمة مرور مؤقتة.") };
}

export async function requestAccount(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  // Bots fill every field; people never see this one.
  if (String(data.get("website") ?? "")) return { ok: true, message: t("Your request was sent ✓", "تم إرسال طلبك ✓") };
  const f = new FormReader(data, t);
  const values = {
    companyNameAr: f.requiredText("companyNameAr", 200),
    companyNameEn: f.text("companyNameEn", { max: 200 }),
    contactName: f.requiredText("contactName", 200),
    phone: f.requiredText("phone", 40),
    email: f.text("email", { max: 200 }),
    note: f.text("note", { max: 1000 }),
  };
  const username = normalizeUsername(String(data.get("username") ?? ""));
  if (!username) f.errors.username = t("3 to 32 characters: lowercase English letters, digits and . _ -", "من 3 لـ 32 حرف: حروف إنجليزية صغيرة وأرقام و . _ -");
  const password = String(data.get("password") ?? "");
  if (password.length < MIN_PASSWORD) f.errors.password = t(`Password must be at least ${MIN_PASSWORD} characters`, `كلمة المرور ${MIN_PASSWORD} حروف على الأقل`);
  if (password !== String(data.get("confirm") ?? "")) f.errors.confirm = t("The two passwords don't match", "كلمتين المرور مش زي بعض");
  const wrong = values.email && emailProblem(values.email, /^\S+@\S+\.\S+$/, t);
  if (wrong) f.errors.email = wrong;
  if (!f.ok || !username) return f.result();
  // A few requests per address: stops request spam and slows down checking which usernames exist.
  const keys = [`register-ip:${await clientIp()}`];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  await recordFailure(keys);
  if (await db.developerAccount.findUnique({ where: { username }, select: { id: true } })) {
    return { ok: false, message: t("This username is taken", "اسم المستخدم ده مستخدم"), errors: { username: t("Choose another one", "اختار اسم تاني") } };
  }
  await db.developerAccount.create({ data: { ...values, username, passwordHash: await hashPassword(password), status: "PENDING" } });
  after(() =>
    notifyAdmin(`طلب حساب مطور جديد: ${values.companyNameAr} · AqarArena` /* i18n-skip:email */, [
      `الشركة: ${values.companyNameAr}${values.companyNameEn ? ` (${values.companyNameEn})` : ""}` /* i18n-skip:email */,
      `المسؤول: ${values.contactName}` /* i18n-skip:email */,
      `الموبايل: ${values.phone}` /* i18n-skip:email */,
      values.email ? `البريد: ${values.email}` /* i18n-skip:email */ : "",
      `اسم المستخدم: ${username}` /* i18n-skip:email */,
      values.note ? `ملاحظات: ${values.note}` /* i18n-skip:email */ : "",
      "",
      "فعّل الحساب من لوحة التحكم ← الحسابات." /* i18n-skip:email */,
    ].filter(Boolean), values.email ?? undefined),
  );
  return { ok: true, message: t("Your request was sent ✓ We'll review it and activate your account, and then you can sign in with the username and password you chose.", "تم إرسال طلبك ✓ هنراجعه ونفعّل حسابك، وبعدها تقدر تدخل باسم المستخدم وكلمة المرور اللي اخترتهم.") };
}

export async function changePassword(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireAccount({ allowTemporaryPassword: true });
  // A stolen session can't be used to guess the current password without limit.
  const keys = [`portal-pw:${me.id}`];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  const account = await db.developerAccount.findUniqueOrThrow({ where: { id: me.id } });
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
  const updated = await db.developerAccount.update({
    where: { id: account.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  await clearFailures(keys);
  await startPortalSession(updated);
  redirect("/portal?password=1");
}

// ─── Drafts ─────────────────────────────────────────────────────────────

const OPEN = ["DRAFT", "PENDING", "REJECTED"] as const;

/** Opens the developer's draft for a project (continuing an open one, or starting from the live version). */
export async function editProject(data: FormData) {
  const me = await requireAccount();
  const projectId = String(data.get("projectId") ?? "");
  const project = await db.project.findFirst({ where: { id: projectId, developerId: me.developerId }, include: projectInclude });
  if (!project) redirect("/portal");
  const open = await db.submission.findFirst({ where: { projectId, developerId: me.developerId, status: { in: [...OPEN] } }, select: { id: true } });
  if (open) redirect(`/portal/submissions/${open.id}`);
  const created = await db.submission.create({
    data: { kind: "PROJECT", accountId: me.id, developerId: me.developerId, projectId, title: project.nameAr, data: draftFromProject(project) },
  });
  redirect(`/portal/submissions/${created.id}`);
}

export async function newProject() {
  const t = await getT();
  const me = await requireAccount();
  const created = await db.submission.create({
    data: { kind: "PROJECT", accountId: me.id, developerId: me.developerId, title: t("New project", "مشروع جديد"), data: emptyProjectDraft() },
  });
  redirect(`/portal/submissions/${created.id}`);
}

export async function editProfile() {
  const me = await requireAccount();
  const open = await db.submission.findFirst({
    where: { kind: "DEVELOPER_PROFILE", developerId: me.developerId, status: { in: [...OPEN] } },
    select: { id: true },
  });
  if (open) redirect(`/portal/submissions/${open.id}`);
  const developer = await db.developer.findUniqueOrThrow({ where: { id: me.developerId } });
  const created = await db.submission.create({
    data: { kind: "DEVELOPER_PROFILE", accountId: me.id, developerId: me.developerId, title: developer.nameAr, data: draftFromDeveloper(developer) },
  });
  redirect(`/portal/submissions/${created.id}`);
}

export type SaveResult = { ok: boolean; message: string; errors?: DraftErrors; status?: string };

/** Saves a draft, and with `send` checks it and sends it to the admin. */
export async function saveSubmission(id: string, raw: unknown, send: boolean): Promise<SaveResult> {
  const t = await getT();
  const me = await requireAccount();
  const sub = await db.submission.findFirst({ where: { id, developerId: me.developerId } });
  if (!sub) return { ok: false, message: t("Request not found", "الطلب غير موجود") };
  if (sub.status === "PENDING") return { ok: false, message: t("The request is under review. Withdraw it first to edit.", "الطلب قيد المراجعة. اسحبه الأول عشان تعدّل.") };
  if (sub.status === "APPROVED") return { ok: false, message: t("This request is already approved. Open a new edit from the home page.", "الطلب ده اتوافق عليه خلاص. افتح تعديل جديد من الصفحة الرئيسية.") };

  let title = sub.title;
  let data: object;
  let errors: DraftErrors = {};
  if (sub.kind === "PROJECT") {
    const draft = parseProjectDraft(raw);
    data = draft;
    title = (typeof draft.project.nameAr === "string" && draft.project.nameAr.trim()) || t("New project", "مشروع جديد");
    if (send) errors = (await checkProjectDraft(draft, t)).errors;
  } else {
    const draft = parseProfileDraft(raw);
    data = draft;
    title = (typeof draft.profile.nameAr === "string" && draft.profile.nameAr.trim()) || sub.title;
    if (send) errors = checkProfileDraft(draft, t).errors;
  }

  const ready = send && Object.keys(errors).length === 0;
  await db.submission.update({
    where: { id },
    data: {
      data,
      title: title.slice(0, 200),
      status: ready ? "PENDING" : "DRAFT",
      ...(ready && { submittedAt: new Date(), reviewNote: null }),
    },
  });
  if (ready) {
    after(() =>
      notifyAdmin(`طلب مراجعة جديد: ${title} · AqarArena` /* i18n-skip:email */, [
        `${me.developer.nameAr} بعت ${sub.kind === "PROJECT" ? (sub.projectId ? "تعديل على مشروع" : "مشروع جديد") : "تعديل بيانات الشركة"}: ${title}` /* i18n-skip:email */,
        "",
        "راجعه من لوحة التحكم ← مراجعة المطورين." /* i18n-skip:email */,
      ]),
    );
  }
  if (send && !ready) return { ok: false, message: t(`${Object.keys(errors).length} things need fixing before sending. Saved as a draft.`, `فيه ${Object.keys(errors).length} حاجة محتاجة تتصلّح قبل الإرسال. اتحفظت كمسودة.`), errors, status: "DRAFT" };
  return ready
    ? { ok: true, message: t("Sent for review ✓ It will show on the site once approved.", "اتبعت للمراجعة ✓ هيظهر على الموقع بعد الموافقة."), status: "PENDING" }
    : { ok: true, message: t("Draft saved ✓", "اتحفظت المسودة ✓"), status: "DRAFT" };
}

/** Takes a sent request back to keep editing it. */
export async function withdrawSubmission(data: FormData) {
  const me = await requireAccount();
  const id = String(data.get("id") ?? "");
  await db.submission.updateMany({ where: { id, developerId: me.developerId, status: "PENDING" }, data: { status: "DRAFT", submittedAt: null } });
  redirect(`/portal/submissions/${id}`);
}

/** Throws away a draft (never a live project). Files uploaded only for it are deleted. */
export async function discardSubmission(data: FormData) {
  const me = await requireAccount();
  const id = String(data.get("id") ?? "");
  const sub = await db.submission.findFirst({ where: { id, developerId: me.developerId, status: { in: ["DRAFT", "REJECTED"] } } });
  if (sub) {
    await db.submission.delete({ where: { id } });
    const urls = JSON.stringify(sub.data).match(/https:\/\/[^"\s]+/g) ?? [];
    await deleteIfUnused(urls);
  }
  redirect("/portal");
}
