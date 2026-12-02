import type { CSSProperties, ReactNode } from "react";
import { LogoMark } from "@/components/brand-mark";
import { MarkedPlan, type ZonePin } from "@/components/sales/marked-plan";
import { fill, telHref, websiteHref, whatsappHref } from "@/lib/format";
import { DELETED_CLIENT_NAME } from "@/lib/sales/clients";
import { bedroomsLine } from "@/lib/sales/offer-bedrooms";
import type { OfferCtx } from "./context";
import { Amount, Filled, Ltr, Sheet } from "./sheet";

// The offer's brochure sheets (spec section 7), in the order of a developer's own brochure: cover, the
// project, its master plan, the unit's area, the unit and its price, its type, its floor plan, photos,
// then (offer-sheets.tsx) the payment schedule, and the closing sheet. A sheet whose data the project
// or an older offer doesn't have is left out (it returns null). Colours are the developer's (brand.ts).

const ink: CSSProperties = { color: "var(--o-ink)" };
const accent: CSSProperties = { color: "var(--o-accent)" };
const onDeep: CSSProperties = { background: "var(--o-deep)", color: "var(--o-on-deep)" };
/** A line that is in Arabic whatever the offer's language (the project's Arabic name, in an English offer). */
const Ar = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span lang="ar" dir="rtl" className={`o-ar ${className}`}>
    {children}
  </span>
);

