"use client";

import { useId, useState, type ReactNode } from "react";
import { AdminForm } from "@/components/admin/admin-form";
import { createOfferAction } from "@/app/sales/offer-actions";
import { Money } from "./money";
import type { Currency } from "@/lib/property";
import type { ClientOption } from "@/lib/sales/client-service";
import { DISCOUNT_CAP, OFFER_VALIDITY_MAX, OFFER_VALIDITY_MIN, discountDecision, parsePct, type DiscountLimits, type OfferActor } from "@/lib/sales/offers";
import { useT } from "@/i18n/client";

type PlanOption = { id: string; label: string };

// 16 px on a phone so iOS doesn't zoom into the field, and 44 px tall to tap (as in the hold box).
const input = "admin-input min-h-11 text-base sm:min-h-10 sm:text-sm";
const pct = (n: number) => String(Number(n.toFixed(2)));

/** A labelled field with its hint and the slot AdminForm fills with the server's message for it. */
/**
 * A field: only its title is the label (for the control with `id`); the hint below is not part of the
 * field's name, the control points at it with aria-describedby={hintId}.
 */
function Field({ name, id, label, hint, hintId, children }: { name: string; id: string; label: ReactNode; hint?: ReactNode; hintId?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && (
        <span id={hintId} className="text-xs leading-relaxed text-pretty text-muted">
          {hint}
        </span>
      )}
      <span data-error-for={name} className="text-xs text-danger empty:hidden" />
    </div>
  );
}

/**
 * A new offer for one unit: who it is for, the plan, the language, how long it holds and an optional
 * discount. Under the discount it says at once what the client pays and whether the offer goes out
 * now or waits for a team lead. The service checks all of it again against the database.
 */
export function OfferForm(props: OfferFormProps) {
  const [sent, setSent] = useState(0);
  // Once an offer went out the form is empty for the next one: the page stays mounted behind (AdminForm startOver).
  return <OfferFields key={sent} {...props} onSent={() => setSent((n) => n + 1)} />;
}

type OfferFormProps = {
  unitId: string;
  plans: PlanOption[];
  validityDays: number;
  limits: DiscountLimits;
  role: OfferActor["role"];
  price: number;
  currency: Currency;
  clients: ClientOption[];
  /** The client picked to start with. */
  clientId?: string;
};

