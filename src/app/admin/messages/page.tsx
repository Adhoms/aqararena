import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { DeleteButton } from "@/components/admin/admin-form";
import { deleteMessage, setMessageStatus } from "../portal-actions";
import { getT } from "@/i18n/server";

const TONE = {
  COMPLAINT: "bg-red-600/10 text-danger",
  SUGGESTION: "bg-brand/10 text-brand dark:text-on-dark",
  HELP: "bg-brass-soft text-brass-dark",
  REQUEST: "bg-brass-soft text-brass-dark",
  OTHER: "bg-divider text-muted",
} as const;
export default async function MessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  const t = await getT();
  await requireAdmin();
  const KIND = {
    SUGGESTION: t("Suggestion", "اقتراح"),
    COMPLAINT: t("Complaint", "شكوى"),
    HELP: t("Help", "مساعدة"),
    REQUEST: t("Request", "طلب"),
    OTHER: t("Other", "أخرى"),
  } as const;
  const when = (d: Date) => d.toLocaleString(t.locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" });
  const { show } = await searchParams;
  const done = show === "done";
  const [messages, newCount] = await Promise.all([
    db.contactMessage.findMany({ where: { status: done ? "DONE" : "NEW" }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.contactMessage.count({ where: { status: "NEW" } }),
  ]);

  return (
    <AdminShell
      title={t("Visitor messages", "رسائل الزوار")}
      back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}
      actions={
        <div className="flex gap-2">
          <Link href="/admin/messages" className={done ? "admin-btn-ghost" : "admin-btn"}>
            {t("New (", "جديدة (")}{newCount})
          </Link>
          <Link href="/admin/messages?show=done" className={done ? "admin-btn" : "admin-btn-ghost"}>
            {t("Replied", "اتردّ عليها")}
          </Link>
        </div>
      }
    >
      {messages.length === 0 && <p className="admin-panel text-sm text-muted">{done ? t("No closed messages.", "مافيش رسائل متقفلة.") : t("No new messages.", "مافيش رسائل جديدة.")}</p>}
      {messages.map((m) => {
        const reply = m.email ? `mailto:${m.email}?subject=${encodeURIComponent(m.locale === "en" ? "Reply from AqarArena" : "رد من AqarArena") /* i18n-skip: the visitor's language */}` : undefined;
        const wa = m.phone ? `https://wa.me/${m.phone.replace(/\D/g, "").replace(/^0/, "20")}` : undefined;
        return (
          <article key={m.id} className="admin-panel flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[m.kind]}`}>{KIND[m.kind]}</span>
              <strong>{m.name}</strong>
              {m.email && (
                <a href={reply} dir="ltr">
                  {m.email}
                </a>
              )}
              {m.phone && (
                <a href={wa} target="_blank" rel="noreferrer" dir="ltr">
                  {m.phone}
                </a>
              )}
              <span className="text-muted">
                {when(m.createdAt)} · {m.locale === "en" ? t("English", "إنجليزي") : t("Arabic", "عربي")}
              </span>
            </div>
            <p className="whitespace-pre-wrap leading-relaxed">{m.message}</p>
            <div className="flex flex-wrap items-center gap-2">
              {reply && (
                <a href={reply} className="admin-btn-ghost">
                  {t("Reply by email", "رد بالإيميل")}
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" className="admin-btn-ghost">
                  {t("WhatsApp", "واتساب")}
                </a>
              )}
              <form action={setMessageStatus}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="status" value={done ? "NEW" : "DONE"} />
                <button type="submit" className="admin-btn-ghost">
                  {done ? t("Mark as new", "رجّعها جديدة") : t("Mark as replied ✓", "اتردّ عليها ✓")}
                </button>
              </form>
              <DeleteButton action={deleteMessage} fields={{ id: m.id }} confirmText={t("Delete this message?", "مسح الرسالة دي؟")} />
            </div>
          </article>
        );
      })}
    </AdminShell>
  );
}
