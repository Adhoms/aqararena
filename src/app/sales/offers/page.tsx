import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/admin/fields";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { PendingApprovals } from "@/components/sales/pending-approvals";
import { SalesShell } from "@/components/sales/sales-shell";
import { formatCountUi } from "@/lib/format";
import { myOffers, pendingApprovals } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("My offers", "عروضي") };
}
// An offer's PDF is made after a lead approves it here (a headless Chromium): give it time.
export const maxDuration = 60;

// My offers with their state now; a team lead also gets the team's offers waiting for approval
// (the team page shows them too).
export default async function SalesOffersPage() {
  const t = await getT();
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [mine, pending] = await Promise.all([myOffers(actor), pendingApprovals(actor)]);
  return (
    <SalesShell me={me} title={t("My offers", "عروضي")}>
      {/* The result of approving or rejecting, above the lists: the row that ran it leaves the page. */}
      <HoldStatus top>
        {me.role === "LEAD" && <PendingApprovals pending={pending} />}
        <Panel title={t(`My offers (${formatCountUi(mine.total, t.locale)})`, `عروضي (${formatCountUi(mine.total, t.locale)})`)}>
          {mine.offers.length ? (
            <div className="flex flex-col gap-3">
              <OfferList offers={mine.offers} />
              {mine.total > mine.offers.length && (
                <p className="m-0 text-xs text-muted">
                  {t("Showing the latest", "بيظهر أحدث")} {formatCountUi(mine.offers.length, t.locale)} {t("of", "من")} {formatCountUi(mine.total, t.locale)}{t(". Older ones are in each client's file.", ". الأقدم هتلاقيه في ملف كل عميل.")}
                </p>
              )}
            </div>
          ) : (
            <p className="m-0 text-sm text-muted">
              {t("You haven't made any offers yet. Open a unit from", "لسه ماعملتش عروض. افتح وحدة من")} <Link href="/sales">{t("Inventory", "المخزون")}</Link> {t("and press \"Price offer\".", "واضغط «عرض سعر».")}
            </p>
          )}
        </Panel>
      </HoldStatus>
    </SalesShell>
  );
}
