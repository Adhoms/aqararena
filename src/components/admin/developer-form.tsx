import type { Developer } from "@/generated/prisma/client";
import { saveDeveloper } from "@/app/admin/actions";
import { AdminForm } from "./admin-form";
import { Checkbox, Panel, Row, TextArea, TextField } from "./fields";
import { UploadField } from "./upload";
import { getT } from "@/i18n/server";

export async function DeveloperForm({ developer }: { developer?: Developer }) {
  const t = await getT();
  const d = developer;
  return (
    <AdminForm action={saveDeveloper} submitLabel={d ? t("Save changes", "حفظ التعديلات") : t("Add developer", "إضافة المطور")}>
      {d && <input type="hidden" name="id" value={d.id} />}
      <Panel title={t("Basic details", "البيانات الأساسية")}>
        <div className="flex flex-col gap-4">
          <Row>
            <TextField name="nameAr" label={t("Name in Arabic *", "الاسم بالعربية *")} defaultValue={d?.nameAr} required />
            <TextField name="nameEn" label={t("Name in English *", "الاسم بالإنجليزية *")} defaultValue={d?.nameEn} required dir="ltr" />
          </Row>
          <Row cols={3}>
            <TextField
              name="slug"
              label={t("Short link", "الرابط المختصر")}
              hint={t("Shown in the page address. Made from the English name if left empty.", "يظهر في عنوان الصفحة. يُنشأ من الاسم الإنجليزي إن تُرك فارغًا.")}
              defaultValue={d?.slug}
              dir="ltr"
            />
            <TextField name="foundedYear" type="number" label={t("Year founded", "سنة التأسيس")} defaultValue={d?.foundedYear} />
          </Row>
          <UploadField name="logoUrl" label={t("Logo", "الشعار")} defaultValue={d?.logoUrl} folder={`developers/${d?.id ?? "new"}`} hint={t("PNG or SVG with a transparent background if possible", "PNG أو SVG بخلفية شفافة إن أمكن")} />
          <Row>
            <TextField
              name="brandColor"
              label={t("Primary colour", "اللون الأساسي")}
              hint={t("The colour of the price offers' cover and closing page, like #0B3A44. Empty: AqarArena's colours.", "لون غلاف عروض الأسعار وصفحة الختام، مثل #0B3A44. فاضي: ألوان AqarArena.")}
              defaultValue={d?.brandColor}
              placeholder="#0B3A44"
              dir="ltr"
            />
            <TextField
              name="accentColor"
              label={t("Accent colour", "اللون المميّز")}
              hint={t("The colour of headings and figures in the offer, like #C9A36B. Adjusted automatically if it isn't readable on the background.", "لون العناوين والأرقام في العرض، مثل #C9A36B. بيتعدّل تلقائي لو مش مقروء على الخلفية.")}
              defaultValue={d?.accentColor}
              placeholder="#C9A36B"
              dir="ltr"
            />
          </Row>
          <Row>
            <TextArea name="aboutAr" label={t("About (Arabic)", "نبذة بالعربية")} defaultValue={d?.aboutAr} rows={4} />
            <TextArea name="aboutEn" label={t("About (English)", "نبذة بالإنجليزية")} defaultValue={d?.aboutEn} rows={4} dir="ltr" />
          </Row>
          <Checkbox name="verified" label={t("Verified numbers (checked with the developer)", "أرقام موثّقة (تم التحقق منها مع المطور)")} defaultChecked={d?.verified} />
        </div>
      </Panel>
      <Panel title={t("Official contact numbers", "أرقام التواصل الرسمية")}>
        <div className="flex flex-col gap-4">
          <Row cols={3}>
            <TextField name="hotline" type="tel" label={t("Hotline", "الخط الساخن")} defaultValue={d?.hotline} placeholder="19xxx" />
            <TextField name="salesPhone" type="tel" label={t("Sales phone", "هاتف المبيعات")} defaultValue={d?.salesPhone} placeholder="+20 1xx xxx xxxx" />
            <TextField name="whatsapp" type="tel" label={t("WhatsApp", "واتساب")} defaultValue={d?.whatsapp} placeholder="+20 1xx xxx xxxx" />
          </Row>
          <Row>
            <TextField name="website" type="url" label={t("Website", "الموقع الإلكتروني")} defaultValue={d?.website} placeholder="https://" />
            <TextField name="email" type="email" label={t("Email", "البريد الإلكتروني")} defaultValue={d?.email} />
          </Row>
          <Row>
            <TextField name="hqAddressAr" label={t("Head office address (Arabic)", "عنوان المقر بالعربية")} defaultValue={d?.hqAddressAr} />
            <TextField name="hqAddressEn" label={t("Head office address (English)", "عنوان المقر بالإنجليزية")} defaultValue={d?.hqAddressEn} dir="ltr" />
          </Row>
        </div>
      </Panel>
    </AdminForm>
  );
}
