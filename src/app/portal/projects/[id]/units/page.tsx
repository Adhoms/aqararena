import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Unit } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { adminOptions, currencyName } from "@/lib/admin/labels";
import { HOURS_NOUN, UNITS_NOUN, formatCountUi, countUi, moneyUi } from "@/lib/format";
import { requireAccount } from "@/lib/portal/session";
import { confirmedSales, projectLiveHoldCount, projectUnitHolds } from "@/lib/sales/hold-service";
import { HOLD_HOURS_MAX, HOLD_HOURS_MIN } from "@/lib/sales/holds";
import { holdText, salesGoneNote } from "@/lib/sales/labels";
import { PortalShell } from "@/components/portal/portal-shell";
import { UnitStatusSelect } from "@/components/portal/unit-status";
import { UnitsImport } from "@/components/portal/units-import";
import { AdminForm, DeleteButton } from "@/components/admin/admin-form";
import { HoldConfirm } from "@/components/admin/hold-confirm";
import { Panel, Row, Select, TextField } from "@/components/admin/fields";
import { deletePortalUnit, saveProjectHoldHours, savePortalUnit } from "../../../unit-actions";
import { getT } from "@/i18n/server";

const UNITS_SHOWN = 500;
const dec = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? undefined : v.toString());

// A developer's units for one project: status, price, building and floor. Changes here go live
// to the sales team at once (within the rules in app/portal/unit-actions.ts).
export default async function PortalUnitsPage({ params, searchParams }: PageProps<"/portal/projects/[id]/units">) {
  const t = await getT();
  const me = await requireAccount();
  const salesOn = me.developer.salesEnabled;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const project = await db.project.findFirst({
    where: { id, developerId: me.developerId },
    select: {
      id: true,
      nameAr: true, nameEn: true,
      slug: true,
      published: true,
      holdHours: true,
      currency: true,
      developer: { select: { holdHours: true } },
      typologies: { where: { priceFrom: { not: null } }, orderBy: { priceFrom: "asc" }, select: { id: true, code: true, nameAr: true, nameEn: true, priceFrom: true } },
      zones: { orderBy: { sortOrder: "asc" }, select: { id: true, nameAr: true, nameEn: true, shortAr: true } },
    },
  });
  if (!project) notFound();
  const unitId = typeof query.unit === "string" && /^[a-z0-9]{10,40}$/i.test(query.unit) ? query.unit : null;
  // Who holds which unit right now (AqarArena Sales), for the table and the edit form.
  const holds = projectUnitHolds(id);
  const [units, total, counts, editing, heldCount] = await Promise.all([
    db.unit.findMany({ where: { typology: { projectId: id } }, orderBy: [{ building: "asc" }, { floor: "asc" }, { unitNumber: "asc" }], take: UNITS_SHOWN, include: { holds } }),
    db.unit.count({ where: { typology: { projectId: id } } }),
    db.unit.groupBy({ by: ["availability"], where: { typology: { projectId: id } }, _count: { _all: true } }),
    unitId ? db.unit.findFirst({ where: { id: unitId, typology: { projectId: id } }, include: { holds, _count: { select: { holds: { where: confirmedSales } } } } }) : null,
    projectLiveHoldCount(id),
  ]);
  const editingHold = editing ? holdText(editing.holds[0], t) : undefined;
  const count = (a: string) => counts.find((c) => c.availability === a)?._count._all ?? 0;
  /** An amount in the project's currency, or a dash. */
  const money = (v: { toString(): string } | null) => (v ? moneyUi(Number(v), project.currency, t.locale) : "—");
  const code = new Map(project.typologies.map((ty) => [ty.id, ty.code]));
  const zoneShort = new Map(project.zones.map((z) => [z.id, z.shortAr]));
  const typeOptions = project.typologies.map((ty) => ({ value: ty.id, label: t(`${ty.code}${nameIn(t, ty.nameAr, ty.nameEn) ? ` · ${nameIn(t, ty.nameAr, ty.nameEn)}` : ""} (from ${money(ty.priceFrom)})`, `${ty.code}${nameIn(t, ty.nameAr, ty.nameEn) ? ` · ${nameIn(t, ty.nameAr, ty.nameEn)}` : ""} (يبدأ من ${money(ty.priceFrom)})`) }));
  const page = `/portal/projects/${project.id}/units`;
  const name = (u: Unit) => [u.building, u.unitNumber].filter(Boolean).join(" · ");

  const fields = (u?: Unit | null) => (
    <>
      <Row cols={4}>
        <Select name="typologyId" label={t("Model *", "النموذج *")} defaultValue={u?.typologyId ?? typeOptions[0]?.value} options={typeOptions} />
        <TextField name="unitNumber" label={t("Unit number *", "رقم الوحدة *")} defaultValue={u?.unitNumber} dir="ltr" placeholder="301" />
        <TextField name="building" label={t("Building", "المبنى")} defaultValue={u?.building} dir="ltr" placeholder="B1" />
        <TextField name="floor" type="number" label={t("Floor", "الدور")} defaultValue={u?.floor} hint={t("0 = ground", "0 = أرضي")} />
      </Row>
      <Row cols={4}>
        <Select name="availability" label={t("Status *", "الحالة *")} defaultValue={u?.availability ?? "AVAILABLE"} options={adminOptions(t).availability} />
        <TextField name="price" type="number" label={t(`Unit price (${currencyName(t, project.currency)})`, `سعر الوحدة (${currencyName(t, project.currency)})`)} defaultValue={dec(u?.price)} hint={t("Empty = the model's price. Can't be lower than the model's price", "فاضي = سعر النموذج. مايقلش عن سعر النموذج")} />
        <Select name="view" label={t("View", "الإطلالة")} emptyLabel="—" defaultValue={u?.view} options={adminOptions(t).unitViews} />
        <Select name="orientation" label={t("Orientation", "الاتجاه")} emptyLabel="—" defaultValue={u?.orientation} options={adminOptions(t).orientations} />
      </Row>
      {project.zones.length > 0 && (
        <Row>
          <Select
            name="zoneId"
            label={t("Place on the master plan", "مكانها على الماستر بلان")}
            emptyLabel="—"
            defaultValue={u?.zoneId}
            options={project.zones.map((z) => ({ value: z.id, label: nameIn(t, z.nameAr, z.nameEn) }))}
            hint={t("Marked on price offers and the unit page in Sales", "بيتعلّم على عروض الأسعار وصفحة الوحدة في Sales")}
          />
        </Row>
      )}
    </>
  );

  return (
    <PortalShell company={nameIn(t, me.developer.nameAr, me.developer.nameEn)} title={t(`Inventory: ${nameIn(t, project.nameAr, project.nameEn)}`, `المخزون: ${nameIn(t, project.nameAr, project.nameEn)}`)} back>
      <section className="admin-panel flex flex-col gap-2 text-sm">
        <p className="font-medium">{salesOn ? t("Changes here reach your sales team straight away", "التعديلات هنا بتوصل لفريق مبيعاتك على طول") : t("Unit inventory", "مخزون الوحدات")}</p>
        <p className="text-muted">
          {salesOn
            ? t("Unit status (available / reserved / sold) shows to your sales team in AqarArena Sales, not to visitors on the site.", "حالة الوحدات (متاحة / محجوزة / مباعة) بتظهر لفريق مبيعاتك في AqarArena Sales، مش للزوار على الموقع.")
            : t("Units aren't shown to visitors on the site. They show to your sales team once AqarArena Sales is turned on for your company.", "الوحدات مش بتظهر للزوار على الموقع. بتظهر لفريق مبيعاتك لما AqarArena Sales يتفعّل لشركتك.")}{" "}
          {t("Update the status as soon as a unit is sold or held. A unit's price can't be lower than the model's \"from\" price; to change the models or their prices, open the project's \"Edit\" from the home page.", "حدّث الحالة أول ما وحدة تتباع أو تتحجز. سعر الوحدة مايقدرش يقل عن سعر «يبدأ من» للنموذج، ولتغيير النماذج نفسها أو أسعارها افتح «تعديل» المشروع من الصفحة الرئيسية.")}
        </p>
        <p>
          {t("available", "متاحة")} <b>{formatCountUi(count("AVAILABLE"), t.locale)}</b>
          {heldCount > 0 && t(` (${countUi(heldCount, UNITS_NOUN, t.locale)} of them have a temporary hold for the sales team)`, ` (منها ${countUi(heldCount, UNITS_NOUN, t.locale)} عليها حجز مؤقت لفريق المبيعات)`)} {t("· reserved", "· محجوزة")} <b>{formatCountUi(count("RESERVED"), t.locale)}</b> {t("· sold", "· مباعة")}{" "}
          <b>{formatCountUi(count("SOLD"), t.locale)}</b>
        </p>
      </section>

      {project.typologies.length === 0 ? (
        <p className="admin-panel text-sm text-muted">{t("The project doesn't have unit models with a price yet. Add them from the project's \"Edit\", and once approved you can add units here.", "المشروع لسه مالوش نماذج وحدات بسعر. ضيفها من «تعديل» المشروع، وبعد الموافقة تقدر تضيف الوحدات هنا.")}</p>
      ) : (
        <>
          <Panel title={t("Upload all units from Excel", "رفع كل الوحدات من Excel")}>
            <div className="flex flex-col gap-3 text-sm">
              <p className="text-muted">
                {t("Download the file, change statuses or add units, and upload it again. A unit with the same number and building is updated rather than duplicated, and units that aren't in the file aren't deleted.", "نزّل الملف، عدّل الحالات أو ضيف وحدات، وارفعه تاني. الوحدة اللي ليها نفس الرقم والمبنى بتتحدّث بدل ما تتكرر، والوحدات اللي مش في الملف مابتتمسحش.")}
              </p>
              <a href={`${page}/export`} className="admin-btn-ghost self-start" download>
                {t("Download the units file", "تنزيل ملف الوحدات")}
              </a>
              <UnitsImport projectId={project.id} />
            </div>
          </Panel>

          <Panel title={t(`Units (${formatCountUi(total, "en")})`, `الوحدات (${formatCountUi(total, "ar")})`)} id="units">
            <div className="flex flex-col gap-3">
              {total > units.length && <p className="text-sm text-muted">{t("Showing the first", "معروض أول")} {units.length} {t("units. For the rest use the Excel file.", "وحدة. لباقي الوحدات استخدم ملف Excel.")}</p>}

              {editing && (
                <details key={editing.id} className="admin-item" open>
                  <summary>
                    <span className="flex flex-wrap items-center gap-x-3">
                      <strong>{t("Edit the unit", "تعديل الوحدة")}</strong>
                      <span dir="ltr">{name(editing)}</span>
                    </span>
                  </summary>
                  {editingHold && <p className="mb-3 text-sm text-brass-dark">{t("Temporarily held for", "محجوزة مؤقتًا لـ")} {editingHold}</p>}
                  <HoldConfirm message={editingHold && t(`This unit is temporarily held for ${editingHold}. If you change its status to anything but "Available" the hold is cancelled. Save?`, `الوحدة دي محجوزة مؤقتًا لـ ${editingHold}. لو غيّرت حالتها لغير «متاحة» الحجز هيتلغي. تحفظ؟`)}>
                    <AdminForm action={savePortalUnit}>
                      <input type="hidden" name="id" value={editing.id} />
                      <input type="hidden" name="projectId" value={project.id} />
                      {fields(editing)}
                    </AdminForm>
                  </HoldConfirm>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <Link href={`${page}#units`} className="text-sm">
                      {t("Close", "إغلاق")}
                    </Link>
                    <DeleteButton action={deletePortalUnit} fields={{ id: editing.id, projectId: project.id }} confirmText={
                      (editingHold ? t(`This unit is temporarily held for ${editingHold}. If it is deleted, the hold goes with it. `, `الوحدة دي محجوزة مؤقتًا لـ ${editingHold}. لو اتحذفت، الحجز اللي عليها هيتشال معاها. `) : "") +
                      (editing._count.holds ? `${salesGoneNote(editing._count.holds, t)} ` : "") +
                      (editingHold || editing._count.holds ? t("Delete it permanently?", "تحذفها نهائي؟") : t("Delete this unit?", "حذف الوحدة دي؟"))
                    } />
                  </div>
                </details>
              )}

              {units.length > 0 && (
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
                      {units.map((u) => (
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
                          <td>{money(u.price)}</td>
                          <td>
                            <UnitStatusSelect unitId={u.id} value={u.availability} label={t(`Status of unit ${name(u)}`, `حالة الوحدة ${name(u)}`)} hold={holdText(u.holds[0], t)} />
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

              <details className="admin-item border-dashed" open={total === 0}>
                <summary>
                  <span className="font-medium text-link">{t("+ Add a unit", "+ إضافة وحدة")}</span>
                </summary>
                <AdminForm action={savePortalUnit} submitLabel={t("Add", "إضافة")} resetOnSuccess>
                  <input type="hidden" name="projectId" value={project.id} />
                  {fields()}
                </AdminForm>
              </details>
            </div>
          </Panel>
        </>
      )}

      {salesOn && (
        <Panel title={t("Temporary hold period for this project", "مدة الحجز المؤقت في المشروع ده")}>
          <AdminForm action={saveProjectHoldHours}>
            <input type="hidden" name="projectId" value={project.id} />
            <TextField
              name="holdHours"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              label={t("Number of hours", "عدد الساعات")}
              defaultValue={project.holdHours}
              hint={t(`Empty = the company's period (${countUi(project.developer.holdHours, HOURS_NOUN, t.locale)}, changed from "Sales team"). From ${formatCountUi(HOLD_HOURS_MIN, t.locale)} to ${formatCountUi(HOLD_HOURS_MAX, t.locale)}. For example, shorten it on launch day so units aren't tied up. Applies to new holds only.`, `فاضي = مدة الشركة (${countUi(project.developer.holdHours, HOURS_NOUN, t.locale)}، بتتغيّر من «فريق المبيعات»). من ${formatCountUi(HOLD_HOURS_MIN, t.locale)} لـ ${formatCountUi(HOLD_HOURS_MAX, t.locale)}. مثلًا قللها يوم الإطلاق عشان الوحدات ماتتركنش. بيسري على الحجوزات الجديدة بس.`)}
            />
          </AdminForm>
        </Panel>
      )}
    </PortalShell>
  );
}
