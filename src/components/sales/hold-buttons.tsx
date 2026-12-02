import { AdminForm } from "@/components/admin/admin-form";
import { cancelUnitHold, convertUnitHold } from "@/app/sales/hold-actions";
import { getT } from "@/i18n/server";

// Salespeople press these on phones: a 44 px tall button there, the usual admin size from `sm` up.
const touch = "min-h-11 justify-center sm:min-h-0";

/** The holder confirms the hold: the unit becomes «محجوزة» for good. */
export async function ConvertHoldButton({ holdId }: { holdId: string }) {
  const t = await getT();
  return (
    <AdminForm
      action={convertUnitHold}
      submitLabel={t("Confirm the hold", "تأكيد الحجز")}
      submitClassName={`admin-btn ${touch}`}
      pendingLabel={t("Confirming…", "جارٍ التأكيد…")}
      confirmText={t("Confirm the hold? The unit becomes \"Reserved\" in the inventory and won't go back to available by itself.", "تأكيد الحجز؟ الوحدة هتبقى «محجوزة» في المخزون ومش هترجع متاحة لوحدها.")}
    >
      <input type="hidden" name="holdId" value={holdId} />
    </AdminForm>
  );
}

/** The holder or a team lead cancels the hold: the unit is available to everyone again. */
export async function CancelHoldButton({ holdId, holder }: { holdId: string; holder?: string }) {
  const t = await getT();
  return (
    <AdminForm
      action={cancelUnitHold}
      submitLabel={t("Cancel the hold", "إلغاء الحجز")}
      submitClassName={`admin-btn-ghost ${touch}`}
      pendingLabel={t("Cancelling…", "جارٍ الإلغاء…")}
      confirmText={holder ? t(`Cancel the hold of ${holder}? The unit goes back to available for the whole team.`, `إلغاء حجز ${holder}؟ الوحدة هترجع متاحة لكل الفريق.`) : t("Cancel the hold? The unit goes back to available for the whole team.", "إلغاء الحجز؟ الوحدة هترجع متاحة لكل الفريق.")}
    >
      <input type="hidden" name="holdId" value={holdId} />
    </AdminForm>
  );
}
