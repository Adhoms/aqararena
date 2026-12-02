import { AdminForm } from "@/components/admin/admin-form";
import { approveOfferAction, cancelOfferAction } from "@/app/sales/offer-actions";
import { getT } from "@/i18n/server";

// Salespeople press these on phones: a 44 px tall button filling its cell of the two-column grid
// there (the offer list and the offer page), the usual admin size from `sm` up.
const touch = "min-h-11 w-full justify-center sm:min-h-0 sm:w-auto";

/** A team lead approves the discount: the offer goes out, valid from today. */
export async function ApproveOfferButton({ offerId }: { offerId: string }) {
  const t = await getT();
  return (
    <AdminForm
      action={approveOfferAction}
      submitLabel={t("Approve", "موافقة")}
      pendingLabel={t("Approving…", "جارٍ الموافقة…")}
      submitClassName={`press admin-btn ${touch}`}
      confirmText={t("Approve the discount? The offer goes out now and its validity starts today.", "توافق على الخصم؟ العرض هيطلع من دلوقتي وصلاحيته تبدأ من النهارده.")}
    >
      <input type="hidden" name="offerId" value={offerId} />
    </AdminForm>
  );
}

/** Reject (a lead, on a pending offer), withdraw (its salesperson, while pending) or cancel (an offer that went out). */
export async function CancelOfferButton({ offerId, mode }: { offerId: string; mode: "reject" | "withdraw" | "cancel" }) {
  const t = await getT();
  const MODES = {
    // A team lead turns down a colleague's request.
    reject: { label: t("Reject", "رفض"), confirm: t("Reject this discount? The offer shows as cancelled to the salesperson and doesn't go out to the client.", "ترفض الخصم ده؟ العرض هيبان للسيلز «اتلغى» ومش هيطلع للعميل.") },
    // The salesperson takes back their own request before a lead decides.
    withdraw: { label: t("Withdraw the request", "اسحب الطلب"), confirm: t("Withdraw the discount request? The offer is cancelled and doesn't go out to the client.", "تسحب طلب الخصم؟ العرض هيتلغى ومش هيطلع للعميل.") },
    // An offer that went out.
    cancel: { label: t("Cancel the offer", "إلغاء العرض"), confirm: t("Cancel the offer? If the client opens the link they will see it was cancelled.", "تلغي العرض؟ لو العميل فتح الرابط هيلاقي إنه اتلغى.") },
  } as const;
  const m = MODES[mode];
  return (
    <AdminForm action={cancelOfferAction} submitLabel={m.label} pendingLabel={t("…", "جارٍ…")} submitClassName={`press admin-btn-ghost ${touch}`} confirmText={m.confirm}>
      <input type="hidden" name="offerId" value={offerId} />
    </AdminForm>
  );
}
