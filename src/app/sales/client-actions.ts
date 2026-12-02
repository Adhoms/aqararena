"use server";

import { getT } from "@/i18n/server";
import type { T } from "@/i18n/ui";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FormReader, type FormState } from "@/lib/admin/form";
import { deleteClient } from "@/lib/sales/client-erasure";
import { clientGone } from "@/lib/sales/client-lock";
import { addClientNote, createClient, transferClient, updateClient, updateClientStatus } from "@/lib/sales/client-service";
import { readClientForm, readClientStatus, readDetailsWas, readNote, readStatusWas, type ClientActor } from "@/lib/sales/clients";
import { requireSales, type SalesUser } from "@/lib/sales/session";

// Each action re-reads the session (requireSales signs out a disabled account) and hands the client
// service the salesperson; the service scopes every query (scope.ts salesClientWhere), so a colleague's
// or another company's client id answers «العميل ده مش موجود».

const actor = (me: SalesUser, t: T): ClientActor => ({ id: me.id, role: me.role, developerId: me.developer.id, t });
const gone = (t: T): FormState => ({ ok: false, message: clientGone(t) });
/** The menu's follow-up count and every list read clients, so the whole Sales area is refreshed. */
const refresh = () => revalidatePath("/sales", "layout");

/** A new client of mine; then its file. */
export async function createClientAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const details = readClientForm(f);
  const status = readClientStatus(f);
  if (!f.ok) return f.result();
  const result = await createClient(actor(me, await getT()), { ...details, ...status });
  if (!result.ok) return { ok: false, message: result.message, errors: result.field ? { [result.field]: result.message } : undefined };
  refresh();
  redirect(`/sales/clients/${result.id}`);
}

/** A client's name, phone, email and standing note: what the user changed since the form was opened. */
export async function updateClientAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("clientId");
  const details = readClientForm(f);
  const was = readDetailsWas(f);
  if (!f.ok) return f.result();
  if (!id) return gone(t);
  const result = await updateClient(actor(me, await getT()), id, details, was);
  refresh();
  return result;
}

/** The stage and the next follow-up: what the user changed since the form was opened. */
export async function updateClientStatusAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("clientId");
  const status = readClientStatus(f);
  const was = readStatusWas(f);
  if (!f.ok) return f.result();
  if (!id) return gone(t);
  const result = await updateClientStatus(actor(me, await getT()), id, status, was);
  refresh();
  return result;
}

/** A dated note on the client's file. */
export async function addClientNoteAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("clientId");
  const text = readNote(f);
  if (!text) return f.result(t("Write the note", "اكتب الملاحظة"));
  if (!f.ok) return f.result();
  if (!id) return gone(t);
  const result = await addClientNote(actor(me, await getT()), id, text);
  refresh();
  return result;
}

/** A team lead hands the client to another active salesperson. */
export async function transferClientAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("clientId");
  const to = f.id("ownerId");
  if (!to) f.errors.ownerId = t("Choose the salesperson", "اختار السيلز");
  if (!f.ok || !to) return f.result();
  if (!id) return gone(t);
  const result = await transferClient(actor(me, await getT()), id, to);
  refresh();
  return result;
}

/** A team lead deletes the client (a privacy request); then the list, which says what was erased. */
export async function deleteClientAction(_: FormState, data: FormData): Promise<FormState> {
  const t = await getT();
  const me = await requireSales();
  const f = new FormReader(data, t);
  const id = f.id("clientId");
  // Checked here too: the browser's own question can be skipped.
  if (!f.bool("confirm")) return { ok: false, message: t("Tick the confirmation first", "علّم على التأكيد الأول"), errors: { confirm: t("You must confirm you want to delete the client", "لازم تأكّد إنك عايز تمسح العميل") } };
  if (!id) return gone(t);
  const result = await deleteClient(actor(me, await getT()), id);
  if (!result.ok) return result;
  refresh();
  // Each deletion has its own value, so its message is shown once (FlashNote).
  redirect(`/sales/clients?deleted=${Date.now().toString(36)}`);
}
