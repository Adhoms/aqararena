"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FormReader, type FormState } from "@/lib/admin/form";
import { withinRate } from "@/lib/throttle";
import type { ClientActor } from "@/lib/sales/clients";
import { COMPARE_MIN, readUnitIds } from "@/lib/sales/comparison";
import { COUNT_MESSAGE, createComparison, recordComparisonShare } from "@/lib/sales/comparison-service";
import { requireSales, type SalesUser } from "@/lib/sales/session";

const actor = (me: SalesUser): ClientActor => ({ id: me.id, role: me.role, developerId: me.developer.id });
/** Comparisons one salesperson may make in an hour (decision 6: creation is rate-limited). */
const COMPARISONS_PER_HOUR = 30;

/** Makes the comparison of the units on the page, optionally for one of my clients; then its share screen. */
export async function createComparisonAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const unitIds = readUnitIds(f.raw("units"));
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = "اختار العميل من القايمة";
  if (!f.ok) return f.result();
  if (unitIds.length < COMPARE_MIN) return { ok: false, message: COUNT_MESSAGE };
  if (!(await withinRate(`comparison:${me.id}`, COMPARISONS_PER_HOUR, 60))) {
    return { ok: false, message: `عملت ${COMPARISONS_PER_HOUR} مقارنة في الساعة دي. جرّب بعد شوية` };
  }
  const result = await createComparison(actor(me), { unitIds, clientId });
  if (!result.ok) {
    // A unit or a client went away since the page was opened: show the page without it.
    revalidatePath("/sales/compare");
    return { ok: false, message: result.message };
  }
  revalidatePath("/sales", "layout");
  redirect(`/sales/comparisons/${result.id}?new=1`);
}

/** Called when the salesperson opens WhatsApp with the comparison. */
export async function recordComparisonShareAction(id: string): Promise<void> {
  const me = await requireSales();
  if (typeof id !== "string" || !/^[a-z0-9]{10,40}$/i.test(id)) return;
  await recordComparisonShare(actor(me), id);
  revalidatePath(`/sales/comparisons/${id}`);
}
