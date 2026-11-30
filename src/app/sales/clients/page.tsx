import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/admin/fields";
import { ClientList } from "@/components/sales/client-list";
import { SALES_INPUT } from "@/components/sales/field";
import { SalesShell } from "@/components/sales/sales-shell";
import { CLIENTS_NOUN, countAr, formatCountAr as num } from "@/lib/format";
import { ERASED_MESSAGE } from "@/lib/sales/client-erasure";
import { CLIENT_LIST_LIMIT, dueFollowUps, listClients } from "@/lib/sales/client-service";
import { CLIENT_STAGES, STAGE_LABELS, canExportClients, type ClientStageValue } from "@/lib/sales/clients";
import { requireSales } from "@/lib/sales/session";

export const metadata: Metadata = { title: "العملاء" };

const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
const listHref = (stage?: string, q?: string) => {
  const p = new URLSearchParams();
  if (stage) p.set("stage", stage);
  if (q) p.set("q", q);
  const s = p.toString();
  return s ? `/sales/clients?${s}` : "/sales/clients";
};
const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm no-underline sm:min-h-9";

// The salesperson's clients (a team lead: the team's, with each owner): today's follow-ups first, then
// every client by stage, with a search by name, phone or email. The filters live in the address.
export default async function SalesClientsPage({ searchParams }: PageProps<"/sales/clients">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const params = await searchParams;
  const typedStage = one(params.stage);
  const stage = (CLIENT_STAGES as readonly string[]).includes(typedStage) ? (typedStage as ClientStageValue) : undefined;
  const q = one(params.q).slice(0, 100);
  const now = new Date();
  const [due, list] = await Promise.all([dueFollowUps(actor, now), listClients(actor, { stage, q })]);
  const lead = me.role === "LEAD";
  const shown = stage ? list.counts[stage] : list.total;
  return (
    <SalesShell
      me={me}
      title={lead ? "العملاء" : "عملائي"}
      actions={
        <div className="flex flex-wrap gap-2">
          {canExportClients(actor) && (
            // A plain link: the browser downloads the file (a Link would fetch it as a page).
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- a route handler, not a page
            <a href="/sales/clients/export" className="press admin-btn-ghost min-h-11 sm:min-h-9">
              تصدير CSV
            </a>
          )}
          <Link href="/sales/clients/new" className="press admin-btn min-h-11 sm:min-h-9">
            عميل جديد
          </Link>
        </div>
      }
    >
      {params.deleted === "1" && (
        <p role="status" className="admin-panel m-0 text-sm text-brand">
          {ERASED_MESSAGE}
        </p>
      )}
      <Panel title={`متابعات النهارده (${num(due.length)})`}>
        {due.length ? (
          <ClientList clients={due} now={now} showOwner={lead} />
        ) : (
          <p className="m-0 text-sm text-muted">مفيش متابعات النهارده. حدّد «المتابعة الجاية» من ملف أي عميل.</p>
        )}
      </Panel>
      <section aria-labelledby="clients-title" className="admin-panel flex flex-col gap-4">
        <h2 id="clients-title" className="font-display text-xl">
          {shown ? countAr(shown, CLIENTS_NOUN) : "مفيش عملاء"}
          {stage && <span className="text-muted"> · {STAGE_LABELS[stage]}</span>}
          {q && <span className="text-muted"> فيهم «<bdi className="wrap-anywhere">{q}</bdi>»</span>}
        </h2>
        <form method="get" action="/sales/clients" role="search" className="flex flex-col gap-1.5 text-sm sm:max-w-md">
          <label htmlFor="clients-q" className="font-medium text-ink">
            دوّر
          </label>
          <div className="flex gap-2">
            {stage && <input type="hidden" name="stage" value={stage} />}
            <input id="clients-q" name="q" type="search" defaultValue={q} maxLength={100} autoComplete="off" aria-describedby="clients-q-hint" className={`${SALES_INPUT} min-w-0 flex-1`} />
            <button type="submit" className="press admin-btn min-h-11 shrink-0 sm:min-h-10">
              دوّر
            </button>
          </div>
          <span id="clients-q-hint" className="text-xs text-muted">
            بالاسم أو الرقم أو الإيميل.
          </span>
        </form>
        <nav aria-label="المراحل" className="flex flex-wrap gap-1.5">
          {[undefined, ...CLIENT_STAGES].map((s) => {
            const current = s === stage;
            return (
              <Link
                key={s ?? "all"}
                href={listHref(s, q)}
                aria-current={current ? "page" : undefined}
                className={`${chip} ${current ? "bg-brass-soft font-medium text-brass-dark" : "text-body ring-1 ring-inset ring-line hover:bg-ink/5"}`}
              >
                {s ? STAGE_LABELS[s] : "الكل"}
                <span className="text-xs text-muted tabular-nums">{num(s ? list.counts[s] : list.total)}</span>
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
                مفيش عملاء كده. <Link href="/sales/clients">امسح البحث</Link>.
              </>
            ) : (
              <>
                لسه مفيش عملاء. <Link href="/sales/clients/new">سجّل أول عميل</Link>، أو اعمل عرض سعر والعميل هيتسجّل معاه.
              </>
            )}
          </p>
        )}
        {list.rows.length >= CLIENT_LIST_LIMIT && (
          <p className="m-0 text-xs text-muted">بيظهر أحدث {num(CLIENT_LIST_LIMIT)} عميل. دوّر بالاسم أو الرقم عشان توصل للباقي.</p>
        )}
      </section>
    </SalesShell>
  );
}
