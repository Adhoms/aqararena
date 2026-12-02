# Roadmap

AqarArena is a showcase: every developer project in Egypt with its master plan, price plans, unit types, photos and the developer's official phone numbers, plus project-vs-project comparison. We don't sell, rent, broker, take payments or collect buyer leads.

The goal of each phase is something real users can open.

## Phase 0: Foundations

- [x] Next.js + TypeScript + Tailwind project, Arabic RTL by default, English toggle
- [x] Prisma schema from [DATA-MODEL.md](DATA-MODEL.md)
- [x] Approved visual design: [design canvas](https://claude.ai/artifact/XPigMkPtbo1h3d6ezkWV3s) (palette, type, page layouts)
- [x] PostgreSQL schema and first migration; local development database (`prisma dev`) with demo seed
- [x] Hosted PostgreSQL (Neon) for the live site, migrations applied with `prisma migrate deploy`
- [ ] Seed script with 10–20 real developers and their projects, entered by hand
- [x] Deploy on Vercel on every push (preview per pull request)
- [x] Own domain: https://aqararena.com (www redirects to it)

## Phase 1: Public site (MVP)

- [x] Home page: search by project, developer, area and project type; featured projects; areas; developers
- [x] Projects page with filters (type, area, developer, status, delivery year, down payment, installment years) and sorting
- [x] Project page: gallery, overview, interactive master plan (zones), unit types with floor plans, price plans, photos by tab, location, official developer contacts
- [x] Developer page: profile, official contacts, portfolio filtered by area
- [x] Project-vs-project comparison (up to 4), shareable link, "differences only", print / PDF
- [x] Unit-by-unit availability (entered in the admin or the portal, or imported from the Excel "units" sheet). Moved off the public site; it will show in AqarArena Sales
- [x] Printable offer sheet and WhatsApp sharing: built, then taken off the public site; they move to AqarArena Sales (PDF offers sent by WhatsApp, Telegram or email)
- [x] Pages read from the database through `src/lib/catalog` (cached, demo-data fallback without a database)
- [x] Photo, floor plan, master plan and brochure uploads from the admin to Vercel Blob (photos resized to WebP in the browser)
- [ ] Tiled deep-zoom master plans
- [ ] SEO: sitemap, Open Graph images, structured data (JSON-LD)

## Phase 2: Developer portal and revenue

- [x] Developer accounts: request from `/dev` or created by the admin, username + password, temporary passwords
- [x] Developer portal (`/portal`): developers edit their company profile and projects (unit types, payment plans, photos, distances); every change waits for admin approval with a before/after review
- [ ] Drawing master-plan zones in the developer portal (admin only for now; developers can already place each unit in a zone)
- [x] Units in the developer portal: statuses and prices go live at once within limits (approved unit types, price not under the type's starting price), Excel download / upload, admin emailed at most hourly. Renaming a unit type's code keeps its units; the review page warns when a removal would delete units.
- [x] Visitor statistics per project (views, favorites, comparisons, contact clicks, brochure, price-alert subscribers) for developers in the portal and for the admin, daily totals only
- [x] Bulk import from an Excel template (developers, projects, unit types, payment plans), with a check step
- [x] `/dev` landing page presenting the portal and AqarArena Sales
- [x] Admin, portal, AqarArena Sales and `/dev`: English and Arabic (English default, RTL for Arabic) and light/dark (dark default), chosen per browser; the switches are on every page including sign-in. Not translated: the Excel workbook's own text, emails, and the client-facing offer and comparison pages
- [x] AqarArena Sales, step 1: sales accounts managed from the portal, `/sales` sign-in, projects overview and profile (spec: `docs/superpowers/specs/2026-11-15-aqararena-three-products-design.md`)
- [x] AqarArena Sales, step 2: inventory search (filters in the URL, budget as total, down payment or monthly), unit pages with the payment calculator, temporary holds (one per unit, guaranteed by the database; hold length per developer and per project; portal and admin status changes, single or by Excel, release holds), my holds and the team's holds for leads
- [ ] Before releasing step 2: run `scripts/hold-race.ts` once against a real PostgreSQL (a Neon branch). The local PGlite database runs one transaction at a time, so the local pass doesn't exercise the row lock or the unique index under real concurrency
- [x] Floor plans per unit type: a floor plan or layout sketch belongs to a type (admin, and the portal with review), shown on the type’s units in Sales and on their offers; without one, the project’s plans that belong to no type
- [ ] Known: another company's unit id in `/sales/units/[id]` shows the Sales not-found page with HTTP 200 and `noindex` (a soft 404). Accepted for now because the area needs sign-in and `robots.txt` disallows it; return a real 404 when the page is next reworked
- [x] AqarArena Sales, step 3: project currency (pounds or dollars, shown on the public site, in Sales and on offers), custom payment schedules (admin, portal, Excel), units on master-plan zones (admin, portal, Excel; boxed on the Sales unit page and the offer), offer settings per developer (validity, agent and lead discount limits), price offers with discount approval by team leads, the client's offer page `/o/[token]` with a server PDF (`OFFER_PDF=on`, Vercel Blob), sharing by WhatsApp, Telegram, email (Resend) and the phone's share sheet, «عروضي» and offer counts in «ملفي»
- [ ] Before releasing step 3:
  - run `scripts/hold-race.ts` once against a real PostgreSQL (a Neon branch), as for step 2 (offers lock the unit the same way)
  - done 2026-12-01: server PDFs checked on a Vercel preview with an 8-page offer (function 77 MB, 3.8–4.4 s on a new instance and about 2 s warm, Arabic right to left in the printed file, the master plan page). Switch on with `OFFER_PDF=on` in Production only: a preview sits behind Vercel sign-in, so it can't print its own pages
  - send one real offer email through Resend (needs `RESEND_API_KEY`), with the PDF attached and the reply going to the salesperson
  - try the share sheet («مشاركة») with the PDF on a real phone (Android and iPhone)
- [x] AqarArena Sales, step 4: clients (one per phone within a developer; agents their own, leads the team's; stages, notes, follow-ups on Cairo's clock with today's count on the menu; transfer and delete by leads), a file per client with every offer, share, hold, comparison, note, stage and transfer written with the event, offers and holds on clients, comparisons of 2 to 4 units with the client's page `/c/[token]`, the team page, the leads' CSV export, and the client-data clause in the terms and privacy policy
- [ ] Before releasing step 4:
  - [ ] **Legal review** of the client-data clauses (privacy section 8, terms section 5, Arabic and English; `src/content/pages.ts`), spec sections 9 and 12
  - [ ] Run `scripts/client-scope.ts` once against a real PostgreSQL on this machine (a Docker `postgres`, migrated and seeded; the script refuses any other host): the local PGlite database runs one transaction at a time, so the client-phone index and the client locks are never raced locally
- [x] AqarArena Sales turned on and off per company by the admin (developer page; off by default, companies that already had a sales team keep it): off signs the team out and ends its live holds, deletes nothing, and links already sent keep opening
- [x] AqarArena Sales notices («التنبيهات», with a count in the menu): leads of an offer waiting for approval, salespeople of the decision, of a hold that ended and not by them, of a hold about to end (last 6 hours), and of a client handed to them; the first two also by email (each salesperson can turn that off). No client details in any of them
- [x] Sales activity in the portal (`/portal/activity`): the last 7, 30 or 90 days beside the period before, per salesperson and per project, live holds and the latest sales; no client details
- [ ] Notices while Sales is closed: phone push, and emails for a hold about to end (needs a scheduled job)
- [x] AqarArena Sales is free for a company's first year: the last free day is set when the admin first turns it on and can be changed; nothing turns off by itself. The price after it isn't set yet
- [x] The price of each sale is stored when its hold is confirmed (the client's latest valid offer, else the list price), and the portal's activity page shows sales value for the period and the one before, per salesperson and per project, pounds and dollars apart; older sales have no price
- [x] The client's offer as a brochure, in the order of a developer's own (cover, project, master plan with numbered zones, zone, unit and price, type, floor plan, photographs, schedule, closing), English first and Arabic mirrored, drawn in each developer's own colours and logo (two colours per developer: admin, portal, Excel). Offers issued before keep the shorter set of sheets they were made with
- [ ] Subscription tiers (Basic / Pro / Enterprise) and featured listings

## Phase 3: Later

- [ ] Map search (add the PostGIS extension and a location column in its own migration)
- [ ] Polygon master-plan zones and deep zoom
- [x] Price history per project (average price per m² at each change). Off the public site; on the Sales unit page, the unit type’s own changes or the project’s average
- [ ] Mobile apps (Expo), same API

## Out of scope (by decision)

Buying or renting through the site, lead forms ("register interest", "book a visit"), payment handling, the reverse payment calculator and the AI advisor.
