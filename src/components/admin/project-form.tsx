import type { Area, Developer, Project } from "@/generated/prisma/client";
import { saveProject, saveArea } from "@/app/admin/actions";
import { adminOptions } from "@/lib/admin/labels";
import { landFeddanOf } from "@/lib/admin/readers";
import { AdminForm } from "./admin-form";
import { Checkbox, CheckboxGroup, Panel, Row, Select, TextArea, TextField } from "./fields";
import { UploadField } from "./upload";
import { getT } from "@/i18n/server";
import { nameIn } from "@/i18n/ui";

export const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : undefined);
const dec = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? undefined : v.toString());

export async function ProjectForm({
  project,
  developers,
  areas,
  defaultDeveloperId,
}: {
  project?: Project;
  developers: Pick<Developer, "id" | "nameAr" | "nameEn">[];
  areas: Pick<Area, "id" | "nameAr" | "nameEn">[];
  defaultDeveloperId?: string;
}) {
  const t = await getT();
  const p = project;
  const landFeddan = p?.landAreaM2 ? landFeddanOf(Number(p.landAreaM2)) : undefined;

  return (
    <AdminForm action={saveProject} submitLabel={p ? t("Save changes", "حفظ التعديلات") : t("Create project", "إنشاء المشروع")}>
      {p && <input type="hidden" name="id" value={p.id} />}

      <Panel title={t("Basic details", "البيانات الأساسية")}>
        <div className="flex flex-col gap-4">
          <Row>
            <TextField name="nameAr" label={t("Project name (Arabic) *", "اسم المشروع بالعربية *")} defaultValue={p?.nameAr} required />
            <TextField name="nameEn" label={t("Project name (English) *", "اسم المشروع بالإنجليزية *")} defaultValue={p?.nameEn} required dir="ltr" />
          </Row>
          <Row cols={3}>
            <Select
              name="developerId"
              label={t("Developer *", "المطور *")}
              emptyLabel={t("— Choose —", "— اختر —")}
              defaultValue={p?.developerId ?? defaultDeveloperId}
              options={developers.map((d) => ({ value: d.id, label: nameIn(t, d.nameAr, d.nameEn) }))}
            />
            <Select
              name="areaId"
              label={t("Area *", "المنطقة *")}
              emptyLabel={t("— Choose —", "— اختر —")}
              defaultValue={p?.areaId}
              options={areas.map((a) => ({ value: a.id, label: nameIn(t, a.nameAr, a.nameEn) }))}
              hint={t("Area not listed? Add it below.", "منطقة غير موجودة؟ أضفها من الأسفل.")}
            />
            <TextField name="slug" label={t("Short link", "الرابط المختصر")} defaultValue={p?.slug} dir="ltr" hint={t("Made from the English name if left empty.", "يُنشأ من الاسم الإنجليزي إن تُرك فارغًا.")} />
          </Row>
          <Row>
            <TextField name="districtAr" label={t("District (Arabic)", "الحي بالعربية")} defaultValue={p?.districtAr} placeholder="التجمع الخامس" /* i18n-skip: example in the Arabic field */ />
            <TextField name="districtEn" label={t("District (English)", "الحي بالإنجليزية")} defaultValue={p?.districtEn} dir="ltr" placeholder="Fifth Settlement" />
          </Row>
          <Row>
            <TextArea name="descriptionAr" label={t("Description (Arabic)", "الوصف بالعربية")} defaultValue={p?.descriptionAr} rows={4} />
            <TextArea name="descriptionEn" label={t("Description (English)", "الوصف بالإنجليزية")} defaultValue={p?.descriptionEn} rows={4} dir="ltr" />
          </Row>
          <CheckboxGroup name="categories" label={t("Property categories", "أنواع المساحات")} options={adminOptions(t).categories} defaultValues={p?.categories} />
        </div>
      </Panel>

      <Panel title={t("Status and dates", "الحالة والمواعيد")}>
        <div className="flex flex-col gap-4">
          <Row cols={4}>
            <Select name="status" label={t("Status *", "الحالة *")} defaultValue={p?.status ?? "LAUNCH"} options={adminOptions(t).status} />
            <TextField name="launchDate" type="date" label={t("Launch date", "تاريخ الإطلاق")} defaultValue={isoDate(p?.launchDate)} />
            <TextField name="deliveryDate" type="date" label={t("Delivery date *", "موعد التسليم *")} defaultValue={isoDate(p?.deliveryDate)} required />
            <TextField name="progressPct" type="number" label={t("Construction progress %", "نسبة الإنشاء %")} defaultValue={p?.progressPct} />
          </Row>
          <Row cols={4}>
            <Select
              name="currency"
              label={t("Currency *", "العملة *")}
              defaultValue={p?.currency ?? "EGP"}
              options={adminOptions(t).currency}
              hint={t("All the project's prices, plans and offers use this currency. Changing it doesn't convert the numbers.", "كل أسعار المشروع وخططه وعروضه بالعملة دي. تغييرها مش بيحوّل الأرقام.")}
            />
            <TextField name="bookingFee" type="number" label={t("Booking amount (project currency)", "مبلغ الحجز (بعملة المشروع)")} defaultValue={dec(p?.bookingFee)} hint={t("The booking deposit at launch", "مبلغ جدية الحجز عند الإطلاق")} />
            <TextField
              name="pricesUpdatedAt"
              type="date"
              label={t("Prices last updated", "آخر تحديث للأسعار")}
              defaultValue={isoDate(p?.pricesUpdatedAt)}
              hint={t("Set to today automatically when models or payment plans change", "يُضبط تلقائيًا على اليوم عند تعديل النماذج أو أنظمة السداد")}
            />
          </Row>
        </div>
      </Panel>

      <Panel title={t("Land and location", "المساحة والموقع")}>
        <div className="flex flex-col gap-4">
          <Row cols={3}>
            <TextField name="landFeddan" type="number" label={t("Land area (feddan)", "مساحة الأرض (فدان)")} defaultValue={landFeddan} />
            <TextField name="footprintPct" type="number" label={t("Built-up share %", "نسبة المباني %")} defaultValue={dec(p?.footprintPct)} hint={t("The rest is green and open space", "الباقي مساحات خضراء ومفتوحة")} />
            <TextField name="unitsCount" type="number" label={t("Number of units", "عدد الوحدات")} defaultValue={p?.unitsCount} />
          </Row>
          <UploadField
            name="masterPlanUrl"
            label={t("Master plan image", "صورة الماستر بلان")}
            defaultValue={p?.masterPlanUrl}
            folder={`projects/${p?.id ?? "new"}`}
            plan
            hint={t("A clear, high-quality image (kept up to 4000 px)", "صورة واضحة بجودة عالية (تُحفظ حتى 4000 بكسل)")}
          />
          <Row cols={4}>
            <TextField name="latitude" type="number" label={t("Latitude", "خط العرض")} defaultValue={dec(p?.latitude)} placeholder="30.0300" hint={t("From Google Maps: right-click the location", "من خرائط جوجل: كليك يمين على الموقع")} />
            <TextField name="longitude" type="number" label={t("Longitude", "خط الطول")} defaultValue={dec(p?.longitude)} placeholder="31.4700" />
          </Row>
          <CheckboxGroup name="amenities" label={t("Amenities", "الخدمات")} options={adminOptions(t).amenities} defaultValues={p?.amenities} />
        </div>
      </Panel>

      <Panel title={t("Publishing", "النشر")}>
        <div className="flex flex-wrap gap-6">
          <Checkbox name="published" label={t("Published on the site", "منشور على الموقع")} defaultChecked={p?.published} />
          <Checkbox name="isFeatured" label={t("Featured project (shown on the home page)", "مشروع مميز (يظهر في الرئيسية)")} defaultChecked={p?.isFeatured} />
        </div>
        <p className="mt-3 text-xs text-muted">{t("The project shows on the site only when it is published and has at least one unit model with a price.", "لا يظهر المشروع على الموقع إلا إذا كان منشورًا وله نموذج وحدة واحد على الأقل بسعر.")}</p>
      </Panel>
    </AdminForm>
  );
}

