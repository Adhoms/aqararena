"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, CircleNotch, Copy, FilePdf, ShareNetwork, TelegramLogo, WhatsappLogo } from "@phosphor-icons/react";
import { AdminForm } from "@/components/admin/admin-form";
import { emailOfferAction, recordShareAction } from "@/app/sales/offer-actions";
import { useT } from "@/i18n/client";

// Big, thumb-sized buttons: two to a row on a phone, in one row from `sm` up.
const button =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink no-underline hover:border-brand hover:text-ink disabled:cursor-wait disabled:opacity-60 sm:min-h-10 sm:justify-start";
const input = "admin-input min-h-11 text-base sm:min-h-10 sm:text-sm";

const noop = () => () => undefined;
/** Whether this browser has a share sheet (phones, some desktops); false while rendering on the server. */
const useCanShare = () => useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);
/**
 * How long a tap waits for the PDF before the share sheet opens with the link alone: the sheet must open
 * soon after the tap, or the browser refuses it.
 */
const PDF_WAIT_MS = 4_000;
/** Tells the PDF route this is the share button's fetch: it answers 204/409 instead of sending it to /o. */
const PREFETCH_HEADER = { "X-Offer-Prefetch": "1" };

function NewTab() {
  const t = useT();
  return <span className="sr-only">{t("(opens outside the page)", "(بتفتح برّه الصفحة)")}</span>;
}

/**
 * After an offer goes out (spec 7): WhatsApp (to the client's number when known), Telegram, the phone's
 * share sheet (with the PDF file where the browser can share files), the PDF, email, and the link.
 * Works without server PDFs too: then the link goes out and the offer page's print button makes the PDF.
 */
