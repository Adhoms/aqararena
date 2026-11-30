"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { markNoticeRead } from "@/app/sales/notice-actions";

/** A notice: opens what it is about, and is read from then on. */
export function NoticeLink({ id, href, unread, children }: { id: string; href: string; unread: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      // A mark that fails leaves the notice unread; the page it opens matters more.
      onClick={() => unread && void markNoticeRead(id).catch(() => {})}
      className="flex min-h-11 flex-col gap-1 py-3 no-underline hover:underline"
    >
      {children}
    </Link>
  );
}
