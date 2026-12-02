"use server";

import { getT } from "@/i18n/server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { sendPriceAlerts } from "@/lib/price-alerts";
import { db } from "@/lib/db";
import { CATALOG_TAG } from "@/lib/catalog";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteIfUnused } from "@/lib/admin/blob";
import { FormReader, type FormState } from "@/lib/admin/form";
import { generatePassword, hashPassword, normalizeUsername } from "@/lib/portal/password";
import { applyProfileDraft, applyProjectDraft, checkProfileDraft, checkProjectDraft, parseProfileDraft, parseProjectDraft } from "@/lib/portal/drafts";

// The admin's side of the developer portal: approving or sending back developer changes, and
// managing developer accounts.

// ─── Submissions ────────────────────────────────────────────────────────

export async function approveSubmission(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const publish = data.get("publish") === "on";
  const sub = await db.submission.findUnique({ where: { id } });
  if (!sub || sub.status !== "PENDING") return { ok: false, message: t("This request isn't waiting for approval", "الطلب ده مش مستني موافقة") };

  let removed: string[] = [];
  let alertProject: string | undefined;
  if (sub.kind === "PROJECT") {
    const { errors, values } = await checkProjectDraft(parseProjectDraft(sub.data), t);
    if (Object.keys(errors).length) return { ok: false, message: t(`The data has ${Object.keys(errors).length} problems (for example: ${Object.values(errors)[0]}). Send it back to the developer to fix.`, `البيانات فيها ${Object.keys(errors).length} مشكلة (مثلًا: ${Object.values(errors)[0]}). ابعتها للمطور يصلّحها.`) };
    if (sub.projectId && !(await db.project.findFirst({ where: { id: sub.projectId, developerId: sub.developerId }, select: { id: true } }))) {
      return { ok: false, message: t("This project was deleted or moved to another developer", "المشروع ده اتمسح أو اتنقل لمطور تاني") };
    }
    await db.$transaction(
      async (tx) => {
        const res = await applyProjectDraft(tx, { developerId: sub.developerId, projectId: sub.projectId, values, publish });
        removed = res.removedUrls;
        alertProject = res.projectId;
        await tx.submission.update({ where: { id }, data: { status: "APPROVED", reviewedAt: new Date(), projectId: res.projectId, reviewNote: null } });
      },
      { timeout: 60_000 },
    );
  } else {
    const { errors, values } = checkProfileDraft(parseProfileDraft(sub.data), t);
    if (Object.keys(errors).length) return { ok: false, message: t(`The data has a problem: ${Object.values(errors)[0]}`, `البيانات فيها مشكلة: ${Object.values(errors)[0]}`) };
    await db.$transaction(async (tx) => {
      removed = await applyProfileDraft(tx, sub.developerId, values);
      await tx.submission.update({ where: { id }, data: { status: "APPROVED", reviewedAt: new Date(), reviewNote: null } });
    });
  }
  updateTag(CATALOG_TAG);
  await deleteIfUnused(removed);
  // Subscribers hear about new prices or plans right away.
  if (alertProject) after(() => sendPriceAlerts(alertProject!).then(() => undefined));
  const account = await db.developerAccount.findUnique({ where: { id: sub.accountId }, select: { email: true } });
  if (account?.email) {
    after(() =>
      sendEmail({
        to: account.email!,
        // i18n-skip: the email stays Arabic
        subject: `اتوافق على "${sub.title}" ✓ · AqarArena`,
        // i18n-skip: the email stays Arabic
        text: [`أهلًا،`, "", `راجعنا "${sub.title}" ووافقنا عليه، والتغييرات ظاهرة دلوقتي على AqarArena.`, "", `${SITE_URL}/portal`].join("\n"),
      }),
    );
  }
  redirect("/admin/review?done=approved");
}

export async function rejectSubmission(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = String(data.get("id") ?? "");
  const note = f.requiredText("note", 2000);
  if (!f.ok) return f.result(t("Write what the developer needs to change", "اكتب للمطور إيه اللي محتاج يتعدّل"));
  const res = await db.submission.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", reviewNote: note, reviewedAt: new Date() } });
  if (!res.count) return { ok: false, message: t("This request isn't waiting for approval", "الطلب ده مش مستني موافقة") };
  const sub = await db.submission.findUnique({ where: { id }, select: { title: true, account: { select: { email: true } } } });
  if (sub?.account.email) {
    after(() =>
      sendEmail({
        to: sub.account.email!,
        // i18n-skip: the email stays Arabic
        subject: `"${sub.title}" محتاج تعديل · AqarArena`,
        // i18n-skip: the email stays Arabic
        text: [`أهلًا،`, "", `راجعنا "${sub.title}" ومحتاج تعديل قبل النشر:`, "", note, "", `عدّل وابعته تاني من البوابة: ${SITE_URL}/portal`].join("\n"),
      }),
    );
  }
  redirect("/admin/review?done=returned");
}

// ─── Accounts ───────────────────────────────────────────────────────────