export function SharePanel({
  offerId,
  url,
  whatsappUrl,
  telegramUrl,
  message,
  title,
  pdfHref,
  printHref,
  fileName,
  clientEmail,
  hasClientPhone,
}: {
  offerId: string;
  /** The client's link. */
  url: string;
  whatsappUrl: string;
  telegramUrl: string;
  message: string;
  title: string;
  /** The PDF route when server PDFs are on (or the PDF was made); null otherwise. */
  pdfHref: string | null;
  /** The offer page on this site, whose button prints it. */
  printHref: string;
  fileName: string;
  clientEmail: string | null;
  hasClientPhone: boolean;
}) {
  const t = useT();
  const canShare = useCanShare();
  const [file, setFile] = useState<File | null>(null);
  const [fetching, setFetching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const link = useRef<HTMLInputElement>(null);

  /**
   * The PDF as a file the share sheet takes, fetched on the first tap only (never on page load: making
   * it can take a while, and most offers go out on WhatsApp), and only where files can be shared. Null
   * when the route has no PDF now (it answers 204 or 409 to this fetch) or it takes too long.
   */
  const pdfFile = async (): Promise<File | null> => {
    if (file) return file;
    if (!pdfHref || typeof navigator.canShare !== "function") return null;
    setFetching(true);
    try {
      const r = await fetch(pdfHref, { credentials: "same-origin", headers: PREFETCH_HEADER, signal: AbortSignal.timeout(PDF_WAIT_MS) });
      if (r.status !== 200 || !r.headers.get("content-type")?.startsWith("application/pdf")) return null;
      const f = new File([await r.blob()], fileName, { type: "application/pdf" });
      if (!navigator.canShare({ files: [f] })) return null;
      setFile(f);
      return f;
    } catch {
      return null;
    } finally {
      setFetching(false);
    }
  };

  const shareSheet = async () => {
    setNote("");
    const f = await pdfFile();
    try {
      // With the file when there is one; the link always, so the client can open it on any phone.
      await navigator.share(f ? { files: [f], title, text: `${message}\n${url}` } : { title, text: message, url });
      void recordShareAction(offerId, "DEVICE");
    } catch (e) {
      // Closed without sharing is not an error worth showing. A browser that took the wait for the PDF
      // as the tap being over refuses the sheet: the file is kept, so the next tap opens it at once.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setNote(f && e instanceof DOMException && e.name === "NotAllowedError" ? t("The file is ready; press \"Share the file\" again.", "الملف جاهز، اضغط «مشاركة الملف» تاني.") : t("Your phone couldn't open sharing. Try WhatsApp or copy the link.", "الموبايل ماقدرش يفتح المشاركة. جرّب واتساب أو انسخ الرابط."));
    }
  };

  const copy = () => {
    setNote("");
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      },
      () => {
        // No clipboard (an old browser, or not allowed): select the link so it can be copied by hand.
        link.current?.select();
        setNote(t("Copy the link from the field.", "انسخ الرابط من الخانة."));
      },
    );
  };

  const out = (channel: "WHATSAPP" | "TELEGRAM") => () => void recordShareAction(offerId, channel);

  return (
    <section aria-labelledby="share-title" className="admin-panel flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="share-title" className="font-display text-xl">
          {t("Send the offer", "ابعت العرض")}
        </h2>
        <p className="m-0 text-sm text-pretty text-muted">
          {hasClientPhone ? t("WhatsApp opens on the client's number with the message ready.", "الواتساب هيفتح على رقم العميل والرسالة جاهزة.") : t("The message and link are ready; you choose who to send them to.", "الرسالة والرابط جاهزين، اختار انت هتبعتهم لمين.")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        <Share href={whatsappUrl} onClick={out("WHATSAPP")} icon={<WhatsappLogo size={20} weight="fill" aria-hidden="true" />}>
          {t("WhatsApp", "واتساب")}
        </Share>
        <Share href={telegramUrl} onClick={out("TELEGRAM")} icon={<TelegramLogo size={20} weight="fill" aria-hidden="true" />}>
          {t("Telegram", "تليجرام")}
        </Share>
        {canShare && (
          <button type="button" className={button} onClick={shareSheet} disabled={fetching} aria-busy={fetching || undefined}>
            {fetching ? <CircleNotch size={20} aria-hidden="true" className="animate-spin" /> : <ShareNetwork size={20} aria-hidden="true" />}{" "}
            {fetching ? t("Preparing the file…", "بنجهّز الملف…") : file ? t("Share the file", "مشاركة الملف") : t("Share", "مشاركة")}
          </button>
        )}
        {pdfHref ? (
          <a href={pdfHref} className={button}>
            <FilePdf size={20} aria-hidden="true" /> {t("Download PDF", "تحميل PDF")}
          </a>
        ) : (
          <a href={printHref} target="_blank" rel="noopener" className={button}>
            <FilePdf size={20} aria-hidden="true" /> {t("Print / PDF", "طباعة / PDF")}
            <NewTab />
          </a>
        )}
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor="offer-link" className="font-medium text-ink">
          {t("Offer link", "رابط العرض")}
        </label>
        <div className="flex gap-2">
          <input
            ref={link}
            id="offer-link"
            readOnly
            dir="ltr"
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className={`${input} min-w-0 flex-1 text-muted`}
          />
          <button type="button" onClick={copy} className={`${button} shrink-0 sm:min-h-10`}>
            {copied ? <Check size={20} aria-hidden="true" className="text-brand dark:text-on-dark" /> : <Copy size={20} aria-hidden="true" />}
            <span>{copied ? t("Copied", "اتنسخ") : t("Copy", "نسخ")}</span>
          </button>
        </div>
        <p role="status" aria-live="polite" className="m-0 text-xs text-muted empty:hidden">
          {copied ? t("Link copied ✓", "الرابط اتنسخ ✓") : note}
        </p>
      </div>

      <div className="border-t border-divider pt-5">
        <AdminForm action={emailOfferAction} submitLabel={t("Send by email", "ابعت بالإيميل")} pendingLabel={t("Sending…", "بنبعت…")} submitClassName="press admin-btn-ghost min-h-11 justify-center sm:min-h-0">
          <input type="hidden" name="offerId" value={offerId} />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-ink">{t("Client's email", "إيميل العميل")}</span>
            <input
              name="email"
              type="email"
              dir="ltr"
              maxLength={200}
              defaultValue={clientEmail ?? ""}
              autoComplete="off"
              aria-describedby="email-hint"
              className={input}
            />
            <span id="email-hint" className="text-xs text-pretty text-muted">
              {pdfHref ? t("The PDF is sent as an attachment with the link, and if the client replies, the reply reaches your email.", "الـ PDF هيتبعت مرفق مع الرابط، ولو العميل رد الرد هيوصل إيميلك.") : t("The offer link is sent, and if the client replies, the reply reaches your email.", "هيتبعت رابط العرض، ولو العميل رد الرد هيوصل إيميلك.")}
            </span>
            <span data-error-for="email" className="text-xs text-danger empty:hidden" />
          </label>
        </AdminForm>
      </div>

      <details className="group text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-muted hover:text-ink sm:min-h-0">{t("Message text", "نص الرسالة")}</summary>
        <p className="m-0 mt-2 rounded-xl bg-ink/[0.035] p-4 whitespace-pre-line">{message}</p>
      </details>
    </section>
  );
}

function Share({ href, onClick, icon, children }: { href: string; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={button} onClick={onClick}>
      {icon} {children}
      <NewTab />
    </a>
  );
}
