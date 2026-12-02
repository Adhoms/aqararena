import { formatCountUi, countUi, formatDateTimeUi } from "@/lib/format";
import { AdminForm } from "@/components/admin/admin-form";
import { holdUnit } from "@/app/sales/hold-actions";
import { HOURS_NOUN } from "@/lib/format";
import type { ClientOption } from "@/lib/sales/client-service";
import type { SalesState } from "@/lib/sales/holds";
import type { UnitHoldView } from "@/lib/sales/inventory";
import type { SalesUser } from "@/lib/sales/session";
import { Field, SALES_INPUT, describedBy } from "./field";
import { CancelHoldButton, ConvertHoldButton } from "./hold-buttons";
import { HoldFor } from "./hold-for";
import { HoldStatus } from "./hold-status";
import { getT } from "@/i18n/server";
import { nameIn } from "@/i18n/ui";

/** The unit's temporary hold and what this salesperson may do: hold it, confirm or cancel their own, or (team lead) cancel a colleague's. */
export async function HoldPanel({
  me,
  unitId,
  state,
  hold,
  hours,
  clients,
  moreClients,
}: {
  me: SalesUser;
  unitId: string;
  state: SalesState;
  hold: UnitHoldView | null;
  hours: number;
  clients: ClientOption[];
  /** The salesperson has more clients than `clients` lists. */
  moreClients: boolean;
}) {
  const t = await getT();
  const mine = hold?.salesAccountId === me.id;
  // Another unit's page left behind stays mounted, hidden (cacheComponents): the ids here carry the unit's.
  const ids = (name: string) => `${name}-${unitId}`;
  const clientField = ids("hold-client");
  const noteField = ids("hold-note");
  return (
    <section aria-labelledby={ids("hold-title")} className="admin-panel flex flex-col gap-4">
      {/* Focus comes back here after an action refreshes the box (see HoldStatus). */}
      <h2 id={ids("hold-title")} tabIndex={-1} className="font-display text-xl">
        {t("Temporary hold", "الحجز المؤقت")}
      </h2>
      {/* Keyed by unit: the last result belongs to this unit only. */}
      <HoldStatus key={unitId}>
        {state === "AVAILABLE" && (
          <AdminForm
            action={holdUnit}
            submitLabel={t(`Hold it for ${countUi(hours, HOURS_NOUN, t.locale)}`, `احجزها ${countUi(hours, HOURS_NOUN, t.locale)}`)}
            submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0"
            pendingLabel={t("Holding…", "جارٍ الحجز…")}
          >
            <input type="hidden" name="unitId" value={unitId} />
            {clients.length > 0 && (
              <Field
                name="clientId"
                id={clientField}
                label={t("Client (optional)", "العميل (اختياري)")}
                hint={t("The hold will be recorded in the client's file.", "الحجز هيتسجّل في ملف العميل.") + (moreClients ? " " + t(`The list has only the last ${formatCountUi(clients.length, t.locale)} clients you worked on. If your client isn't in it, save any edit in their file and they'll show up.`, `القايمة فيها آخر ${formatCountUi(clients.length, t.locale)} عميل اشتغلت عليهم بس. لو عميلك مش فيها، احفظ أي تعديل في ملفه وهيظهر فيها.`) : "")}
              >
                <select id={clientField} name="clientId" defaultValue="" aria-describedby={describedBy(clientField)} className={SALES_INPUT}>
                  <option value="">{t("Without a client", "من غير عميل")}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field
              name="clientNote"
              id={noteField}
              label={t("Note (optional)", "ملاحظة (اختياري)")}
              hint={t("Up to 200 characters, visible to you and team leads only. ", "لحد ٢٠٠ حرف، بتبان ليك ولقادة الفريق بس. ") + (clients.length > 0 ? t("If the hold is for a client, pick them above and don't write their name here.", "لو الحجز لعميل اختاره من فوق، ماتكتبش اسمه هنا.") : t("If the hold is for a client, add them to your clients first and you can pick them here.", "لو الحجز لعميل، سجّله في عملائك الأول وهيبان هنا تختاره."))}
            >
              <input id={noteField} name="clientNote" maxLength={200} autoComplete="off" aria-describedby={describedBy(noteField)} className={SALES_INPUT} />
            </Field>
            <p className="m-0 text-xs leading-relaxed text-pretty text-muted">
              {t("The unit shows as \"temporarily held\" to the whole team until you confirm the hold or cancel it. If time runs out without confirmation, it goes back to available by itself.", "الوحدة هتبان «محجوزة مؤقتًا» لكل الفريق لحد ما تأكد الحجز أو تلغيه. لو الوقت خلص من غير تأكيد بترجع متاحة لوحدها.")}
            </p>
          </AdminForm>
        )}
        {state === "HELD" && hold && (
          <div className="flex flex-col gap-3">
            <p className="m-0 rounded-xl bg-brass-soft px-4 py-3 text-sm leading-relaxed text-brass-dark">
              {mine ? t("Held by you", "محجوزة ليك") : t(`Temporarily held for ${nameIn(t, hold.holder, hold.holderEn)}`, `محجوزة مؤقتًا لـ ${nameIn(t, hold.holder, hold.holderEn)}`)} {t("until", "لحد")} <b className="font-semibold">{formatDateTimeUi(hold.expiresAt, t.locale)}</b>
              {(hold.client || hold.clientNote) && (
                <span className="mt-1 block text-body">
                  <HoldFor client={hold.client} note={hold.clientNote} />
                </span>
              )}
            </p>
            {mine ? (
              <>
                <p className="m-0 text-xs leading-relaxed text-pretty text-muted">{t("Confirm the hold when the client pays, or cancel it so your colleagues can hold the unit.", "أكّد الحجز لما العميل يدفع، أو ألغيه عشان زمايلك يقدروا يحجزوها.")}</p>
                <div className="flex flex-wrap items-start gap-3">
                  <ConvertHoldButton holdId={hold.id} />
                  <CancelHoldButton holdId={hold.id} />
                </div>
              </>
            ) : (
              <>
                <p className="m-0 text-xs leading-relaxed text-pretty text-muted">{t("You can't hold it until the hold ends or is cancelled.", "مينفعش تحجزها لحد ما الحجز يخلص أو يتلغى.")}</p>
                {me.role === "LEAD" && <CancelHoldButton holdId={hold.id} holder={nameIn(t, hold.holder, hold.holderEn)} />}
              </>
            )}
          </div>
        )}
        {state === "RESERVED" && <p className="m-0 text-sm text-muted">{t("This unit is reserved (the hold was confirmed), so it can't be held temporarily.", "الوحدة دي محجوزة (الحجز اتأكد)، فمينفعش تتحجز مؤقتًا.")}</p>}
        {state === "SOLD" && <p className="m-0 text-sm text-muted">{t("This unit was sold.", "الوحدة دي اتباعت.")}</p>}
      </HoldStatus>
    </section>
  );
}
