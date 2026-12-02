"use client";

import { useEffect, useId, useRef, useState } from "react";
import { type CountNoun, countUi } from "@/lib/format";
import { parseSteps, scheduleHint } from "@/lib/catalog/plan-steps";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/ui";

// i18n-skip: the Arabic forms of the nouns
const PAYMENTS: CountNoun = { one: "دفعة", two: "دفعتين", few: "دفعات", en: ["payment", "payments"] };
// i18n-skip: the Arabic forms of the nouns
const MONTHS: CountNoun = { one: "شهر", two: "شهرين", few: "شهور", en: ["month", "months"] };

/** A share in the reader's digits: "2.903226%" / "٢٫٩٠٣٢٢٦٪". */
const pctUi = (pct: number, locale: "ar" | "en") =>
  locale === "ar" ? `${pct.toLocaleString("ar-EG", { maximumFractionDigits: 6 })}٪` : `${pct.toLocaleString("en-US", { maximumFractionDigits: 6 })}%`;

/** How to type a schedule, with its (Latin) example kept left to right. */
export function ScheduleHint({ id }: { id?: string }) {
  const hint = scheduleHint(useT());
  return (
    <span id={id} className="text-xs text-muted">
      {hint.before} <bdi dir="ltr">{hint.example}</bdi>. {hint.after}
    </span>
  );
}

/**
 * What the typed schedule means, or what's wrong with it, announced as it changes. Shared by the
 * admin form and the portal editor; while it shows a mistake, the field leaves out the server's copy.
 * Give the field `aria-describedby` with its `id`, so the check is read with the field too.
 */
export function SchedulePreview({ text, id }: { text: string; id?: string }) {
  const t = useT();
  const { steps, error } = text.trim() ? parseSteps(text, t) : { steps: [], error: null };
  let content = null;
  if (error) content = <span className="text-danger">{error}</span>;
  else if (steps.length) {
    const pay = steps.filter((s) => s.kind === "PAYMENT");
    const care = steps.filter((s) => s.kind === "MAINTENANCE");
    const first = pay[0].monthOffset;
    const down = pay.filter((s) => s.monthOffset === first).reduce((sum, s) => sum + s.pct, 0);
    const last = pay.at(-1)!.monthOffset;
    content = (
      <>
        ✓ {countUi(pay.length, PAYMENTS, t.locale)}{t(",", "،")} {first === 0 ? t("Down payment", "المقدم") : t(`First payment after ${countUi(first, MONTHS, t.locale)}`, `أول دفعة بعد ${countUi(first, MONTHS, t.locale)}`)} {pctUi(down, t.locale)}{t(",", "،")}{" "}
        {last === 0 ? t("all at contract", "كله عند التعاقد") : t(`Last payment after ${countUi(last, MONTHS, t.locale)}`, `آخر دفعة بعد ${countUi(last, MONTHS, t.locale)}`)}
        {care.length > 0 && <>{t(", and maintenance at", "، والصيانة على")} {countUi(care.length, PAYMENTS, t.locale)}</>}
      </>
    );
  }
  return (
    <span id={id} aria-live="polite" className="text-xs text-muted">
      {content}
    </span>
  );
}

/** What the preview says is wrong with this text, or null. */
export const previewError = (text: string, t: T) => (text.trim() ? parseSteps(text, t).error : null);

/** True when the preview is already showing what's wrong with this text. */
export const previewShowsError = (text: string, t: T) => Boolean(previewError(text, t));

/** Shared by the admin and the portal: a schedule is typed in Latin characters, without spelling help. */
export const SCHEDULE_INPUT = { dir: "ltr", rows: 2, spellCheck: false, autoComplete: "off", className: "admin-input font-mono" } as const;

/**
 * The plan's custom schedule in the notation, with a live check under it. The server's message fills
 * the error slot, like the other admin fields, unless the live check already says the same.
 * Uncontrolled, so the add form's reset empties it.
 */
export function ScheduleField({ name, defaultValue = "" }: { name: string; defaultValue?: string }) {
  const t = useT();
  const [text, setText] = useState(defaultValue);
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    const form = ref.current?.form;
    const reset = () => setText(defaultValue);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);
  return (
    // Only the title is the label: the check, the hint and the error are tied to the field by
    // aria-describedby, so a screen reader doesn't read them all as the field's name.
    <div className="flex flex-col gap-1.5 text-sm">
      <label htmlFor={`${id}-input`} className="font-medium text-ink">
        {t("Custom payment schedule", "جدول سداد مخصص")}
      </label>
      <textarea
        ref={ref}
        id={`${id}-input`}
        name={name}
        {...SCHEDULE_INPUT}
        defaultValue={defaultValue}
        aria-describedby={`${id}-preview ${id}-hint ${id}-error`}
        onChange={(e) => setText(e.target.value)}
      />
      <SchedulePreview id={`${id}-preview`} text={text} />
      <ScheduleHint id={`${id}-hint`} />
      <span id={`${id}-error`} data-error-for={name} className={`text-xs text-danger empty:hidden ${previewShowsError(text, t) ? "hidden" : ""}`} />
    </div>
  );
}
