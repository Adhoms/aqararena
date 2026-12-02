import Link from "next/link";
import { noteBesideClient } from "@/lib/sales/holds";
import { getT } from "@/i18n/server";

/**
 * Who a hold is for, on «حجوزاتي» and the unit page: the client, linked to their file when the viewer may
 * open it, and the note typed on the hold; or the note alone. `client` is null when the viewer may not.
 */
export async function HoldFor({ client, note }: { client: { id: string; name: string } | null; note: string | null }) {
  const t = await getT();
  if (!client && !note) return null;
  const extra = client ? noteBesideClient(client.name, note) : null;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 wrap-anywhere">
      <span>{t("Held for:", "الحجز لـ:")}</span>
      {client ? (
        <>
          <Link href={`/sales/clients/${client.id}`} className="inline-flex min-h-11 min-w-11 items-center sm:min-h-0 sm:min-w-0">
            <bdi>{client.name}</bdi>
          </Link>
          {extra && (
            <span>
              · <bdi>{extra}</bdi>
            </span>
          )}
        </>
      ) : (
        <bdi>{note}</bdi>
      )}
    </span>
  );
}
