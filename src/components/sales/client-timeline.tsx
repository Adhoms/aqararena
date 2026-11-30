import Link from "next/link";
import { formatDateTimeAr } from "@/lib/format";
import { ACTIVITY_KIND_LABELS, type ActivityKindValue } from "@/lib/sales/client-activity";

export type TimelineLine = { id: string; kind: ActivityKindValue; text: string; createdAt: Date; author: string; href: string | null };

/** Everything done for a client, newest first: what, who and when; a line links to its offer or comparison when the viewer may open it. */
export function ClientTimeline({ lines }: { lines: TimelineLine[] }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {lines.map((l) => (
        <li key={l.id} className="flex gap-3 border-b border-divider py-3 first:pt-0 last:border-0 last:pb-0">
          {/* On a phone a linked line is 44 px tall: the badge sits beside its text, not above it. */}
          <span className={`admin-badge h-fit shrink-0 ${l.href ? "mt-2.5 sm:mt-0" : ""}`}>{ACTIVITY_KIND_LABELS[l.kind]}</span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={`m-0 text-sm wrap-anywhere text-ink ${l.kind === "NOTE" ? "whitespace-pre-line" : ""}`}>
              {l.href ? (
                <Link href={l.href} className="inline-flex min-h-11 items-center sm:min-h-0">
                  <bdi>{l.text}</bdi>
                </Link>
              ) : (
                <bdi>{l.text}</bdi>
              )}
            </p>
            <span className="text-xs text-muted">
              <bdi>{l.author}</bdi> · <time dateTime={l.createdAt.toISOString()}>{formatDateTimeAr(l.createdAt)}</time>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
