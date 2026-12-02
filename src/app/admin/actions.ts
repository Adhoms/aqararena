"use server";

import { getT } from "@/i18n/server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { CATALOG_TAG } from "@/lib/catalog";
import { passwordMatches, requireAdmin, startSession } from "@/lib/admin/auth";
import { FormReader, type FormState } from "@/lib/admin/form";
import { MEDIA_KINDS } from "@/lib/admin/labels";
import { deleteIfUnused } from "@/lib/admin/blob";
import { clearFailures, clientIp, lockedMessage, lockedMinutes, recordFailure } from "@/lib/throttle";
import { keepLandArea, readDeveloper, readPaymentPlan, readProject, readTypology, readUnit } from "@/lib/admin/readers";
import { toStepRows } from "@/lib/catalog/plan-steps";
import { recordPriceHistory, restartPriceTracking } from "@/lib/price-history";
import { isTypePlan } from "@/lib/type-plans";
import { findTwinUnit, zoneOfProject } from "@/lib/units";
import { HOLDS_NOUN, countUi } from "@/lib/format";
import type { T } from "@/i18n/ui";
import { releaseHoldsOfUnavailable, releaseHoldsOutOfSales } from "@/lib/sales/hold-service";
import { deleteOfferPdfs } from "@/lib/sales/offer-blob";
import { setSalesEnabled } from "@/lib/sales/sales-switch";
import { projectLeavesSales } from "@/lib/sales/scope";
import { PHOTO_GROUPS, SUB_TYPES, ZONE_KINDS } from "@/lib/property";

// Every admin write goes through here. Each action checks the session first and refreshes
// the public catalog cache ("catalog" tag) after saving, so the site shows the change at once.

const saved = (t: T): FormState => ({ ok: true, message: t("Saved ✓", "تم الحفظ ✓") });

function published() {
  updateTag(CATALOG_TAG);
}

/** Turns known database errors into a form message; rethrows anything else. */
function dbError(e: unknown, uniqueField: string, uniqueMessage: string): FormState {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    return { ok: false, message: uniqueMessage, errors: { [uniqueField]: uniqueMessage } };
  }
  throw e;
}

const today = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

/** "تم الحفظ ✓" and, when the save released Sales holds, how many. */
const savedReleasing = (released: number, t: T): FormState =>
  released
    ? { ok: true, message: t(`Saved ✓ and ${countUi(released, HOLDS_NOUN, "en")} cancelled in AqarArena Sales`, `تم الحفظ ✓ واتلغى ${countUi(released, HOLDS_NOUN, t.locale)} في AqarArena Sales`) }
    : saved(t);

// ─── Session ────────────────────────────────────────────────────────────

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const password = data.get("password");
  const keys = [`admin:${await clientIp()}`];
  const wait = await lockedMinutes(keys);
  if (wait) return { ok: false, message: lockedMessage(wait, t) };
  if (typeof password !== "string" || !passwordMatches(password)) {
    // Slow down guessing a little.
    await new Promise((r) => setTimeout(r, 800));
    await recordFailure(keys);
    return { ok: false, message: t("Wrong password", "كلمة المرور غير صحيحة") };
  }
  await clearFailures(keys);
  await startSession();
  redirect("/admin");
}

// ─── Developers ─────────────────────────────────────────────────────────

export async function saveDeveloper(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const values = readDeveloper(f);
  if (!f.ok) return f.result();

  let newId: string | undefined;
  try {
    if (id) await db.developer.update({ where: { id }, data: values });
    else newId = (await db.developer.create({ data: values })).id;
  } catch (e) {
    return dbError(e, "slug", t("This short link is used by another developer", "هذا الرابط المختصر مستخدم لمطور آخر"));
  }
  published();
  if (newId) redirect(`/admin/developers/${newId}?created=1`);
  return saved(t);
}

