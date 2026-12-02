import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Media, MasterPlanZone, PaymentPlan, PlanStep, ProjectDistance, Typology, Unit } from "@/generated/prisma/client";
import { deleteProjectPart, deleteProjectUnits, saveDistance, saveMedia, savePaymentPlan, saveTypology, saveUnit, saveZone } from "@/app/admin/actions";
import type { FormState } from "@/lib/admin/form";
import { adminOptions, currencyName } from "@/lib/admin/labels";
import type { Locale } from "@/i18n/config";
import { UNITS_NOUN, countUi, moneyUi } from "@/lib/format";
import { formatSteps, stepsOf } from "@/lib/catalog/plan-steps";
import type { Currency } from "@/lib/property";
import { holdText, salesGoneNote, type HoldBadge } from "@/lib/sales/labels";
import { AddDetails } from "./add-details";
import { AdminForm, DeleteButton } from "./admin-form";
import { HoldConfirm } from "./hold-confirm";
import { ScheduleField } from "./schedule-field";
import { Checkbox, CheckboxGroup, Panel, Row, Select, TextArea, TextField } from "./fields";
import { isoDate } from "./project-form";
import { BulkMediaUpload, UploadField } from "./upload";
import { getT } from "@/i18n/server";

// The repeating parts of a project (unit types, payment plans, zones, media, distances).
// Each saved row is a collapsible form with its own Save and Delete; a blank form at the end adds one.

type Part = "typology" | "plan" | "zone" | "media" | "distance";
type Action = (prev: FormState, data: FormData) => Promise<FormState>;
const dec = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? undefined : v.toString());
/** An amount in the project's currency, or a dash. */
const money = (v: { toString(): string } | null | undefined, currency: Currency, locale: Locale) => (v ? moneyUi(Number(v), currency, locale) : "—");

async function PartList<T extends { id: string }>({
  projectId,
  part,
  title,
  addLabel,
  items,
  summary,
  fields,
  action,
  empty,
  extra,
  id,
  deleteText,
}: {
  projectId: string;
  part: Part;
  title: string;
  addLabel: string;
  items: T[];
  summary: (item: T) => ReactNode;
  fields: (item?: T) => ReactNode;
  action: Action;
  empty?: ReactNode;
  /** Shown above the saved rows (e.g. the bulk upload box). */
  extra?: ReactNode;
  id: string;
  /** The question before deleting an item (default: the button's own). */
  deleteText?: (item: T) => string | undefined;
}) {
  const t = await getT();
  return (
    <Panel title={`${title} (${items.length})`} id={id}>
      <div className="flex flex-col gap-3">
        {extra}
        {items.length === 0 && empty}
        {items.map((item) => (
          <details key={item.id} className="admin-item">
            <summary>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{summary(item)}</span>
              <span className="text-xs text-link">{t("Edit ▾", "تعديل ▾")}</span>
            </summary>
            <AdminForm action={action}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="projectId" value={projectId} />
              {fields(item)}
            </AdminForm>
            <div className="mt-3 flex justify-end">
              <DeleteButton action={deleteProjectPart} fields={{ id: item.id, projectId, part }} confirmText={deleteText?.(item)} />
            </div>
          </details>
        ))}
        <AddDetails startOpen={items.length === 0} label={addLabel}>
          <AdminForm action={action} submitLabel={t("Add", "إضافة")} resetOnSuccess>
            <input type="hidden" name="projectId" value={projectId} />
            {fields()}
          </AdminForm>
        </AddDetails>
      </div>
    </Panel>
  );
}

// ─── Unit types ─────────────────────────────────────────────────────────

/** With how many of the type's units have a confirmed AqarArena Sales sale (hold-service.ts confirmedSales). */
type SoldTypology = Typology & { sales: number };

