import { nameIn } from "@/i18n/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Panel } from "@/components/admin/fields";
import { CancelHoldButton, ConvertHoldButton } from "@/components/sales/hold-buttons";
import { HoldFor } from "@/components/sales/hold-for";
import { HoldStatus } from "@/components/sales/hold-status";
import { SalesShell } from "@/components/sales/sales-shell";
import { formatCountUi, formatDateTimeUi, formatDateUi } from "@/lib/format";
import { holdOutcome, subTypeSingular, unitLabel } from "@/lib/sales/labels";
import { myHolds, RECENT_DAYS, RECENT_LIMIT, type HoldRow } from "@/lib/sales/my-holds";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("My holds", "حجوزاتي") };
}

/** One hold. `linked` false: Sales no longer shows the unit, so it is named without a link to its page. */
async function HoldItem({
  h,
  viewer,
  detail,
  tone,
  linked = true,
  children,
}: {
  h: HoldRow;
  viewer: { id: string; role: "AGENT" | "LEAD" };
  detail: ReactNode;
  tone?: "good";
  linked?: boolean;
  children?: ReactNode;
}) {
  const t = await getT();
  const ty = h.unit.typology;
  const name = (
    <>
      <bdi dir="ltr" className="font-semibold">
        {unitLabel(h.unit, t)}
      </bdi>{" "}
      · {nameIn(t, h.unit.typology.project.nameAr, h.unit.typology.project.nameEn)}
    </>
  );
  return (
    <li className="flex flex-col gap-3 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {linked ? (
          <Link href={`/sales/units/${h.unitId}`} className="inline-flex min-h-11 flex-wrap items-center gap-x-1 font-medium text-ink no-underline hover:underline sm:min-h-0">
            {name}
          </Link>
        ) : (
          <span className="inline-flex flex-wrap items-center gap-x-1 font-medium text-ink">{name}</span>
        )}
        <span className="text-sm text-muted">
          <bdi dir="ltr">{ty.code}</bdi> · {nameIn(t, ty.nameAr, ty.nameEn) ?? subTypeSingular(ty.subType, t)}
        </span>
        <span className={`text-sm ${tone === "good" ? "admin-ok" : "text-body"}`}>{detail}</span>
        {(h.client || h.clientNote) && (
          <span className="text-sm text-muted">
            <HoldFor client={h.client && (h.client.ownerId === viewer.id || viewer.role === "LEAD") ? h.client : null} note={h.clientNote} />
          </span>
        )}
      </div>
      {children && <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-start">{children}</div>}
    </li>
  );
}

const List = ({ children }: { children: ReactNode }) => <ul className="m-0 flex list-none flex-col p-0">{children}</ul>;
const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;

// My live holds, how my holds of the last 30 days ended, and for a team lead the team's live holds.
// It reads the session on every request, so it renders per request (the Sales layout's Suspense holds it).
export default async function SalesHoldsPage() {
  const t = await getT();
  const me = await requireSales();
  const { mine, recent, team } = await myHolds({ id: me.id, role: me.role, developerId: me.developer.id });
  const isLead = me.role === "LEAD";

  return (
    <SalesShell me={me} title={t("My holds", "حجوزاتي")}>
      {/* The result of confirming or cancelling, above the lists: the row that ran it leaves the page. */}
      <HoldStatus top>
        <Panel title={t(`Live (${formatCountUi(mine.length, t.locale)})`, `السارية (${formatCountUi(mine.length, t.locale)})`)}>
          {mine.length === 0 ? (
            <Empty>
              {t("No live holds right now. Hold a unit from its page in", "مفيش حجوزات سارية دلوقتي. احجز وحدة من صفحتها في")} <Link href="/sales">{t("Inventory", "المخزون")}</Link>.
            </Empty>
          ) : (
            <List>
              {mine.map((h) => (
                <HoldItem key={h.id} h={h} viewer={me} detail={t(`until ${formatDateTimeUi(h.expiresAt, t.locale)}`, `لحد ${formatDateTimeUi(h.expiresAt, t.locale)}`)}>
                  <ConvertHoldButton holdId={h.id} />
                  <CancelHoldButton holdId={h.id} />
                </HoldItem>
              ))}
            </List>
          )}
        </Panel>

        {isLead && (
          <Panel title={t(`Team holds (${formatCountUi(team.length, t.locale)})`, `حجوزات الفريق (${formatCountUi(team.length, t.locale)})`)}>
            {team.length === 0 ? (
              <Empty>{t("Nobody on the team is holding units right now.", "مفيش حد من الفريق حاجز وحدات دلوقتي.")}</Empty>
            ) : (
              <List>
                {team.map((h) => (
                  <HoldItem key={h.id} h={h} viewer={me} detail={t(`${nameIn(t, h.salesAccount.nameAr, h.salesAccount.nameEn)} · until ${formatDateTimeUi(h.expiresAt, t.locale)}`, `${nameIn(t, h.salesAccount.nameAr, h.salesAccount.nameEn)} · لحد ${formatDateTimeUi(h.expiresAt, t.locale)}`)}>
                    <CancelHoldButton holdId={h.id} holder={nameIn(t, h.salesAccount.nameAr, h.salesAccount.nameEn)} />
                  </HoldItem>
                ))}
              </List>
            )}
          </Panel>
        )}

        <Panel title={recent.length >= RECENT_LIMIT ? t(`Last ${formatCountUi(RECENT_LIMIT, t.locale)} holds`, `آخر ${formatCountUi(RECENT_LIMIT, t.locale)} حجز`) : t(`Last ${formatCountUi(RECENT_DAYS, t.locale)} days`, `آخر ${formatCountUi(RECENT_DAYS, t.locale)} يوم`)}>
          {recent.length === 0 ? (
            <Empty>{t("No holds ended in the last", "مفيش حجوزات خلصت في آخر")} {formatCountUi(RECENT_DAYS, t.locale)} {t("days.", "يوم.")}</Empty>
          ) : (
            <List>
              {recent.map((h) => (
                <HoldItem
                  key={h.id}
                  h={h}
                  viewer={me}
                  linked={h.inSales}
                  tone={h.status === "CONVERTED" ? "good" : undefined}
                  detail={`${holdOutcome(h, t)}${h.releasedBy && h.releasedById !== h.salesAccountId ? t(` by ${nameIn(t, h.releasedBy.nameAr, h.releasedBy.nameEn)}`, ` بواسطة ${nameIn(t, h.releasedBy.nameAr, h.releasedBy.nameEn)}`) : ""}${!h.inSales && h.releaseReason !== "OUT_OF_SALES" ? t(" · the unit is no longer offered", " · الوحدة مبقتش معروضة") : ""} · ${t("made", "اتعمل")} ${formatDateUi(h.createdAt, t.locale)}`}
                />
              ))}
            </List>
          )}
        </Panel>
      </HoldStatus>
    </SalesShell>
  );
}
