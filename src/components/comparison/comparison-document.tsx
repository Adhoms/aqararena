import { LogoMark } from "@/components/brand-mark";
import { UNITS_NOUN, countAr, formatDateAr, telHref } from "@/lib/format";
import type { PublicComparison } from "@/lib/sales/comparison-service";
import { whatsappNumber } from "@/lib/sales/share";
import { ComparisonTable } from "./comparison-table";

const button =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink no-underline hover:border-brand hover:text-ink sm:min-h-10";

/**
 * The client's comparison (spec 5.5): the units side by side as they were when it was made, a badge on
 * any unit no longer for sale (read live), the date, and the salesperson's contact. Arabic, phone first.
 */
export function ComparisonDocument({ comparison }: { comparison: PublicComparison }) {
  const { developer, salesperson: s, units, createdAt } = comparison;
  const tel = telHref(s.phone);
  const wa = whatsappNumber(s.whatsapp ?? s.phone);
  const hotline = developer.hotline && telHref(developer.hotline) ? developer.hotline : null;
  const gone = units.filter((u) => !u.available).length;
  const made = formatDateAr(createdAt, "long");
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-center gap-4">
        {developer.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- an uploaded logo of unknown size, as on the offer
          <img src={developer.logoUrl} alt={developer.nameAr} className="h-12 w-auto max-w-40 object-contain" />
        )}
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-muted">{developer.nameAr}</p>
          <h1 className="m-0 font-display text-3xl font-light text-balance">مقارنة بين {countAr(units.length, UNITS_NOUN)}</h1>
          <p className="m-0 text-sm text-muted">اتعملت {made}</p>
        </div>
      </header>

      {gone > 0 && (
        <p className="m-0 rounded-2xl bg-brass-soft px-4 py-3 text-sm leading-relaxed text-pretty text-brass-dark">
          {gone === units.length ? "الوحدات دي مبقتش متاحة." : "فيه وحدة أو أكتر مبقتش متاحة، ومتعلّمة في الجدول."} اسأل {s.nameAr} عن وحدات زيها.
        </p>
      )}

      <section aria-label="الوحدات" className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <ComparisonTable units={units} />
      </section>

      <p className="m-0 text-xs leading-relaxed text-pretty text-muted">الأسعار وخطط السداد زي ما كانت يوم {made}، من غير وديعة الصيانة، وممكن تتغيّر. اتأكد من السعر الحالي قبل أي قرار أو دفع.</p>

      <section aria-labelledby="contact-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <h2 id="contact-title" className="m-0 font-display text-xl">
          للتواصل
        </h2>
        <p className="m-0 font-medium">{s.nameAr}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          {tel && (
            <a href={tel} className={`${button} max-sm:col-span-2`}>
              اتصال <bdi dir="ltr">{s.phone}</bdi>
            </a>
          )}
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={button}>
              واتساب <span className="sr-only">(بيفتح برّه الصفحة)</span>
            </a>
          )}
          {s.email && (
            <a href={`mailto:${s.email}`} className={button}>
              إيميل
            </a>
          )}
        </div>
        {hotline && (
          <p className="m-0 text-sm text-muted">
            الخط الساخن لـ {developer.nameAr}:{" "}
            <a href={telHref(hotline)} className="inline-flex min-h-11 items-center">
              <bdi dir="ltr">{hotline}</bdi>
            </a>
          </p>
        )}
      </section>

      <footer className="flex items-center gap-2 text-xs text-muted">
        <LogoMark className="size-5" /> بواسطة AqarArena
      </footer>
    </main>
  );
}
