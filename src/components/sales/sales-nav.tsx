"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FOLLOW_UPS_NOUN, countAr, formatCountAr } from "@/lib/format";

type NavLink = { href: string; label: string; leadLabel?: string; also?: string; leadsOnly?: boolean; due?: boolean };

const LINKS: NavLink[] = [
  // A unit page belongs to the inventory.
  { href: "/sales", label: "المخزون", also: "/sales/units/" },
  // A client's file belongs to the clients list; its badge counts today's follow-ups.
  { href: "/sales/clients", label: "عملائي", leadLabel: "العملاء", also: "/sales/clients/", due: true },
  { href: "/sales/holds", label: "حجوزاتي" },
  // An offer's page belongs to «عروضي».
  { href: "/sales/offers", label: "عروضي", also: "/sales/offers/" },
  // A comparison's page belongs to the compare page.
  { href: "/sales/compare", label: "المقارنة", also: "/sales/comparisons/" },
  { href: "/sales/team", label: "الفريق", leadsOnly: true },
  { href: "/sales/me", label: "ملفي" },
];

/** The sales menu links; marks the page the salesperson is on, and counts today's follow-ups (null: not counted, no badge). */
export function SalesNav({ role, due }: { role: "AGENT" | "LEAD"; due: number | null }) {
  const pathname = usePathname();
  return LINKS.filter((link) => !link.leadsOnly || role === "LEAD").map((link) => {
    // The page itself is "page"; a page inside the section (a unit under «المخزون») is "location".
    const current = pathname === link.href ? "page" : link.also !== undefined && pathname.startsWith(link.also) ? "location" : undefined;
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
        {link.due && due !== null && due > 0 && (
          <span className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums dark:text-deep">
            <span aria-hidden="true">{formatCountAr(due)}</span>
            <span className="sr-only">، {countAr(due, FOLLOW_UPS_NOUN)} النهارده</span>
          </span>
        )}
      </Link>
    );
  });
}