export async function TypologyList({ projectId, items, currency }: { projectId: string; items: SoldTypology[]; currency: Currency }) {
  const t = await getT();
  return (
    <PartList
      id="typologies"
      projectId={projectId}
      part="typology"
      title={t("Unit models", "نماذج الوحدات")}
      addLabel={t("Add a model", "إضافة نموذج")}
      items={items}
      action={saveTypology}
      deleteText={(ty) => (ty.sales ? t(`Delete model ${ty.code} and its units permanently? ${salesGoneNote(ty.sales)}`, `حذف النموذج ${ty.code} ووحداته نهائي؟ ${salesGoneNote(ty.sales)}`) : undefined)}
      empty={<p className="text-sm text-danger">{t("Add at least one model with a price for the project to show on the site.", "أضف نموذجًا واحدًا على الأقل بسعر حتى يظهر المشروع على الموقع.")}</p>}
      summary={(ty) => (
        <>
          <strong dir="ltr">{ty.code}</strong>
          <span>{adminOptions(t).subTypes.find((o) => o.value === ty.subType)?.label.split(" (")[0]}</span>
          <span className="text-muted">{Number(ty.buaM2)} {t("m²", "م²")}</span>
          {ty.bedrooms !== null && <span className="text-muted">{ty.bedrooms} {t("bedrooms", "غرف")}</span>}
          <span>{money(ty.priceFrom, currency, t.locale)}</span>
        </>
      )}
      fields={(ty) => (
        <>
          <Row cols={4}>
            <TextField name="code" label={t("Code *", "الكود *")} defaultValue={ty?.code} dir="ltr" placeholder="A-150" hint={t("Unique within the project", "فريد داخل المشروع")} />
            <Select name="category" label={t("Category *", "الفئة *")} defaultValue={ty?.category ?? "RESIDENTIAL"} options={adminOptions(t).categories} />
            <Select name="subType" label={t("Type *", "النوع *")} defaultValue={ty?.subType ?? "APARTMENT"} options={adminOptions(t).subTypes} />
            <Select name="finishing" label={t("Finishing *", "التشطيب *")} defaultValue={ty?.finishing ?? "CORE_AND_SHELL"} options={adminOptions(t).finishing} />
          </Row>
          <Row cols={4}>
            <TextField name="buaM2" type="number" label={t("BUA (m²) *", "المساحة BUA (م²) *")} defaultValue={dec(ty?.buaM2)} />
            <TextField name="priceFrom" type="number" label={t(`Price from (${currencyName(t, currency)}) *`, `السعر يبدأ من (${currencyName(t, currency)}) *`)} defaultValue={dec(ty?.priceFrom)} />
            <TextField name="bedrooms" type="number" label={t("Bedrooms", "غرف النوم")} defaultValue={ty?.bedrooms} />
            <TextField name="bathrooms" type="number" label={t("Bathrooms", "الحمامات")} defaultValue={ty?.bathrooms} />
          </Row>
          <Row cols={4}>
            <TextField name="gardenM2" type="number" label={t("Garden (m²)", "حديقة (م²)")} defaultValue={dec(ty?.gardenM2)} />
            <TextField name="roofM2" type="number" label={t("Roof (m²)", "روف (م²)")} defaultValue={dec(ty?.roofM2)} />
            <TextField name="nameAr" label={t("Model name (Arabic)", "اسم النموذج بالعربية")} defaultValue={ty?.nameAr} />
            <TextField name="nameEn" label={t("Model name (English)", "اسم النموذج بالإنجليزية")} defaultValue={ty?.nameEn} dir="ltr" />
          </Row>
        </>
      )}
    />
  );
}

// ─── Units ──────────────────────────────────────────────────────────────

/** A unit with its live AqarArena Sales hold, if any. */
type HeldUnit = Unit & { holds: HoldBadge[]; _count: { holds: number } };

const AVAILABILITY_BADGE = { AVAILABLE: "admin-badge", RESERVED: "admin-badge-off", SOLD: "admin-badge-off" } as const;

/**
 * The project's units as a plain table with one form open at a time. (A form for every unit made
 * the page slow to open once a project had a few dozen.) "تعديل" reopens the page with that
 * unit's form; long lists come from the Excel import.
 */
