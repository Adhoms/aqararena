import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoldStatus } from "@/components/sales/hold-status";
import { PendingApprovals } from "@/components/sales/pending-approvals";
import { SalesShell } from "@/components/sales/sales-shell";
import { HOLDS_NOUN, OFFERS_NOUN, SALES_NOUN, countOneUi, formatCountUi } from "@/lib/format";
import { roleLabel } from "@/lib/sales/fields";
import { pendingApprovals } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { TEAM_DAYS, teamTotals } from "@/lib/sales/team";
import { teamActivity } from "@/lib/sales/team-service";
import { getT } from "@/i18n/server";
import { nameIn } from "@/i18n/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Team", "الفريق") };
}
// An offer's PDF is made after a lead approves it here (a headless Chromium): give it time.
export const maxDuration = 60;

// For team leads only (spec 5.8): offers waiting for approval, and each salesperson's last 30 days.
// An agent gets the not-found page.
export default async function SalesTeamPage() {
  const t = await getT();
  const me = await requireSales();
  if (me.role !== "LEAD") notFound();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [rows, pending] = await Promise.all([teamActivity(actor), pendingApprovals(actor)]);
  const totals = teamTotals(rows);
  const FIGURES = [
    ["offers", t("Offers sent", "عروض طلعت")],
    ["holds", t("Holds", "حجوزات")],
    ["sales", t("Sales", "بيعات")],
    ["live", t("Live holds", "حجوزات سارية")],
  ] as const;
  const summary = t(
    `The team ${totals.offers ? `sent ${countOneUi(totals.offers, OFFERS_NOUN, "en")}` : "sent no offers"}, ${totals.holds ? `made ${countOneUi(totals.holds, HOLDS_NOUN, "en")}` : "made no holds"}, and ${totals.sales ? `sold ${countOneUi(totals.sales, SALES_NOUN, "en")}` : "made no sales"}.`,
    `الفريق ${totals.offers ? `طلّع ${countOneUi(totals.offers, OFFERS_NOUN, "ar")}` : "ماطلّعش عروض"}، و${totals.holds ? `عمل ${countOneUi(totals.holds, HOLDS_NOUN, "ar")}` : "ماعملش حجوزات"}، و${totals.sales ? `باع ${countOneUi(totals.sales, SALES_NOUN, "ar")}` : "مفيش بيعات"}.`,
  );
  return (
    <SalesShell me={me} title={t("Team", "الفريق")}>
      {/* The result of approving or rejecting, above the lists: the row that ran it leaves the page. */}
      <HoldStatus top>
        <PendingApprovals pending={pending} />
        <section aria-labelledby="team-title" className="admin-panel flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="team-title" className="font-display text-xl">
              {t(`Last ${formatCountUi(TEAM_DAYS, t.locale)} days`, `آخر ${formatCountUi(TEAM_DAYS, t.locale)} يوم`)}
            </h2>
                        <p className="m-0 text-sm text-pretty text-muted">
              {summary}{" "}
              {totals.live ? t(`Live right now: ${countOneUi(totals.live, HOLDS_NOUN, t.locale)}.`, `الساري دلوقتي ${countOneUi(totals.live, HOLDS_NOUN, t.locale)}.`) : t("No live holds right now.", "مفيش حجوزات سارية دلوقتي.")}
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 md:flex-row md:items-center md:justify-between">
                <span className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-ink">
                  <bdi className="wrap-anywhere">{nameIn(t, r.nameAr, r.nameEn)}</bdi>
                  <span className="admin-badge">{roleLabel(r.role, t)}</span>
                  {r.status !== "ACTIVE" && <span className="admin-badge-off">{t("Suspended", "موقوف")}</span>}
                </span>
                <dl className="m-0 grid grid-cols-4 gap-2 text-center md:w-[28rem] md:shrink-0">
                  {FIGURES.map(([key, label]) => (
                    // The figures line up at the bottom when a label takes two lines.
                    <div key={key} className="flex flex-col justify-between gap-0.5">
                      <dt className="text-xs text-balance text-muted">{label}</dt>
                      <dd className="m-0 font-display text-lg tabular-nums">{formatCountUi(r[key], t.locale)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      </HoldStatus>
    </SalesShell>
  );
}
