"use client";

import { useRef, useState } from "react";
import { Check, Copy, WhatsappLogo } from "@phosphor-icons/react";
import { recordComparisonShareAction } from "@/app/sales/comparison-actions";

// The offer share panel's buttons (share-panel.tsx), for a comparison: WhatsApp with a ready message
// (to the client's number when there is one), the link to copy, and the page itself.
const button =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink no-underline hover:border-brand hover:text-ink sm:min-h-10 sm:justify-start";

/** `whatsappUrl` null: nothing left to send (every unit is taken). `warning`: units of it taken since. */
export function ComparisonShare({ id, url, whatsappUrl, toClient, warning }: { id: string; url: string; whatsappUrl: string | null; toClient: boolean; warning: string | null }) {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const link = useRef<HTMLInputElement>(null);
  const copy = () => {
    setNote("");
    // No clipboard (an old browser, or not allowed): select the link so it can be copied by hand.
    const byHand = () => {
      link.current?.select();
      setNote("انسخ الرابط من الخانة.");
    };
    if (!navigator.clipboard) return byHand();
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }, byHand);
  };
  return (
    <section aria-labelledby={`share-title-${id}`} className="admin-panel flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={`share-title-${id}`} className="font-display text-xl">
          ابعت المقارنة
        </h2>
        {whatsappUrl && <p className="m-0 text-sm text-pretty text-muted">{toClient ? "الواتساب هيفتح على رقم العميل والرسالة جاهزة." : "الرسالة والرابط جاهزين، اختار انت هتبعتهم لمين."}</p>}
      </div>
      {warning && <p className="m-0 rounded-xl bg-brass-soft px-4 py-3 text-sm leading-relaxed text-pretty text-brass-dark">{warning}</p>}
      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={button} onClick={() => void recordComparisonShareAction(id).catch(() => undefined)}>
            <WhatsappLogo size={20} weight="fill" aria-hidden="true" /> واتساب
            <span className="sr-only">(بتفتح برّه الصفحة)</span>
          </a>
        )}
        <a href={url} target="_blank" rel="noopener" className={button}>
          افتح المقارنة <span aria-hidden="true">↗</span>
          <span className="sr-only">(بتفتح في تبويب جديد)</span>
        </a>
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={`comparison-link-${id}`} className="font-medium text-ink">
          رابط المقارنة
        </label>
        <div className="flex gap-2">
          <input
            ref={link}
            id={`comparison-link-${id}`}
            readOnly
            dir="ltr"
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-describedby={`comparison-link-status-${id}`}
            className="admin-input min-h-11 min-w-0 flex-1 text-base text-muted sm:min-h-10 sm:text-sm"
          />
          <button type="button" onClick={copy} className={`${button} shrink-0`}>
            {copied ? <Check size={20} aria-hidden="true" className="text-brand" /> : <Copy size={20} aria-hidden="true" />}
            <span>{copied ? "اتنسخ" : "نسخ"}</span>
          </button>
        </div>
        <p id={`comparison-link-status-${id}`} role="status" aria-live="polite" className="m-0 text-xs text-muted empty:hidden">
          {copied ? "الرابط اتنسخ ✓" : note}
        </p>
      </div>
    </section>
  );
}