export async function UnitList({
  projectId,
  items,
  total,
  typologies,
  editing,
  heldTotal = 0,
  soldTotal = 0,
  currency,
  zones,
}: {
  projectId: string;
  /** With each unit's live AqarArena Sales hold, if any (hold-service.ts projectUnitHolds). */
  items: HeldUnit[];
  total: number;
  typologies: Typology[];
  /** The unit picked with "تعديل" (?unit=…), if any. */
  editing?: HeldUnit | null;
  /** How many live holds the project's units have in all (the list shows only the first units). */
  heldTotal?: number;
  /** Confirmed AqarArena Sales sales on the project's units: deleting the units takes them off the activity page. */
  soldTotal?: number;
  currency: Currency;
  /** The project's master-plan zones, a unit's place on the plan. */
  zones: MasterPlanZone[];
}) {
  const t = await getT();
  if (typologies.length === 0) return null;
  const typologyOptions = typologies.map((ty) => ({ value: ty.id, label: ty.code }));
  const code = new Map(typologies.map((ty) => [ty.id, ty.code]));
  const zoneShort = new Map(zones.map((z) => [z.id, z.shortAr]));
  const page = `/admin/projects/${projectId}`;
  const name = (u: Unit) => [u.building, u.unitNumber].filter(Boolean).join(" · ");
  const editingHold = editing ? holdText(editing.holds[0], t) : undefined;
  const editingSales = editing?._count.holds ?? 0;
  const fields = (u?: Unit) => (
    <>
      <Row cols={4}>
        <Select name="typologyId" label={t("Model *", "النموذج *")} defaultValue={u?.typologyId ?? typologyOptions[0]?.value} options={typologyOptions} />
        <TextField name="unitNumber" label={t("Unit number *", "رقم الوحدة *")} defaultValue={u?.unitNumber} dir="ltr" placeholder="301" />
        <TextField name="building" label={t("Building", "المبنى")} defaultValue={u?.building} dir="ltr" placeholder="B1" />
        <TextField name="floor" type="number" label={t("Floor", "الدور")} defaultValue={u?.floor} hint={t("0 = ground", "0 = أرضي")} />
      </Row>
      <Row cols={4}>
        <Select name="availability" label={t("Status *", "الحالة *")} defaultValue={u?.availability ?? "AVAILABLE"} options={adminOptions(t).availability} />
        <TextField name="price" type="number" label={t(`Unit price (${currencyName(t, currency)})`, `سعر الوحدة (${currencyName(t, currency)})`)} defaultValue={dec(u?.price)} hint={t("Empty = the model's price only", "فاضي = سعر النموذج بس")} />
        <Select name="view" label={t("View", "الإطلالة")} emptyLabel="—" defaultValue={u?.view} options={adminOptions(t).unitViews} />
        <Select name="orientation" label={t("Orientation", "الاتجاه")} emptyLabel="—" defaultValue={u?.orientation} options={adminOptions(t).orientations} />
      </Row>
      {zones.length > 0 && (
        <Row>
          <Select
            name="zoneId"
            label={t("Place on the master plan", "مكانها على الماستر بلان")}
            emptyLabel="—"
            defaultValue={u?.zoneId}
            options={zones.map((z) => ({ value: z.id, label: nameIn(t, z.nameAr, z.nameEn) }))}
            hint={t("Marked on price offers and the unit page in Sales", "بيتعلّم على عروض الأسعار وصفحة الوحدة في Sales")}
          />
        </Row>
      )}
    </>
  );

  return (
    <Panel title={t(`Units (${total})`, `الوحدات (${total})`)} id="units">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p>
            {t("Optional: unit statuses show to the developer's sales team in AqarArena Sales, not on the site. For long lists use the \"Units\" sheet in", "اختياري: حالة الوحدات بتظهر لفريق مبيعات المطور في AqarArena Sales، مش على الموقع. للقوايم الطويلة استخدم شيت «الوحدات» في")} <Link href="/admin/import">{t("Excel import", "استيراد Excel")}</Link>.
            {total > items.length && t(` Showing the first ${items.length} units of ${total} here.`, ` معروض هنا أول ${items.length} وحدة من ${total}.`)}
          </p>
          {total > 0 && (
            <DeleteButton
              action={deleteProjectUnits}
              fields={{ id: projectId }}
              label={t("Delete all units", "حذف كل الوحدات")}
              confirmText={t(`Delete all the project's units (${total})?`, `حذف كل وحدات المشروع (${total})؟`) + (heldTotal ? " " + t(`${countUi(heldTotal, UNITS_NOUN, t.locale)} have a temporary hold in AqarArena Sales, and those holds will be removed with the units.`, `فيه ${countUi(heldTotal, UNITS_NOUN, t.locale)} عليها حجز مؤقت في AqarArena Sales، والحجوزات دي هتتشال مع الوحدات.`) : "") + (soldTotal ? ` ${salesGoneNote(soldTotal, t)}` : "")}
            />
          )}
        </div>

        {editing && (
          // Keyed by unit, so picking another one starts from its own values.
          <details key={editing.id} className="admin-item" open>
            <summary>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong>{t("Edit the unit", "تعديل الوحدة")}</strong>
                <span dir="ltr">{name(editing)}</span>
              </span>
            </summary>
            {editingHold && <p className="mb-3 text-sm text-brass-dark">{t("Temporarily held for", "محجوزة مؤقتًا لـ")} {editingHold} {t("in AqarArena Sales", "في AqarArena Sales")}</p>}
            <HoldConfirm message={editingHold && t(`This unit is temporarily held for ${editingHold} in AqarArena Sales. If you change its status to anything but "Available" the hold is cancelled. Save?`, `الوحدة دي محجوزة مؤقتًا لـ ${editingHold} في AqarArena Sales. لو غيّرت حالتها لغير «متاحة» الحجز هيتلغي. تحفظ؟`)}>
              <AdminForm action={saveUnit}>
                <input type="hidden" name="id" value={editing.id} />
                <input type="hidden" name="projectId" value={projectId} />
                {fields(editing)}
              </AdminForm>
            </HoldConfirm>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Link href={`${page}#units`} className="text-sm">
                {t("Close", "إغلاق")}
              </Link>
              <DeleteButton
                action={deleteProjectPart}
                fields={{ id: editing.id, projectId, part: "unit" }}
                confirmText={
                  editingHold || editingSales
                    ? (editingHold ? t(`This unit is temporarily held for ${editingHold} in AqarArena Sales. If it is deleted, the hold goes with it. `, `الوحدة دي محجوزة مؤقتًا لـ ${editingHold} في AqarArena Sales. لو اتحذفت، الحجز اللي عليها هيتشال معاها. `) : "") +
                      (editingSales ? `${salesGoneNote(editingSales, t)} ` : "") +
                      t("Delete it permanently?", "تحذفها نهائي؟")
                    : undefined
                }
              />
            </div>
          </details>
        )}

        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("Unit", "الوحدة")}</th>
                  <th>{t("Model", "النموذج")}</th>
                  <th>{t("Floor", "الدور")}</th>
                  <th>{t("Price", "السعر")}</th>
                  <th>{t("Status", "الحالة")}</th>
                  <th>
                    <span className="sr-only">{t("Edit", "تعديل")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((u) => (
                  <tr key={u.id}>
                    <td className="font-medium">
                      <span dir="ltr">{name(u)}</span>
                    </td>
                    <td>
                      <span dir="ltr">{code.get(u.typologyId)}</span>
                    </td>
                    <td>
                      {u.floor === null ? "—" : u.floor === 0 ? t("Ground", "أرضي") : u.floor}
                      {u.zoneId && zoneShort.has(u.zoneId) && <span className="block text-xs text-muted">{zoneShort.get(u.zoneId)}</span>}
                    </td>
                    <td>{money(u.price, currency, t.locale)}</td>
                    <td>
                      <span className={AVAILABILITY_BADGE[u.availability]}>{adminOptions(t).availability.find((o) => o.value === u.availability)?.label}</span>
                      {u.holds[0] && (
                        <span className="mt-1 flex w-fit items-center rounded-full border border-brass px-2.5 py-0.5 text-xs text-brass-dark">{t("Temporary hold:", "حجز مؤقت:")} {holdText(u.holds[0], t)}</span>
                      )}
                    </td>
                    <td>
                      <Link href={`${page}?unit=${u.id}#units`}>{t("Edit", "تعديل")}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <AddDetails startOpen={total === 0} label={t("Add a unit", "إضافة وحدة")}>
          <AdminForm action={saveUnit} submitLabel={t("Add", "إضافة")} resetOnSuccess>
            <input type="hidden" name="projectId" value={projectId} />
            {fields()}
          </AdminForm>
        </AddDetails>
      </div>
    </Panel>
  );
}

// ─── Payment plans ──────────────────────────────────────────────────────

export async function PaymentPlanList({
  projectId,
  items,
  typologies,
  currency,
}: {
  projectId: string;
  items: (PaymentPlan & { steps: PlanStep[] })[];
  typologies: Typology[];
  currency: Currency;
}) {
  const t = await getT();
  const typologyOptions = typologies.map((ty) => ({ value: ty.id, label: ty.code }));
  return (
    <PartList
      id="plans"
      projectId={projectId}
      part="plan"
      title={t("Payment plans", "أنظمة السداد")}
      addLabel={t("Add a payment plan", "إضافة نظام سداد")}
      items={items}
      action={savePaymentPlan}
      summary={(p) => (
        <>
          <strong>{nameIn(t, p.nameAr, p.nameEn) || t(`${Number(p.downPaymentPct)}% down payment`, `${Number(p.downPaymentPct)}% مقدم`)}</strong>
          <span className="text-muted">
            {Number(p.downPaymentPct)}{t("% down payment ·", "% مقدم ·")} {p.years === 0 ? t("cash", "كاش") : t(`${p.years} years`, `${p.years} سنوات`)}
          </span>
          {p.steps.length > 0 && <span className="admin-badge">{t("Custom schedule", "جدول مخصص")}</span>}
          {!p.isActive && <span className="admin-badge-off">{t("Off", "متوقف")}</span>}
        </>
      )}
      fields={(p) => (
        <>
          <Row cols={4}>
            <TextField name="downPaymentPct" type="number" label={t("Down payment %", "المقدم %")} defaultValue={dec(p?.downPaymentPct)} hint={t("Required when there is no custom schedule", "مطلوب لو مفيش جدول مخصص")} />
            <TextField name="years" type="number" label={t("Number of years", "عدد السنوات")} defaultValue={p?.years} hint={t("0 = cash. Required when there is no custom schedule", "0 = كاش. مطلوب لو مفيش جدول مخصص")} />
            <Select name="frequency" label={t("Instalments", "الأقساط")} defaultValue={p?.frequency ?? "QUARTERLY"} options={adminOptions(t).frequency} hint={t("Calculated from the custom schedule if there is one", "بيتحسب من الجدول المخصص لو فيه")} />
            <TextField name="deliveryPaymentPct" type="number" label={t("Delivery payment %", "دفعة الاستلام %")} defaultValue={dec(p?.deliveryPaymentPct)} />
          </Row>
          <ScheduleField name="steps" defaultValue={p ? formatSteps(stepsOf(p.steps), t("maintenance", "صيانة")) : ""} />
          <Row cols={4}>
            <TextField name="cashDiscountPct" type="number" label={t("Cash discount %", "خصم الكاش %")} defaultValue={dec(p?.cashDiscountPct)} />
            <TextField name="maintenancePct" type="number" label={t("Maintenance deposit %", "وديعة الصيانة %")} defaultValue={dec(p?.maintenancePct)} />
            <TextField name="garageFee" type="number" label={t(`Garage (${currencyName(t, currency)})`, `الجراج (${currencyName(t, currency)})`)} defaultValue={dec(p?.garageFee)} />
            <TextField name="clubFee" type="number" label={t(`Club (${currencyName(t, currency)})`, `النادي (${currencyName(t, currency)})`)} defaultValue={dec(p?.clubFee)} />
          </Row>
          <Row cols={4}>
            <TextField name="nameAr" label={t("Plan name (Arabic)", "اسم النظام بالعربية")} defaultValue={p?.nameAr} placeholder="10% مقدم على 8 سنوات" /* i18n-skip: example in the Arabic field */ />
            <TextField name="nameEn" label={t("Plan name (English)", "اسم النظام بالإنجليزية")} defaultValue={p?.nameEn} dir="ltr" />
            <TextField name="validUntil" type="date" label={t("Valid until", "ساري حتى")} defaultValue={isoDate(p?.validUntil)} />
            <Select name="typologyId" label={t("Applies to one model", "يخص نموذجًا معينًا")} emptyLabel={t("All models", "كل النماذج")} defaultValue={p?.typologyId} options={typologyOptions} />
          </Row>
          <Checkbox name="isActive" label={t("Active plan (shown on the site)", "نظام فعّال (يظهر على الموقع)")} defaultChecked={p ? p.isActive : true} />
        </>
      )}
    />
  );
}

// ─── Master-plan zones ──────────────────────────────────────────────────

export async function ZoneList({ projectId, items }: { projectId: string; items: MasterPlanZone[] }) {
  const t = await getT();
  return (
    <PartList
      id="zones"
      projectId={projectId}
      part="zone"
      title={t("Master plan zones", "مناطق الماستر بلان")}
      addLabel={t("Add a zone to the master plan", "إضافة منطقة على الماستر بلان")}
      items={items}
      action={saveZone}
      summary={(z) => (
        <>
          <strong>{z.shortAr}</strong>
          <span>{nameIn(t, z.nameAr, z.nameEn)}</span>
          <span className="text-muted">{adminOptions(t).zoneKinds.find((o) => o.value === z.kind)?.label.split(" (")[0]}</span>
        </>
      )}
      fields={(z) => (
        <>
          <Row cols={4}>
            <Select name="kind" label={t("Type *", "النوع *")} defaultValue={z?.kind ?? "RESIDENTIAL"} options={adminOptions(t).zoneKinds} />
            <TextField name="shortAr" label={t("Short symbol (Arabic) *", "رمز قصير بالعربية *")} defaultValue={z?.shortAr} placeholder="R1" />
            <TextField name="shortEn" label={t("Short symbol (English) *", "رمز قصير بالإنجليزية *")} defaultValue={z?.shortEn} dir="ltr" placeholder="R1" />
            <TextField name="sortOrder" type="number" label={t("Order", "الترتيب")} defaultValue={z?.sortOrder} />
          </Row>
          <Row cols={4}>
            <TextField name="nameAr" label={t("Name in Arabic *", "الاسم بالعربية *")} defaultValue={z?.nameAr} />
            <TextField name="nameEn" label={t("Name in English *", "الاسم بالإنجليزية *")} defaultValue={z?.nameEn} dir="ltr" />
            <TextField name="phaseAr" label={t("Phase (Arabic)", "المرحلة بالعربية")} defaultValue={z?.phaseAr} />
            <TextField name="phaseEn" label={t("Phase (English)", "المرحلة بالإنجليزية")} defaultValue={z?.phaseEn} dir="ltr" />
          </Row>
          <Row>
            <TextArea name="descriptionAr" label={t("Description (Arabic)", "الوصف بالعربية")} defaultValue={z?.descriptionAr} rows={2} />
            <TextArea name="descriptionEn" label={t("Description (English)", "الوصف بالإنجليزية")} defaultValue={z?.descriptionEn} rows={2} dir="ltr" />
          </Row>
          <Row cols={3}>
            <TextField name="areaFeddan" type="number" label={t("Area (feddan)", "المساحة (فدان)")} defaultValue={dec(z?.areaFeddan)} />
            <TextField name="buildingsCount" type="number" label={t("Number of buildings", "عدد المباني")} defaultValue={z?.buildingsCount} />
            <TextField name="unitsCount" type="number" label={t("Number of units", "عدد الوحدات")} defaultValue={z?.unitsCount} />
          </Row>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t("Place on the master plan image (percent of its width and height, from the top left)", "المكان على صورة الماستر بلان (نسبة مئوية من العرض والارتفاع، من أعلى اليسار)")}</legend>
            <Row cols={4}>
              <TextField name="xPct" type="number" label={t("From the left % *", "من اليسار % *")} defaultValue={dec(z?.xPct)} />
              <TextField name="yPct" type="number" label={t("From the top % *", "من الأعلى % *")} defaultValue={dec(z?.yPct)} />
              <TextField name="widthPct" type="number" label={t("Width % *", "العرض % *")} defaultValue={dec(z?.widthPct)} />
              <TextField name="heightPct" type="number" label={t("Height % *", "الارتفاع % *")} defaultValue={dec(z?.heightPct)} />
            </Row>
          </fieldset>
          <CheckboxGroup name="unitSubTypes" label={t("Unit types in the zone", "أنواع الوحدات في المنطقة")} options={adminOptions(t).subTypes} defaultValues={z?.unitSubTypes} />
        </>
      )}
    />
  );
}

// ─── Media ──────────────────────────────────────────────────────────────

export async function MediaList({ projectId, items, typologies }: { projectId: string; items: Media[]; typologies: Typology[] }) {
  const t = await getT();
  const types = typologies.map((ty) => ({ value: ty.id, label: `${ty.code}${nameIn(t, ty.nameAr, ty.nameEn) ? ` · ${nameIn(t, ty.nameAr, ty.nameEn)}` : ""}` }));
  const code = new Map(typologies.map((ty) => [ty.id, ty.code]));
  return (
    <PartList
      id="media"
      projectId={projectId}
      part="media"
      title={t("Photos and files", "الصور والملفات")}
      addLabel={t("Add a photo or file", "إضافة صورة أو ملف")}
      items={items}
      action={saveMedia}
      extra={
        <BulkMediaUpload
          projectId={projectId}
          folder={`projects/${projectId}`}
          kinds={adminOptions(t).mediaKinds.filter((k) => ["IMAGE", "FLOOR_PLAN_2D", "MASTER_PLAN", "LAYOUT_SKETCH", "BROCHURE", "VIDEO"].includes(k.value))}
          groups={adminOptions(t).photoGroups}
          types={types}
        />
      }
      summary={(m) => (
        <>
          <strong>{adminOptions(t).mediaKinds.find((o) => o.value === m.kind)?.label.split(" (")[0]}</strong>
          {m.typologyId && code.has(m.typologyId) && (
            <span className="admin-badge">
              {/* One flex item, so the space between the words stays. */}
              <span>
                {t("model", "نموذج")} <bdi>{code.get(m.typologyId)}</bdi>
              </span>
            </span>
          )}
          {m.group && <span className="admin-badge">{adminOptions(t).photoGroups.find((o) => o.value === m.group)?.label.split(" (")[0]}</span>}
          <span className="max-w-xs truncate text-xs text-muted" dir="ltr">
            {m.url}
          </span>
        </>
      )}
      fields={(m) => (
        <>
          <Row cols={4}>
            <Select name="kind" label={t("Type *", "النوع *")} defaultValue={m?.kind ?? "IMAGE"} options={adminOptions(t).mediaKinds} />
            <Select name="typologyId" label={t("Model", "النموذج")} emptyLabel={t("— Whole project —", "— للمشروع كله —")} defaultValue={m?.typologyId} options={types} hint={t("For floor plans and layout sketches only", "للمسقط ورسم التوزيع بس")} />
            <Select name="group" label={t("Photo tab", "تبويب الصورة")} emptyLabel={t("— Photos only —", "— للصور فقط —")} defaultValue={m?.group} options={adminOptions(t).photoGroups} />
            <TextField name="sortOrder" type="number" label={t("Order", "الترتيب")} defaultValue={m?.sortOrder} />
          </Row>
          <UploadField
            name="url"
            label={t("File *", "الملف *")}
            defaultValue={m?.url}
            folder={`projects/${projectId}`}
            accept="image/*,application/pdf,video/mp4,video/webm"
            hint={t("Upload from your device or paste a direct link to the image or PDF", "ارفع من جهازك أو الصق رابطًا مباشرًا للصورة أو ملف PDF")}
          />
          <Row>
            <TextField name="captionAr" label={t("Caption (Arabic)", "التعليق بالعربية")} defaultValue={m?.captionAr} />
            <TextField name="captionEn" label={t("Caption (English)", "التعليق بالإنجليزية")} defaultValue={m?.captionEn} dir="ltr" />
          </Row>
        </>
      )}
    />
  );
}

// ─── Distances ──────────────────────────────────────────────────────────

export async function DistanceList({ projectId, items }: { projectId: string; items: ProjectDistance[] }) {
  const t = await getT();
  return (
    <PartList
      id="distances"
      projectId={projectId}
      part="distance"
      title={t("Distances", "المسافات")}
      addLabel={t("Add a distance", "إضافة مسافة")}
      items={items}
      action={saveDistance}
      summary={(d) => (
        <>
          <strong>{d.placeAr}</strong>
          <span className="text-muted">{d.minutes} {t("min", "دقيقة")}</span>
        </>
      )}
      fields={(d) => (
        <Row cols={4}>
          <TextField name="placeAr" label={t("Place (Arabic) *", "المكان بالعربية *")} defaultValue={d?.placeAr} placeholder="الطريق الدائري" /* i18n-skip: example in the Arabic field */ />
          <TextField name="placeEn" label={t("Place (English) *", "المكان بالإنجليزية *")} defaultValue={d?.placeEn} dir="ltr" placeholder="Ring Road" />
          <TextField name="minutes" type="number" label={t("Minutes by car *", "الدقائق بالسيارة *")} defaultValue={d?.minutes} />
          <TextField name="sortOrder" type="number" label={t("Order", "الترتيب")} defaultValue={d?.sortOrder} />
        </Row>
      )}
    />
  );
}
