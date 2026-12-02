"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FOLLOW_UPS_NOUN, NOTICES_NOUN, countUi, formatCountUi, type CountNoun } from "@/lib/format";
import { useT } from "@/i18n/client";

/** What a link's badge counts: the number is the menu's (`counts`), the words are read to screen readers. */
type Badge = { key: "due" | "notices"; noun: CountNoun; after: string };
type NavLink = { href: string; label: string; leadLabel?: string; also?: string; leadsOnly?: boolean; badge?: Badge };

/** The sales menu links; marks the page the salesperson is on, and counts today's follow-ups and the notices (null: not counted, no badge). */
export function SalesNav({ role, counts }: { role: "AGENT" | "LEAD"; counts: Record<Badge["key"], number | null> }) {
  const t = useT();
  const pathname = usePathname();
  const LINKS: NavLink[] = [
    // A unit page belongs to the inventory.
    { href: "/sales", label: t("Inventory", "المخزون"), also: "/sales/units/" },
    // A client's file belongs to the clients list; its badge counts today's follow-ups.
    { href: "/sales/clients", label: t("My clients", "عملائي"), leadLabel: t("Clients", "العملاء"), also: "/sales/clients/", badge: { key: "due", noun: FOLLOW_UPS_NOUN, after: t("today", "النهارده") } },
    { href: "/sales/holds", label: t("My holds", "حجوزاتي") },
    // An offer's page belongs to "My offers".
    { href: "/sales/offers", label: t("My offers", "عروضي"), also: "/sales/offers/" },
    // A comparison's page belongs to the compare page.
    { href: "/sales/compare", label: t("Compare", "المقارنة"), also: "/sales/comparisons/" },
    { href: "/sales/team", label: t("Team", "الفريق"), leadsOnly: true },
    { href: "/sales/notices", label: t("Notices", "التنبيهات"), badge: { key: "notices", noun: NOTICES_NOUN, after: t("for you", "عندك") } },
    { href: "/sales/me", label: t("My profile", "ملفي") },
  ];
  return LINKS.filter((link) => !link.leadsOnly || role === "LEAD").map((link) => {
    // The page itself is "page"; a page inside the section (a unit under "Inventory") is "location".
    const current = pathname === link.href ? "page" : link.also !== undefined && pathname.startsWith(link.also) ? "location" : undefined;
    const count = link.badge ? counts[link.badge.key] : null;
    return (
      <Link
        key={link.href}
        href={link.href}
        aria-current={current}
        // The public site's menu pill (nav-links.tsx), 44 px tall on phones so it's easy to tap.
        className={`inline-flex min-h-11 items-center rounded-full px-3 no-underline sm:min-h-9 ${
          current ? "bg-brass-soft font-medium text-brass-dark hover:text-brass-dark" : "text-body hover:bg-ink/5 hover:text-ink"
        }`}
      >
        {role === "LEAD" && link.leadLabel ? link.leadLabel : link.label}
        {link.badge && count !== null && count > 0 && (
          <span className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums dark:text-deep">
            <span aria-hidden="true">{formatCountUi(count, t.locale)}</span>
            <span className="sr-only">
              {t(",", "،")} {countUi(count, link.badge.noun, t.locale)} {link.badge.after}
            </span>
          </span>
        )}
      </Link>
    );
  });
}
