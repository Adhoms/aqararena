import { nameIn } from "@/i18n/ui";
import { SITE_URL } from "@/lib/site";
import { db } from "@/lib/db";
import { requireAccount } from "@/lib/portal/session";
import { roleLabel, SALES_ROLES } from "@/lib/sales/fields";
import { PortalShell } from "@/components/portal/portal-shell";
import { AdminForm, ConfirmForm } from "@/components/admin/admin-form";
import { Panel, Row, Select, TextField } from "@/components/admin/fields";
import { createSalesAccount, resetSalesPassword, saveHoldHours, saveOfferSettings, setSalesStatus, updateSalesAccount } from "../team-actions";
import { freeYearState } from "@/lib/sales/free-year";
import { HOLD_HOURS_MAX, HOLD_HOURS_MIN } from "@/lib/sales/holds";
import { DISCOUNT_CAP, OFFER_VALIDITY_MAX, OFFER_VALIDITY_MIN } from "@/lib/sales/offers";
import { HOURS_NOUN, countUi, formatCountUi, formatDateUi } from "@/lib/format";
import { getT } from "@/i18n/server";


type Member = { nameAr?: string | null; nameEn?: string | null; phone?: string | null; whatsapp?: string | null; email?: string | null; role?: string };

async function PersonFields({ m }: { m?: Member }) {
  const t = await getT();
  const roleOptions = SALES_ROLES.map((value) => ({ value, label: roleLabel(value, t) }));
  return (
    <>
      <Row cols={3}>
        <TextField name="nameAr" label={t("Name (Arabic) *", "الاسم بالعربي *")} defaultValue={m?.nameAr} autoComplete="off" />
        <TextField name="nameEn" label={t("Name (English)", "الاسم بالإنجليزي")} defaultValue={m?.nameEn} dir="ltr" autoComplete="off" />
        <Select name="role" label={t("Role *", "الدور *")} defaultValue={m?.role ?? "AGENT"} options={roleOptions} />
      </Row>
      <Row cols={3}>
        <TextField name="phone" label={t("Mobile *", "الموبايل *")} type="tel" defaultValue={m?.phone} dir="ltr" autoComplete="off" />
        <TextField name="whatsapp" label={t("WhatsApp", "واتساب")} type="tel" defaultValue={m?.whatsapp} dir="ltr" autoComplete="off" />
        <TextField name="email" label={t("Email", "البريد الإلكتروني")} type="email" defaultValue={m?.email} dir="ltr" autoComplete="off" />
      </Row>
    </>
  );
}

