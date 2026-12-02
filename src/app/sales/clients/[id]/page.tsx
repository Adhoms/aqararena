import { nameIn } from "@/i18n/ui";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { addClientNoteAction, deleteClientAction, transferClientAction, updateClientAction, updateClientStatusAction } from "@/app/sales/client-actions";
import { FollowUpBadge, StageBadge } from "@/components/sales/client-badges";
import { ClientEditForm } from "@/components/sales/client-edit-form";
import { ClientDetailsFields, ClientStatusFields } from "@/components/sales/client-fields";
import { ClientTimeline, type TimelineLine } from "@/components/sales/client-timeline";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { formatCountUi, telHref, formatDateTimeUi, formatDateUi } from "@/lib/format";
import { loadClient, transferTargets } from "@/lib/sales/client-service";
import { followUpState, statusText } from "@/lib/sales/clients";
import { roleLabel } from "@/lib/sales/fields";
import { clientOffers } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber } from "@/lib/sales/share";
import { getT } from "@/i18n/server";
import { unpackText } from "@/lib/sales/bilingual";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Client file", "ملف العميل") };
}

const touch = "press min-h-11 justify-center sm:min-h-0";

// A client's file (spec 5.6) for its owner or a team lead: details, stage and next follow-up, a note,
// the client's offers with their state now, and everything done for them, newest first. A team lead
// can hand the client to another salesperson or delete it. A colleague's or another company's client
// is "not found", like a unit of another company.
export default async function SalesClientPage({ params }: PageProps<"/sales/clients/[id]">) {
  const t = await getT();
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const { id } = await params;
  const file = /^[a-z0-9]{10,40}$/i.test(id) ? await loadClient(actor, id) : null;
  if (!file) notFound();
  const { client, can } = file;
  const now = new Date();
  const [{ offers, more: moreOffers }, targets] = await Promise.all([clientOffers(actor, client.id, now), transferTargets(actor)]);
  const lines: TimelineLine[] = file.activity.map((a) => ({
    id: a.id,
    kind: a.kind,
    text: a.kind === "NOTE" ? a.text : unpackText(a.text, t.locale),
    createdAt: a.createdAt,
    author: nameIn(t, a.salesAccount.nameAr, a.salesAccount.nameEn),
    href:
      a.refId && a.kind === "OFFER" && file.openOffers.has(a.refId)
        ? `/sales/offers/${a.refId}`
        : a.refId && a.kind === "COMPARISON" && file.openComparisons.has(a.refId)
          ? `/sales/comparisons/${a.refId}`
          : null,
  }));
  const due = followUpState(client.nextFollowUpAt, now);
  const others = targets.filter((t) => t.id !== client.ownerId);
  // The page of another client left behind stays mounted, hidden (cacheComponents): the ids here carry the
  // client's, so a label never points at the other page's field.
  const ids = (name: string) => `${name}-${client.id}`;
  const status = statusText(client);
  const tel = telHref(client.phone ?? undefined);
  const wa = whatsappNumber(client.phone);
  const facts: [string, ReactNode][] = [
    [t("Mobile", "الموبايل"), client.phone && <bdi dir="ltr">{client.phone}</bdi>],
    [t("Email", "الإيميل"), client.email && <bdi dir="ltr" className="break-all">{client.email}</bdi>],
    [t("Salesperson", "السيلز"), client.ownerId === me.id ? null : <bdi key="owner">{nameIn(t, client.owner.nameAr, client.owner.nameEn)}</bdi>],
    [
      t("Next follow-up", "المتابعة الجاية"),
      client.nextFollowUpAt && (
        <span className="inline-flex flex-wrap items-center gap-2">
          {formatDateTimeUi(client.nextFollowUpAt, t.locale)}
          {due && due !== "LATER" && <FollowUpBadge state={due} />}
        </span>
      ),
    ],
    [t("Added", "اتضاف"), formatDateUi(client.createdAt, t.locale, "long")],
  ];

  return (
    <SalesShell me={me} title={<bdi className="wrap-anywhere">{client.name}</bdi>} actions={<StageBadge stage={client.stage} className="text-sm" />}>
      <Link href="/sales/clients" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">{t("←", "→")}</span> {me.role === "LEAD" ? t("Clients", "العملاء") : t("My clients", "عملائي")}
      </Link>

      {/* On a phone the stage, follow-up and note come first (what a salesperson does most), then the file, and
          a team lead's transfer and delete last; on a wide screen all the forms are a column beside the file. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-1">
          <section aria-labelledby={ids("status-title")} className="admin-panel flex flex-col gap-4">
            <h2 id={ids("status-title")} className="font-display text-xl">
              {t("Stage and follow-up", "المرحلة والمتابعة")}
            </h2>
            <ClientEditForm action={updateClientStatusAction} values={{ stage: status.stage, nextFollowUpAt: status.nextFollowUpAt ?? "" }} submitClassName={`${touch} admin-btn`}>
              <input type="hidden" name="clientId" value={client.id} />
              <ClientStatusFields prefix={ids("status")} stage={client.stage} nextFollowUpAt={client.nextFollowUpAt} editing />
            </ClientEditForm>
          </section>

          <section aria-labelledby={ids("note-title")} className="admin-panel flex flex-col gap-4">
            <h2 id={ids("note-title")} className="font-display text-xl">
              {t("Note", "ملاحظة")}
            </h2>
            <AdminForm action={addClientNoteAction} submitLabel={t("Log the note", "سجّل الملاحظة")} pendingLabel={t("Logging…", "جارٍ التسجيل…")} resetOnSuccess submitClassName={`${touch} admin-btn-ghost`}>
              <input type="hidden" name="clientId" value={client.id} />
              <Field name="text" id={ids("note")} label={t("What happened?", "إيه اللي حصل؟")} hint={t("Logged in the activity with its date and your name.", "بتتسجّل في النشاط بتاريخها واسمك.")}>
                <textarea id={ids("note")} name="text" rows={3} maxLength={2000} aria-describedby={describedBy(ids("note"))} className="admin-input text-base sm:text-sm" />
              </Field>
            </AdminForm>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section aria-labelledby={ids("client-title")} className="admin-panel flex flex-col gap-5">
            <h2 id={ids("client-title")} className="font-display text-xl">
              {t("Details", "البيانات")}
            </h2>
            <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 text-sm min-[420px]:grid-cols-2">
              {facts
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div key={label} className="flex min-w-0 flex-col gap-0.5">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="m-0 font-medium wrap-anywhere tabular-nums">{value}</dd>
                  </div>
                ))}
            </dl>
            {client.notes && <p className="m-0 rounded-xl bg-ink/[0.035] p-4 text-sm wrap-anywhere whitespace-pre-line"><bdi>{client.notes}</bdi></p>}
            {(tel || wa) && (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                {tel && (
                  <a href={tel} className={`${touch} admin-btn-ghost`}>
                    {t("Call", "اتصال")}
                  </a>
                )}
                {wa && (
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={`${touch} admin-btn-ghost`}>
                    {t("WhatsApp", "واتساب")} <span className="sr-only">{t("(opens outside the page)", "(بيفتح برّه الصفحة)")}</span>
                  </a>
                )}
              </div>
            )}
            {can.edit && (
              <details className="border-t border-divider pt-4">
                <summary className={`${touch} admin-btn-ghost [&::-webkit-details-marker]:hidden`}>{t("Edit details", "تعديل البيانات")}</summary>
                <div className="mt-4">
                  <ClientEditForm
                    action={updateClientAction}
                    values={{ name: client.name, phone: client.phone ?? "", email: client.email ?? "", notes: client.notes ?? "" }}
                    submitClassName={`${touch} admin-btn`}
                  >
                    <input type="hidden" name="clientId" value={client.id} />
                    <ClientDetailsFields prefix={ids("edit")} client={client} />
                  </ClientEditForm>
                </div>
              </details>
            )}
          </section>

          <section aria-labelledby={ids("offers-title")} className="admin-panel flex flex-col gap-4">
            <h2 id={ids("offers-title")} className="font-display text-xl">
              {t("The client's offers", "عروض العميل")}
            </h2>
            {offers.length ? (
              <>
                <OfferList offers={offers} showOwner={me.role === "LEAD"} />
                {moreOffers && <p className="m-0 text-xs text-muted">{t("Showing only the latest", "بيظهر أحدث")} {formatCountUi(offers.length, t.locale)} {t("offers; there are older ones.", "عرض بس، وفيه أقدم منهم.")}</p>}
              </>
            ) : (
              <p className="m-0 text-sm text-muted">{t("No offers for this client yet. Open a unit from the inventory, press \"Price offer\" and pick them.", "مفيش عروض للعميل ده لسه. افتح وحدة من المخزون، اضغط «عرض سعر» واختاره.")}</p>
            )}
          </section>

          <section aria-labelledby={ids("activity-title")} className="admin-panel flex flex-col gap-4">
            <h2 id={ids("activity-title")} className="font-display text-xl">
              {t("Activity", "النشاط")}
            </h2>
            {file.moreActivity && <p className="m-0 text-xs text-muted">{t("Showing only the latest", "بيظهر أحدث")} {formatCountUi(lines.length, t.locale)} {t("lines; there are older ones.", "سطر بس، وفيه أقدم منهم.")}</p>}
            {lines.length ? <ClientTimeline lines={lines} /> : <p className="m-0 text-sm text-muted">{t("No activity yet. Offers, holds, comparisons and notes are recorded here.", "لسه مفيش نشاط. العروض والحجوزات والمقارنات والملاحظات بتتسجّل هنا.")}</p>}
          </section>
        </div>

        {(can.transfer || can.delete) && (
          <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-2">
            {can.transfer && (
              <section aria-labelledby={ids("transfer-title")} className="admin-panel flex flex-col gap-4">
                <h2 id={ids("transfer-title")} tabIndex={-1} className="font-display text-xl">
                  {t("Move the client", "نقل العميل")}
                </h2>
                <HoldStatus>
                  {others.length ? (
                    <AdminForm key={client.ownerId} action={transferClientAction} submitLabel={t("Move the client", "انقل العميل")} pendingLabel={t("Moving…", "جارٍ النقل…")} submitClassName={`${touch} admin-btn-ghost`}>
                      <input type="hidden" name="clientId" value={client.id} />
                      <Field name="ownerId" id={ids("transfer")} label={t("To whom?", "لمين؟")} hint={t("An active salesperson from your team. The move is recorded in the activity.", "سيلز شغّال من فريقك. النقل بيتسجّل في النشاط.")}>
                        <select id={ids("transfer")} name="ownerId" defaultValue="" aria-describedby={describedBy(ids("transfer"))} className={SALES_INPUT}>
                          <option value="" disabled>
                            {t("Choose the salesperson", "اختار السيلز")}
                          </option>
                          {others.map((o) => (
                            <option key={o.id} value={o.id}>
                              {`\u2068${nameIn(t, o.nameAr, o.nameEn)}\u2069 · ${roleLabel(o.role, t)}`}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </AdminForm>
                  ) : (
                    <p className="m-0 text-sm text-muted">{t("There is no other active salesperson on your team right now.", "مفيش سيلز تاني شغّال في فريقك دلوقتي.")}</p>
                  )}
                </HoldStatus>
              </section>
            )}

            {can.delete && (
              <section aria-labelledby={ids("delete-title")} className="admin-panel flex flex-col gap-3">
                <h2 id={ids("delete-title")} className="font-display text-xl">
                  {t("Delete the client", "مسح العميل")}
                </h2>
                <p className="m-0 text-sm leading-relaxed text-pretty text-muted">
                  {t("If the client asked for their data to be deleted: their file and activity are deleted permanently; their name, number and email are removed from the offers and holds linked to their file (these become \"Deleted client\"), and from older offers with their number, or their email where it has no different number; and their offers that are still valid or waiting for approval are cancelled. What isn't deleted: a name written as a note on a hold that isn't linked to their file, and an old offer without their number or email, or with someone else's number. If they only dropped out, change the stage to \"Dropped\" instead of deleting.", "لو العميل طلب مسح بياناته: ملفه ونشاطه بيتمسحوا نهائي، واسمه ورقمه وإيميله بيتشالوا من العروض والحجوزات المربوطة بملفه (بتبقى «عميل محذوف»)، ومن العروض القديمة برقمه، أو بإيميله لو مش عليها رقم مختلف، وعروضه اللي لسه سارية أو مستنية موافقة بتتلغي. اللي مش بيتمسح: اسم مكتوب كملاحظة على حجز مش مربوط بملفه، وعرض قديم من غير رقمه أو إيميله، أو عليه رقم حد تاني. لو بس مكمّلش، غيّر المرحلة لـ «مكمّلش» بدل المسح.")}
                </p>
                <AdminForm
                  action={deleteClientAction}
                  submitLabel={t("Delete the client", "امسح العميل")}
                  pendingLabel={t("Deleting…", "جارٍ المسح…")}
                  submitClassName={`${touch} admin-btn-danger`}
                  confirmText={t(`Permanently delete ⁨${client.name}⁩? Their file and activity will be deleted, and their offers linked to their file, and older ones with their number or email where it has no different number, will be cancelled and become "Deleted client". What isn't deleted: a name written as a note on a hold that isn't linked to their file, and an old offer without their number or email, or with someone else's number. There is no undo.`, `تمسح ⁨${client.name}⁩ نهائي؟ ملفه ونشاطه هيتمسحوا، وعروضه المربوطة بملفه، والقديمة برقمه أو بإيميله لو مش عليها رقم مختلف، هتتلغي وتبقى باسم «عميل محذوف». اللي مش هيتمسح: اسم مكتوب كملاحظة على حجز مش مربوط بملفه، وعرض قديم من غير رقمه أو إيميله، أو عليه رقم حد تاني. مفيش رجوع.`)}
                >
                  <input type="hidden" name="clientId" value={client.id} />
                  <div className="flex flex-col gap-1.5 text-sm">
                    <label htmlFor={ids("confirm")} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 sm:min-h-9">
                      <input id={ids("confirm")} type="checkbox" name="confirm" aria-describedby={describedBy(ids("confirm"), false)} className="size-5 shrink-0 accent-brand" />
                      <span>
                        {t("Yes, permanently delete the data of", "أيوه، امسح بيانات")} <bdi className="wrap-anywhere">{client.name}</bdi>{t("", " نهائي")}
                      </span>
                    </label>
                    <span id={`${ids("confirm")}-error`} data-error-for="confirm" className="text-xs text-danger empty:hidden" />
                  </div>
                </AdminForm>
              </section>
            )}
          </div>
        )}
      </div>
    </SalesShell>
  );
}