/** Turns AqarArena Sales on or off for a company (sales-switch.ts). */
export async function setDeveloperSales(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const value = data.get("enabled");
  if (!id || (value !== "on" && value !== "off")) return { ok: false, message: t("Invalid request", "طلب غير صحيح") };
  const result = await setSalesEnabled(id, value === "on", new Date(), t);
  if (!result.ok) return { ok: false, message: result.message };
  console.info("[sales-switch]", { developer: id, enabled: value === "on", released: result.released });
  revalidatePath(`/admin/developers/${id}`);
  return { ok: true, message: result.released ? t(`${result.message}; ${countUi(result.released, HOLDS_NOUN, "en")} cancelled`, `${result.message} واتلغى ${countUi(result.released, HOLDS_NOUN, t.locale)}`) : result.message };
}

/** Moves the last day of a company's free year of Sales (or clears it). */
export async function saveSalesFreeUntil(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const salesFreeUntil = f.date("salesFreeUntil");
  if (!f.ok || !id) return f.result();
  await db.developer.update({ where: { id }, data: { salesFreeUntil } });
  revalidatePath(`/admin/developers/${id}`);
  return saved(t);
}

export async function deleteDeveloper(data: FormData) {
  const t = await getT();
  await requireAdmin();
  const id = new FormReader(data, t).id("id");
  if (id) {
    const pdfs = await db.$transaction(
      async (tx) => {
        // Every offer is locked, not only those with a PDF, so one being stored at this moment is either seen
        // here or not stored at all (offer-pdf.ts stores only on an offer that still exists).
        const offers = await tx.$queryRaw<{ pdfUrl: string | null }[]>`SELECT "pdfUrl" FROM "SalesOffer" WHERE "developerId" = ${id} ORDER BY "id" FOR UPDATE`;
        // Holds point at sales accounts with ON DELETE RESTRICT; clear them before the cascade removes the accounts.
        await tx.unitHold.deleteMany({ where: { salesAccount: { developerId: id } } });
        await tx.developer.delete({ where: { id } });
        return offers.map((o) => o.pdfUrl);
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
    // After the commit: the rows are gone, so a file that can't be deleted is only logged (offer-blob.ts).
    await deleteOfferPdfs(pdfs);
  }
  published();
  redirect("/admin");
}

// ─── Areas ──────────────────────────────────────────────────────────────

export async function saveArea(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const nameEn = f.requiredText("nameEn", 200);
  const values = { nameAr: f.requiredText("nameAr", 200), nameEn, slug: f.slug("slug", nameEn) };
  if (!f.ok) return f.result();
  try {
    await db.area.create({ data: values });
  } catch (e) {
    return dbError(e, "slug", t("This area already exists", "هذه المنطقة موجودة بالفعل"));
  }
  published();
  return { ok: true, message: t("Area added ✓", "تمت إضافة المنطقة ✓") };
}

// ─── Projects ───────────────────────────────────────────────────────────

export async function saveProject(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const developerId = f.id("developerId");
  const areaId = f.id("areaId");
  if (!developerId) f.errors.developerId = t("Choose the developer", "اختر المطور");
  if (!areaId) f.errors.areaId = t("Choose the area", "اختر المنطقة");
  const values = readProject(f);
  if (!f.ok || !developerId || !areaId) return f.result();

  const relations = { developer: { connect: { id: developerId } }, area: { connect: { id: areaId } } };
  let newId: string | undefined;
  let released = 0;
  try {
    if (id) {
      released = await db.$transaction(async (tx) => {
        const before = await tx.project.findUnique({ where: { id }, select: { developerId: true, published: true, currency: true, landAreaM2: true } });
        const landAreaM2 = keepLandArea(values.landAreaM2, before?.landAreaM2 == null ? null : Number(before.landAreaM2));
        await tx.project.update({ where: { id }, data: { ...values, landAreaM2, ...relations } });
        // Prices in another currency: the price history and the alert figures start again.
        if (before && before.currency !== values.currency) await restartPriceTracking([id], tx);
        // Moved to another developer or unpublished: its units leave that developer's Sales, and lose their holds.
        const leaves = before && projectLeavesSales({ developer: before.developerId, published: before.published }, { developer: developerId, published: values.published });
        return leaves ? releaseHoldsOutOfSales(tx, { typology: { projectId: id } }) : 0;
      });
    } else newId = (await db.project.create({ data: { ...values, ...relations } })).id;
  } catch (e) {
    return dbError(e, "slug", t("This short link is used by another project", "هذا الرابط المختصر مستخدم لمشروع آخر"));
  }
  published();
  if (newId) redirect(`/admin/projects/${newId}?created=1`);
  return savedReleasing(released, t);
}

export async function deleteProject(data: FormData) {
  const t = await getT();
  await requireAdmin();
  const id = new FormReader(data, t).id("id");
  if (id) await db.project.delete({ where: { id } });
  published();
  redirect("/admin");
}

/** Marks the project's prices as confirmed today and records any change (called when unit types or plans change). */
async function touchPrices(projectId: string) {
  await db.project.update({ where: { id: projectId }, data: { pricesUpdatedAt: today() } });
  await recordPriceHistory([projectId]);
}

// ─── Unit types ─────────────────────────────────────────────────────────

export async function saveTypology(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const values = readTypology(f);
  if (!f.ok || !projectId) return f.result();
  let released = 0;
  try {
    if (id) {
      released = await db.$transaction(async (tx) => {
        await tx.typology.update({ where: { id, projectId }, data: values });
        // A type without a starting price isn't sold in Sales: its units lose their holds.
        return values.priceFrom === null ? releaseHoldsOutOfSales(tx, { typologyId: id }) : 0;
      });
    } else await db.typology.create({ data: { ...values, projectId } });
  } catch (e) {
    return dbError(e, "code", t("This code is used by another model in the same project", "هذا الكود مستخدم لنموذج آخر في نفس المشروع"));
  }
  await touchPrices(projectId);
  published();
  return id ? savedReleasing(released, t) : { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
}

// ─── Units ──────────────────────────────────────────────────────────────

export async function saveUnit(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const typologyId = f.id("typologyId");
  const values = readUnit(f);
  if (!typologyId) f.errors.typologyId = t("Choose the model", "اختر النموذج");
  if (projectId && (await zoneOfProject(projectId, values.zoneId)) === false) f.errors.zoneId = t("That zone isn't in the project's master plan", "المنطقة دي مش في الماستر بلان بتاع المشروع");
  if (!f.ok || !projectId || !typologyId) return f.result();
  // The unit type must be one of this project's.
  const typology = await db.typology.findFirst({ where: { id: typologyId, projectId }, select: { id: true } });
  if (!typology) return { ok: false, message: t("That model isn't in the project", "النموذج ده مش في المشروع"), errors: { typologyId: t("Choose the model", "اختر النموذج") } };
  if (await findTwinUnit(projectId, values.building, values.unitNumber, id)) return { ok: false, message: t("A unit with the same number already exists in this building", "فيه وحدة بنفس الرقم في نفس المبنى"), errors: { unitNumber: t("This number is already used in the same building", "الرقم ده مستخدم في نفس المبنى") } };
  let released = 0;
  if (id) {
    released = await db.$transaction(async (tx) => {
      await tx.unit.update({ where: { id, typology: { projectId } }, data: { ...values, typologyId } });
      // A unit that stops being available loses its Sales hold (spec section 6), and so does one
      // moved to a unit type without a starting price.
      return (
        (await releaseHoldsOfUnavailable(tx, [{ id, availability: values.availability }], "ADMIN_STATUS_CHANGE")) +
        (await releaseHoldsOutOfSales(tx, { id }))
      );
    });
  } else await db.unit.create({ data: { ...values, typologyId } });
  published();
  if (!id) return { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
  return released ? { ok: true, message: t("Saved ✓ and the temporary hold on the unit was cancelled", "تم الحفظ ✓ والحجز المؤقت على الوحدة اتلغى") } : saved(t);
}

/** Removes every unit of a project, e.g. before importing a fresh list from Excel. */
export async function deleteProjectUnits(data: FormData) {
  const t = await getT();
  await requireAdmin();
  const projectId = new FormReader(data, t).id("id");
  if (!projectId) return;
  await db.unit.deleteMany({ where: { typology: { projectId } } });
  published();
}

// ─── Payment plans ──────────────────────────────────────────────────────

export async function savePaymentPlan(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const { steps, ...plan } = readPaymentPlan(f);
  const values = { ...plan, typologyId: f.id("typologyId") };
  if (!f.ok || !projectId) return f.result();
  const rows = toStepRows(steps);
  // One statement: the plan and its steps change together.
  if (id) await db.paymentPlan.update({ where: { id, projectId }, data: { ...values, steps: { deleteMany: {}, createMany: { data: rows } } } });
  else await db.paymentPlan.create({ data: { ...values, projectId, steps: { createMany: { data: rows } } } });
  await touchPrices(projectId);
  published();
  return id ? saved(t) : { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
}

// ─── Master-plan zones ──────────────────────────────────────────────────

export async function saveZone(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const values = {
    kind: f.oneOf("kind", ZONE_KINDS, { required: true }) ?? "RESIDENTIAL",
    shortAr: f.requiredText("shortAr", 20),
    shortEn: f.requiredText("shortEn", 20),
    nameAr: f.requiredText("nameAr", 200),
    nameEn: f.requiredText("nameEn", 200),
    phaseAr: f.text("phaseAr", { max: 100 }),
    phaseEn: f.text("phaseEn", { max: 100 }),
    descriptionAr: f.text("descriptionAr"),
    descriptionEn: f.text("descriptionEn"),
    areaFeddan: f.number("areaFeddan", { min: 0 }),
    buildingsCount: f.int("buildingsCount", { min: 0 }),
    unitsCount: f.int("unitsCount", { min: 0 }),
    unitSubTypes: f.many("unitSubTypes", SUB_TYPES),
    xPct: f.pct("xPct", { required: true }) ?? 0,
    yPct: f.pct("yPct", { required: true }) ?? 0,
    widthPct: f.pct("widthPct", { required: true }) ?? 0,
    heightPct: f.pct("heightPct", { required: true }) ?? 0,
    sortOrder: f.int("sortOrder") ?? 0,
  };
  if (!f.ok || !projectId) return f.result();
  if (id) await db.masterPlanZone.update({ where: { id, projectId }, data: values });
  else await db.masterPlanZone.create({ data: { ...values, projectId } });
  published();
  return id ? saved(t) : { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
}

// ─── Media ──────────────────────────────────────────────────────────────

const typeOfProject = (id: string, projectId: string) => db.typology.findFirst({ where: { id, projectId }, select: { id: true } });

export async function saveMedia(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const kind = f.oneOf("kind", MEDIA_KINDS, { required: true }) ?? "IMAGE";
  const group = f.oneOf("group", PHOTO_GROUPS);
  if (kind === "IMAGE" && !group) f.errors.group = t("Choose the photo tab", "اختر تبويب الصورة");
  const values = {
    kind,
    group: kind === "IMAGE" ? group : null,
    url: f.url("url", { required: true }) ?? "",
    captionAr: f.text("captionAr", { max: 300 }),
    captionEn: f.text("captionEn", { max: 300 }),
    sortOrder: f.int("sortOrder") ?? 0,
    // Only a floor plan or a layout sketch belongs to a unit type, and only to one of this project's.
    typologyId: isTypePlan(kind) ? f.id("typologyId") : null,
  };
  if (values.typologyId && projectId && !(await typeOfProject(values.typologyId, projectId))) f.errors.typologyId = t("That model isn't in the project", "النموذج ده مش في المشروع");
  if (!f.ok || !projectId) return f.result();
  if (id) await db.media.update({ where: { id, projectId }, data: values });
  else await db.media.create({ data: { ...values, projectId } });
  published();
  return id ? saved(t) : { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
}

/** Saves many uploaded files of one kind at once (from the "upload several files" box). */
export async function addMediaBatch(input: {
  projectId: string;
  kind: string;
  group: string | null;
  /** The unit type all the files belong to (floor plans and layout sketches only). */
  typologyId: string | null;
  items: { url: string; width?: number; height?: number }[];
}): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const kind = (MEDIA_KINDS as readonly string[]).includes(input.kind) ? (input.kind as (typeof MEDIA_KINDS)[number]) : null;
  const group = kind === "IMAGE" && (PHOTO_GROUPS as readonly string[]).includes(input.group ?? "") ? (input.group as (typeof PHOTO_GROUPS)[number]) : null;
  if (!kind || (kind === "IMAGE" && !group)) return { ok: false, message: t("Choose the type and the tab", "اختر النوع والتبويب") };
  const items = input.items.filter((i) => typeof i.url === "string" && /^https:\/\/\S+$/.test(i.url) && i.url.length <= 2000).slice(0, 200);
  if (!items.length) return { ok: false, message: t("No valid files", "لا توجد ملفات صالحة") };

  const project = await db.project.findUnique({ where: { id: input.projectId }, select: { id: true } });
  if (!project) return { ok: false, message: t("Project not found", "المشروع غير موجود") };
  const typologyId = isTypePlan(kind) && typeof input.typologyId === "string" && input.typologyId ? input.typologyId : null;
  if (typologyId && !(await typeOfProject(typologyId, project.id))) return { ok: false, message: t("That model isn't in the project", "النموذج ده مش في المشروع") };
  const last = await db.media.aggregate({ where: { projectId: project.id, kind }, _max: { sortOrder: true } });
  const start = (last._max.sortOrder ?? -1) + 1;
  const size = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n > 0 && n < 100000 ? n : null);

  await db.media.createMany({
    data: items.map((i, n) => ({
      projectId: project.id,
      typologyId,
      kind,
      group,
      url: i.url,
      width: size(i.width),
      height: size(i.height),
      sortOrder: start + n,
    })),
  });
  published();
  return { ok: true, message: t(`${items.length} files added ✓`, `تمت إضافة ${items.length} ملف ✓`) };
}

// ─── Distances ──────────────────────────────────────────────────────────

export async function saveDistance(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const values = {
    placeAr: f.requiredText("placeAr", 200),
    placeEn: f.requiredText("placeEn", 200),
    minutes: f.int("minutes", { required: true, min: 0, max: 600 }) ?? 0,
    sortOrder: f.int("sortOrder") ?? 0,
  };
  if (!f.ok || !projectId) return f.result();
  if (id) await db.projectDistance.update({ where: { id, projectId }, data: values });
  else await db.projectDistance.create({ data: { ...values, projectId } });
  published();
  return id ? saved(t) : { ok: true, message: t("Added ✓", "تمت الإضافة ✓") };
}

// ─── Deleting project parts ─────────────────────────────────────────────

const PARTS = {
  typology: (id: string, projectId: string) => db.typology.delete({ where: { id, projectId } }),
  unit: (id: string, projectId: string) => db.unit.delete({ where: { id, typology: { projectId } } }),
  plan: (id: string, projectId: string) => db.paymentPlan.delete({ where: { id, projectId } }),
  zone: (id: string, projectId: string) => db.masterPlanZone.delete({ where: { id, projectId } }),
  media: (id: string, projectId: string) => db.media.delete({ where: { id, projectId } }),
  distance: (id: string, projectId: string) => db.projectDistance.delete({ where: { id, projectId } }),
} as const;

export async function deleteProjectPart(data: FormData) {
  const t = await getT();
  await requireAdmin();
  const f = new FormReader(data, t);
  const id = f.id("id");
  const projectId = f.id("projectId");
  const part = data.get("part");
  if (!id || !projectId || typeof part !== "string" || !(part in PARTS)) return;
  // A unit type's own plans go with it (the database cascades): their files too, once nothing points to them.
  const plans = part === "typology" ? await db.media.findMany({ where: { typologyId: id, projectId }, select: { url: true } }) : [];
  const removed = await PARTS[part as keyof typeof PARTS](id, projectId);
  if (part === "media" && "url" in removed) await deleteIfUnused([removed.url]);
  if (plans.length) await deleteIfUnused(plans.map((m) => m.url));
  if (part === "typology" || part === "plan") await touchPrices(projectId);
  published();
}
