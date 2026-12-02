import type { PublicOffer } from "@/lib/sales/offer-service";
import { brandStyle } from "./brand";
import { ClosingSheet, CoverSheet, DetailsSheet, DividerSheet, FloorPlanSheet, HeroSheet, MasterPlanSheet, PhotoSheet, ZoneSheet } from "./brochure-sheets";
import { offerCtx } from "./context";
import { namedRows, scheduleSheets, ScheduleSheet } from "./offer-sheets";
import { PrintOffer } from "./print-offer";

/**
 * The client's offer: a brochure in the order of a developer's own, drawn in the developer's colours
 * (spec section 7), and a toolbar that isn't printed. A sheet whose data the project or an older offer
 * doesn't have is left out.
 */
export function OfferDocument({ offer }: { offer: PublicOffer }) {
  const ctx = offerCtx(offer);
  const { c, snap } = ctx;
  const schedulePages = scheduleSheets(namedRows(ctx));
  const banner = offer.banner ? c.banners[offer.banner] : null;
  const gallery = snap.project.gallery ?? [];
  return (
    <main
      lang={offer.language}
      dir={offer.language === "ar" ? "rtl" : "ltr"}
      className="offer-doc offer-stack flex flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      style={brandStyle(snap.developer)}
    >
      <div className="no-print mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[15px] text-body">
          {c.title} · {ctx.pick(snap.developer.nameAr, snap.developer.nameEn)}
        </p>
        <div className="flex flex-wrap gap-2.5">
          {/* The stored PDF is the offer as it went out, without a banner: never once it no longer holds. */}
          {offer.pdfUrl && !banner && (
            <a href={offer.pdfUrl} className="press inline-flex min-h-11 items-center rounded-full bg-surface px-5 text-[15px] text-ink no-underline shadow-[0_0_0_1px_var(--color-line-strong)] hover:text-ink">
              {c.download}
            </a>
          )}
          <PrintOffer label={c.print} className="press inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-2" />
        </div>
      </div>
      {banner && <p className="no-print mx-auto m-0 w-full max-w-[1120px] rounded-2xl bg-brass-soft px-5 py-3 text-brass-dark">{banner}</p>}
      <CoverSheet ctx={ctx} banner={banner} />
      <HeroSheet ctx={ctx} />
      <MasterPlanSheet ctx={ctx} />
      <ZoneSheet ctx={ctx} />
      <DetailsSheet ctx={ctx} />
      <DividerSheet ctx={ctx} />
      <FloorPlanSheet ctx={ctx} />
      {gallery.slice(1).map((src) => (
        <PhotoSheet key={src} ctx={ctx} src={src} />
      ))}
      {schedulePages.map((rows, i) => (
        <ScheduleSheet key={i} ctx={ctx} rows={rows} first={i === 0} last={i === schedulePages.length - 1} page={i + 1} pages={schedulePages.length} />
      ))}
      <ClosingSheet ctx={ctx} />
    </main>
  );
}
