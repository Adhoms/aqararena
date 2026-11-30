"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Notes already shown in this tab: going back can mount the page again from the router's cache. */
const shown = new Set<string>();

/**
 * What the action that redirected here did («العميل اتمسح ✓…»), shown once: it takes the focus, the
 * parameter that asked for it leaves the address (a reload or a shared link doesn't show it again), and
 * it is gone once the page is left, though the page stays mounted behind (cacheComponents). `once` is the
 * parameter's value, different for each action (a time).
 */
export function FlashNote({ param, once, children }: { param: string; once: string; children: ReactNode }) {
  const key = `${param} ${once}`;
  const ref = useRef<HTMLParagraphElement>(null);
  const [gone, setGone] = useState(() => shown.has(key));

  useEffect(() => {
    if (gone) return;
    ref.current?.focus();
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(null, "", url);
    // Not at once: StrictMode runs the cleanup below on mount in development.
    const timer = window.setTimeout(() => {
      shown.add(key);
    });
    return () => window.clearTimeout(timer);
  }, [param, key, gone]);

  useLayoutEffect(
    () => () => {
      if (shown.has(key)) setGone(true);
    },
    [key],
  );

  if (gone) return null;
  return (
    <p ref={ref} role="status" tabIndex={-1} className="admin-panel admin-ok m-0 text-sm leading-relaxed">
      {children}
    </p>
  );
}