function OfferFields({
  unitId,
  plans,
  validityDays,
  limits,
  role,
  price,
  currency,
  clients,
  clientId: startClient = "",
  onSent,
}: OfferFormProps & { onSent: () => void }) {
  const t = useT();
  const ids = useId();
  const [discount, setDiscount] = useState("");
  const [clientId, setClientId] = useState(startClient);
  const typed = discount.trim();
  const parsed = typed ? parsePct(typed) : null;
  const value = parsed?.value ?? 0;
  const decision = discountDecision(role, value, limits);
  const own = role === "LEAD" ? limits.leadDiscountPct : limits.agentDiscountPct;

  // What the discount does, as it is typed.
  let tone: "muted" | "warn" | "bad" = "muted";
  let note: ReactNode;
  if (!typed || (parsed && value === 0)) {
    note =
      limits.leadDiscountPct === 0 ? (
        t("The company hasn't set a discount on offers yet, so the offer goes out at the unit's price.", "الشركة لسه ماحددتش خصم على العروض، فالعرض هيطلع بسعر الوحدة.")
      ) : own >= limits.leadDiscountPct ? (
        <>
          {t("Optional, up to", "اختياري، لحد")} <bdi dir="ltr">{pct(own)}%</bdi>.
        </>
      ) : (
        <>
          {t("Optional. Up to", "اختياري. لحد")} <bdi dir="ltr">{pct(own)}%</bdi> {t("the offer goes out straight away, and up to", "العرض بيطلع على طول، ولحد")} <bdi dir="ltr">{pct(limits.leadDiscountPct)}%</bdi> {t("it waits for the team lead's approval.", "بيستنى موافقة قائد الفريق.")}
        </>
      );
  } else if (!parsed || parsed.decimals > 2 || value > DISCOUNT_CAP) {
    tone = "bad";
    note = parsed && parsed.decimals > 2 ? t("At most two digits after the point", "رقمين بعد العلامة بالكتير") : t(`Enter a percentage from 0 to ${DISCOUNT_CAP}`, `اكتب نسبة من 0 لـ ${DISCOUNT_CAP}`);
  } else if (!decision.ok) {
    tone = "bad";
    note = decision.message;
  } else {
    tone = decision.status === "PENDING_APPROVAL" ? "warn" : "muted";
    note = decision.status === "PENDING_APPROVAL" ? t("The offer will wait for the team lead's approval before you can send it.", "العرض هيستنى موافقة قائد الفريق قبل ما تقدر تبعته.") : t("The offer goes out straight away at this price.", "العرض هيطلع على طول بالسعر ده.");
  }
  const net = Math.round(price * (1 - (decision.ok ? value : 0) / 100));
  const showNet = Boolean(typed) && decision.ok && value > 0 && Boolean(parsed) && (parsed?.decimals ?? 0) <= 2;
  const noteClass = { muted: "text-muted", warn: "text-brass-dark", bad: "text-danger" }[tone];

  return (
    <AdminForm action={createOfferAction} onSent={onSent} submitLabel={t("Make the offer", "طلّع العرض")} pendingLabel={t("Preparing the offer…", "بنجهّز العرض…")} submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
      <input type="hidden" name="unitId" value={unitId} />

      <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="mb-3 p-0 font-display text-lg">{t("Client", "العميل")}</legend>
        {clients.length > 0 && (
          <Field name="clientId" id={`${ids}-clientId`} label={t("Client *", "العميل *")} hint={t("Pick from your clients, or register a new client here.", "اختار من عملائك، أو سجّل عميل جديد هنا.")} hintId={`${ids}-client`}>
            <select
              id={`${ids}-clientId`}
              name="clientId"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              aria-describedby={`${ids}-client`}
              className={input}
            >
              <option value="">{t("New client", "عميل جديد")}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {clientId === "" && (
          <>
            <Field name="clientName" id={`${ids}-clientName`} label={t("Client name *", "اسم العميل *")} hint={t("Shown on the offer's cover, and registered in your clients", "بيظهر على غلاف العرض، وبيتسجّل في عملائك")} hintId={`${ids}-name`}>
              <input id={`${ids}-clientName`} name="clientName" maxLength={100} autoComplete="off" aria-describedby={`${ids}-name`} className={input} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                name="clientPhone"
                id={`${ids}-clientPhone`}
                label={t("Client's mobile", "موبايل العميل")}
                hint={t("If the number belongs to one of your clients, the offer is recorded on them. If it belongs to a colleague's client, it won't work. Write a number outside Egypt with the country code after +. WhatsApp opens on this number directly.", "لو الرقم لعميل من عملائك، العرض هيتسجّل عليه. ولو لعميل زميل، مش هينفع. الرقم اللي برّه مصر اكتبه بكود البلد بعد +. والواتساب هيفتح على الرقم على طول.")}
                hintId={`${ids}-phone`}
              >
                <input id={`${ids}-clientPhone`} name="clientPhone" type="tel" dir="ltr" maxLength={40} autoComplete="off" aria-describedby={`${ids}-phone`} className={input} />
              </Field>
              <Field name="clientEmail" id={`${ids}-clientEmail`} label={t("Client's email", "إيميل العميل")} hint={t("Optional, so you can email them the offer", "اختياري، عشان تبعتله العرض بالإيميل")} hintId={`${ids}-email`}>
                <input id={`${ids}-clientEmail`} name="clientEmail" type="email" dir="ltr" maxLength={200} autoComplete="off" aria-describedby={`${ids}-email`} className={input} />
              </Field>
            </div>
          </>
        )}
      </fieldset>

      <div aria-hidden="true" className="border-t border-divider" />

      <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="mb-3 p-0 font-display text-lg">{t("Offer", "العرض")}</legend>
        <Field name="planId" id={`${ids}-planId`} label={t("Payment plan *", "خطة السداد *")}>
          <select id={`${ids}-planId`} name="planId" defaultValue={plans[0]?.id} className={input}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="language" id={`${ids}-language`} label={t("Offer language *", "لغة العرض *")} hint={t("The language the client will read the offer in", "اللغة اللي العميل هيقرا بيها العرض")} hintId={`${ids}-lang`}>
            <select id={`${ids}-language`} name="language" aria-describedby={`${ids}-lang`} defaultValue="en" className={input}>
              <option value="ar">{t("Arabic", "عربي")}</option>
              <option value="en">English</option>
            </select>
          </Field>
          <Field
            name="validityDays"
            id={`${ids}-validityDays`}
            label={t("Valid for how many days *", "ساري كام يوم *")}
            hintId={`${ids}-days`}
            hint={
              <>
                {t("From", "من")} <bdi dir="ltr">{OFFER_VALIDITY_MIN}</bdi> {t("to", "لـ")} <bdi dir="ltr">{OFFER_VALIDITY_MAX}</bdi> {t("days", "يوم")}
              </>
            }
          >
            <input id={`${ids}-validityDays`} name="validityDays" inputMode="numeric" dir="ltr" defaultValue={validityDays} autoComplete="off" aria-describedby={`${ids}-days`} className={`${input} tabular-nums`} />
          </Field>
        </div>
        <div className="flex flex-col gap-3 rounded-xl bg-ink/[0.035] p-4 sm:flex-row sm:items-start sm:gap-6">
          <label className="flex flex-col gap-1.5 text-sm sm:w-40 sm:shrink-0">
            <span className="font-medium text-ink">{t("Discount %", "خصم %")}</span>
            <input
              name="discountPct"
              inputMode="decimal"
              dir="ltr"
              autoComplete="off"
              placeholder="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              aria-describedby={`${ids}-discount`}
              aria-invalid={tone === "bad" || undefined}
              className={`${input} tabular-nums`}
            />
            <span data-error-for="discountPct" className="text-xs text-danger empty:hidden" />
          </label>
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm sm:pt-7">
            <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
              <span className="text-muted">{showNet ? t("Price after discount", "السعر بعد الخصم") : t("Unit price", "سعر الوحدة")}</span>
              <span className="font-medium text-ink">
                <Money value={showNet ? net : price} currency={currency} />
              </span>
              {showNet && (
                <s className="text-xs text-muted">
                  <Money value={price} currency={currency} />
                </s>
              )}
            </span>
            <span id={`${ids}-discount`} aria-live="polite" className={`text-xs leading-relaxed text-pretty ${noteClass}`}>
              {note}
            </span>
          </div>
        </div>
      </fieldset>
    </AdminForm>
  );
}
