import Link from "next/link";
import { formatDateTimeAr } from "@/lib/format";
import type { ClientRow } from "@/lib/sales/client-service";
import { followUpState } from "@/lib/sales/clients";
import { FollowUpBadge, StageBadge } from "./client-badges";

/** Clients as rows: name (to the file), phone, owner for a team lead, next follow-up, stage. */
export function ClientList({ clients, now, showOwner = false }: { clients: ClientRow[]; now: Date; showOwner?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {clients.map((c) => {
        const due = followUpState(c.nextFollowUpAt, now);
        return (
          <li key={c.id} className="flex flex-col gap-2 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <Link href={`/sales/clients/${c.id}`} className="inline-flex min-h-11 items-center font-medium text-ink no-underline hover:underline sm:min-h-0">
                <bdi className="wrap-anywhere">{c.name}</bdi>
              </Link>
              {(c.phone || showOwner) && (
                <span className="text-sm break-words text-muted">
                  {c.phone && <bdi dir="ltr">{c.phone}</bdi>}
                  {c.phone && showOwner && " · "}
                  {showOwner && <bdi>{c.owner.nameAr}</bdi>}
                </span>
              )}
              {c.nextFollowUpAt && (
                <span className={`text-sm ${due === "OVERDUE" ? "text-red-700 dark:text-red-300" : "text-body"}`}>المتابعة: {formatDateTimeAr(c.nextFollowUpAt)}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
              {due && due !== "LATER" && <FollowUpBadge state={due} />}
              <StageBadge stage={c.stage} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