/** The developer's logo on a white tile, or its name when it has none. */
export function Logo({ ctx, className = "h-[6.5cqw] min-h-12 w-[19cqw] min-w-32 rounded-[1cqw] p-[0.9cqw]" }: { ctx: OfferCtx; className?: string }) {
  const d = ctx.snap.developer;
  const name = ctx.pick(d.nameAr, d.nameEn);
  if (!d.logoUrl) return <span className="o-display o-caps t-md">{name}</span>;
  return (
    <span className={`flex flex-none items-center justify-center bg-white ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded logo of any size and format */}
      <img src={d.logoUrl} alt={name} loading="eager" className="h-full w-full object-contain" />
    </span>
  );
}

const projectName = (ctx: OfferCtx) => ctx.pick(ctx.snap.project.nameAr, ctx.snap.project.nameEn);
const placeOf = (ctx: OfferCtx) => ctx.pick(ctx.snap.project.placeAr, ctx.snap.project.placeEn);
/** "Premium 2 Bed", or the unit's type when the model has no name. */
export const typeTitle = (ctx: OfferCtx) => ctx.pick(ctx.snap.unit.typeNameAr, ctx.snap.unit.typeNameEn) || ctx.subType(ctx.snap.unit.subType);
/** "2 Bedroom", or the model's code. */
export const typeLine = (ctx: OfferCtx) => bedroomsLine(ctx.snap.unit.bedrooms, ctx.c.brochure.bedrooms) ?? ctx.snap.unit.typeCode;

export function CoverSheet({ ctx, banner }: { ctx: OfferCtx; banner: string | null }) {
  const { snap, c, language } = ctx;
  const p = snap.project;
  const u = snap.unit;
  const zone = p.zone && ctx.pick(p.zone.nameAr, p.zone.nameEn);
  const names = language === "ar" ? [p.nameAr, p.nameEn] : [p.nameEn, p.nameAr];
  const [first, second] = names.filter(Boolean);
  return (
    <Sheet label={c.title} className="flex flex-col items-center justify-between gap-[3cqw] p-[4.5cqw] text-center" style={onDeep}>
      <i className="o-rings" aria-hidden="true" />
      {banner && (
        <p className="t-sm m-0 w-full bg-[var(--o-accent-deep)] px-[4cqw] py-[0.9cqw] text-center font-medium text-[var(--o-deep)] md:absolute md:inset-x-0 md:top-0 md:z-10">{banner}</p>
      )}
      <div className="relative z-[1] flex justify-center md:pt-[1.2cqw]">
        <Logo ctx={ctx} />
      </div>
      <div className="relative z-[1] flex flex-col items-center gap-[1.4cqw]">
        {language === "en" && second && <Ar className="o-display t-2xl">{second}</Ar>}
        <h1 className="o-display o-caps t-3xl m-0" style={language === "en" ? { fontWeight: 500 } : undefined}>
          {first}
        </h1>
        {language === "ar" && second && <span className="o-display o-caps t-lg" style={{ color: "var(--o-on-deep-muted)" }}>{second}</span>}
        <p className="t-xl m-0 mt-[2.4cqw] font-medium tracking-[0.06em]" dir="ltr">
          {u.label}
        </p>
        <p className="o-caps t-sm m-0" style={{ color: "var(--o-accent-deep)" }}>
          {[zone, ctx.subType(u.subType)].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="relative z-[1] flex w-full flex-wrap items-end justify-between gap-x-[3cqw] gap-y-[0.6cqw] text-start" style={{ color: "var(--o-on-deep-muted)" }}>
        <p className="t-sm m-0">{fill(c.brochure.issuedOn, { date: ctx.issued })}</p>
        <p className="t-sm m-0">
          {c.preparedFor} <span style={{ color: "var(--o-on-deep)" }}>{snap.client.name === DELETED_CLIENT_NAME ? c.deletedClient : snap.client.name}</span> · {fill(c.validUntilLine, { date: ctx.validUntil })}
        </p>
      </div>
    </Sheet>
  );
}

/** The project in one photograph, with its name. */
export function HeroSheet({ ctx }: { ctx: OfferCtx }) {
  const p = ctx.snap.project;
  if (!p.photo) return null;
  const place = placeOf(ctx);
  return (
    <Sheet label={projectName(ctx)} className="text-white" style={{ background: "var(--o-deep)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo of any size; lazy on screen, loaded before printing */}
      <img src={p.photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
      <div className="relative flex min-h-72 flex-col justify-end gap-[0.8cqw] p-[4.5cqw] md:h-full md:min-h-0">
        <h2 className="o-display o-caps t-2xl m-0">{projectName(ctx)}</h2>
        {place && <p className="o-caps t-md m-0 text-white/85">{place}</p>}
      </div>
    </Sheet>
  );
}

/** The master plan with a numbered pin on every zone, the legend beside it, and the unit's zone marked. */
export function MasterPlanSheet({ ctx }: { ctx: OfferCtx }) {
  const { snap, c } = ctx;
  const p = snap.project;
  if (!p.masterPlan) return null;
  const zones = p.zones ?? [];
  const mine = p.zone;
  const pins: ZonePin[] = zones.map((z) => ({ n: z.n, x: z.x, y: z.y, w: z.w, h: z.h, active: z.n === mine?.n }));
  const marked = mine && { x: mine.x, y: mine.y, w: mine.w, h: mine.h, label: ctx.pick(mine.nameAr, mine.nameEn) };
  return (
    <Sheet label={c.masterPlan} className="grid grid-cols-1 md:grid-cols-[26cqw_1fr]" style={{ background: "var(--o-tint)" }}>
      <div className="flex flex-col gap-[1.8cqw] p-[3.6cqw]">
        <div className="flex flex-col gap-[0.5cqw]">
          <p className="o-label m-0">{c.masterPlan}</p>
          <h2 className="o-display o-caps t-lg m-0" style={ink}>
            {projectName(ctx)}
          </h2>
        </div>
        {zones.length > 0 && (
          <ol className="m-0 flex list-none flex-col gap-[0.55cqw] p-0">
            {zones.map((z) => (
              <li key={z.n} className="t-xs flex items-center gap-[0.9cqw]" style={z.n === mine?.n ? { color: "var(--o-ink)", fontWeight: 600 } : { color: "var(--o-body)" }}>
                <span
                  aria-hidden="true"
                  className="flex size-[max(16px,1.7cqw)] flex-none items-center justify-center rounded-full text-[0.85em] font-semibold"
                  style={z.n === mine?.n ? { background: "var(--o-accent-deep)", color: "var(--o-deep)" } : { background: "var(--o-deep)", color: "var(--o-on-deep)" }}
                >
                  {z.n}
                </span>
                {ctx.pick(z.nameAr, z.nameEn)}
              </li>
            ))}
          </ol>
        )}
        <p className="t-sm m-0 mt-auto" style={accent}>
          {marked ? fill(c.zoneMarked, { zone: marked.label }) : c.zoneUnknown}
        </p>
      </div>
      <div className="flex min-h-0 items-center justify-center p-[2.4cqw]">
        <MarkedPlan image={p.masterPlan} zone={marked} pins={pins} alt={`${c.masterPlan}: ${projectName(ctx)}`} className="overflow-hidden rounded-[1cqw] md:[--plan-max-h:59cqw]" />
      </div>
    </Sheet>
  );
}

/** The unit's zone (or the project) in words, with a photograph beside them when there is one. */
export function ZoneSheet({ ctx }: { ctx: OfferCtx }) {
  const { snap, c } = ctx;
  const p = snap.project;
  const zone = p.zone;
  const title = zone ? ctx.pick(zone.nameAr, zone.nameEn) : projectName(ctx);
  const description = (zone && ctx.pick(zone.descriptionAr, zone.descriptionEn)) || ctx.pick(p.descriptionAr, p.descriptionEn);
  const photo = p.gallery?.[0] ?? null;
  const delivery = new Date(`${p.deliveryDate}T00:00:00Z`).toLocaleDateString(ctx.language === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const place = placeOf(ctx);
  const facts: [string, ReactNode][] = [
    [c.project.delivery, delivery],
    ...(p.landFeddan !== null ? ([[c.project.land, <Filled key="land" template={c.project.feddan} n={<Ltr>{ctx.num(p.landFeddan)}</Ltr>} />]] as [string, ReactNode][]) : []),
    ...(p.unitsCount !== null ? ([[c.project.units, <Ltr key="units">{ctx.num(p.unitsCount)}</Ltr>]] as [string, ReactNode][]) : []),
    ...(place ? ([[c.project.location, place]] as [string, ReactNode][]) : []),
  ];
  return (
    <Sheet label={title} className={`grid grid-cols-1 ${photo ? "md:grid-cols-[1fr_1.15fr]" : ""}`} style={{ background: "var(--o-tint)" }}>
      <div className="flex min-h-0 flex-col justify-center gap-[2.2cqw] p-[5cqw]">
        <div className="flex flex-col gap-[0.6cqw]">
          <p className="o-label m-0">{projectName(ctx)}</p>
          <h2 className="o-display o-caps t-xl m-0" style={ink}>
            {title}
          </h2>
        </div>
        {description && (
          <p className="t-md m-0 line-clamp-[9] whitespace-pre-line leading-relaxed" style={{ color: "var(--o-body)" }}>
            {description}
          </p>
        )}
        <dl className="offer-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded photo; lazy on screen, loaded before printing
        <img src={photo} alt="" loading="lazy" className="h-56 w-full object-cover md:h-full" />
      )}
    </Sheet>
  );
}

/** What the client pays for as a short list: its figures, the unit's place on the plan, and the price. */
export function DetailsSheet({ ctx }: { ctx: OfferCtx }) {
  const { snap, c } = ctx;
  const u = snap.unit;
  const p = snap.project;
  const m2 = (v: number | null) => (v ? <Filled template={c.unit.m2} n={<Ltr>{ctx.num(v)}</Ltr>} /> : null);
  const count = (v: number | null) => (v === null ? null : <Ltr>{ctx.num(v)}</Ltr>);
  const typeName = ctx.pick(u.typeNameAr, u.typeNameEn);
  const rows: [string, ReactNode][] = [
    [c.unit.type, ctx.subType(u.subType)],
    [
      c.unit.model,
      <>
        <Ltr>{u.typeCode}</Ltr>
        {typeName && ` · ${typeName}`}
      </>,
    ],
    [c.unit.floor, u.floor === null ? null : u.floor === 0 ? c.unit.ground : count(u.floor)],
    [c.unit.bedrooms, count(u.bedrooms)],
    [c.unit.bathrooms, count(u.bathrooms)],
    [c.unit.area, m2(u.buaM2)],
    [c.unit.garden, m2(u.gardenM2)],
    [c.unit.roof, m2(u.roofM2)],
    [c.unit.terrace, m2(u.terraceM2)],
    [c.unit.view, u.view ? ctx.label("unitViews", u.view) : null],
    [c.unit.orientation, u.orientation ? ctx.label("orientations", u.orientation) : null],
    [c.unit.finishing, ctx.label("finishing", u.finishing)],
  ];
  const mine = p.zone;
  const pins: ZonePin[] = (p.zones ?? []).map((z) => ({ n: z.n, x: z.x, y: z.y, w: z.w, h: z.h, active: z.n === mine?.n }));
  const marked = mine && { x: mine.x, y: mine.y, w: mine.w, h: mine.h, label: ctx.pick(mine.nameAr, mine.nameEn) };
  const cash = snap.plan.cash && snap.plan.cashDiscountPct ? snap.plan.cashDiscountPct : 0;
  const discounted = isDiscounted(snap);
  return (
    <Sheet label={c.brochure.propertyDetails} className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]">
      <div className="flex min-h-0 flex-col gap-[1.8cqw] p-[4cqw]">
        <div className="flex flex-col gap-[0.5cqw]">
          <p className="o-label m-0">{c.brochure.propertyDetails}</p>
          <h2 className="o-display o-caps t-xl m-0" style={accent}>
            <Ltr>{u.label}</Ltr>
          </h2>
        </div>
        <dl className="offer-facts">
          {rows
            .filter(([, v]) => v !== null && v !== undefined && v !== "")
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      </div>
      <div className="flex min-h-0 flex-col gap-[2cqw] p-[3cqw]" style={{ background: "var(--o-tint)" }}>
        {p.masterPlan && (
          <figure className="m-0 flex min-h-0 flex-1 flex-col gap-[0.8cqw]">
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <MarkedPlan image={p.masterPlan} zone={marked} pins={pins} alt={`${c.masterPlan}: ${projectName(ctx)}`} className="overflow-hidden rounded-[0.8cqw] md:[--plan-max-h:27cqw]" />
            </div>
            <figcaption className="t-xs" style={{ color: "var(--o-muted)" }}>
              {marked ? fill(c.zoneMarked, { zone: marked.label }) : c.brochure.unitLocation}
            </figcaption>
          </figure>
        )}
        <dl className="m-0 mt-auto flex flex-col gap-[0.8cqw] rounded-[1.2cqw] bg-white p-[2cqw] tabular-nums">
          {discounted ? (
            <>
              <PriceLine label={c.listPrice}>
                <span className="t-md line-through decoration-1" style={{ color: "var(--o-muted)" }}>
                  <Amount ctx={ctx} value={snap.listPrice} />
                </span>
              </PriceLine>
              {cash > 0 && (
                <PriceLine label={c.cashDiscount}>
                  <span className="t-md font-medium" style={accent}>
                    <Ltr>{`- ${ctx.pct(cash)}`}</Ltr>
                  </span>
                </PriceLine>
              )}
              {snap.discountPct > 0 && (
                <PriceLine label={c.discount}>
                  <span className="t-md font-medium" style={accent}>
                    <Ltr>{`- ${ctx.pct(snap.discountPct)}`}</Ltr>
                  </span>
                </PriceLine>
              )}
            </>
          ) : null}
          <PriceLine label={discounted ? c.netPrice : c.price} strong>
            <span className="o-display t-xl" style={ink}>
              <Amount ctx={ctx} value={snap.price} />
            </span>
          </PriceLine>
        </dl>
      </div>
    </Sheet>
  );
}

function PriceLine({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-[2cqw]">
      <dt className="t-sm" style={strong ? { color: "var(--o-ink)", fontWeight: 600 } : { color: "var(--o-muted)" }}>
        {label}
      </dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

/** The client pays less than the unit's price: a cash discount, the offer's own discount, or both. */
export const isDiscounted = (snap: OfferCtx["snap"]) => (snap.plan.cash && (snap.plan.cashDiscountPct ?? 0) > 0) || snap.discountPct > 0;

/** The page that opens the unit's type: its name and its bedrooms, large. */
export function DividerSheet({ ctx }: { ctx: OfferCtx }) {
  return (
    <Sheet label={typeTitle(ctx)} className="flex items-center justify-center p-[5cqw] text-center" style={{ background: "var(--o-tint-strong)" }}>
      <i className="o-rings" aria-hidden="true" />
      <div className="relative z-[1] flex flex-col items-center gap-[1.2cqw]">
        <h2 className="o-display o-caps t-2xl m-0" style={ink}>
          {typeTitle(ctx)}
        </h2>
        <p className="o-display o-caps t-xl m-0" style={accent}>
          {typeLine(ctx)}
        </p>
      </div>
    </Sheet>
  );
}

/** The unit's plan with its areas. Left out when the unit type has no plan. */
export function FloorPlanSheet({ ctx }: { ctx: OfferCtx }) {
  const { snap, c } = ctx;
  const u = snap.unit;
  if (!u.floorPlan) return null;
  const rows: [string, number][] = [
    [c.unit.area, u.buaM2],
    ...(u.terraceM2 ? ([[c.unit.terrace, u.terraceM2]] as [string, number][]) : []),
    ...(u.gardenM2 ? ([[c.unit.garden, u.gardenM2]] as [string, number][]) : []),
    ...(u.roofM2 ? ([[c.unit.roof, u.roofM2]] as [string, number][]) : []),
  ];
  const gross = Math.round((u.buaM2 + (u.terraceM2 ?? 0) + (u.gardenM2 ?? 0) + (u.roofM2 ?? 0)) * 100) / 100;
  return (
    <Sheet label={c.unit.floorPlan} className="flex flex-col gap-[2.2cqw] p-[4cqw]">
      <div className="flex flex-col gap-[0.3cqw]">
        <h2 className="o-display o-caps t-lg m-0" style={ink}>
          {typeTitle(ctx)}
        </h2>
        <p className="o-display o-caps t-lg m-0" style={accent}>
          {typeLine(ctx)} · <Ltr>{u.typeCode}</Ltr>
        </p>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-[3cqw] md:grid-cols-[32cqw_1fr]">
        <table className="offer-table t-sm h-fit">
          <thead>
            <tr>
              <th scope="col">{c.brochure.areas.title}</th>
              <th scope="col">{c.brochure.areas.size}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="font-normal">
                  {label}
                </th>
                <td>
                  <Ltr>{ctx.num(value)}</Ltr>
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr>
                <th scope="row">{c.brochure.areas.gross}</th>
                <td>
                  <Ltr>{ctx.num(gross)}</Ltr>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
        <figure className="m-0 flex min-h-0 flex-col gap-[0.8cqw]">
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded floor plan; lazy on screen, loaded before printing */}
          <img src={u.floorPlan} alt={c.unit.floorPlan} loading="lazy" className="max-h-[70vh] min-h-0 w-full flex-1 object-contain md:max-h-none" />
          {!u.floorPlanOfType && (
            <figcaption className="t-xs" style={{ color: "var(--o-muted)" }}>
              {c.unit.projectPlan}
            </figcaption>
          )}
        </figure>
      </div>
    </Sheet>
  );
}

/** One of the project's photographs, filling the sheet. */
export function PhotoSheet({ ctx, src }: { ctx: OfferCtx; src: string }) {
  const place = placeOf(ctx);
  return (
    <Sheet label={projectName(ctx)} className="text-white" style={{ background: "var(--o-deep)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo of any size; lazy on screen, loaded before printing */}
      <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 h-[16cqw] bg-gradient-to-t from-black/55 to-transparent" />
      <div className="relative flex min-h-64 items-end p-[2.6cqw] md:h-full md:min-h-0">
        <p className="o-caps t-xs m-0 text-white/90">
          {projectName(ctx)}
          {place && ` · ${place}`}
        </p>
      </div>
    </Sheet>
  );
}

/** The last sheet: the company, how to reach it, and who sent the offer. */
export function ClosingSheet({ ctx }: { ctx: OfferCtx }) {
  const { snap, c } = ctx;
  const s = snap.salesperson;
  const d = snap.developer;
  const site = d.website?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null;
  const role = s.role ? c.brochure.roles[s.role] : null;
  return (
    <Sheet label={c.contact.title} className="flex flex-col items-center justify-between gap-[3cqw] p-[4.5cqw] text-center" style={onDeep}>
      <i className="o-rings" aria-hidden="true" />
      <div className="relative z-[1] flex justify-center">
        <Logo ctx={ctx} />
      </div>
      <div className="relative z-[1] flex flex-col items-center gap-[1.6cqw]">
        <h2 className="o-display o-caps t-xl m-0">{c.brochure.thanks}</h2>
        <div className="mt-[1.4cqw] flex flex-col items-center gap-[0.8cqw]">
          {d.hotline && (
            <a href={telHref(d.hotline)} className="o-caps t-lg text-inherit no-underline">
              {c.brochure.call} <Ltr>{d.hotline}</Ltr>
            </a>
          )}
          {site && (
            <a href={websiteHref(d.website ?? undefined)} className="o-caps t-md no-underline" style={{ color: "var(--o-accent-deep)" }}>
              <Ltr>{site}</Ltr>
            </a>
          )}
        </div>
      </div>
      <div className="relative z-[1] flex w-full flex-wrap items-end justify-between gap-x-[4cqw] gap-y-[1.6cqw] text-start">
        <div className="flex flex-col gap-[0.35cqw]">
          <p className="o-label m-0" style={{ color: "var(--o-on-deep-muted)" }}>
            {c.contact.salesperson}
          </p>
          <p className="o-display t-lg m-0">{ctx.pick(s.nameAr, s.nameEn)}</p>
          {role && (
            <p className="t-sm m-0" style={{ color: "var(--o-accent-deep)" }}>
              {role}
            </p>
          )}
          <p className="t-sm m-0 flex flex-wrap gap-x-[1.6cqw]" style={{ color: "var(--o-on-deep)" }}>
            <a href={telHref(s.phone)} className="text-inherit no-underline">
              <Ltr>{s.phone}</Ltr>
            </a>
            {s.whatsapp && s.whatsapp !== s.phone && (
              <a href={whatsappHref(s.whatsapp)} className="text-inherit no-underline">
                {c.contact.whatsapp} <Ltr>{s.whatsapp}</Ltr>
              </a>
            )}
            {s.email && (
              <a href={`mailto:${s.email}`} className="text-inherit no-underline">
                <Ltr>{s.email}</Ltr>
              </a>
            )}
          </p>
        </div>
        <div className="flex max-w-[48cqw] flex-col gap-[1cqw] text-end">
          <p className="t-xs m-0" style={{ color: "var(--o-on-deep-muted)" }}>
            {c.disclaimer}
          </p>
          <p className="t-xs m-0 flex items-center justify-end gap-[0.8cqw]" style={{ color: "var(--o-accent-deep)" }}>
            <span aria-hidden="true" className="flex size-[max(22px,2.4cqw)] items-center justify-center rounded-[0.7cqw]" style={{ background: "rgb(255 255 255 / 0.1)" }}>
              <LogoMark className="size-[80%]" />
            </span>
            {c.by}
          </p>
        </div>
      </div>
    </Sheet>
  );
}
