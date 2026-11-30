import { Panel } from "@/components/admin/fields";
import { formatCountAr as num } from "@/lib/format";
import type { OfferPage } from "@/lib/sales/offer-service";
import { OfferList } from "./offer-list";

/** A team lead's offers waiting for approval (the team page and «عروضي»): the true count, the oldest listed first. */
export function PendingApprovals({ pending }: { pending: OfferPage }) {
  const { offers, total } = pending;
  return (
    <Panel title={`مستنية موافقتك (${num(total)})`}>
      {offers.length ? (
        <div className="flex flex-col gap-3">
          <OfferList offers={offers} decide showOwner />
          {total > offers.length && (
            <p className="m-0 text-xs text-muted">
              بيظهر أقدم {num(offers.length)} من {num(total)}. خلّص منهم عشان يظهر الباقي.
            </p>
          )}
        </div>
      ) : (
        <p className="m-0 text-sm text-muted">مفيش عروض مستنية موافقة.</p>
      )}
    </Panel>
  );
}
