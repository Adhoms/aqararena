import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/admin/fields";
import { ClientList } from "@/components/sales/client-list";
import { SALES_INPUT } from "@/components/sales/field";
import { FlashNote } from "@/components/sales/flash-note";
import { SalesShell } from "@/components/sales/sales-shell";
import { CLIENTS_NOUN, formatCountUi, countOneUi } from "@/lib/format";
import { erasedMessage } from "@/lib/sales/client-erasure";
import { CLIENT_LIST_LIMIT, dueFollowUpCount, dueFollowUps, listClients } from "@/lib/sales/client-service";
import { CLIENT_STAGES, stageLabel, canExportClients, type ClientStageValue } from "@/lib/sales/clients";
import { requireSales } from "@/lib/sales/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Clients", "العملاء") };
}

const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
const listHref = (stage?: string, q?: string, allDue?: boolean) => {
  const p = new URLSearchParams();
  if (stage) p.set("stage", stage);
  if (q) p.set("q", q);
  if (allDue) p.set("due", "all");
  const s = p.toString();
  return s ? `/sales/clients?${s}` : "/sales/clients";
};
const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm no-underline sm:min-h-9";

/** Today's follow-ups shown before the rest is asked for (?due=all). */
const FOLLOW_UPS_SHOWN = 20;

