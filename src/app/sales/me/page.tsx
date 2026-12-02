import { nameIn } from "@/i18n/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Checkbox, Panel, Row, TextField } from "@/components/admin/fields";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { OFFERS_NOUN, countOneUi } from "@/lib/format";
import { roleLabel } from "@/lib/sales/fields";
import { myOffers, offerCounts } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { updateSalesProfile } from "../actions";
import { saveNoticeEmails } from "../notice-actions";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("My profile", "ملفي") };
}

/** Fields and buttons a thumb can hit on a phone (44 px), the usual size from the sm breakpoint up. */
const INPUT = "admin-input min-h-11 text-base sm:min-h-10 sm:text-sm";

export default async function SalesMePage() {
  const t = await getT();
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [counts, { offers: recent }] = await Promise.all([offerCounts(actor), myOffers(actor, new Date(), 5)]);
  return (
    <SalesShell me={me} title={t("My profile", "ملفي")}>
      {/* Only offers that went out count (at once or approved, even if cancelled later); not requests rejected while pending. */}
      <Panel title={t("My offers", "عروضي")}>
        <p className="mb-4 text-sm text-pretty">
          {counts.total === 0 ? (
            t("You haven't sent any offers yet.", "لسه ماطلّعتش عروض.")
          ) : (
            <>
              {t("You've sent", "طلّعت")} {countOneUi(counts.total, OFFERS_NOUN, t.locale)}{t(",", "،")} {counts.recent === 0 ? t("none of them", "مفيش منهم حاجة") : t(`${countOneUi(counts.recent, OFFERS_NOUN, t.locale)} of them`, `منهم ${countOneUi(counts.recent, OFFERS_NOUN, t.locale)}`)} {t("in the last 30 days.", "في آخر ٣٠ يوم.")}
            </>
          )}
        </p>
        {recent.length > 0 && <OfferList offers={recent} />}
        <Link href="/sales/offers" className="press admin-btn-ghost mt-4 min-h-11 sm:min-h-0">
          {t("All my offers", "كل عروضي")}
        </Link>
      </Panel>
      <Panel title={t("Your details on offers", "بياناتك على العروض")}>
        <p className="mb-4 text-sm text-muted">{t("The client sees this name and these numbers on the price offers you send.", "الاسم والأرقام دي هي اللي العميل هيشوفها على عروض الأسعار اللي هتبعتها.")}</p>
        <AdminForm action={updateSalesProfile} resetOnSuccess submitClassName="admin-btn min-h-11 sm:min-h-0">
          <Row>
            <TextField name="nameAr" label={t("Name (Arabic) *", "الاسم بالعربي *")} defaultValue={me.nameAr} autoComplete="name" inputClassName={INPUT} />
            <TextField name="nameEn" label={t("Name (English)", "الاسم بالإنجليزي")} defaultValue={me.nameEn} dir="ltr" hint={t("Shown on English offers", "بيظهر على العروض الإنجليزي")} inputClassName={INPUT} />
          </Row>
          <Row cols={3}>
            <TextField name="phone" label={t("Mobile *", "الموبايل *")} type="tel" defaultValue={me.phone} dir="ltr" autoComplete="tel" inputClassName={INPUT} />
            <TextField name="whatsapp" label={t("WhatsApp", "واتساب")} type="tel" defaultValue={me.whatsapp} dir="ltr" autoComplete="off" hint={t("Empty = same as the mobile", "فاضي = نفس الموبايل")} inputClassName={INPUT} />
            <TextField name="email" label={t("Email", "البريد الإلكتروني")} type="email" defaultValue={me.email} dir="ltr" autoComplete="email" inputClassName={INPUT} />
          </Row>
        </AdminForm>
      </Panel>
      <Panel title={t("Email notices", "التنبيهات بالإيميل")}>
        <AdminForm action={saveNoticeEmails} submitClassName="admin-btn min-h-11 sm:min-h-0">
          <div className="[&>label]:min-h-11 sm:[&>label]:min-h-0">
            <Checkbox
              name="emailNotices"
              label={me.role === "LEAD" ? t("Email me when an offer is waiting for my approval or my offer is decided", "نبّهني بالإيميل لما عرض يستنى موافقتي أو عرضي يتقرّر") : t("Email me when the team lead approves or rejects my offer", "نبّهني بالإيميل لما قائد الفريق يوافق على عرضي أو يرفضه")}
              defaultChecked={me.emailNotices}
            />
          </div>
          {!me.email && <p className="text-sm text-muted">{t("Enter your email in your details above so notices reach you.", "اكتب إيميلك في بياناتك فوق عشان التنبيهات توصلك.")}</p>}
        </AdminForm>
      </Panel>
      <Panel title={t("Account", "الحساب")}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">{t("Username", "اسم المستخدم")}</dt>
          <dd dir="ltr" className="text-end">
            {me.username}
          </dd>
          <dt className="text-muted">{t("Role", "الدور")}</dt>
          <dd>{roleLabel(me.role, t)}</dd>
          <dt className="text-muted">{t("Company", "الشركة")}</dt>
          <dd>{nameIn(t, me.developer.nameAr, me.developer.nameEn)}</dd>
        </dl>
        <Link href="/sales/password" className="admin-btn-ghost mt-4 min-h-11 sm:min-h-0">
          {t("Change password", "تغيير كلمة المرور")}
        </Link>
      </Panel>
    </SalesShell>
  );
}
