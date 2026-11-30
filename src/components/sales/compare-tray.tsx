"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Plus } from "@phosphor-icons/react";
import { UNITS_NOUN, countAr } from "@/lib/format";
import { COMPARE_MIN, parseTray, readUnitIds, toggleTray } from "@/lib/sales/comparison";

// The units a salesperson picked to compare (phase-4 decision 6), kept in this browser under their own
// account's key. Every storage call is wrapped: with storage blocked (a private window, a locked-down
// phone) the tray lives in memory for this visit, and the pages work the same.

const PREFIX = "aqar-sales-compare:";
const EMPTY: string[] = [];
/** Trays this browser refuses to store (storage blocked or full). */
const memory = new Map<string, string>();
/** Whose tray refused a fifth unit, until the tray changes. */
const refused = new Set<string>();
const cache = new Map<string, { raw: string; ids: string[] }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

function readRaw(owner: string): string {
  const kept = memory.get(owner);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(PREFIX + owner) ?? "[]";
  } catch {
    return "[]";
  }
}

/** The same array while the tray hasn't changed, as useSyncExternalStore needs. */
function snapshot(owner: string): string[] {
  const raw = readRaw(owner);
  const hit = cache.get(owner);
  if (hit?.raw === raw) return hit.ids;
  const ids = parseTray(raw);
  cache.set(owner, { raw, ids });
  return ids;
}

function write(owner: string, ids: string[]) {
  const raw = JSON.stringify(ids);
  try {
    window.localStorage.setItem(PREFIX + owner, raw);
    memory.delete(owner);
  } catch {
    // Storage blocked or full: the tray stays in memory for this visit.
    memory.set(owner, raw);
  }
  refused.delete(owner);
  changed();
}

function subscribe(listener: () => void) {
  // Another tab changed a tray: read storage again.
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(PREFIX)) {
      memory.clear();
      refused.clear();
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

function useTray(owner: string) {
  return useSyncExternalStore(subscribe, () => snapshot(owner), () => EMPTY);
}

/**
 * «إضافة للمقارنة»: puts the unit in the tray or takes it out. A fifth unit is refused, and the bar says
 * why. `compact`: an icon button for a results row.
 */
export function CompareToggle({ owner, unitId, label, compact = false }: { owner: string; unitId: string; label: string; compact?: boolean }) {
  const inTray = useTray(owner).includes(unitId);
  const toggle = () => {
    // The tray as it is now, not as last drawn: another tab may have just changed it.
    const next = toggleTray(snapshot(owner), unitId);
    if (!next.full) return write(owner, next.ids);
    refused.add(owner);
    changed();
  };
  const icon = inTray ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />;
  if (compact) {
    // Pressed or not is said by aria-pressed, so the button's name stays the same.
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={inTray}
        className={`press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border ${
          inTray ? "border-brand bg-brand text-white" : "border-line-strong text-body hover:border-brand hover:text-ink"
        }`}
      >
        {icon}
        <span className="sr-only">
          إضافة <bdi dir="ltr">{label}</bdi> للمقارنة
        </span>
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={inTray} className={`press min-h-11 sm:min-h-9 ${inTray ? "admin-btn" : "admin-btn-ghost"}`}>
      {icon} {inTray ? "في المقارنة" : "إضافة للمقارنة"}
    </button>
  );
}

/**
 * The bar at the bottom of every Sales page while the tray holds units: how many, «قارن» from two, and
 * «مسح». Not on the compare page when it already shows the tray's units.
 */
export function CompareTray({ owner }: { owner: string }) {
  const ids = useTray(owner);
  const full = useSyncExternalStore(subscribe, () => refused.has(owner), () => false);
  const pathname = usePathname();
  const asked = readUnitIds(useSearchParams().getAll("u"));
  if (!ids.length || (pathname === "/sales/compare" && ids.every((id) => asked.includes(id)))) return null;
  const ready = ids.length >= COMPARE_MIN;
  return (
    <>
      {/* Room for the bar, so it never covers the end of the page. */}
      <div aria-hidden="true" className="h-32 sm:h-20" />
      <div role="region" aria-label="المقارنة" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ground/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          {/* The tray's count, and why a fifth unit was refused, read out as they change. */}
          <p role="status" aria-live="polite" className="m-0 min-w-0 text-sm">
            {countAr(ids.length, UNITS_NOUN)} للمقارنة
            {full ? (
              <span className="text-red-700 dark:text-red-300"> · دي أقصى حاجة، شيل واحدة الأول</span>
            ) : (
              !ready && <span className="text-muted"> · ضيف وحدة كمان</span>
            )}
          </p>
          <div className="ms-auto flex gap-2">
            <button type="button" onClick={() => write(owner, [])} className="press admin-btn-ghost min-h-11 sm:min-h-9">
              مسح <span className="sr-only">المقارنة</span>
            </button>
            {ready ? (
              <Link href={`/sales/compare?u=${ids.join(",")}`} className="press admin-btn min-h-11 sm:min-h-9">
                قارن
              </Link>
            ) : (
              <button type="button" disabled className="admin-btn min-h-11 disabled:cursor-not-allowed sm:min-h-9">
                قارن
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** On the compare page: takes one unit out of the tray and out of the comparison shown. */
export function RemoveFromCompare({ owner, unitId, label, rest }: { owner: string; unitId: string; label: string; rest: string[] }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        write(owner, snapshot(owner).filter((x) => x !== unitId));
        router.replace(rest.length ? `/sales/compare?u=${rest.join(",")}` : "/sales/compare");
      }}
      className="press admin-btn-ghost min-h-11 sm:min-h-9"
    >
      شيل{" "}
      <span className="sr-only">
        <bdi dir="ltr">{label}</bdi> من المقارنة
      </span>
    </button>
  );
}

/** On the compare page: units that left the company's inventory leave the tray too, so they don't hold a place in it. */
export function DropFromTray({ owner, unitIds }: { owner: string; unitIds: string[] }) {
  const gone = unitIds.join(",");
  useEffect(() => {
    const ids = snapshot(owner);
    const kept = ids.filter((id) => !gone.split(",").includes(id));
    if (kept.length < ids.length) write(owner, kept);
  }, [owner, gone]);
  return null;
}

const cleared = new Set<string>();

/**
 * Once a comparison is made from the tray, the tray starts empty again. Once per comparison: coming back
 * to its page later, or reloading it, must not empty a tray started since.
 */
export function ClearTray({ owner, comparisonId }: { owner: string; comparisonId: string }) {
  useEffect(() => {
    if (cleared.has(comparisonId)) return;
    cleared.add(comparisonId);
    write(owner, []);
    // Without ?new=1 in the address, which is what asked for this.
    window.history.replaceState(null, "", window.location.pathname);
  }, [owner, comparisonId]);
  return null;
}