/** Small inline form to add an area (Area table) without leaving the page. */
export async function NewAreaForm() {
  const t = await getT();
  return (
    <details className="admin-panel">
      <summary className="cursor-pointer font-medium">{t("+ Add a new area", "+ إضافة منطقة جديدة")}</summary>
      <div className="mt-4">
        <AdminForm action={saveArea} submitLabel={t("Add the area", "إضافة المنطقة")} resetOnSuccess>
          <Row cols={3}>
            <TextField name="nameAr" label={t("Name in Arabic *", "الاسم بالعربية *")} />
            <TextField name="nameEn" label={t("Name in English *", "الاسم بالإنجليزية *")} dir="ltr" />
            <TextField name="slug" label={t("Short link", "الرابط المختصر")} dir="ltr" hint={t("For example: new-cairo", "مثل: new-cairo")} />
          </Row>
          <p className="text-xs text-muted">
            {t("Note: the site's area pages currently show only the main list (New Cairo, Sheikh Zayed, the Capital…). Projects in a new area appear in lists and on the map, but count under \"New Cairo\" on the area pages until the area is added to the site.", "ملاحظة: صفحات المناطق في الموقع تعرض حاليًا القائمة الأساسية فقط (القاهرة الجديدة، الشيخ زايد، العاصمة…). المشروعات في منطقة جديدة تظهر في القوائم والخريطة، لكن تُحسب ضمن «القاهرة الجديدة» في صفحات المناطق حتى تُضاف المنطقة للموقع.")}
          </p>
        </AdminForm>
      </div>
    </details>
  );
}
