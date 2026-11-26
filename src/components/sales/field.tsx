import type { ReactNode } from "react";

// A Sales form field rendered on the server (inside an AdminForm): only its title is the label; the
// hint and the slot AdminForm fills with the server's message are tied to the control with
// aria-describedby (the phase-3 fixes). 16 px text on a phone so iOS doesn't zoom, 44 px to tap.

export const SALES_INPUT = "admin-input min-h-11 text-base sm:min-h-10 sm:text-sm";

/** The ids a control with this `id` points at: its hint (when it has one) and its error slot. */
export const describedBy = (id: string, hint = true) => (hint ? `${id}-hint ${id}-error` : `${id}-error`);

export function Field({ name, id, label, hint, children }: { name: string; id: string; label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && (
        <span id={`${id}-hint`} className="text-xs leading-relaxed text-pretty text-muted">
          {hint}
        </span>
      )}
      <span id={`${id}-error`} data-error-for={name} className="text-xs text-red-700 empty:hidden dark:text-red-300" />
    </div>
  );
}
