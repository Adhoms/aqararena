import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Panel } from "@/components/admin/fields";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { HOLDS_NOUN, OFFERS_NOUN, SALES_NOUN, countAr, formatCountAr as num } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/sales/fields";
import { pendingApprovals } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { TEAM_DAYS, teamTotals } from "@/lib/sales/team";
import { teamActivity } from "@/lib/sales/team-service";

export const metadata: Metadata = { title: "الفريق" };

const FIGURES = [
  ["offers", "عروض طلعت"],
  ["holds", "حجوزات"],
  ["sales", "بيعات"],
  ["live", "حجوزات سارية"],
] as const;

// For team leads only (spec 5.8): offers waiting for approval, and each salesperson's last 30 days.
// An agent gets the not-found page.
export default async function SalesTeamPage() {
  const me = await requireSales();
  if (me.role !== "LEAD") notFound();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [rows, pending] = await Promise.all([teamActivity(actor), pendingApprovals(actor)]);
  const t = teamTotals(rows);
  return (
    <SalesShell me={me} title="الفريق">
      {/* The result of approving or rejecting, above the lists: the row that ran it leaves the page. */}
      <HoldStatus top>
        <Panel title={`مستنية موافقتك (${num(pending.length)})`}>
          {pending.length ? <OfferList offers={pending} decide showOwner /> : <p className="m-0 text-sm text-muted">مفيش عروض مستنية موافقة.</p>}
        </Panel>
        <section aria-labelledby="team-title" className="admin-panel flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="team-title" className="font-display text-xl">
              آخر {num(TEAM_DAYS)} يوم
            </h2>
            {/* «الساري دلوقتي» before the count, so it reads right with one hold, two or many. */}
            <p className="m-0 text-sm text-pretty text-muted">
              الفريق {t.offers ? `طلّع ${countAr(t.offers, OFFERS_NOUN)}` : "ماطلّعش عروض"}، و{t.holds ? `عمل ${countAr(t.holds, HOLDS_NOUN)}` : "ماعملش حجوزات"}، و{t.sales ? `باع ${countAr(t.sales, SALES_NOUN)}` : "مفيش بيعات"}.{" "}
              {t.live ? `الساري دلوقتي ${countAr(t.live, HOLDS_NOUN)}.` : "مفيش حجوزات سارية دلوقتي."}
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 md:flex-row md:items-center md:justify-between">
                <span className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-ink">
                  <bdi className="wrap-anywhere">{r.nameAr}</bdi>
                  <span className="admin-badge">{ROLE_LABELS[r.role]}</span>
                  {r.status !== "ACTIVE" && <span className="admin-badge-off">موقوف</span>}
                </span>
                <dl className="m-0 grid grid-cols-4 gap-2 text-center md:w-[28rem] md:shrink-0">
                  {FIGURES.map(([key, label]) => (
                    // The figures line up at the bottom when a label takes two lines.
                    <div key={key} className="flex flex-col justify-between gap-0.5">
                      <dt className="text-xs text-balance text-muted">{label}</dt>
                      <dd className="m-0 font-display text-lg tabular-nums">{num(r[key])}</dd>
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
