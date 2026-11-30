"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { AdminForm } from "@/components/admin/admin-form";
import type { FormState } from "@/lib/admin/form";
import { sameText, wasName } from "@/lib/sales/clients";

/**
 * A form that edits a client. `values` are its fields as saved now (text, "" for empty); it posts each one
 * next to the field (<field>Was), so the service writes only what the user changed (clients.ts mergeEdit).
 * The page refreshes while the form stays open (a save, a colleague's change found by a refused save, a
 * return to the page, which Cache Components keeps mounted): a field the user hasn't touched then shows
 * the new value, and one being edited keeps what was typed.
 */
export function ClientEditForm({
  action,
  values,
  submitClassName,
  children,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  values: Record<string, string>;
  submitClassName?: string;
  children: ReactNode;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const shown = useRef(values);
  // How many times the user changed a field, and that count when the last save that went through was sent:
  // while they are equal nothing was typed since, and every field takes the saved value (as normalised).
  const typed = useRef(0);
  const savedAt = useRef(-1);

  const run = useCallback(
    async (prev: FormState, data: FormData) => {
      const sent = typed.current;
      const next = await action(prev, data);
      savedAt.current = next.ok ? sent : -1;
      return next;
    },
    [action],
  );

  useEffect(() => {
    const form = anchor.current?.closest("form");
    const typing = () => {
      typed.current += 1;
    };
    form?.addEventListener("input", typing);
    return () => form?.removeEventListener("input", typing);
  }, []);

  useLayoutEffect(() => {
    const before = shown.current;
    if (before === values) return;
    shown.current = values;
    const form = anchor.current?.closest("form");
    const saved = savedAt.current === typed.current;
    for (const [name, value] of Object.entries(values)) {
      const field = form?.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) continue;
      if (saved || sameText(field.value, before[name] ?? "")) field.value = value;
    }
  }, [values]);

  return (
    <AdminForm action={run} submitClassName={submitClassName}>
      <span ref={anchor} hidden />
      {Object.entries(values).map(([name, value]) => (
        <input key={name} type="hidden" name={wasName(name)} value={value} />
      ))}
      {children}
    </AdminForm>
  );
}
