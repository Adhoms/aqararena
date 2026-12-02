"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus } from "@phosphor-icons/react";
import { UNITS_NOUN, countUi } from "@/lib/format";
import { COMPARE_MIN, parseTray, toggleTray } from "@/lib/sales/comparison";
import { useT } from "@/i18n/client";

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
 * why. `canAdd` false (reserved or sold): only a way out of the tray. `compact`: an icon button for a results row.
 */
export function CompareToggle({ owner, unitId, label, canAdd, compact = false }: { owner: string; unitId: string; label: string; canAdd: boolean; compact?: boolean }) {
  const t = useT();
  const inTray = useTray(owner).includes(unitId);
  if (!canAdd && !inTray) return null;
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
          {t("Add", "إضافة")} <bdi dir="ltr">{label}</bdi> {t("to the comparison", "للمقارنة")}
        </span>
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={inTray} className={`press min-h-11 sm:min-h-9 ${inTray ? "admin-btn" : "admin-btn-ghost"}`}>
      {icon} {inTray ? t("In the comparison", "في المقارنة") : t("Add to comparison", "إضافة للمقارنة")}
    </button>
  );
}

/**
 * The bar at the bottom of every Sales page while the tray holds units: how many, «قارن» from two, and
 * «مسح». Not on the compare page while its table shows the tray's units (`shown`).
 */
export function CompareTray({ owner, shown }: { owner: string; shown?: string[] }) {
  const t = useT();
  const ids = useTray(owner);
  const full = useSyncExternalStore(subscribe, () => refused.has(owner), () => false);
  const ready = ids.length >= COMPARE_MIN;
  const hidden = !ids.length || (shown !== undefined && ids.every((id) => shown.includes(id)));
  const count = t(`${countUi(ids.length, UNITS_NOUN, t.locale)} to compare`, `${countUi(ids.length, UNITS_NOUN, t.locale)} للمقارنة`);
  const hint = full ? t("That's the maximum; remove one first", "دي أقصى حاجة، شيل واحدة الأول") : ready ? "" : t("Add another unit", "ضيف وحدة كمان");
  return (
    <>
      {/* Always there, so a screen reader hears the tray change, its first and last unit too. */}
      <p role="status" aria-live="polite" className="sr-only">
        {ids.length ? [count, hint].filter(Boolean).join(t(",", "، ")) : ""}
      </p>
      {!hidden && (
        <>
          {/* Room for the bar, so it never covers the end of the page. */}
          <div aria-hidden="true" className="h-32 sm:h-20" />
          <div role="region" aria-label={t("Comparison", "المقارنة")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ground/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <p className="m-0 min-w-0 text-sm">
                {count}
                {hint && <span className={full ? "text-danger" : "text-muted"}> · {hint}</span>}
              </p>
              <div className="ms-auto flex gap-2">
                <button type="button" onClick={() => write(owner, [])} className="press admin-btn-ghost min-h-11 sm:min-h-9">
                  {t("Clear", "مسح")} <span className="sr-only">{t("Comparison", "المقارنة")}</span>
                </button>
                {ready ? (
                  <Link href={`/sales/compare?u=${ids.join(",")}`} className="press admin-btn min-h-11 sm:min-h-9">
                    {t("Compare", "قارن")}
                  </Link>
                ) : (
                  <button type="button" disabled className="admin-btn min-h-11 disabled:cursor-not-allowed sm:min-h-9">
                    {t("Compare", "قارن")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Set by «شيل» until the page without that unit is on screen. */
let focusNext = false;

/** On the compare page: takes one unit out of the tray and out of the comparison shown. */
export function RemoveFromCompare({ owner, unitId, label, rest }: { owner: string; unitId: string; label: string; rest: string[] }) {
  const t = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        focusNext = true;
        write(owner, snapshot(owner).filter((x) => x !== unitId));
        router.replace(rest.length ? `/sales/compare?u=${rest.join(",")}` : "/sales/compare");
      }}
      className="press admin-btn-ghost min-h-11 sm:min-h-9"
    >
      {t("Remove", "شيل")}{" "}
      <span className="sr-only">
        <bdi dir="ltr">{label}</bdi> {t("from the comparison", "من المقارنة")}
      </span>
    </button>
  );
}

/** After «شيل» its button is gone: the focus goes to what the page now starts with (`target`: an element's id). */
export function FocusAfterRemove({ target }: { target: string }) {
  useEffect(() => {
    if (!focusNext) return;
    focusNext = false;
    document.getElementById(target)?.focus();
  }, [target]);
  return null;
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
 * Once a comparison is made, its units leave the tray. Once per comparison: coming back to its page later
 * must not touch a tray started since.
 */
export function ClearTray({ owner, comparisonId, unitIds }: { owner: string; comparisonId: string; unitIds: string[] }) {
  const made = unitIds.join(",");
  useEffect(() => {
    if (cleared.has(comparisonId)) return;
    cleared.add(comparisonId);
    const ids = made.split(",");
    write(owner, snapshot(owner).filter((id) => !ids.includes(id)));
    // Without ?new=1 in the address, which is what asked for this. A moment later: on a full page load this
    // runs before Next.js takes over history.replaceState, and the entry would lose the router's own state
    // (null then keeps it, and the router learns the new address).
    const path = window.location.pathname;
    window.setTimeout(() => {
      if (window.location.pathname === path) window.history.replaceState(null, "", path);
    }, 0);
  }, [owner, comparisonId, made]);
  return null;
}
