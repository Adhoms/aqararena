"use server";

import { getT } from "@/i18n/server";
import type { T } from "@/i18n/ui";
import { revalidatePath } from "next/cache";
import { FormReader, type FormState } from "@/lib/admin/form";
import { cancelHold, convertHold, createHold } from "@/lib/sales/hold-service";
import type { HoldActor } from "@/lib/sales/holds";
import { requireSales, type SalesUser } from "@/lib/sales/session";

// Each action re-reads the session (requireSales signs out a disabled account) and hands the hold
// service the salesperson's own developer, which scopes every query: another company's id is "not found".
// The page is refreshed either way, so a lost race shows who won.

const actor = (me: SalesUser): HoldActor => ({ id: me.id, role: me.role, developerId: me.developer.id });
const notFound = (t: T): FormState => ({ ok: false, message: t("This unit or hold doesn't exist", "الوحدة أو الحجز ده مش موجود") });

export async function holdUnit(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const unitId = f.id("unitId");
  const clientNote = f.text("clientNote", { max: 200 });
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = t("Choose the client from the list", "اختار العميل من القايمة");
  if (!f.ok) return f.result();
  if (!unitId) return notFound(await getT());
  const result = await createHold({ account: actor(me), unitId, clientNote, clientId }, { t: await getT() });
  revalidatePath("/sales", "layout");
  return result;
}

export async function convertUnitHold(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const holdId = new FormReader(data, t).id("holdId");
  if (!holdId) return notFound(await getT());
  const result = await convertHold(actor(me), holdId, { t: await getT() });
  revalidatePath("/sales", "layout");
  return result;
}

export async function cancelUnitHold(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const holdId = new FormReader(data, t).id("holdId");
  if (!holdId) return notFound(await getT());
  const result = await cancelHold(actor(me), holdId, { t: await getT() });
  revalidatePath("/sales", "layout");
  return result;
}
