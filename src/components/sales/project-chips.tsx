import { nameIn } from "@/i18n/ui";
import Link from "next/link";
import type { SalesProject } from "@/lib/sales/inventory";
import { searchHref, type SalesSearch } from "@/lib/sales/search";
import { formatCountUi } from "@/lib/format";
import { getT } from "@/i18n/server";

const chip =
  "press flex min-h-14 shrink-0 flex-col justify-center gap-0.5 rounded-2xl border border-line-strong bg-surface px-4 py-2 text-sm text-ink no-underline hover:border-ink hover:text-ink aria-[current=page]:border-brand aria-[current=page]:bg-brand aria-[current=page]:text-white";

/** One chip per project with how many units are available; picking one filters the search. Scrolls sideways on a phone. */
export async function ProjectChips({ projects, search }: { projects: SalesProject[]; search: SalesSearch }) {
  const t = await getT();
  const all = projects.reduce((sum, p) => ({ available: sum.available + p.available, total: sum.total + p.total }), { available: 0, total: 0 });
  const items: { id?: string; nameAr: string; nameEn?: string | null; available: number; total: number }[] = [{ nameAr: t("All projects", "كل المشروعات"), nameEn: t("All projects", "كل المشروعات"), ...all }, ...projects];
  return (
    // Bleeds to the screen edges on a phone so the row reads as scrollable; the page itself never scrolls sideways.
    <nav aria-label={t("Projects", "المشروعات")} className="-mx-4 overflow-x-auto overscroll-x-contain px-4 pb-1">
      <ul className="m-0 flex w-max list-none gap-2 p-0">
        {items.map((p) => (
          <li key={p.id ?? "all"} className="flex">
            <Link
              // Another project's type or plan means nothing here, so those are cleared.
              href={searchHref(search, { project: p.id, model: undefined, plan: undefined, page: 1 })}
              aria-current={search.project === p.id ? "page" : undefined}
              className={chip}
            >
              <span className="font-medium">{nameIn(t, p.nameAr, p.nameEn)}</span>
              <span className="text-xs opacity-80">
                {p.total === 0 ? t("No units yet", "مفيش وحدات لسه") : t(`${formatCountUi(p.available, t.locale)} available of ${formatCountUi(p.total, t.locale)}`, `${formatCountUi(p.available, t.locale)} متاحة من ${formatCountUi(p.total, t.locale)}`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