/** What a company without AqarArena Sales sees: what it is, who to ask, and that its team is kept. */
async function SalesOff({ company, developerId }: { company: string; developerId: string }) {
  const t = await getT();
  const team = await db.salesAccount.count({ where: { developerId } });
  return (
    <PortalShell company={company} title={t("Sales team", "فريق المبيعات")} back>
      <section className="admin-panel flex flex-col items-start gap-3">
        <h2 className="font-display text-xl">{t("AqarArena Sales isn't turned on for your company", "AqarArena Sales مش مفعّل لشركتك")}</h2>
        <p className="text-sm text-muted">
          {t("A tool for your sales team: inventory search, temporary holds, price offers, comparisons and clients. The first year is free. Talk to us to turn it on, then add your team from here.", "أداة لفريق مبيعاتك: بحث في المخزون، وحجز مؤقت، وعروض أسعار، ومقارنات، وعملاء. أول سنة مجانًا. كلّمنا عشان نفعّلها، وبعدها تضيف فريقك من هنا.")}
        </p>
        {team > 0 && (
          <p className="text-sm">
            {t("Your team's accounts (", "حسابات فريقك (")}{formatCountUi(team, t.locale)}{t("), their clients and offers are kept and come back as they were once the service is turned on. Nobody on the team can sign in right now.", ") وعملاؤه وعروضه محفوظين، وبيرجعوا زي ما هم أول ما الخدمة تتفعّل. محدش من الفريق يقدر يدخل دلوقتي.")}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <a href={`/${t.locale}/contact?kind=REQUEST`} target="_blank" rel="noreferrer" className="admin-btn">
            {t("Talk to us about AqarArena Sales", "كلّمنا عن AqarArena Sales")}
          </a>
          <a href={`/${t.locale}/dev`} target="_blank" rel="noreferrer" className="admin-btn-ghost">
            {t("Learn more ↗", "اعرف أكتر ↗")}
          </a>
        </div>
      </section>
    </PortalShell>
  );
}

export default async function PortalTeamPage() {
  const t = await getT();
  const when = (d: Date | null) => (d ? formatDateUi(d, t.locale) : t("Not yet", "لسه ماخدش"));
  const me = await requireAccount();
  if (!me.developer.salesEnabled) return <SalesOff company={nameIn(t, me.developer.nameAr, me.developer.nameEn)} developerId={me.developerId} />;
  const free = freeYearState(me.developer.salesFreeUntil, new Date());
  const [team, developer] = await Promise.all([
    db.salesAccount.findMany({ where: { developerId: me.developerId }, orderBy: [{ status: "asc" }, { nameAr: "asc" }] }),
    db.developer.findUniqueOrThrow({ where: { id: me.developerId }, select: { holdHours: true, offerValidityDays: true, agentDiscountPct: true, leadDiscountPct: true } }),
  ]);

  return (
    <PortalShell company={nameIn(t, me.developer.nameAr, me.developer.nameEn)} title={t("Sales team", "فريق المبيعات")} back>
      <section className="admin-panel flex flex-col gap-2 text-sm">
        <p className="font-medium">AqarArena Sales</p>
        <p className="text-muted">
          {t("Each salesperson signs in from", "كل سيلز بيدخل من")} <span dir="ltr">{SITE_URL.replace(/^https?:\/\//, "")}/sales</span> {t("with their own username and password and sees only your company's projects. A \"team lead\" sees the whole team's work. The name and numbers here appear on the price offers salespeople send.", "باسم مستخدم وكلمة مرور خاصين بيه، وبيشوف مشروعات شركتك بس. «قائد الفريق» بيشوف شغل الفريق كله. الاسم والأرقام هنا بتظهر على عروض الأسعار اللي السيلز بيبعتها.")}
        </p>
        {free && !free.over && me.developer.salesFreeUntil && (
          <p>
            {t("The first year is free, until", "أول سنة مجانًا، لحد")} <b>{formatDateUi(me.developer.salesFreeUntil, t.locale, "long")}</b>.
          </p>
        )}
      </section>

      <Panel title={t("Temporary hold period", "مدة الحجز المؤقت")}>
        <AdminForm action={saveHoldHours}>
          <TextField
            name="holdHours"
            type="number"
            inputMode="numeric"
            autoComplete="off"
            label={t("Number of hours *", "عدد الساعات *")}
            defaultValue={developer.holdHours}
            hint={t(`From ${formatCountUi(HOLD_HOURS_MIN, t.locale)} to ${countUi(HOLD_HOURS_MAX, HOURS_NOUN, t.locale)} (a week). A salesperson holds the unit for this long, and if they don't confirm, the unit becomes available again by itself. You can set a different period per project from its inventory page. Applies to new holds only.`, `من ${formatCountUi(HOLD_HOURS_MIN, t.locale)} لـ ${countUi(HOLD_HOURS_MAX, HOURS_NOUN, t.locale)} (أسبوع). السيلز بيحجز الوحدة المدة دي، ولو ماأكدش الحجز الوحدة بترجع متاحة لوحدها. تقدر تحدد مدة مختلفة لكل مشروع من صفحة مخزونه. بيسري على الحجوزات الجديدة بس.`)}
          />
        </AdminForm>
      </Panel>

      <Panel title={t("Price offers", "عروض الأسعار")}>
        <AdminForm action={saveOfferSettings}>
          <Row cols={3}>
            <TextField
              name="offerValidityDays"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              label={t("Offer validity (days) *", "صلاحية العرض (أيام) *")}
              defaultValue={developer.offerValidityDays}
              hint={t(`From ${formatCountUi(OFFER_VALIDITY_MIN, t.locale)} to ${formatCountUi(OFFER_VALIDITY_MAX, t.locale)} days. A salesperson can shorten or extend it up to ${formatCountUi(OFFER_VALIDITY_MAX, t.locale)} days for each offer.`, `من ${formatCountUi(OFFER_VALIDITY_MIN, t.locale)} لـ ${formatCountUi(OFFER_VALIDITY_MAX, t.locale)} يوم. السيلز يقدر يقصّرها أو يطوّلها لحد ${formatCountUi(OFFER_VALIDITY_MAX, t.locale)} يوم لكل عرض.`)}
            />
            <TextField
              name="agentDiscountPct"
              type="number"
              inputMode="decimal"
              autoComplete="off"
              label={t("Maximum discount for salespeople %", "أقصى خصم للسيلز %")}
              defaultValue={Number(developer.agentDiscountPct)}
              hint={t("An offer with a discount up to this percentage goes out straight away. Above it, it waits for the team lead's approval.", "العرض بخصم لحد النسبة دي بيطلع على طول. فوقها بيستنى موافقة قائد الفريق.")}
            />
            <TextField
              name="leadDiscountPct"
              type="number"
              inputMode="decimal"
              autoComplete="off"
              label={t("Maximum discount for the team lead %", "أقصى خصم لقائد الفريق %")}
              defaultValue={Number(developer.leadDiscountPct)}
              hint={t(`Up to ${formatCountUi(DISCOUNT_CAP, t.locale)}%. Any discount above this isn't accepted in Sales at all. Zero means no discounts on offers.`, `لحد ${formatCountUi(DISCOUNT_CAP, t.locale)}%. أي خصم فوق النسبة دي مش هيتقبل في Sales خالص. صفر يعني مفيش خصم على العروض.`)}
            />
          </Row>
        </AdminForm>
      </Panel>

      <Panel title={t(`Team (${formatCountUi(team.length, "en")})`, `الفريق (${formatCountUi(team.length, "ar")})`)}>
        <div className="flex flex-col gap-3">
          {team.length === 0 && <p className="text-sm text-muted">{t("Nobody yet. Add the first member from the form below.", "لسه مفيش حد. ضيف أول عضو من الفورم اللي تحت.")}</p>}
          {team.map((m) => (
            <details key={m.id} className="admin-item">
              <summary>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <strong>{nameIn(t, m.nameAr, m.nameEn)}</strong>
                  <span dir="ltr" className="text-muted">
                    {m.username}
                  </span>
                  <span className="admin-badge">{roleLabel(m.role as "AGENT" | "LEAD", t)}</span>
                  {m.status !== "ACTIVE" && <span className="admin-badge-off">{t("Suspended", "موقوف")}</span>}
                  {m.mustChangePassword && <span className="text-xs text-muted">{t("(temporary password)", "(كلمة مرور مؤقتة)")}</span>}
                  <span className="text-xs text-muted">{t("Last sign-in:", "آخر دخول:")} {when(m.lastLoginAt)}</span>
                </span>
                <span className="text-xs text-link">{t("Edit ▾", "تعديل ▾")}</span>
              </summary>
              <AdminForm action={updateSalesAccount}>
                <input type="hidden" name="id" value={m.id} />
                <PersonFields m={m} />
              </AdminForm>
              <div className="mt-4 flex flex-wrap items-start gap-3 border-t border-divider pt-4">
                <AdminForm action={resetSalesPassword} submitLabel={t("New temporary password", "كلمة مرور مؤقتة جديدة")} secret confirmText={t("The current password will be cancelled and the salesperson signed out of every device. Continue?", "كلمة المرور الحالية هتتلغي والسيلز هيخرج من كل الأجهزة. نكمل؟")}>
                  <input type="hidden" name="id" value={m.id} />
                </AdminForm>
                <ConfirmForm
                  action={setSalesStatus}
                  fields={{ id: m.id, status: m.status === "ACTIVE" ? "DISABLED" : "ACTIVE" }}
                  confirmText={m.status === "ACTIVE" ? t("This suspends the account, the salesperson is signed out of every device, and their temporary holds are cancelled. Continue?", "هتوقف الحساب والسيلز هيخرج من كل الأجهزة، والحجوزات المؤقتة اللي عليه هتتلغي. نكمل؟") : undefined}
                  label={m.status === "ACTIVE" ? t("Suspend the account", "إيقاف الحساب") : t("Activate the account", "تفعيل الحساب")}
                  className={m.status === "ACTIVE" ? "admin-btn-danger" : "admin-btn-ghost"}
                />
              </div>
            </details>
          ))}
        </div>
      </Panel>

      <Panel title={t("Add a team member", "إضافة عضو للفريق")}>
        <AdminForm action={createSalesAccount} submitLabel={t("Add", "إضافة")} resetOnSuccess secret>
          <TextField name="username" label={t("Username *", "اسم المستخدم *")} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} hint={t("Lowercase English letters and digits, for example ahmed.ali", "حروف إنجليزية صغيرة وأرقام، مثلًا ahmed.ali")} />
          <PersonFields />
          <p className="text-xs text-muted">{t("You'll see a temporary password once. Send it to the salesperson; they choose a new one on first sign-in.", "هتظهرلك كلمة مرور مؤقتة مرة واحدة. ابعتها للسيلز، وهو هيختار كلمة مرور جديدة أول ما يدخل.")}</p>
        </AdminForm>
      </Panel>
    </PortalShell>
  );
}
