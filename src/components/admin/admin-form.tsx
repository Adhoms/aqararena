"use client";

import { createContext, useActionState, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, startTransition, type ReactNode } from "react";
import type { FormState } from "@/lib/admin/form";
import { useT } from "@/i18n/client";

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

/**
 * Set by a wrapper that shows the forms' results itself, for forms that the refreshed page removes
 * (a hold's buttons go away once it is cancelled). Inside it, a form hands each result and itself to
 * the wrapper instead of showing the message next to its button.
 */
export const FormResultContext = createContext<((state: FormState, form: HTMLFormElement | null) => void) | null>(null);

/** What a server action's redirect() rejects with on the client (next/navigation). */
const isRedirect = (e: unknown) => typeof (e as { digest?: unknown } | null)?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT;");

/**
 * A form wired to a server action. Submits without React's automatic reset, so typed values
 * stay put when validation fails. Field errors are shown next to inputs by name.
 */
export function AdminForm({ secret = false, startOver = false, onSent, ...props }: FormProps) {
  const [epoch, setEpoch] = useState(0);
  if (!secret && !startOver && !onSent) return <FormBody {...props} />;
  const again = () => setEpoch((e) => e + 1);
  // With `secret`, the form starts over (state, message and the value shown once) when its page is
  // hidden: with cacheComponents a page left behind stays mounted, and so would the password. With
  // `startOver` (or `onSent`) it does so only when what hides the page is a submit that went through.
  return <FormBody key={epoch} {...props} onHide={secret ? again : undefined} onSent={onSent ?? (startOver ? again : undefined)} />;
}

type FormProps = {
  action: Action;
  children: ReactNode;
  submitLabel?: string;
  resetOnSuccess?: boolean;
  className?: string;
  /** The reply carries a value shown once (a temporary password): clear it when the page is hidden. */
  secret?: boolean;
  /**
   * For an action that redirects to what it made: the form is empty when the page is opened again, since
   * the page left behind stays mounted (cacheComponents) with what was typed. A draft that wasn't sent, and
   * a refused one (also when the page was left before the answer came), are kept.
   */
  startOver?: boolean;
  /** `startOver` for a form with state of its own above it: called instead, when the sent form's page is left. */
  onSent?: () => void;
  /** Ask before submitting (a window.confirm), for actions that can't be undone. */
  confirmText?: string;
  /** The submit button's class (default "admin-btn"), e.g. "admin-btn-ghost" for a secondary action. */
  submitClassName?: string;
  /** Shown on the button while the action runs (default "Saving…"). */
  pendingLabel?: string;
};

function FormBody({
  action,
  children,
  submitLabel,
  resetOnSuccess = false,
  className = "",
  confirmText,
  submitClassName = "admin-btn",
  pendingLabel,
  onHide,
  onSent,
}: Omit<FormProps, "secret" | "startOver"> & { onHide?: () => void }) {
  const t = useT();
  const ref = useRef<HTMLFormElement>(null);
  const report = useContext(FormResultContext);
  // The submit went through: its action redirected. Only that marks it, never the submit itself: the user may
  // leave the page while it runs, and a refusal that arrives then keeps the draft and its message.
  const sent = useRef(false);
  const visible = useRef(false);
  const run = useCallback(
    async (prev: FormState, data: FormData) => {
      sent.current = false;
      try {
        const next = await action(prev, data);
        report?.(next, ref.current);
        return next;
      } catch (e) {
        // The router rejects the action before it shows the page it redirects to, so this runs before Activity
        // hides this one; on a page already left, the form starts over at once.
        if (isRedirect(e)) {
          if (visible.current) sent.current = true;
          else onSent?.();
        }
        throw e;
      }
    },
    [action, report, onSent],
  );
  const [state, dispatch, pending] = useActionState(report || onSent ? run : action, {});
  const [copied, setCopied] = useState(false);

  // Once a secret has been shown, drop the form's state when Activity hides the page (or on unmount).
  // Not before: StrictMode runs effect cleanups on mount in development, which would loop.
  const shown = useRef(false);
  useEffect(() => {
    if (state.secret) shown.current = true;
  }, [state.secret]);
  useLayoutEffect(
    () => {
      visible.current = true;
      return () => {
        visible.current = false;
        if (shown.current) {
          shown.current = false;
          onHide?.();
        }
        if (sent.current) {
          sent.current = false;
          onSent?.();
        }
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Mark invalid fields and show their messages.
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    form.querySelectorAll("[data-error-for]").forEach((el) => (el.textContent = ""));
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    for (const [name, message] of Object.entries(state.errors ?? {})) {
      const out = form.querySelector(`[data-error-for="${CSS.escape(name)}"]`);
      if (out) out.textContent = message;
      form.querySelectorAll(`[name="${CSS.escape(name)}"]`).forEach((el) => el.setAttribute("aria-invalid", "true"));
    }
    if (state.ok && resetOnSuccess) form.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      // Before hydration the browser posts straight to the server action;
      // after it, onSubmit below takes over.
      action={dispatch}
      noValidate
      className={`flex flex-col gap-4 ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        setCopied(false);
        const data = new FormData(e.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={submitClassName}>
          {pending ? (pendingLabel ?? t("Saving…", "جارٍ الحفظ…")) : (submitLabel ?? t("Save", "حفظ"))}
        </button>
        {!report && (
          <p role="status" aria-live="polite" className={`text-sm ${state.ok ? "admin-ok" : "text-danger"}`}>
            {!pending && state.message}
          </p>
        )}
      </div>
      {!pending && state.secret && (
        <div className="flex flex-wrap items-center gap-3">
          <code dir="ltr" className="select-all rounded bg-ground px-2 py-1 text-base">
            {state.secret}
          </code>
          <button
            type="button"
            className="admin-btn-ghost"
            onClick={() => {
              navigator.clipboard?.writeText(state.secret ?? "").then(
                () => setCopied(true),
                () => {},
              );
            }}
          >
            {copied ? t("Copied", "اتنسخ") : t("Copy", "نسخ")}
          </button>
        </div>
      )}
    </form>
  );
}

/** A small form with one button that runs a delete action after a confirm(). */
export function DeleteButton({
  action,
  fields,
  confirmText,
  label,
}: {
  action: (data: FormData) => Promise<void>;
  fields: Record<string, string>;
  confirmText?: string;
  label?: string;
}) {
  const t = useT();
  return (
    <ConfirmForm
      action={action}
      fields={fields}
      confirmText={confirmText ?? t("Delete permanently? This can't be undone.", "حذف نهائي؟ لا يمكن التراجع.")}
      label={label ?? t("Delete", "حذف")}
      className="admin-btn-danger"
    />
  );
}

/** A small form for a status toggle; asks first when `confirmText` is set. */
export function ConfirmForm({
  action,
  fields,
  confirmText,
  label,
  className,
}: {
  action: (data: FormData) => Promise<void>;
  fields: Record<string, string>;
  confirmText?: string;
  label: string;
  className: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}
