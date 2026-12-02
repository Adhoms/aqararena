"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setPortalUnitStatus } from "@/app/portal/unit-actions";
import { useT } from "@/i18n/client";

/**
 * Changes a unit's status from the table; the sales team sees the change right away. `hold` is
 * "Name until time" when a salesperson holds the unit: it is shown under the select, and changing
 * the status then asks first.
 */
export function UnitStatusSelect({ unitId, value, label, hold }: { unitId: string; value: string; label: string; hold?: string }) {
  const t = useT();
  const STATUSES = [
    ["AVAILABLE", t("Available", "متاحة")],
    ["RESERVED", t("Reserved", "محجوزة")],
    ["SOLD", t("Sold", "مباعة")],
  ] as const;
  const router = useRouter();
  const [current, setCurrent] = useState(value);
  // Cleared once a status change has cancelled the hold, so the line and the confirmation go away.
  const [held, setHeld] = useState(hold);
  const [note, setNote] = useState("");
  // When a refresh brings new server data (another row's change, a hold made or ended elsewhere),
  // follow it without remounting, so the message from this row's last change stays on screen.
  const [seen, setSeen] = useState({ value, hold });
  if (seen.value !== value || seen.hold !== hold) {
    setSeen({ value, hold });
    setCurrent(value);
    setHeld(hold);
  }
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="inline-flex items-center gap-2">
        <select
          aria-label={held ? t(`${label} (temporarily held for ${held})`, `${label} (محجوزة مؤقتًا لـ ${held})`) : label}
          value={current}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            // A live hold ends when the unit stops being available: ask first. Leaving `current` as it
            // was puts the select back.
            if (held && next !== "AVAILABLE" && !window.confirm(t(`This unit is temporarily held for ${held}. If you change its status the hold is cancelled. Continue?`, `الوحدة دي محجوزة مؤقتًا لـ ${held}. لو غيّرت حالتها الحجز هيتلغي. تكمل؟`))) return;
            const before = current;
            setCurrent(next);
            setNote("");
            start(async () => {
              const res = await setPortalUnitStatus(unitId, next);
              if (res.ok) {
                setNote(res.released ? t("✓ and the hold was cancelled", "✓ والحجز اتلغى") : "✓");
                if (res.released) {
                  setHeld(undefined);
                  router.refresh();
                }
              } else {
                setCurrent(before);
                setNote(t("Not saved", "ماتحفظش"));
              }
            });
          }}
          className="admin-input w-auto py-1"
        >
          {STATUSES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span aria-live="polite" className={`text-xs ${note.startsWith("✓") ? "admin-ok" : "text-danger"}`}>
          {pending ? "…" : note}
        </span>
      </span>
      {held && <span className="text-xs text-brass-dark">{t("Temporarily held for", "محجوزة مؤقتًا لـ")} {held}</span>}
    </span>
  );
}
