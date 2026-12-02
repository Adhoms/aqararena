import { Panel } from "@/components/admin/fields";
import { formatCountUi } from "@/lib/format";
import type { OfferPage } from "@/lib/sales/offer-service";
import { OfferList } from "./offer-list";
import { getT } from "@/i18n/server";

/** A team lead's offers waiting for approval (the team page and «عروضي»): the true count, the oldest listed first. */
export async function PendingApprovals({ pending }: { pending: OfferPage }) {
  const t = await getT();
  const { offers, total } = pending;
  return (
    <Panel title={t(`Waiting for your approval (${formatCountUi(total, t.locale)})`, `مستنية موافقتك (${formatCountUi(total, t.locale)})`)}>
      {offers.length ? (
        <div className="flex flex-col gap-3">
          <OfferList offers={offers} decide showOwner />
          {total > offers.length && (
            <p className="m-0 text-xs text-muted">
              {t("Showing the oldest", "بيظهر أقدم")} {formatCountUi(offers.length, t.locale)} {t("of", "من")} {formatCountUi(total, t.locale)}{t(". Finish some of them to see the rest.", ". خلّص منهم عشان يظهر الباقي.")}
            </p>
          )}
        </div>
      ) : (
        <p className="m-0 text-sm text-muted">{t("No offers waiting for approval.", "مفيش عروض مستنية موافقة.")}</p>
      )}
    </Panel>
  );
}