// The salesperson's clients (a team lead: the team's, with each owner): today's follow-ups first, then
// every client by stage, with a search by name, phone or email. The filters live in the address.
export default async function SalesClientsPage({ searchParams }: PageProps<"/sales/clients">) {
  const t = await getT();
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const params = await searchParams;
  const typedStage = one(params.stage);
  const stage = (CLIENT_STAGES as readonly string[]).includes(typedStage) ? (typedStage as ClientStageValue) : undefined;
  const q = one(params.q).slice(0, 100);
  const now = new Date();
  const deleted = one(params.deleted);
  const allDue = params.due === "all";
  const [due, dueCount, list] = await Promise.all([
    dueFollowUps(actor, now, allDue ? CLIENT_LIST_LIMIT : FOLLOW_UPS_SHOWN),
    dueFollowUpCount(actor),
    listClients(actor, { stage, q }),
  ]);
  // The true count (the menu's too); without it, what is listed.
  const dueTotal = Math.max(dueCount ?? 0, due.length);
  const lead = me.role === "LEAD";
  const shown = stage ? list.counts[stage] : list.total;
  return (
    <SalesShell
      me={me}
      title={lead ? t("Clients", "العملاء") : t("My clients", "عملائي")}
      actions={
        <div className="flex flex-col gap-1.5 sm:items-end">
          <div className="flex flex-wrap gap-2">
            {canExportClients(actor) && (
              // A plain link: the browser downloads the file (a Link would fetch it as a page).
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- a route handler, not a page
              <a href="/sales/clients/export" aria-describedby="export-note" className="press admin-btn-ghost min-h-11 sm:min-h-9">
                {t("Export CSV", "تصدير CSV")}
              </a>
            )}
            <Link href="/sales/clients/new" className="press admin-btn min-h-11 sm:min-h-9">
              {t("New client", "عميل جديد")}
            </Link>
          </div>
          {canExportClients(actor) && (
            <p id="export-note" className="m-0 text-xs text-muted">
              {t("If the columns come out stuck together in Excel, open it from", "لو الأعمدة طلعت لازقة في Excel: افتحه من")} <bdi dir="ltr">Data &gt; From Text/CSV</bdi>
            </p>
          )}
        </div>
      }
    >
      {lead && deleted && (
        <FlashNote key={deleted} param="deleted" once={deleted}>
          {erasedMessage(t)}
        </FlashNote>
      )}
      <Panel title={t(`Follow-ups today (${formatCountUi(dueTotal, t.locale)})`, `متابعات النهارده (${formatCountUi(dueTotal, t.locale)})`)}>
        {due.length ? (
          <div className="flex flex-col gap-3">
            <ClientList clients={due} now={now} showOwner={lead} />
            {dueTotal > due.length &&
              (allDue ? (
                <p className="m-0 text-xs text-muted">
                  {t("Showing the first", "بيظهر أول")} {formatCountUi(due.length, t.locale)} {t("of", "من")} {formatCountUi(dueTotal, t.locale)}{t(". Finish some of them to see the rest.", ". خلّص منهم عشان يظهر الباقي.")}
                </p>
              ) : (
                <Link href={listHref(stage, q, true)} className="press admin-btn-ghost min-h-11 justify-center self-start sm:min-h-9">
                  {t("See all (", "شوف الكل (")}{formatCountUi(dueTotal, t.locale)})
                </Link>
              ))}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted">{t("No follow-ups today. Set \"Next follow-up\" from any client's file.", "مفيش متابعات النهارده. حدّد «المتابعة الجاية» من ملف أي عميل.")}</p>
        )}
      </Panel>
      <section aria-labelledby="clients-title" className="admin-panel flex flex-col gap-4">
        <h2 id="clients-title" className="font-display text-xl">
          {shown ? countOneUi(shown, CLIENTS_NOUN, t.locale) : t("No clients", "مفيش عملاء")}
          {stage && <span className="text-muted"> · {stageLabel(stage, t)}</span>}
          {q && (
            <span className="text-muted">
              {t(" matching “", " فيهم «")}
              <bdi className="wrap-anywhere">{q}</bdi>
              {t("”", "»")}
            </span>
          )}
        </h2>
        <form method="get" action="/sales/clients" role="search" className="flex flex-col gap-1.5 text-sm sm:max-w-md">
          <label htmlFor="clients-q" className="font-medium text-ink">
            {t("Search", "دوّر")}
          </label>
          <div className="flex gap-2">
            {stage && <input type="hidden" name="stage" value={stage} />}
            <input id="clients-q" name="q" type="search" defaultValue={q} maxLength={100} autoComplete="off" aria-describedby="clients-q-hint" className={`${SALES_INPUT} min-w-0 flex-1`} />
            <button type="submit" className="press admin-btn min-h-11 shrink-0 sm:min-h-10">
              {t("Search", "دوّر")}
            </button>
          </div>
          <span id="clients-q-hint" className="text-xs text-muted">
            {t("By name, number or email.", "بالاسم أو الرقم أو الإيميل.")}
          </span>
        </form>
        <nav aria-label={t("Stages", "المراحل")} className="flex flex-wrap gap-1.5">
          {[undefined, ...CLIENT_STAGES].map((s) => {
            const current = s === stage;
            return (
              <Link
                key={s ?? "all"}
                href={listHref(s, q)}
                aria-current={current ? "page" : undefined}
                className={`${chip} ${current ? "bg-brass-soft font-medium text-brass-dark" : "text-body ring-1 ring-inset ring-line hover:bg-ink/5"}`}
              >
                {s ? stageLabel(s, t) : t("All", "الكل")}
                <span className="text-xs text-muted tabular-nums">{formatCountUi(s ? list.counts[s] : list.total, t.locale)}</span>
              </Link>
            );
          })}
        </nav>
        {list.rows.length ? (
          <ClientList clients={list.rows} now={now} showOwner={lead} />
        ) : (
          <p className="m-0 rounded-2xl border border-dashed border-line-strong px-5 py-6 text-sm text-muted">
            {q || stage ? (
              <>
                {t("No clients like that.", "مفيش عملاء كده.")} <Link href="/sales/clients">{t("Clear the search", "امسح البحث")}</Link>.
              </>
            ) : (
              <>
                {t("No clients yet.", "لسه مفيش عملاء.")} <Link href="/sales/clients/new">{t("Add your first client", "سجّل أول عميل")}</Link>{t(", or make a price offer and the client is registered with it.", "، أو اعمل عرض سعر والعميل هيتسجّل معاه.")}
              </>
            )}
          </p>
        )}
        {shown > list.rows.length && (
          <p className="m-0 text-xs text-muted">{t("Showing the latest", "بيظهر أحدث")} {formatCountUi(list.rows.length, t.locale)} {t("of", "من")} {formatCountUi(shown, t.locale)}{t(". Search by name or number to find the rest.", ". دوّر بالاسم أو الرقم عشان توصل للباقي.")}</p>
        )}
      </section>
    </SalesShell>
  );
}
