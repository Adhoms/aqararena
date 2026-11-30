import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { addClientNoteAction, deleteClientAction, transferClientAction, updateClientAction, updateClientStatusAction } from "@/app/sales/client-actions";
import { FollowUpBadge, StageBadge } from "@/components/sales/client-badges";
import { ClientDetailsFields, ClientStatusFields } from "@/components/sales/client-fields";
import { ClientTimeline, type TimelineLine } from "@/components/sales/client-timeline";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { formatDateAr, formatDateTimeAr, telHref } from "@/lib/format";
import { loadClient, transferTargets } from "@/lib/sales/client-service";
import { followUpState } from "@/lib/sales/clients";
import { ROLE_LABELS } from "@/lib/sales/fields";
import { clientOffers } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber } from "@/lib/sales/share";

export const metadata: Metadata = { title: "ملف العميل" };

const touch = "press min-h-11 justify-center sm:min-h-0";

// A client's file (spec 5.6) for its owner or a team lead: details, stage and next follow-up, a note,
// the client's offers with their state now, and everything done for them, newest first. A team lead
// can hand the client to another salesperson or delete it. A colleague's or another company's client
// is "not found", like a unit of another company.
export default async function SalesClientPage({ params }: PageProps<"/sales/clients/[id]">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const { id } = await params;
  const file = /^[a-z0-9]{10,40}$/i.test(id) ? await loadClient(actor, id) : null;
  if (!file) notFound();
  const { client, can } = file;
  const now = new Date();
  const [offers, targets] = await Promise.all([clientOffers(actor, client.id, now), transferTargets(actor)]);
  const offerIds = new Set(offers.map((o) => o.id));
  const lines: TimelineLine[] = file.activity.map((a) => ({
    id: a.id,
    kind: a.kind,
    text: a.text,
    createdAt: a.createdAt,
    author: a.salesAccount.nameAr,
    href:
      a.refId && a.kind === "OFFER" && offerIds.has(a.refId)
        ? `/sales/offers/${a.refId}`
        : a.refId && a.kind === "COMPARISON" && file.openComparisons.has(a.refId)
          ? `/sales/comparisons/${a.refId}`
          : null,
  }));
  const due = followUpState(client.nextFollowUpAt, now);
  const others = targets.filter((t) => t.id !== client.ownerId);
  // A form starts over when what it edits changes (saved here, or by a team lead meanwhile), so it never
  // shows, and saves again, an old stage, phone or owner. Its result stays in the HoldStatus around it.
  const statusKey = `${client.stage} ${client.nextFollowUpAt?.getTime() ?? ""}`;
  // The page of another client left behind stays mounted, hidden (cacheComponents): the fields' ids carry
  // the client's, so a label here never points at the other page's field.
  const noteId = `note-${client.id}`;
  const transferId = `transfer-${client.id}`;
  const detailsKey = JSON.stringify([client.name, client.phone, client.email, client.notes]);
  const tel = telHref(client.phone ?? undefined);
  const wa = whatsappNumber(client.phone);
  const facts: [string, ReactNode][] = [
    ["الموبايل", client.phone && <bdi dir="ltr">{client.phone}</bdi>],
    ["الإيميل", client.email && <bdi dir="ltr" className="break-all">{client.email}</bdi>],
    ["السيلز", client.ownerId === me.id ? null : client.owner.nameAr],
    [
      "المتابعة الجاية",
      client.nextFollowUpAt && (
        <span className="inline-flex flex-wrap items-center gap-2">
          {formatDateTimeAr(client.nextFollowUpAt)}
          {due && due !== "LATER" && <FollowUpBadge state={due} />}
        </span>
      ),
    ],
    ["اتضاف", formatDateAr(client.createdAt, "long")],
  ];

  return (
    <SalesShell me={me} title={<bdi className="wrap-anywhere">{client.name}</bdi>} actions={<StageBadge stage={client.stage} className="text-sm" />}>
      <Link href="/sales/clients" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">→</span> {me.role === "LEAD" ? "العملاء" : "عملائي"}
      </Link>

      {/* On a phone the stage, follow-up and note come first (what a salesperson does most); from a wide
          screen they are a column beside the file. */}
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-col gap-6 lg:order-last lg:w-96 lg:shrink-0">
          <section aria-labelledby="status-title" className="admin-panel flex flex-col gap-4">
            <h2 id="status-title" tabIndex={-1} className="font-display text-xl">
              المرحلة والمتابعة
            </h2>
            <HoldStatus>
              <AdminForm key={statusKey} action={updateClientStatusAction} submitClassName={`${touch} admin-btn`}>
                <input type="hidden" name="clientId" value={client.id} />
                <ClientStatusFields prefix={`status-${client.id}`} stage={client.stage} nextFollowUpAt={client.nextFollowUpAt} narrow />
              </AdminForm>
            </HoldStatus>
          </section>

          <section aria-labelledby="note-title" className="admin-panel flex flex-col gap-4">
            <h2 id="note-title" className="font-display text-xl">
              ملاحظة
            </h2>
            <AdminForm action={addClientNoteAction} submitLabel="سجّل الملاحظة" pendingLabel="جارٍ التسجيل…" resetOnSuccess submitClassName={`${touch} admin-btn-ghost`}>
              <input type="hidden" name="clientId" value={client.id} />
              <Field name="text" id={noteId} label="إيه اللي حصل؟" hint="بتتسجّل في النشاط بتاريخها واسمك.">
                <textarea id={noteId} name="text" rows={3} maxLength={2000} aria-describedby={describedBy(noteId)} className="admin-input text-base sm:text-sm" />
              </Field>
            </AdminForm>
          </section>

          {can.transfer && (
            <section aria-labelledby="transfer-title" className="admin-panel flex flex-col gap-4">
              <h2 id="transfer-title" tabIndex={-1} className="font-display text-xl">
                نقل العميل
              </h2>
              <HoldStatus>
                {others.length ? (
                  <AdminForm key={client.ownerId} action={transferClientAction} submitLabel="انقل العميل" pendingLabel="جارٍ النقل…" submitClassName={`${touch} admin-btn-ghost`}>
                    <input type="hidden" name="clientId" value={client.id} />
                    <Field name="ownerId" id={transferId} label="لمين؟" hint="سيلز شغّال من فريقك. النقل بيتسجّل في النشاط.">
                      <select id={transferId} name="ownerId" defaultValue="" aria-describedby={describedBy(transferId)} className={SALES_INPUT}>
                        <option value="" disabled>
                          اختار السيلز
                        </option>
                        {others.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nameAr} · {ROLE_LABELS[t.role]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </AdminForm>
                ) : (
                  <p className="m-0 text-sm text-muted">مفيش سيلز تاني شغّال في فريقك دلوقتي.</p>
                )}
              </HoldStatus>
            </section>
          )}

          {can.delete && (
            <section aria-labelledby="delete-title" className="admin-panel flex flex-col gap-3">
              <h2 id="delete-title" className="font-display text-xl">
                مسح العميل
              </h2>
              <p className="m-0 text-sm leading-relaxed text-pretty text-muted">
                لو العميل طلب مسح بياناته: ملفه ونشاطه بيتمسحوا نهائي، واسمه ورقمه وإيميله بيتشالوا من كل عروضه وحجوزاته (بتبقى «عميل محذوف»)، حتى العروض القديمة اللي اتعملت قبل ملفات العملاء برقمه أو إيميله، وعروضه اللي لسه سارية أو مستنية موافقة بتتلغي. الحجوزات القديمة اللي اتكتب اسمه عليها كملاحظة قبل ملفات العملاء مش بتتمسح. لو بس مكمّلش، غيّر المرحلة لـ «مكمّلش» بدل المسح.
              </p>
              <AdminForm
                action={deleteClientAction}
                submitLabel="امسح العميل"
                pendingLabel="جارٍ المسح…"
                submitClassName={`${touch} admin-btn-danger`}
                confirmText={`تمسح ${client.name} نهائي؟ ملفه ونشاطه هيتمسحوا، وعروضه (حتى القديمة برقمه أو إيميله) هتتلغي وتبقى باسم «عميل محذوف». الملاحظات المكتوبة على حجوزات قديمة مش هتتمسح. مفيش رجوع.`}
              >
                <input type="hidden" name="clientId" value={client.id} />
              </AdminForm>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <section aria-labelledby="client-title" className="admin-panel flex flex-col gap-5">
            <h2 id="client-title" tabIndex={-1} className="font-display text-xl">
              البيانات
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
            {client.notes && <p className="m-0 rounded-xl bg-ink/[0.035] p-4 text-sm wrap-anywhere whitespace-pre-line">{client.notes}</p>}
            {(tel || wa) && (
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                {tel && (
                  <a href={tel} className={`${touch} admin-btn-ghost`}>
                    اتصال
                  </a>
                )}
                {wa && (
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={`${touch} admin-btn-ghost`}>
                    واتساب <span className="sr-only">(بيفتح برّه الصفحة)</span>
                  </a>
                )}
              </div>
            )}
            {can.edit && (
              <details className="border-t border-divider pt-4">
                <summary className={`${touch} admin-btn-ghost [&::-webkit-details-marker]:hidden`}>تعديل البيانات</summary>
                {/* Its own section, without a heading: the result takes the focus, below the fields (see HoldStatus). */}
                <section aria-label="تعديل البيانات" className="mt-4 flex flex-col gap-4">
                  <HoldStatus>
                    <AdminForm key={detailsKey} action={updateClientAction} submitClassName={`${touch} admin-btn`}>
                      <input type="hidden" name="clientId" value={client.id} />
                      <ClientDetailsFields prefix={`edit-${client.id}`} client={client} />
                    </AdminForm>
                  </HoldStatus>
                </section>
              </details>
            )}
          </section>

          <section aria-labelledby="offers-title" className="admin-panel flex flex-col gap-4">
            <h2 id="offers-title" className="font-display text-xl">
              عروض العميل
            </h2>
            {offers.length ? (
              <OfferList offers={offers} showOwner={me.role === "LEAD"} />
            ) : (
              <p className="m-0 text-sm text-muted">مفيش عروض للعميل ده لسه. افتح وحدة من المخزون، اضغط «عرض سعر» واختاره.</p>
            )}
          </section>

          <section aria-labelledby="activity-title" className="admin-panel flex flex-col gap-4">
            <h2 id="activity-title" className="font-display text-xl">
              النشاط
            </h2>
            {lines.length ? <ClientTimeline lines={lines} /> : <p className="m-0 text-sm text-muted">لسه مفيش نشاط. العروض والحجوزات والمقارنات والملاحظات بتتسجّل هنا.</p>}
          </section>
        </div>
      </div>
    </SalesShell>
  );
}