/** Activates a requested account, linking it to an existing developer or creating one from the request. */
export async function approveAccount(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const choice = String(data.get("developerId") ?? "");
  const account = await db.developerAccount.findUnique({ where: { id } });
  if (!account || account.status !== "PENDING") return { ok: false, message: t("Request not found", "الطلب غير موجود") };

  let developerId = choice;
  if (choice === "new") {
    const f = new FormReader(data, t);
    const nameAr = f.requiredText("nameAr", 200);
    const nameEn = f.requiredText("nameEn", 200);
    const slug = f.slug("slug", nameEn);
    if (!f.ok) return f.result();
    if (await db.developer.findUnique({ where: { slug }, select: { id: true } })) {
      return { ok: false, message: t("A developer with the same English name exists. Pick it from the list instead of creating a new one.", "فيه مطور بنفس الاسم الإنجليزي. اختاره من القائمة بدل ما تعمل واحد جديد."), errors: { nameEn: t("exists", "موجود") } };
    }
    developerId = (
      await db.developer.create({
        data: { nameAr, nameEn, slug, salesPhone: account.phone, email: account.email },
        select: { id: true },
      })
    ).id;
    updateTag(CATALOG_TAG);
  } else if (!(await db.developer.findUnique({ where: { id: choice }, select: { id: true } }))) {
    return { ok: false, message: t("Choose the developer", "اختار المطور"), errors: { developerId: t("Choose the developer", "اختار المطور") } };
  }
  await db.developerAccount.update({ where: { id }, data: { status: "ACTIVE", developerId } });
  if (account.email) {
    after(() =>
      sendEmail({
        to: account.email!,
        // i18n-skip: the email stays Arabic
        subject: "حسابك على AqarArena اتفعّل ✓",
        // i18n-skip: the email stays Arabic
        text: [`أهلًا ${account.contactName ?? ""}،`, "", `حساب شركتك على بوابة المطورين اتفعّل. تقدر تدخل باسم المستخدم ${account.username} وكلمة المرور اللي اخترتها:`, `${SITE_URL}/portal/login`].join("\n"),
      }),
    );
  }
  return { ok: true, message: t(`Activated ✓ Tell ${account.contactName ?? t("the developer", "المطور")} they can sign in with the username ${account.username}.`, `اتفعّل ✓ بلّغ ${account.contactName ?? t("the developer", "المطور")} إنه يقدر يدخل باسم المستخدم ${account.username}.`) };
}

/** Creates an account for a developer. The temporary password is shown once to the admin. */
export async function createAccount(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const developerId = String(data.get("developerId") ?? "");
  const username = normalizeUsername(String(data.get("username") ?? ""));
  if (!username) return { ok: false, message: t("Invalid username", "اسم مستخدم غير صالح"), errors: { username: t("Lowercase English letters, digits and . _ - (3 to 32)", "حروف إنجليزية صغيرة وأرقام و . _ - (3 لـ 32)") } };
  if (!(await db.developer.findUnique({ where: { id: developerId }, select: { id: true } }))) return { ok: false, message: t("Choose the developer", "اختار المطور"), errors: { developerId: t("Choose the developer", "اختار المطور") } };
  if (await db.developerAccount.findUnique({ where: { username }, select: { id: true } })) return { ok: false, message: t("Username already taken", "اسم المستخدم مستخدم"), errors: { username: t("Choose another one", "اختار اسم تاني") } };
  const password = generatePassword();
  await db.developerAccount.create({
    data: { username, developerId, status: "ACTIVE", mustChangePassword: true, passwordHash: await hashPassword(password) },
  });
  return { ok: true, message: t(`Account created ✓ Username: ${username}. Copy the temporary password now; it won't be shown again. The developer changes it on first sign-in.`, `اتعمل الحساب ✓ اسم المستخدم: ${username}. انسخ كلمة المرور المؤقتة دلوقتي، مش هتظهر تاني. المطور هيغيّرها أول ما يدخل.`), secret: password };
}

export async function resetPassword(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const password = generatePassword();
  const account = await db.developerAccount.update({
    where: { id },
    data: { passwordHash: await hashPassword(password), mustChangePassword: true, sessionVersion: { increment: 1 }, resetRequestedAt: null },
  });
  return { ok: true, message: t(`Temporary password for ${account.username}: copy it now; it won't be shown again.`, `كلمة المرور المؤقتة لـ ${account.username}: انسخها دلوقتي، مش هتظهر تاني.`), secret: password };
}

export async function setAccountStatus(data: FormData) {
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const status = data.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED";
  const account = await db.developerAccount.findUnique({ where: { id }, select: { developerId: true } });
  if (!account?.developerId && status === "ACTIVE") return;
  await db.developerAccount.update({ where: { id }, data: { status, sessionVersion: { increment: 1 } } });
  redirect("/admin/accounts");
}

/** Deletes an account and its requests. Live projects and developers are never touched. */
export async function deleteAccount(data: FormData) {
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  await db.developerAccount.delete({ where: { id } }).catch(() => null);
  redirect("/admin/accounts");
}

// ─── Visitor messages ───────────────────────────────────────────────────

export async function setMessageStatus(data: FormData) {
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const status = data.get("status") === "DONE" ? "DONE" : "NEW";
  await db.contactMessage.updateMany({ where: { id }, data: { status } });
  redirect(status === "DONE" ? "/admin/messages" : "/admin/messages?show=done");
}

export async function deleteMessage(data: FormData) {
  await requireAdmin();
  await db.contactMessage.deleteMany({ where: { id: String(data.get("id") ?? "") } });
  redirect("/admin/messages");
}

// ─── Price alerts ───────────────────────────────────────────────────────

/** Sends the price alert for a project after the admin's own edits. */
export async function sendProjectAlerts(data: FormData) {
  await requireAdmin();
  const id = String(data.get("id") ?? "");
  const sent = await sendPriceAlerts(id);
  redirect(`/admin/projects/${id}?alerts=${sent}`);
}

export async function deletePriceAlert(data: FormData) {
  await requireAdmin();
  await db.priceAlert.deleteMany({ where: { id: String(data.get("id") ?? "") } });
  redirect("/admin/alerts");
}
