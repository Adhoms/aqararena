import { nameIn } from "@/i18n/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminForm, DeleteButton } from "@/components/admin/admin-form";
import { Row, Select, TextField } from "@/components/admin/fields";
import { approveAccount, createAccount, deleteAccount, resetPassword, setAccountStatus } from "../portal-actions";
import { formatDateUi } from "@/lib/format";
import { getT } from "@/i18n/server";

export default async function AccountsPage() {
  const t = await getT();
  await requireAdmin();
  const when = (d: Date | null) => (d ? formatDateUi(d, t.locale) : "—");
  const STATUS = { PENDING: t("Waiting for approval", "مستني موافقة"), ACTIVE: t("Active", "فعّال"), DISABLED: t("Suspended", "موقوف") } as const;
  const [accounts, developers] = await Promise.all([
    db.developerAccount.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { developer: { select: { nameAr: true, nameEn: true } } } }),
    db.developer.findMany({ select: { id: true, nameAr: true, nameEn: true }, orderBy: { nameAr: "asc" } }),
  ]);
  const requests = accounts.filter((a) => a.status === "PENDING");
  // Accounts that asked for a new password come first.
  const others = accounts
    .filter((a) => a.status !== "PENDING")
    .sort((a, b) => Number(Boolean(b.resetRequestedAt)) - Number(Boolean(a.resetRequestedAt)));
  const devOptions = developers.map((d) => ({ value: d.id, label: nameIn(t, d.nameAr, d.nameEn) }));

  return (
    <AdminShell title={t("Developer accounts", "حسابات المطورين")} back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}>
      <section className="admin-panel flex flex-col gap-4">
        <h2 className="font-display text-xl">{t("New account requests (", "طلبات حسابات جديدة (")}{requests.length})</h2>
        {requests.length === 0 && <p className="text-sm text-muted">{t("No new requests. Requests come from the \"For developers\" page on the site.", "مافيش طلبات جديدة. الطلبات بتيجي من صفحة «للمطورين» على الموقع.")}</p>}
        {requests.map((a) => {
          const match = developers.find((d) => d.nameEn.toLowerCase() === (a.companyNameEn ?? "").toLowerCase() || d.nameAr === a.companyNameAr);
          return (
            <div key={a.id} className="admin-item flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                <strong className="text-base">{a.companyNameAr}</strong>
                {a.companyNameEn && <span dir="ltr">{a.companyNameEn}</span>}
                <span>{a.contactName}</span>
                <span dir="ltr">{a.phone}</span>
                {a.email && <span dir="ltr">{a.email}</span>}
                <span className="text-muted">
                  {t("Username:", "المستخدم:")} <span dir="ltr">{a.username}</span> · {when(a.createdAt)}
                </span>
              </div>
              {a.note && <p className="text-sm text-muted">{a.note}</p>}
              <AdminForm action={approveAccount} submitLabel={t("Activate account", "تفعيل الحساب")}>
                <input type="hidden" name="id" value={a.id} />
                <Row cols={3}>
                  <Select
                    name="developerId"
                    label={t("For developer", "يخص مطور")}
                    defaultValue={match?.id ?? "new"}
                    options={[{ value: "new", label: t("＋ New developer from the request details", "＋ مطور جديد من بيانات الطلب") }, ...devOptions]}
                    hint={t("If the company is already on the site, pick it; otherwise a new developer is created.", "لو الشركة موجودة على الموقع اختارها، غير كده هيتعمل مطور جديد.")}
                  />
                  <TextField name="nameAr" label={t("New developer's name in Arabic", "اسم المطور الجديد بالعربية")} defaultValue={a.companyNameAr} />
                  <TextField name="nameEn" label={t("New developer's name in English", "اسم المطور الجديد بالإنجليزية")} defaultValue={a.companyNameEn} dir="ltr" />
                </Row>
              </AdminForm>
              <div className="flex justify-end">
                <DeleteButton action={deleteAccount} fields={{ id: a.id }} label={t("Reject and delete the request", "رفض ومسح الطلب")} confirmText={t("Delete this request?", "مسح الطلب ده؟")} />
              </div>
            </div>
          );
        })}
      </section>

      <section className="admin-panel">
        <h2 className="mb-3 font-display text-xl">{t("Create an account for a developer", "عمل حساب لمطور")}</h2>
        <AdminForm action={createAccount} submitLabel={t("Create account", "عمل الحساب")} resetOnSuccess secret>
          <Row cols={3}>
            <Select name="developerId" label={t("Developer", "المطور")} emptyLabel={t("— Choose —", "— اختر —")} options={devOptions} />
            <TextField name="username" label={t("Username", "اسم المستخدم")} dir="ltr" placeholder="sodic" hint={t("Lowercase English letters and digits", "حروف إنجليزية صغيرة وأرقام")} />
          </Row>
          <p className="text-xs text-muted">{t("You'll see a temporary password once. Send it to the developer; they choose a new one on first sign-in.", "هتظهرلك كلمة مرور مؤقتة مرة واحدة. ابعتها للمطور، وهو هيختار كلمة مرور جديدة أول ما يدخل.")}</p>
        </AdminForm>
      </section>

      <section className="admin-panel overflow-x-auto">
        <h2 className="mb-3 font-display text-xl">{t("Accounts (", "الحسابات (")}{others.length})</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Username", "اسم المستخدم")}</th>
              <th>{t("Developer", "المطور")}</th>
              <th>{t("Status", "الحالة")}</th>
              <th>{t("Last sign-in", "آخر دخول")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {others.map((a) => (
              <tr key={a.id}>
                <td dir="ltr" className="text-end">
                  {a.username}
                </td>
                <td>{a.developer?.nameAr ?? "—"}</td>
                <td>
                  <span className={a.status === "ACTIVE" ? "admin-badge" : "admin-badge-off"}>{STATUS[a.status]}</span>
                  {a.mustChangePassword && <span className="ms-1 text-xs text-muted">{t("(temporary password)", "(كلمة مرور مؤقتة)")}</span>}
                  {a.resetRequestedAt && (
                    <span className="ms-1 inline-flex rounded-full bg-red-600/10 px-2 py-0.5 text-xs text-danger">
                      {t("Asked for a new password ·", "طلب كلمة مرور جديدة ·")} {when(a.resetRequestedAt)}
                    </span>
                  )}
                </td>
                <td className="text-muted">{when(a.lastLoginAt)}</td>
                <td>
                  <div className="flex flex-wrap items-start gap-2">
                    <details>
                      <summary className="admin-btn-ghost cursor-pointer list-none">{t("New password", "كلمة مرور جديدة")}</summary>
                      <div className="mt-2 w-72">
                        <AdminForm action={resetPassword} submitLabel={t("Create temporary password", "إنشاء كلمة مرور مؤقتة")} secret>
                          <input type="hidden" name="id" value={a.id} />
                        </AdminForm>
                      </div>
                    </details>
                    <form action={setAccountStatus}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="status" value={a.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                      <button type="submit" className="admin-btn-ghost">
                        {a.status === "ACTIVE" ? t("Suspend", "إيقاف") : t("Activate", "تفعيل")}
                      </button>
                    </form>
                    <DeleteButton action={deleteAccount} fields={{ id: a.id }} confirmText={t("Delete this account? The developer's projects on the site won't be deleted.", "مسح الحساب ده؟ مشروعات المطور على الموقع مش هتتمسح.")} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AdminShell>
  );
}
