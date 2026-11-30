# Phase 4: AqarArena Sales comparisons, clients and follow-ups, the team page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a developer's salespeople a client list with stages, notes, follow-ups and a file of everything done for each client (offers, holds, comparisons, shares, transfers); comparisons of 2 to 4 units shared with the client as `/c/[token]`; a team page and a CSV export for team leads; and the client-data clause in the terms and the privacy policy.

**Architecture:** Same Next.js app and database (spec: `docs/superpowers/specs/2026-11-15-aqararena-three-products-design.md`, sections 3, 4, 5.3–5.6 and 5.8, 7, 9, 10.4, 11). One additive migration adds `Client`, `ClientActivity` and `Comparison`, links `SalesOffer` and `UnitHold` to a client, and records when a hold was converted. Everything with rules is a pure, tested module: client rules (`sales/clients.ts`), Cairo's clock (`sales/cairo-time.ts`), the lines of a client's file (`sales/client-activity.ts`), comparisons (`sales/comparison.ts`), team figures (`sales/team.ts`), CSV (`sales/csv.ts`), and the scope rules (`sales/scope.ts`). Server-only services write each event and its client line in one transaction (`sales/activity-log.ts` is the only writer of `ClientActivity`). A comparison stores a frozen snapshot of its units; `/c/[token]` shows that snapshot and reads only each unit's availability live.

**Tech Stack:** Next.js 16.4.6 (App Router, Cache Components, route handlers, server actions), React 19.3, TypeScript, Tailwind CSS 4, Prisma 7.10 on PostgreSQL (`updateManyAndReturn`), Node's test runner via `tsx`. No new packages.

**Base branch:** `claude/aqararena-sales-clients`, freshly cut from `main` after phase 3 (PR #23). Nothing to merge first.

**Next.js here is not the Next.js you know** (`AGENTS.md`). Before writing a page, layout, route handler or the proxy, read the matching guide in `node_modules/next/dist/docs/`:
- `01-app/03-api-reference/03-file-conventions/route.md` (route handlers, `RouteContext`; GET handlers are dynamic by default) — Task 18;
- `01-app/03-api-reference/03-file-conventions/layout.md` (multiple root layouts) and `not-found.md` — Task 16;
- `01-app/03-api-reference/03-file-conventions/02-route-segment-config/instant.md` (`export const instant = false`: the segment may block on data; every `/sales`, `/o` and the new `/c` segment uses it) — Tasks 9, 15, 16, 17;
- `01-app/03-api-reference/03-file-conventions/proxy.md` — Task 16;
- `01-app/03-api-reference/03-file-conventions/01-metadata/robots.md` — Task 16;
- `01-app/03-api-reference/04-functions/connection.md`, `cookies.md`, `redirect.md`, `not-found.md`, `revalidatePath.md` — Tasks 9, 10, 15.

The client's offer page `src/app/o/[token]/` (its own root layout under the token, `generateStaticParams` returning `[{ token: "-" }]`, `instant = false`, the not-found page rendered by the page itself) builds and runs today on this version: `/c/[token]` copies that structure exactly.

**Local testing:** never use the main checkout's `.env` (it is the live production database). From Task 1 on you need a throwaway database:
- `npx prisma dev --detach --name aqararena-p4-test` (it prints the port; the shadow database is that port + 1);
- a worktree `.env` built from `.env.example` with those two ports, `DATABASE_POOL_MAX=1`, `NEXT_PUBLIC_SITE_URL=http://localhost:3001`;
- then `npx prisma migrate deploy` and `npm run db:seed`.

That database is PGlite behind a socket: it runs **one transaction at a time** across all connections and can wedge when several connections pile up. Run database checks one after another (never two scripts, or a script and `next start`'s requests, at the same moment), and if a command hangs past a minute: stop it, `npx prisma dev stop aqararena-p4-test`, start it again with the command above (check `npx prisma dev --help` for the exact subcommands), and rerun. `next build` also needs this database (pages are prerendered against it). Keep it running until the end; the final task leaves cleanup to the controller.

**Commands:**
- unit tests: `npm test` (Node's test runner via `tsx` over `src/**/*.test.ts`); one file: `node --import tsx --test src/lib/sales/clients.test.ts`;
- types: `npm run typecheck` (`next typegen && tsc --noEmit`; the typegen step creates `PageProps<"/sales/clients/[id]">` and `RouteContext` types for new routes, so run it after adding a route);
- `npm run lint`; `npm run build` (`next build`); browser checks on `next start -p 3001` at 360 px.

**Conventions for every task:**
- Every `git commit` below gets a second `-m` with **your own** `Co-Authored-By:` line.
- No Prettier (the repo isn't formatted with it); match the surrounding style.
- **No literal invisible or bidi characters** (LRM, RLM, FSI, PDI, ZWJ, NBSP, U+202A–U+202E, U+2066–U+2069, BOM) in source. A typed `\u200E` can end up as the invisible character itself, so write such characters as `\u…` escapes inside string literals or regular expressions (the code below does: `"\u2068"`, `"\uFEFF"`), or `String.fromCharCode(0x2068)`. After each task, check: `git diff --cached | grep -nP "[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}\x{00A0}]"` prints nothing.
- Isolate Latin text inside Arabic with `<bdi dir="ltr">` in JSX.
- Arabic copy in the same colloquial tone as the existing Sales pages.
- Dates on the Arabic screens with `formatDateAr` / `formatDateTimeAr`, counts with `formatCountAr` / `countAr` and the nouns in `src/lib/format.ts` (all on Cairo's clock).
- **Every Sales read and action** calls `requireSales()` (route handlers: `currentSalesAccount()`), and scopes its query through a helper in `src/lib/sales/scope.ts`: `salesUnitWhere`, `salesOfferWhere`, and the new `salesClientWhere`, `teamClientWhere`, `salesComparisonWhere`, `teamHoldWhere`, `transferTargetWhere`. Never an ad-hoc `where` on `developerId` / `ownerId`.
- `ClientActivity` rows are written only by `logActivity` (`src/lib/sales/activity-log.ts`), always inside the transaction of the event they record.
- Migrations only add. The Vercel build runs `prisma migrate deploy` against production.
- **UI tasks (9, 10, 11, 14, 15, 16, 17):** load the design skills named in spec section 11 first: `design-taste-frontend` and `make-interfaces-feel-better` (in this environment `design-taste-frontend:design-taste-frontend` and `make-interfaces-feel-better:make-interfaces-feel-better`). Stay inside the existing visual language (`src/app/admin/admin.css` classes in Sales, tokens in `src/app/globals.css`; no new colours or fonts). Arabic, right to left, phone first: check 360 px wide, every tap target at least 44 px (`min-h-11` on phones, `sm:min-h-9`/`sm:min-h-0` from `sm` up, as the phase-3 screens do). Every field: its title is the `<label htmlFor>`; the hint and the error slot are tied with `aria-describedby` (the phase-3 fixes in `offer-form.tsx`); never a hint inside a label.

**Decisions already made (from the controller; not reopened here):**
1. **Client ownership.** A client belongs to one developer and one owning salesperson. An agent sees and edits only their own clients. A team lead sees the whole team's, can transfer a client to another active salesperson (a `TRANSFER` line) and can delete a client (the privacy-request case). **Deleting is a real erasure** (revised by the controller), all in the delete's own transaction: (a) every `SalesOffer` of the client gets `clientName` «عميل محذوف» and `clientPhone` / `clientEmail` null, and the client fields of its snapshot the same (`/o` and the PDF print «عميل محذوف» / "Deleted client"); (b) those still `PENDING_APPROVAL` or `ISSUED` are cancelled through the phase-3 cancel path, so their PDF blobs are deleted after the commit; (a2) offers made before clients existed (`clientId` null) whose phone is the client's number (`phoneKey`), or whose email is the client's (ignoring case) with no other phone on them, are erased and cancelled the same way (`clients.ts sameClientContact`; never one carrying another client's phone, never by a salesperson's own email); (c) its holds get `clientNote` «عميل محذوف» (a name typed on a hold not linked to the client, and an old offer without the client's phone or email, can't be matched: the confirmation, the result message and the privacy text say so); (d) its comparisons only lose the link (their snapshot holds no client data: checked in Task 12's type); the client's file goes with it. Agents have no delete; they use the stage `LOST`. Nothing is ever visible across developers.
2. **One client per phone within a developer.** A normalised phone key (digits; Egyptian `01…`, `1…`, `+20 1…`, `0020…` and `+20 01…` are the same number) is unique per developer when present: a partial unique index written in SQL in the migration, like phase 2's hold index. Adding an existing phone says «العميل ده مسجّل عند (اسم السيلز)» instead of creating a duplicate. That disclosure stays within the developer's own team.
3. **Offers and holds link to clients.** `SalesOffer.clientId` (nullable; `clientName` / `clientPhone` / `clientEmail` stay as the snapshot text). `UnitHold.clientId` is new (phase 2 only had `clientNote`). The new-offer form picks one of the salesperson's clients or adds one in the same step: a phone matching their own client reuses it, one matching a colleague's client is refused with the message above. A hold can optionally attach a client.
4. **ClientActivity** is written in the same transaction as the event: offer issued or pending approval; offer approved, rejected or cancelled; each share (WhatsApp, Telegram, Email, DEVICE); hold placed, converted or released; comparison created; note added; stage changed; transfer. The client page shows them newest first.
5. **Follow-ups:** `nextFollowUpAt`. «متابعات النهارده» lists clients due before the end of today on Cairo's calendar, overdue included, soonest first: an agent's own, a lead's whole team with the owner's name. The count shows on the Sales menu.
6. **Comparison:** 2 to 4 units, all in the developer's Sales inventory (`salesUnitWhere`). A tray of chosen unit ids lives in the browser (localStorage wrapped in try/catch; without it the tray lives in memory and the page still works). «إضافة للمقارنة» on the unit page and in the search results. A server action with an optional client creates `Comparison` with a 24-random-byte token (`offer-token.ts`) and a frozen snapshot per unit: project, type, floor, area, price in the project's currency, and each plan's down payment and monthly figure (step-aware, `catalog/payment.ts`). `/c/[token]`: its own root layout like `/o`, `noindex`, `Cache-Control: private, no-store`, a real 404 for malformed tokens in `proxy.ts`; the snapshot side by side, phone first, with the creation date and the salesperson's contact; a «الوحدة دي مبقتش متاحة» badge for any unit no longer AVAILABLE, read live (state only, never live prices). A WhatsApp button (`wa.me`) with a ready message, recorded on the client's file when a client is attached. Comparisons don't expire. Creation is rate-limited with `withinRate`.
7. **Team page `/sales/team`, leads only:** per salesperson over the last 30 days offers issued, holds placed, sales (holds CONVERTED) and live holds now; the pending-approval list (the existing `OfferList` with `decide`); Arabic counts via `countAr`. Agents get the not-found page.
8. **CSV export, leads only:** route handler `/sales/clients/export`; the team's clients with owner, stage, phone, email, next follow-up and created date; UTF-8 with a BOM; cells starting with `= + - @` (full-width too), a tab or a CR get a leading `'`; phones written as text a spreadsheet keeps (`010 1234 5678`, `00971 …`); a file cut at `EXPORT_LIMIT` says so in its last row; `Content-Disposition: attachment`, `Cache-Control: private, no-store`; `console.info` with the developer, the lead and the count; rate-limited.
9. **Terms and privacy:** the spec section 9 clause in Arabic and English on the existing pages (what is stored and who sees it; not shared with other developers nor sold; deleted on the developer's request or when the account is closed), marked in the code and the docs as needing legal review before launch.
10. **Scope** goes through helpers in `src/lib/sales/scope.ts` everywhere, with tests proving an agent can't read or change a colleague's client and nobody crosses developers.
11. **Migrations are additive only.**
12. **UI:** Arabic, RTL, phone first; 44 px targets; labels with `htmlFor` and `aria-describedby`.
13. **Closing a client clears its follow-up** (added after the review of Tasks 9–11): a save that moves the stage to `WON` or `LOST` without setting a new follow-up clears `nextFollowUpAt` (`clients.ts mergeStatus`). A follow-up set in that save, or later, counts as usual. The stage field's hint on the client's file says so.
14. **A form saved late never overwrites newer data** (same review): the client's edit forms post what they were opened with (`<field>Was`); under the client's lock only the fields the user changed are written, and a field someone else changed meanwhile too is refused with «البيانات اتغيّرت وإنت فاتح الصفحة، راجعها واحفظ تاني» (`clients.ts mergeEdit`).

**What the code allows (checked while writing this plan):**
- **Every hold status change is in `src/lib/sales/hold-service.ts`** (create, convert, cancel, expiry, out of Sales, account disabled, portal/admin status change): one helper there, `endHolds`, can write the client line for every way a hold ends. It uses Prisma 7.10's `updateManyAndReturn` (checked in `src/generated/prisma/models/UnitHold.ts`), which returns only the rows *this* statement changed, so a hold ended twice at the same moment is logged once.
- **`releaseExpired` is also called outside transactions** (`inventory.ts loadSalesUnit`, `my-holds.ts`). With a client line to write it must run in one: it now takes a transaction only, and those two callers wrap it in `db.$transaction`.
- **`scripts/hold-race.ts`** calls `createHold({ account, unitId, clientNote })`: the new `clientId` is optional so it keeps compiling.
- **A held unit's client note** (`UnitHold.clientNote`) is shown to the holder and team leads; when a hold is attached to a client and no note is typed, the client's name is written into the note (the holds list reads it). Erasing the client sets the note of every one of its holds to «عميل محذوف» (decision 1).
- **`deleteDeveloper`** (`src/app/admin/actions.ts`) deletes the developer's holds first (they `RESTRICT` the salesperson), then the developer. `Client` and `Comparison` point at `SalesAccount` with `NO ACTION` and at `Developer` with `CASCADE`, like offers. `ClientActivity` points at `SalesAccount` with `CASCADE`, not `NO ACTION`: with `NO ACTION` the developer delete failed on the test database once a line existed (`ClientActivity_salesAccountId_fkey`; Postgres checked that key when the account row went, before the cascade through `Client` had removed the line). A sales account is never deleted on its own (checked: only the developer delete and the test scripts remove one), so cascading loses no history that would otherwise survive. With that, the one cascading statement removes everything. Checked on the test database while fixing Task 1 (a developer with a client, a line by another salesperson and a comparison deletes cleanly); Task 19 and Task 22 check it again.
- **The Sales menu** (`sales-nav.tsx`) is a client component with no props; `SalesShell` is a server component used by every signed-in page. `SalesShell` becomes `async`, reads today's follow-up count and passes it with the role to `SalesNav`.
- **Search result rows are whole links** (`unit-results.tsx`): the compare button sits beside the link in the same row, never inside it.
- **`/o`'s layout lives under the token** (`src/app/o/[token]/layout.tsx`), not at `src/app/o/layout.tsx` as the phase-3 plan first said; `/c` follows the code.
- **Cairo has summer time again** (last Friday of April to the last Thursday of October; `src/lib/format.test.ts` already checks the April switch), and Egypt moves its clocks at midnight: a day can start at 01:00 or have 23:00 twice. "End of today" and the follow-up time field never assume a fixed offset (Task 2).
- **Postgres treats NULLs as distinct in a unique index**, so a plain `@@unique([developerId, phoneKey])` would behave the same as the partial index. Decision 2 asks for the partial index written in SQL; Prisma 7.10 ignores partial indexes when diffing (as it does `UnitHold_unitId_active_key`), so the schema has no `@@unique` and lookups by phone use `findFirst`.
- **Erasing a client needs the offer cancel path, but `offer-service.ts` already imports `client-service.ts`** (`pickClient`). To avoid an import cycle, the erasure lives in its own module, `src/lib/sales/client-erasure.ts` (Task 8), which imports both; phase 3's `cancelOffer` is split so its transaction body (`cancelOfferTx`) runs inside the erasure's transaction and hands back the PDF to delete after the commit. What the erasure can't reach, said in the privacy text: emails and WhatsApp messages already sent, notes typed on holds made before clients existed (no link to the client), and a PDF whose blob deletion fails after the commit (logged; its name is random and no row points at it any more). The email rate-limit key holds only a hash of the address and expires within the hour.
- **Deadlock note:** erasing a client locks its row, then its offers' rows, then sets `clientId` to null on its offers and holds; a transaction that holds an offer or hold row of that client and then asks for the client's key-share lock (logActivity) can deadlock with it. That is an offer share (`recordShare`), approval or cancel, and every caller of `endHolds` in `hold-service.ts`: `createHold` (its `releaseExpired` and `releaseStrayHolds`), `convertHold`, `cancelHold`, `releaseExpiredOnLoad` (the unit page and «حجوزاتي»), `releaseHoldsOutOfSales` (admin and portal project and type saves, and the admin's workbook import), `releaseHoldsOfAccount` (an account disabled) and `releaseHoldsOfUnavailable` (portal and admin status changes, the import). Postgres detects the deadlock and aborts one side (`40P01`). `deleteClient` retries once, then answers «العميل ده بيتعدّل دلوقتي، جرّب تاني بعد شوية»; the other side's `isBusy` answers «جرّب تاني»; a page load ignores it (its reads already leave expired holds out). Rare (a lead deleting a client in the same second); accepted.
- **Comparisons are Arabic only.** The spec gives offers a language (5.4) but says nothing for comparisons (5.5); the Sales UI is Arabic. A language switch can come later.

---

## File structure

| File | Responsibility |
| --- | --- |
| `prisma/schema.prisma`, `prisma/migrations/<ts>_sales_clients/migration.sql` | `ClientStage`, `ClientActivityKind`, `Client`, `ClientActivity`, `Comparison`; `SalesOffer.clientId`; `UnitHold.clientId` and `convertedAt`; the partial unique phone index and the comparison size CHECK. |
| `src/lib/format.ts` (modify) + test | `CLIENTS_NOUN`, `SALES_NOUN`, `FOLLOW_UPS_NOUN`. |
| `src/lib/sales/cairo-time.ts` (new) + test | `toCairoLocal`, `fromCairoLocal`, `cairoDayEnd`. |
| `src/lib/sales/clients.ts` (new) + test | Stages, `phoneKey`, form readers, permissions, follow-up state, the «مسجّل عند» message. |
| `src/lib/sales/scope.ts` (modify) + test | `ScopeActor`, `salesClientWhere`, `teamClientWhere`, `salesComparisonWhere`, `teamHoldWhere`, `transferTargetWhere`. |
| `src/lib/sales/client-activity.ts` (new) + test | `ActivityEvent` and `describeActivity` (kind and Arabic line). |
| `src/lib/sales/hold-errors.ts` (modify) + test | `isClientPhoneClash`. |
| `src/lib/sales/activity-log.ts` (new, server-only) | `logActivity`: the one writer of `ClientActivity`. |
| `src/lib/sales/client-service.ts` (new, server-only) | Lists, follow-ups, the client's file, create/update/status/note/transfer, pickers, `pickClient`, export rows. |
| `src/lib/sales/client-erasure.ts` (new, server-only) | `deleteClient`: the privacy erasure (offers renamed «عميل محذوف» and cancelled, holds' notes, then the client). |
| `src/lib/sales/offer-snapshot.ts` (modify) + test, `src/lib/sales/offer-copy.ts`, `src/components/offer/offer-document.tsx` (modify) | `DELETED_CLIENT_NAME`, `eraseSnapshotClient`; the offer page prints «عميل محذوف» / "Deleted client". |
| `src/lib/sales/hold-service.ts`, `inventory.ts`, `my-holds.ts` (modify) | `endHolds` with client lines, `convertedAt`, optional client on a hold; `releaseExpired` in a transaction. |
| `src/app/sales/hold-actions.ts`, `src/components/sales/hold-panel.tsx`, `src/app/sales/holds/page.tsx` (modify) | Pick a client for a hold; show it. |
| `src/lib/sales/offers.ts` (modify) + test | `readOfferForm` returns a client choice. |
| `src/lib/sales/offer-service.ts`, `src/app/sales/offer-actions.ts` (modify) | Offers on clients; client lines for create, approve, reject, cancel, share; `clientOffers`; `cancelOfferTx` (the cancel's transaction body, reused by the erasure). |
| `src/components/sales/offer-form.tsx`, `src/app/sales/units/[id]/offer/page.tsx`, `src/app/sales/offers/[id]/page.tsx` (modify) | The client picker; link to the client's file. |
| `src/components/sales/field.tsx` (new) | `Field`, `SALES_INPUT`, `describedBy` for server-rendered Sales forms. |
| `src/components/sales/client-badges.tsx`, `client-list.tsx`, `client-fields.tsx`, `client-timeline.tsx` (new) | Client UI pieces. |
| `src/app/sales/client-actions.ts` (new) | Server actions for clients. |
| `src/app/sales/clients/page.tsx`, `clients/new/page.tsx`, `clients/[id]/page.tsx` (new) | «عملائي» / «العملاء», a new client, the client's file. |
| `src/components/sales/sales-shell.tsx`, `sales-nav.tsx` (modify) | Follow-up count, «العملاء», «المقارنة», «الفريق» for leads, the compare tray. |
| `src/lib/sales/comparison.ts` (new) + test, `src/lib/sales/offer-token.ts` (modify) + test | Unit ids, the tray rules, plan figures, the snapshot type and guard, the WhatsApp message, `comparisonUrl`; comparison token aliases. |
| `src/lib/sales/comparison-service.ts` (new, server-only) | Units for a comparison, create, load, list, record a share, the public read. |
| `src/components/sales/compare-tray.tsx` (new) | The browser tray: `CompareToggle`, `CompareTray`, `RemoveFromCompare`, `ClearTray`. |
| `src/components/sales/unit-results.tsx`, `src/app/sales/page.tsx`, `src/app/sales/units/[id]/page.tsx` (modify) | «إضافة للمقارنة». |
| `src/components/comparison/comparison-table.tsx`, `comparison-document.tsx`, `load.ts` (new) | The table (Sales and public), the public page body, the cached loader. |
| `src/app/sales/comparison-actions.ts`, `src/app/sales/compare/page.tsx`, `src/app/sales/comparisons/[id]/page.tsx`, `src/components/sales/comparison-share.tsx` (new) | Making and sharing a comparison. |
| `src/app/c/[token]/layout.tsx`, `page.tsx`, `not-found.tsx` (new); `src/proxy.ts`, `next.config.ts`, `src/app/robots.ts` (modify) | The client's comparison page. |
| `src/lib/sales/team.ts` (new) + test, `src/lib/sales/team-service.ts` (new), `src/app/sales/team/page.tsx` (new) | The team page. |
| `src/lib/sales/csv.ts` (new) + test, `src/app/sales/clients/export/route.ts` (new) | CSV export. |
| `scripts/client-scope.ts` (new) | Scope checks against a real (local) database. |
| `src/content/pages.ts` (modify) | Terms and privacy clause (legal review). |
| `README.md`, `docs/ROADMAP.md` (modify) | Docs. |

---

### Task 1: Phase-4 schema

**Files:**
- Modify: `prisma/schema.prisma`
- Create (generated, then edited): `prisma/migrations/<timestamp>_sales_clients/migration.sql`

Start the throwaway database now (see "Local testing"), with `npx prisma migrate deploy` and `npm run db:seed` on it.

- [ ] **Step 1: Enums**

After `enum OfferLanguage { … }`, add:

```prisma
/// Where a client stands with their salesperson (spec section 4).
enum ClientStage {
  NEW
  CONTACTED
  NEGOTIATING
  WON
  LOST
}

/// What a line of a client's file is about. Shares are OFFER lines (or COMPARISON ones).
enum ClientActivityKind {
  OFFER
  HOLD
  COMPARISON
  NOTE
  STAGE
  TRANSFER
}
```

- [ ] **Step 2: Fields and relations on existing models**

In `model Developer`, after `salesAccounts     SalesAccount[]`, add:

```prisma
  clients           Client[]
  comparisons       Comparison[]
```

In `model SalesAccount`, after `cancelledOffers    SalesOffer[]  @relation("OfferCanceller")`, add:

```prisma
  clients            Client[]         @relation("ClientOwner")
  clientActivities   ClientActivity[] @relation("ActivityAuthor")
  comparisons        Comparison[]     @relation("ComparisonOwner")
```

In `model UnitHold`, replace the `clientNote` comment and add the client and the conversion time:

```prisma
  /// Who the unit is held for, as typed (or the client's name when a client is attached). «عميل محذوف» once the client is erased.
  clientNote     String?            @db.VarChar(200)
  /// The client the hold is for, if any. Null once the client is erased (src/lib/sales/client-erasure.ts).
  clientId       String?
  client         Client?            @relation(fields: [clientId], references: [id], onDelete: SetNull)
```

and after `releaseReason  HoldReleaseReason?`:

```prisma
  /// When the holder confirmed it (status CONVERTED): a sale on the team page.
  convertedAt    DateTime?
```

and next to the existing indexes: `@@index([clientId])`.

In `model SalesOffer`, replace the comment above `clientName` with
`/// Who the offer is for, as issued: copied from the client. Erasing the client sets «عميل محذوف» and nulls phone and email.`
and after `clientEmail    String?        @db.VarChar(200)` add:

```prisma
  /// The client the offer is for. Null for offers from before clients existed, or once the client is deleted.
  clientId       String?
  client         Client?        @relation(fields: [clientId], references: [id], onDelete: SetNull)
```

and next to the existing indexes: `@@index([clientId])`.

- [ ] **Step 3: The three models**

At the end of the file:

```prisma
/// A developer's client in AqarArena Sales (spec sections 3, 4 and 9). Owned by one salesperson; agents
/// see their own, team leads the team's (src/lib/sales/scope.ts salesClientWhere). The developer owns
/// the data; deleting a client erases it (src/lib/sales/client-erasure.ts): its file, and its name, phone
/// and email on its offers (snapshots included) and holds.
model Client {
  id             String           @id @default(cuid())
  developerId    String
  developer      Developer        @relation(fields: [developerId], references: [id], onDelete: Cascade)
  /// The owning salesperson. NoAction like offers: accounts are only removed with their developer, in
  /// the same cascading statement.
  ownerId        String
  owner          SalesAccount     @relation("ClientOwner", fields: [ownerId], references: [id], onDelete: NoAction)
  name           String           @db.VarChar(100)
  /// As typed (digits normalised), to show and dial.
  phone          String?          @db.VarChar(40)
  /// The phone as one key (src/lib/sales/clients.ts phoneKey): 01…, +20 1… and 0020… are the same number.
  /// Unique per developer when present: the partial index "Client_developerId_phoneKey_key" in the migration.
  phoneKey       String?          @db.VarChar(20)
  email          String?          @db.VarChar(200)
  stage          ClientStage      @default(NEW)
  nextFollowUpAt DateTime?
  /// A standing note (what they are looking for); dated notes are NOTE lines of the file.
  notes          String?          @db.VarChar(2000)
  activities     ClientActivity[]
  offers         SalesOffer[]
  holds          UnitHold[]
  comparisons    Comparison[]
  createdAt      DateTime         @default(now())
  updatedAt      DateTime         @updatedAt

  @@index([developerId, ownerId, stage])
  @@index([developerId, nextFollowUpAt])
  @@index([ownerId, nextFollowUpAt])
}

/// One line of a client's file, written in the transaction of the event it records
/// (src/lib/sales/activity-log.ts). Shown newest first.
model ClientActivity {
  id             String             @id @default(cuid())
  clientId       String
  client         Client             @relation(fields: [clientId], references: [id], onDelete: Cascade)
  /// Who did it (for a hold that ran out or was ended by the company: its holder). Cascade: a sales
  /// account is only ever deleted with its developer (src/app/admin/actions.ts deleteDeveloper), and with
  /// NoAction that one cascading statement fails here (Postgres checks this key when the account row goes,
  /// before the client cascade has removed the line).
  salesAccountId String
  salesAccount   SalesAccount       @relation("ActivityAuthor", fields: [salesAccountId], references: [id], onDelete: Cascade)
  kind           ClientActivityKind
  /// The offer, hold or comparison it is about. No foreign key: the line stays when they go.
  refId          String?
  /// The line as written then (src/lib/sales/client-activity.ts), so it reads the same later.
  text           String             @db.VarChar(2000)
  createdAt      DateTime           @default(now())

  @@index([clientId, createdAt])
}

/// A comparison of 2 to 4 units for a client (spec section 5.5), opened by the client at /c/[token].
/// `snapshot` freezes the units' figures (src/lib/sales/comparison.ts); only availability is read live.
model Comparison {
  id             String       @id @default(cuid())
  /// 24 random bytes, base64url (32 characters), like an offer's.
  token          String       @unique
  developerId    String
  developer      Developer    @relation(fields: [developerId], references: [id], onDelete: Cascade)
  salesAccountId String
  salesAccount   SalesAccount @relation("ComparisonOwner", fields: [salesAccountId], references: [id], onDelete: NoAction)
  clientId       String?
  client         Client?      @relation(fields: [clientId], references: [id], onDelete: SetNull)
  /// 2 to 4 (the CHECK "Comparison_units_count").
  unitIds        String[]
  snapshot       Json
  /// First sent on WhatsApp: the client's file records it once.
  sharedAt       DateTime?
  createdAt      DateTime     @default(now())

  @@index([salesAccountId, createdAt])
  @@index([developerId])
  @@index([clientId])
}
```

- [ ] **Step 4: Generate the migration**

Run: `npx prisma migrate dev --create-only --name sales_clients`
Expected: a new `prisma/migrations/<timestamp>_sales_clients/` that creates the two enums and the three tables with their indexes and keys, adds `clientId` to `SalesOffer` and `clientId`, `convertedAt` to `UnitHold` (all nullable) with `ON DELETE SET NULL` keys and indexes. Nothing is dropped or altered beyond that. If it drops or recreates anything (the phase-2 partial index, a CHECK), stop and report.

Run: `git checkout -- prisma/migrations/migration_lock.toml`

- [ ] **Step 5: Hand-written SQL**

Append to the new `migration.sql`:

```sql
-- One client per phone within a developer (decision 2 of phase 4). A partial unique index, written by
-- hand like "UnitHold_unitId_active_key": Prisma's schema can't describe it and Prisma 7.10 ignores it
-- when diffing, so `prisma migrate dev` won't drop it. Never remove it. Clients without a phone don't
-- take part. src/lib/sales/hold-errors.ts isClientPhoneClash reads its name.
CREATE UNIQUE INDEX "Client_developerId_phoneKey_key" ON "Client"("developerId", "phoneKey") WHERE "phoneKey" IS NOT NULL;

-- A comparison has 2 to 4 units (src/lib/sales/comparison.ts COMPARE_MIN / COMPARE_MAX). The column is nullable
-- (Prisma makes list columns so) and a CHECK lets NULL through, so NULL is refused explicitly. Never drop it.
ALTER TABLE "Comparison" ADD CONSTRAINT "Comparison_units_count" CHECK ("unitIds" IS NOT NULL AND cardinality("unitIds") BETWEEN 2 AND 4);

-- Holds confirmed before this migration: their last change was the confirmation.
UPDATE "UnitHold" SET "convertedAt" = "updatedAt" WHERE "status" = 'CONVERTED';
```

- [ ] **Step 6: Apply, generate, check for drift**

Run: `npx prisma migrate deploy && npx prisma generate`
Expected: applied; client generated.

Run: `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script`
Expected: `-- This is an empty migration.` (the partial indexes and CHECKs must not appear).

- [ ] **Step 7: Type-check and commit**

Run: `npm run typecheck`
Expected: no errors. (Nothing reads the new fields yet; `SalesOffer` creates still compile because `clientId` is optional.)

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "Schema: clients, client activity and comparisons; offers and holds link to a client; when a hold was confirmed"
```

---

### Task 2: Counting nouns and Cairo's clock

**Files:**
- Modify: `src/lib/format.ts`, `src/lib/format.test.ts`
- Create: `src/lib/sales/cairo-time.ts`, `src/lib/sales/cairo-time.test.ts`

- [ ] **Step 1: Failing tests for the nouns**

In `src/lib/format.test.ts`, add `CLIENTS_NOUN`, `FOLLOW_UPS_NOUN` and `SALES_NOUN` to the import from `./format`, and append:

```ts
test("clients, sales and follow-ups are counted by the Arabic rule", () => {
  assert.equal(countAr(1, CLIENTS_NOUN), "عميل");
  assert.equal(countAr(2, CLIENTS_NOUN), "عميلين");
  assert.equal(countAr(3, CLIENTS_NOUN), "٣ عملاء");
  assert.equal(countAr(11, CLIENTS_NOUN), "١١ عميل");
  assert.equal(countAr(2, SALES_NOUN), "بيعتين");
  assert.equal(countAr(5, SALES_NOUN), "٥ بيعات");
  assert.equal(countAr(1, FOLLOW_UPS_NOUN), "متابعة");
  assert.equal(countAr(12, FOLLOW_UPS_NOUN), "١٢ متابعة");
});
```

- [ ] **Step 2: Failing tests for the clock**

```ts
// src/lib/sales/cairo-time.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { cairoDate } from "@/lib/catalog/schedule";
import { cairoDayEnd, fromCairoLocal, toCairoLocal } from "./cairo-time";

test("a datetime-local value is read and written on Cairo's clock, winter and summer", () => {
  assert.equal(fromCairoLocal("2026-01-15T10:30")?.toISOString(), "2026-01-15T08:30:00.000Z");
  assert.equal(fromCairoLocal("2026-07-15T10:30")?.toISOString(), "2026-07-15T07:30:00.000Z");
  assert.equal(toCairoLocal(new Date("2026-01-15T08:30:00Z")), "2026-01-15T10:30");
  assert.equal(toCairoLocal(new Date("2026-07-15T21:30:00Z")), "2026-07-16T00:30");
});

test("a time that isn't one, or doesn't exist that day, reads as null", () => {
  // 00:30 on Friday 24 April 2026 is skipped: the clocks jump from 00:00 to 01:00.
  for (const bad of ["", "tomorrow", "2026-01-15", "2026-13-01T10:00", "2026-02-30T10:00", "2026-01-15T24:00", "2026-04-24T00:30"]) {
    assert.equal(fromCairoLocal(bad), null, bad);
  }
});

test("the autumn hour that happens twice reads as its first time", () => {
  // Thursday 29 October 2026: at midnight the clocks go back to 23:00.
  assert.equal(fromCairoLocal("2026-10-29T23:30")?.toISOString(), "2026-10-29T20:30:00.000Z");
});

test("today ends at Cairo's next midnight: 22:00 UTC in winter, 21:00 in summer", () => {
  assert.equal(cairoDayEnd(new Date("2026-01-15T10:00:00Z")).toISOString(), "2026-01-15T22:00:00.000Z");
  assert.equal(cairoDayEnd(new Date("2026-07-15T10:00:00Z")).toISOString(), "2026-07-15T21:00:00.000Z");
  // 23:00 UTC on the 15th is already the 16th in Cairo.
  assert.equal(cairoDayEnd(new Date("2026-01-15T23:00:00Z")).toISOString(), "2026-01-16T22:00:00.000Z");
});

test("on the days the clocks change, today ends when the next Cairo day starts", () => {
  // Thursday 23 April: Friday starts at 22:00 UTC (the clocks jump to 01:00 then).
  assert.equal(cairoDayEnd(new Date("2026-04-23T12:00:00Z")).toISOString(), "2026-04-23T22:00:00.000Z");
  // Thursday 29 October: 21:00 UTC is midnight on summer time, but the clocks go back to 23:00; Friday starts at 22:00 UTC.
  assert.equal(cairoDayEnd(new Date("2026-10-29T12:00:00Z")).toISOString(), "2026-10-29T22:00:00.000Z");
});

test("every day of the year ends exactly where the next Cairo day starts", () => {
  for (let t = Date.UTC(2026, 0, 1, 9); t < Date.UTC(2027, 0, 1); t += 86_400_000) {
    const now = new Date(t);
    const end = cairoDayEnd(now);
    assert.equal(cairoDate(new Date(end.getTime() - 1)), cairoDate(now), now.toISOString());
    assert.notEqual(cairoDate(end), cairoDate(now), now.toISOString());
  }
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `node --import tsx --test src/lib/format.test.ts src/lib/sales/cairo-time.test.ts`
Expected: FAIL (`CLIENTS_NOUN` is not exported; `./cairo-time` not found).

- [ ] **Step 4: The nouns**

In `src/lib/format.ts`, after `DAYS_NOUN`:

```ts
export const CLIENTS_NOUN: CountNoun = { one: "عميل", two: "عميلين", few: "عملاء" };
/** A sale on the team page: a hold confirmed (CONVERTED). */
export const SALES_NOUN: CountNoun = { one: "بيعة", two: "بيعتين", few: "بيعات" };
export const FOLLOW_UPS_NOUN: CountNoun = { one: "متابعة", two: "متابعتين", few: "متابعات" };
```

- [ ] **Step 5: The clock**

```ts
// src/lib/sales/cairo-time.ts
import { cairoDate } from "@/lib/catalog/schedule";

// Follow-ups are set and listed on Cairo's clock (spec 5.6), whatever the server's time zone. Egypt
// moves its clocks at midnight (summer time from the last Friday of April to the last Thursday of
// October), so a day can start at 01:00 or have 23:00 twice. Cairo is UTC+2 or UTC+3: each function
// tries both offsets and keeps the one Intl confirms, never assuming which applies.

const HOUR = 3_600_000;
const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A moment as "YYYY-MM-DDTHH:mm" on Cairo's clock: the value a datetime-local field shows. */
export function toCairoLocal(at: Date): string {
  const p = Object.fromEntries(PARTS.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * What a datetime-local value typed in Cairo means. Null when it isn't a time, or doesn't exist that day
 * (the hour skipped in spring). An autumn time that happens twice reads as its first time.
 */
export function fromCairoLocal(value: string): Date | null {
  const typed = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(typed);
  if (!m) return null;
  const asUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  for (const offset of [3, 2]) {
    const at = new Date(asUtc - offset * HOUR);
    if (toCairoLocal(at) === typed) return at;
  }
  return null;
}

/** The first moment of tomorrow on Cairo's calendar: anything before it is due "today" (overdue included). */
export function cairoDayEnd(now: Date): Date {
  const today = cairoDate(now);
  const [y, m, d] = today.split("-").map(Number);
  const nextMidnightAsUtc = Date.UTC(y, m - 1, d + 1);
  for (const offset of [3, 2]) {
    const at = new Date(nextMidnightAsUtc - offset * HOUR);
    if (cairoDate(at) !== today && cairoDate(new Date(at.getTime() - 1)) === today) return at;
  }
  return new Date(nextMidnightAsUtc - 2 * HOUR);
}
```

- [ ] **Step 6: Run the tests**

Run: `node --import tsx --test src/lib/format.test.ts src/lib/sales/cairo-time.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/format.ts src/lib/format.test.ts src/lib/sales/cairo-time.ts src/lib/sales/cairo-time.test.ts
git commit -m "Counting clients, sales and follow-ups; Cairo's clock for follow-ups (datetime-local values, end of today across the clock changes)"
```

---

### Task 3: Client rules

**Files:**
- Create: `src/lib/sales/clients.ts`, `src/lib/sales/clients.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/lib/sales/clients.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { FormReader } from "@/lib/admin/form";
import {
  canDeleteClient,
  canEditClient,
  canExportClients,
  canSeeClient,
  canTransferClient,
  followUpState,
  phoneKey,
  readClientFields,
  readClientForm,
  readClientStatus,
  readNote,
  registeredWith,
  type ClientActor,
} from "./clients";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return new FormReader(data);
};
const agent: ClientActor = { id: "a1", role: "AGENT", developerId: "devX" };
const colleague: ClientActor = { id: "a2", role: "AGENT", developerId: "devX" };
const lead: ClientActor = { id: "l1", role: "LEAD", developerId: "devX" };
const leadY: ClientActor = { id: "lY", role: "LEAD", developerId: "devY" };
const mine = { ownerId: "a1", developerId: "devX" };

test("one phone, one key: 01…, 1…, +20 1…, 0020… and +20 01… are the same Egyptian number", () => {
  for (const typed of ["01012345678", "1012345678", "+20 101 234 5678", "+201012345678", "00201012345678", "+20 01012345678", "٠١٠١٢٣٤٥٦٧٨", "(010) 1234-5678"]) {
    assert.equal(phoneKey(typed), "201012345678", typed);
  }
  assert.equal(phoneKey("0223456789"), "20223456789", "a Cairo landline");
  assert.equal(phoneKey("+971 50 123 4567"), "971501234567", "another country keeps its code");
  for (const bad of [null, undefined, "", "123", "phone", "+1234567890123456"]) assert.equal(phoneKey(bad), null, String(bad));
});

test("a client's details: name required, phone dialable, email valid", () => {
  const ok = form({ name: " أحمد علي ", phone: "٠١٠١٢٣٤٥٦٧٨", email: "a@b.co", notes: "عايز ٣ غرف" });
  assert.deepEqual(readClientForm(ok), { name: "أحمد علي", phone: "01012345678", phoneKey: "201012345678", email: "a@b.co", notes: "عايز ٣ غرف" });
  assert.equal(ok.ok, true);
  const bare = form({ name: "منى" });
  assert.deepEqual(readClientForm(bare), { name: "منى", phone: null, phoneKey: null, email: null, notes: null });
  const bad = form({ name: "", phone: "12", email: "x@" });
  readClientForm(bad);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["email", "name", "phone"]);
});

test("the new-offer form names the same fields its own way", () => {
  const f = form({ clientName: "أحمد", clientPhone: "+20 101 234 5678" });
  assert.deepEqual(readClientFields(f, { name: "clientName", phone: "clientPhone", email: "clientEmail" }), {
    name: "أحمد",
    phone: "+20 101 234 5678",
    phoneKey: "201012345678",
    email: null,
  });
});

test("stage and next follow-up: the time is typed on Cairo's clock, empty clears it", () => {
  const now = new Date("2026-11-25T10:00:00Z");
  assert.deepEqual(readClientStatus(form({ stage: "CONTACTED", nextFollowUpAt: "2026-11-26T11:00" }), now), {
    stage: "CONTACTED",
    nextFollowUpAt: new Date("2026-11-26T09:00:00Z"),
  });
  assert.deepEqual(readClientStatus(form({ stage: "WON", nextFollowUpAt: "" }), now), { stage: "WON", nextFollowUpAt: null });
  const bad = form({ stage: "MAYBE", nextFollowUpAt: "2026-11-26" });
  readClientStatus(bad, now);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["nextFollowUpAt", "stage"]);
  const far = form({ stage: "NEW", nextFollowUpAt: "2028-01-01T10:00" });
  readClientStatus(far, now);
  assert.match(far.errors.nextFollowUpAt ?? "", /سنة/);
});

test("a note: required, at most 2000 characters", () => {
  assert.equal(readNote(form({ text: " كلّمته، هيرد بكرة " })), "كلّمته، هيرد بكرة");
  const empty = form({ text: "  " });
  assert.equal(readNote(empty), null);
  assert.ok(empty.errors.text);
  const long = form({ text: "x".repeat(2001) });
  readNote(long);
  assert.ok(long.errors.text);
});

test("an agent sees and edits only their own clients; a lead the team's; nobody another developer's", () => {
  assert.equal(canSeeClient(agent, mine), true);
  assert.equal(canSeeClient(colleague, mine), false, "a colleague's client");
  assert.equal(canSeeClient(lead, mine), true);
  assert.equal(canSeeClient(leadY, mine), false, "another developer's lead");
  assert.equal(canEditClient(colleague, mine), false);
  assert.equal(canEditClient(leadY, mine), false);
});

test("only a team lead of the same developer transfers, deletes or exports", () => {
  assert.equal(canTransferClient(agent, mine), false);
  assert.equal(canTransferClient(lead, mine), true);
  assert.equal(canTransferClient(leadY, mine), false);
  assert.equal(canDeleteClient(agent, mine), false, "agents use the stage LOST");
  assert.equal(canDeleteClient(lead, mine), true);
  assert.equal(canDeleteClient(leadY, mine), false);
  assert.equal(canExportClients(agent), false);
  assert.equal(canExportClients(lead), true);
});

test("a follow-up is overdue, today (until Cairo's midnight) or later", () => {
  const now = new Date("2026-11-25T10:00:00Z"); // 12:00 in Cairo
  assert.equal(followUpState(null, now), null);
  assert.equal(followUpState(new Date("2026-11-25T09:59:00Z"), now), "OVERDUE");
  assert.equal(followUpState(new Date("2026-11-25T21:59:00Z"), now), "TODAY", "23:59 in Cairo");
  assert.equal(followUpState(new Date("2026-11-25T22:00:00Z"), now), "LATER", "midnight in Cairo");
});

test("a phone already in the team says whose client it is", () => {
  assert.equal(registeredWith("سارة", false), "العميل ده مسجّل عند سارة");
  assert.match(registeredWith("أحمد", true), /عندك/);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --test src/lib/sales/clients.test.ts`
Expected: FAIL (`./clients` not found).

- [ ] **Step 3: The rules**

```ts
// src/lib/sales/clients.ts
import type { FormReader } from "@/lib/admin/form";
import { cairoDayEnd, fromCairoLocal } from "./cairo-time";
import { isDialable, normalizePhone } from "./fields";

// A developer's clients in AqarArena Sales (spec sections 3, 4, 5.6 and 9) as pure rules, so they are
// unit-tested: stages, the phone that makes a client unique within a developer, the forms, who may see
// or change a client, and when a follow-up is due. A client belongs to one developer and one
// salesperson: agents see their own, team leads the whole team's; nothing crosses developers. The
// queries that apply these rules are in scope.ts (salesClientWhere).

export const CLIENT_STAGES = ["NEW", "CONTACTED", "NEGOTIATING", "WON", "LOST"] as const;
export type ClientStageValue = (typeof CLIENT_STAGES)[number];
export const STAGE_LABELS: Record<ClientStageValue, string> = {
  NEW: "جديد",
  CONTACTED: "اتكلمنا",
  NEGOTIATING: "بنتفاوض",
  WON: "اشترى",
  LOST: "مكمّلش",
};

/** The signed-in salesperson. */
export type ClientActor = { id: string; role: "AGENT" | "LEAD"; developerId: string };
/** What the permission rules need to know about a client. */
export type ClientFacts = { ownerId: string; developerId: string };

const sameCompany = (actor: ClientActor, client: ClientFacts) => actor.developerId === client.developerId;
/** Its owner, or a team lead of the same developer. */
export const canSeeClient = (actor: ClientActor, client: ClientFacts) => sameCompany(actor, client) && (client.ownerId === actor.id || actor.role === "LEAD");
export const canEditClient = canSeeClient;
/** Only a team lead of the same developer hands a client to another salesperson. */
export const canTransferClient = (actor: ClientActor, client: ClientFacts) => sameCompany(actor, client) && actor.role === "LEAD";
/** Only a team lead deletes a client (a privacy request); agents mark it «مكمّلش». */
export const canDeleteClient = canTransferClient;
/** Only a team lead exports the team's clients (spec section 9). */
export const canExportClients = (actor: ClientActor) => actor.role === "LEAD";

/** A phone typed for a new client that is already someone's in the team. Within one developer only. */
export const registeredWith = (owner: string, mine: boolean) => (mine ? "العميل ده مسجّل عندك بالفعل، اختاره من عملائك" : `العميل ده مسجّل عند ${owner}`);

/**
 * The phone as one key, so one person is one client within a developer: digits only, with Egypt's code.
 * 01…, 1… (mobile without its 0), +20 1…, 0020 1… and +20 01… all give 201…; a local landline 02…
 * gives 202…; another country's number keeps its own code. Null when it is too short or too long.
 */
export function phoneKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = normalizePhone(raw).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("200")) d = `20${d.slice(3)}`;
  else if (d.startsWith("0")) d = `20${d.slice(1)}`;
  else if (/^1[0125]\d{8}$/.test(d)) d = `20${d}`;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** A client as typed in a form, before it is saved. */
export type NewClient = { name: string; phone: string | null; phoneKey: string | null; email: string | null };
/** Who an offer is for: one of the salesperson's clients, or a new one typed in the same form. */
export type ClientChoice = { id: string } | { new: NewClient };

export type ClientFieldNames = { name: string; phone: string; email: string };
export const CLIENT_FIELDS: ClientFieldNames = { name: "name", phone: "phone", email: "email" };
/** The new-offer form's own names for the same fields. */
export const OFFER_CLIENT_FIELDS: ClientFieldNames = { name: "clientName", phone: "clientPhone", email: "clientEmail" };
/** One address, nothing that would make it a list of them. */
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** A client's name, phone and email. */
export function readClientFields(f: FormReader, n: ClientFieldNames = CLIENT_FIELDS): NewClient {
  const name = f.requiredText(n.name, 100);
  const raw = f.text(n.phone, { max: 40 });
  const phone = raw ? normalizePhone(raw) : null;
  const key = phone ? phoneKey(phone) : null;
  if (phone && (!isDialable(phone) || !key)) f.errors[n.phone] ??= "اكتب رقم موبايل كامل";
  const email = f.text(n.email, { max: 200 });
  if (email && !EMAIL.test(email)) f.errors[n.email] ??= "بريد إلكتروني غير صالح";
  return { name, phone, phoneKey: key, email };
}

/** The new-client and edit forms: the details and a standing note. */
export function readClientForm(f: FormReader) {
  return { ...readClientFields(f), notes: f.text("notes", { max: 2000 }) };
}

const DAY = 86_400_000;
/** A follow-up can be set up to a year ahead. */
export const MAX_FOLLOW_UP_DAYS = 366;

/** The stage and the next follow-up. The time is typed on Cairo's clock; empty clears it. */
export function readClientStatus(f: FormReader, now = new Date()) {
  const stage = f.oneOf("stage", CLIENT_STAGES, { required: true }) ?? "NEW";
  const typed = f.raw("nextFollowUpAt");
  let nextFollowUpAt: Date | null = null;
  if (typed) {
    nextFollowUpAt = fromCairoLocal(typed);
    if (!nextFollowUpAt) f.errors.nextFollowUpAt = "اختار يوم وساعة صحيحين";
    else if (nextFollowUpAt.getTime() > now.getTime() + MAX_FOLLOW_UP_DAYS * DAY) f.errors.nextFollowUpAt = "المتابعة لحد سنة من النهارده بالكتير";
  }
  return { stage, nextFollowUpAt };
}

/** A dated note on the client's file. */
export function readNote(f: FormReader): string | null {
  return f.text("text", { required: true, max: 2000 });
}

export type FollowUpState = "OVERDUE" | "TODAY" | "LATER";
export const FOLLOW_UP_LABELS: Record<Exclude<FollowUpState, "LATER">, string> = { OVERDUE: "متأخرة", TODAY: "النهارده" };

/** Overdue (its time has passed), today (before Cairo's midnight) or later; null without a follow-up. */
export function followUpState(at: Date | null, now = new Date()): FollowUpState | null {
  if (!at) return null;
  if (at.getTime() < now.getTime()) return "OVERDUE";
  return at.getTime() < cairoDayEnd(now).getTime() ? "TODAY" : "LATER";
}
```

- [ ] **Step 4: Run the tests**

Run: `node --import tsx --test src/lib/sales/clients.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sales/clients.ts src/lib/sales/clients.test.ts
git commit -m "Client rules: stages, one phone key per number, forms, who may see, transfer, delete or export, follow-up state"
```

---

### Task 4: Scope helpers for clients, comparisons and the team

**Files:**
- Modify: `src/lib/sales/scope.ts`, `src/lib/sales/scope.test.ts`

- [ ] **Step 1: Failing tests**

In `src/lib/sales/scope.test.ts`, extend the import from `./scope` with `salesClientWhere, salesComparisonWhere, teamClientWhere, teamHoldWhere, transferTargetWhere, type ScopeActor`, and append:

```ts
const agentX: ScopeActor = { id: "a1", role: "AGENT", developerId: "devX" };
const colleagueX: ScopeActor = { id: "a2", role: "AGENT", developerId: "devX" };
const leadX: ScopeActor = { id: "l1", role: "LEAD", developerId: "devX" };
const leadY: ScopeActor = { id: "lY", role: "LEAD", developerId: "devY" };

/**
 * Applies one of these where clauses to plain rows: equality, nested relation objects. Enough for the
 * scope helpers, which use nothing else, so the tests below show which rows each salesperson gets.
 */
const matches = (where: object, row: Record<string, unknown>): boolean =>
  Object.entries(where).every(([k, v]) => (v !== null && typeof v === "object" ? matches(v, (row[k] ?? {}) as Record<string, unknown>) : row[k] === v));

const clientRows = [
  { id: "mine", developerId: "devX", ownerId: "a1", owner: { developerId: "devX" } },
  { id: "colleague's", developerId: "devX", ownerId: "a2", owner: { developerId: "devX" } },
  { id: "lead's", developerId: "devX", ownerId: "l1", owner: { developerId: "devX" } },
  { id: "devY's", developerId: "devY", ownerId: "lY", owner: { developerId: "devY" } },
  // A row that should never exist (an owner of another company): no rule lets it through.
  { id: "stray", developerId: "devX", ownerId: "lY", owner: { developerId: "devY" } },
];
const visible = (me: ScopeActor) => clientRows.filter((c) => matches(salesClientWhere(me), c)).map((c) => c.id);

test("clients: an agent gets their own, a lead the whole team's, nobody another developer's", () => {
  assert.deepEqual(visible(agentX), ["mine"]);
  assert.deepEqual(visible(colleagueX), ["colleague's"], "a colleague's client never shows");
  assert.deepEqual(visible(leadX), ["mine", "colleague's", "lead's"]);
  assert.deepEqual(visible(leadY), ["devY's"]);
  assert.deepEqual(salesClientWhere(agentX), { developerId: "devX", owner: { developerId: "devX" }, ownerId: "a1" });
  assert.deepEqual(salesClientWhere(leadX), { developerId: "devX", owner: { developerId: "devX" } });
});

test("the phone check looks across one team, never another developer's", () => {
  const team = (me: ScopeActor) => clientRows.filter((c) => matches(teamClientWhere(me), c)).map((c) => c.id);
  assert.deepEqual(team(agentX), ["mine", "colleague's", "lead's"], "an agent's phone check sees the whole team");
  assert.deepEqual(team(leadX), ["mine", "colleague's", "lead's"]);
  assert.deepEqual(team(leadY), ["devY's"]);
});

test("comparisons: an agent opens their own, a lead the team's", () => {
  const rows = [
    { id: "mine", developerId: "devX", salesAccountId: "a1", salesAccount: { developerId: "devX" } },
    { id: "colleague's", developerId: "devX", salesAccountId: "a2", salesAccount: { developerId: "devX" } },
    { id: "devY's", developerId: "devY", salesAccountId: "lY", salesAccount: { developerId: "devY" } },
  ];
  const seen = (me: ScopeActor) => rows.filter((r) => matches(salesComparisonWhere(me), r)).map((r) => r.id);
  assert.deepEqual(seen(agentX), ["mine"]);
  assert.deepEqual(seen(leadX), ["mine", "colleague's"]);
  assert.deepEqual(seen(leadY), ["devY's"]);
});

test("team figures count holds by the developer's own salespeople, whoever's unit and whatever their state", () => {
  const rows = [
    { id: "mine, live", status: "ACTIVE", salesAccount: { developerId: "devX" } },
    { id: "colleague's, sold", status: "CONVERTED", salesAccount: { developerId: "devX" } },
    { id: "colleague's, ended", status: "RELEASED", salesAccount: { developerId: "devX" } },
    { id: "devY's", status: "ACTIVE", salesAccount: { developerId: "devY" } },
  ];
  const counted = (me: ScopeActor) => rows.filter((r) => matches(teamHoldWhere(me), r)).map((r) => r.id);
  assert.deepEqual(counted(leadX), ["mine, live", "colleague's, sold", "colleague's, ended"]);
  assert.deepEqual(counted(leadY), ["devY's"]);
  assert.deepEqual(teamHoldWhere(leadX), { salesAccount: { developerId: "devX" } });
});

test("a client goes only to an active salesperson of the same developer", () => {
  const rows = [
    { id: "a1", developerId: "devX", status: "ACTIVE" },
    { id: "a2", developerId: "devX", status: "ACTIVE" },
    { id: "off", developerId: "devX", status: "DISABLED" },
    { id: "lY", developerId: "devY", status: "ACTIVE" },
  ];
  const targets = (me: ScopeActor) => rows.filter((r) => matches(transferTargetWhere(me), r)).map((r) => r.id);
  assert.deepEqual(targets(leadX), ["a1", "a2"], "a disabled account and another developer's never");
  assert.deepEqual(targets(leadY), ["lY"]);
  assert.deepEqual(transferTargetWhere(leadX), { developerId: "devX", status: "ACTIVE" });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --test src/lib/sales/scope.test.ts`
Expected: FAIL (the new exports don't exist).

- [ ] **Step 3: The helpers**

Append to `src/lib/sales/scope.ts`:

```ts
/** The signed-in salesperson, as the scope rules need them (the same shape as HoldActor and OfferActor). */
export type ScopeActor = { id: string; role: "AGENT" | "LEAD"; developerId: string };

/**
 * Clients `me` may read or change (spec section 3): an agent their own, a team lead every client of the
 * team. Always one developer's, owned by one of its own salespeople: nothing crosses developers.
 */
export function salesClientWhere(me: ScopeActor): Prisma.ClientWhereInput {
  const team: Prisma.ClientWhereInput = { developerId: me.developerId, owner: { developerId: me.developerId } };
  return me.role === "LEAD" ? team : { ...team, ownerId: me.id };
}

/**
 * Every client of `me`'s team, whoever owns it, agent or lead. Only for the one-client-per-phone check (a
 * phone typed for a new client is looked up across the team, to say whose client it is); lists, pages and
 * actions use salesClientWhere.
 */
export function teamClientWhere(me: ScopeActor): Prisma.ClientWhereInput {
  return { developerId: me.developerId, owner: { developerId: me.developerId } };
}

/** Comparisons `me` may open in Sales: an agent their own, a team lead the team's. */
export function salesComparisonWhere(me: ScopeActor): Prisma.ComparisonWhereInput {
  const team: Prisma.ComparisonWhereInput = { developerId: me.developerId, salesAccount: { developerId: me.developerId } };
  return me.role === "LEAD" ? team : { ...team, salesAccountId: me.id };
}

/** Holds made by the salespeople of `me`'s developer, live or not (the team page's figures). */
export function teamHoldWhere(me: ScopeActor): Prisma.UnitHoldWhereInput {
  return { salesAccount: { developerId: me.developerId } };
}

/** Who a team lead (`me`) may hand a client to: an active salesperson of the same developer. */
export function transferTargetWhere(me: ScopeActor): Prisma.SalesAccountWhereInput {
  return { developerId: me.developerId, status: "ACTIVE" };
}
```

- [ ] **Step 4: Run the tests**

Run: `node --import tsx --test src/lib/sales/scope.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sales/scope.ts src/lib/sales/scope.test.ts
git commit -m "Scope: clients (own for agents, the team's for leads), the team-wide phone check, comparisons, team holds and transfer targets"
```

---

### Task 5: The lines of a client's file, and the phone index error

**Files:**
- Create: `src/lib/sales/client-activity.ts`, `src/lib/sales/client-activity.test.ts`, `src/lib/sales/activity-log.ts`
- Modify: `src/lib/sales/hold-errors.ts`, `src/lib/sales/hold-errors.test.ts`

- [ ] **Step 1: Failing tests for the lines**

```ts
// src/lib/sales/client-activity.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateTimeAr } from "@/lib/format";
import { describeActivity } from "./client-activity";

// Unit labels are Latin ("B1 · 101"): the stored line isolates them (U+2068 … U+2069) so it reads in order.
const unit = { unit: "B1 · 101", project: "ريفان" };
const on = "\u2068B1 · 101\u2069 في ريفان";

test("offers: issued, waiting, approved, rejected, cancelled and shared", () => {
  assert.deepEqual(describeActivity({ type: "OFFER_ISSUED", ...unit }), { kind: "OFFER", text: `طلع عرض سعر على ${on}` });
  assert.deepEqual(describeActivity({ type: "OFFER_PENDING", ...unit }), { kind: "OFFER", text: `عرض سعر على ${on} مستني موافقة قائد الفريق` });
  assert.deepEqual(describeActivity({ type: "OFFER_APPROVED", ...unit }), { kind: "OFFER", text: `اتوافق على خصم عرض ${on} والعرض طلع` });
  assert.deepEqual(describeActivity({ type: "OFFER_REJECTED", ...unit }), { kind: "OFFER", text: `اترفض خصم عرض ${on}` });
  assert.deepEqual(describeActivity({ type: "OFFER_CANCELLED", ...unit }), { kind: "OFFER", text: `اتلغى عرض ${on}` });
  assert.deepEqual(describeActivity({ type: "OFFER_SHARED", channel: "WHATSAPP", ...unit }), { kind: "OFFER", text: `عرض ${on} اتبعت على واتساب` });
  assert.equal(describeActivity({ type: "OFFER_SHARED", channel: "DEVICE", ...unit }).text, `عرض ${on} اتبعت من الموبايل`);
  assert.equal(describeActivity({ type: "OFFER_SHARED", channel: "EMAIL", ...unit }).text, `عرض ${on} اتبعت على الإيميل`);
  assert.equal(describeActivity({ type: "OFFER_SHARED", channel: "TELEGRAM", ...unit }).text, `عرض ${on} اتبعت على تليجرام`);
});

test("holds: placed until when, confirmed, and every way one ends", () => {
  const until = new Date("2026-11-27T10:00:00Z");
  assert.deepEqual(describeActivity({ type: "HOLD_PLACED", until, ...unit }), { kind: "HOLD", text: `حجز مؤقت على ${on} لحد ${formatDateTimeAr(until)}` });
  assert.deepEqual(describeActivity({ type: "HOLD_CONVERTED", ...unit }), { kind: "HOLD", text: `الحجز على ${on} اتأكد: الوحدة بقت محجوزة` });
  assert.equal(describeActivity({ type: "HOLD_RELEASED", reason: "EXPIRED", ...unit }).text, `الحجز على ${on} خلص وقته من غير تأكيد`);
  assert.equal(describeActivity({ type: "HOLD_RELEASED", reason: "CANCELLED", ...unit }).text, `الحجز على ${on} اتلغى`);
  assert.equal(describeActivity({ type: "HOLD_RELEASED", reason: "PORTAL_STATUS_CHANGE", ...unit }).text, `الحجز على ${on} اتلغى: الشركة غيّرت حالة الوحدة`);
});

test("comparisons, notes, stages and transfers", () => {
  assert.deepEqual(describeActivity({ type: "COMPARISON_CREATED", units: 3 }), { kind: "COMPARISON", text: "اتعملت مقارنة بين ٣ وحدات" });
  assert.deepEqual(describeActivity({ type: "COMPARISON_SHARED", units: 2 }), { kind: "COMPARISON", text: "المقارنة بين وحدتين اتبعتت على واتساب" });
  assert.deepEqual(describeActivity({ type: "NOTE", text: "  هيرد بكرة  " }), { kind: "NOTE", text: "هيرد بكرة" });
  assert.deepEqual(describeActivity({ type: "STAGE", from: "NEW", to: "NEGOTIATING" }), { kind: "STAGE", text: "المرحلة اتغيّرت من «جديد» لـ «بنتفاوض»" });
  assert.deepEqual(describeActivity({ type: "TRANSFER", from: "أحمد", to: "سارة" }), { kind: "TRANSFER", text: "العميل اتنقل من أحمد لـ سارة" });
});

test("a line never passes the column's 2000 characters", () => {
  assert.equal(describeActivity({ type: "NOTE", text: "x".repeat(2500) }).text.length, 2000);
});
```

- [ ] **Step 2: Failing test for the phone index error**

In `src/lib/sales/hold-errors.test.ts`, add `isClientPhoneClash` to the import from `./hold-errors`, and append:

```ts
const clientUnique = (constraint?: { index: string } | { fields: string[] }, table = "Client") =>
  known("P2002", { originalCode: "23505", originalMessage: "duplicate key", kind: "UniqueConstraintViolation", constraint, table });

test("a second client with the same phone in one developer is told apart from other unique errors", () => {
  assert.equal(isClientPhoneClash(clientUnique({ index: "Client_developerId_phoneKey_key" })), true);
  assert.equal(isClientPhoneClash(clientUnique({ fields: ["developerId", "phoneKey"] })), true);
  assert.equal(isClientPhoneClash(clientUnique(undefined)), true, "unnamed, on the Client table");
  assert.equal(isClientPhoneClash(clientUnique({ index: "SalesOffer_token_key" }, "SalesOffer")), false);
  assert.equal(isClientPhoneClash(unique({ index: "UnitHold_unitId_active_key" })), false);
  assert.equal(isClientPhoneClash(known("P2003")), false);
  assert.equal(isClientPhoneClash(new Error("boom")), false);
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `node --import tsx --test src/lib/sales/client-activity.test.ts src/lib/sales/hold-errors.test.ts`
Expected: FAIL (`./client-activity` not found; `isClientPhoneClash` not exported).

- [ ] **Step 4: The lines**

```ts
// src/lib/sales/client-activity.ts
import { UNITS_NOUN, countAr, formatDateTimeAr } from "@/lib/format";
import { STAGE_LABELS, type ClientStageValue } from "./clients";
import type { HoldReleaseReasonValue } from "./holds";
import { holdOutcome } from "./labels";

// The lines of a client's file (spec 5.6; phase-4 decision 4), as pure functions so they are tested.
// A line is stored as text when the event happens (src/lib/sales/activity-log.ts), so it reads the same
// after the offer, hold or unit it names has changed or gone.

export const ACTIVITY_KINDS = ["OFFER", "HOLD", "COMPARISON", "NOTE", "STAGE", "TRANSFER"] as const;
export type ActivityKindValue = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_KIND_LABELS: Record<ActivityKindValue, string> = {
  OFFER: "عرض",
  HOLD: "حجز",
  COMPARISON: "مقارنة",
  NOTE: "ملاحظة",
  STAGE: "المرحلة",
  TRANSFER: "نقل",
};

export type ShareChannelValue = "WHATSAPP" | "TELEGRAM" | "EMAIL" | "DEVICE";
/** How each share ends the line «عرض … اتبعت …»: on an app or by email, or from the phone's own share sheet. */
export const CHANNEL_PHRASES: Record<ShareChannelValue, string> = { WHATSAPP: "على واتساب", TELEGRAM: "على تليجرام", EMAIL: "على الإيميل", DEVICE: "من الموبايل" };

/** The unit and project a line is about. */
export type Subject = { unit: string; project: string };

export type ActivityEvent =
  | ({ type: "OFFER_ISSUED" | "OFFER_PENDING" | "OFFER_APPROVED" | "OFFER_REJECTED" | "OFFER_CANCELLED" } & Subject)
  | ({ type: "OFFER_SHARED"; channel: ShareChannelValue } & Subject)
  | ({ type: "HOLD_PLACED"; until: Date } & Subject)
  | ({ type: "HOLD_CONVERTED" } & Subject)
  | ({ type: "HOLD_RELEASED"; reason: HoldReleaseReasonValue } & Subject)
  | { type: "COMPARISON_CREATED" | "COMPARISON_SHARED"; units: number }
  | { type: "NOTE"; text: string }
  | { type: "STAGE"; from: ClientStageValue; to: ClientStageValue }
  | { type: "TRANSFER"; from: string; to: string };

/** The text column's size (ClientActivity.text). */
export const ACTIVITY_TEXT_MAX = 2000;
/** A Latin unit label inside an Arabic line, isolated (first-strong isolate … pop) so the line reads in order wherever it shows. */
const isolate = (s: string) => `\u2068${s}\u2069`;
const on = (s: Subject) => `${isolate(s.unit)} في ${s.project}`;

function line(e: ActivityEvent): { kind: ActivityKindValue; text: string } {
  switch (e.type) {
    case "OFFER_ISSUED":
      return { kind: "OFFER", text: `طلع عرض سعر على ${on(e)}` };
    case "OFFER_PENDING":
      return { kind: "OFFER", text: `عرض سعر على ${on(e)} مستني موافقة قائد الفريق` };
    case "OFFER_APPROVED":
      return { kind: "OFFER", text: `اتوافق على خصم عرض ${on(e)} والعرض طلع` };
    case "OFFER_REJECTED":
      return { kind: "OFFER", text: `اترفض خصم عرض ${on(e)}` };
    case "OFFER_CANCELLED":
      return { kind: "OFFER", text: `اتلغى عرض ${on(e)}` };
    case "OFFER_SHARED":
      return { kind: "OFFER", text: `عرض ${on(e)} اتبعت ${CHANNEL_PHRASES[e.channel]}` };
    case "HOLD_PLACED":
      return { kind: "HOLD", text: `حجز مؤقت على ${on(e)} لحد ${formatDateTimeAr(e.until)}` };
    case "HOLD_CONVERTED":
      return { kind: "HOLD", text: `الحجز على ${on(e)} اتأكد: الوحدة بقت محجوزة` };
    case "HOLD_RELEASED":
      return { kind: "HOLD", text: `الحجز على ${on(e)} ${holdOutcome({ status: "RELEASED", releaseReason: e.reason })}` };
    case "COMPARISON_CREATED":
      return { kind: "COMPARISON", text: `اتعملت مقارنة بين ${countAr(e.units, UNITS_NOUN)}` };
    case "COMPARISON_SHARED":
      return { kind: "COMPARISON", text: `المقارنة بين ${countAr(e.units, UNITS_NOUN)} اتبعتت على واتساب` };
    case "NOTE":
      return { kind: "NOTE", text: e.text.trim() };
    case "STAGE":
      return { kind: "STAGE", text: `المرحلة اتغيّرت من «${STAGE_LABELS[e.from]}» لـ «${STAGE_LABELS[e.to]}»` };
    case "TRANSFER":
      return { kind: "TRANSFER", text: `العميل اتنقل من ${e.from} لـ ${e.to}` };
  }
}

/** The kind and the Arabic line a client's file stores for an event. */
export function describeActivity(e: ActivityEvent): { kind: ActivityKindValue; text: string } {
  const { kind, text } = line(e);
  return { kind, text: text.slice(0, ACTIVITY_TEXT_MAX) };
}
```

- [ ] **Step 5: The phone index error**

Append to `src/lib/sales/hold-errors.ts`:

```ts
/**
 * True when `e` is a second client with the same phone in one developer, refused by the partial index
 * "Client_developerId_phoneKey_key". When the adapter names no index, a unique violation on the Client
 * table counts (a client's only other unique key is its id).
 */
export function isClientPhoneClash(e: unknown) {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) return false;
  type Cause = { constraint?: { index?: unknown; fields?: unknown }; table?: unknown };
  const cause = (e.meta as { driverAdapterError?: { cause?: Cause } } | undefined)?.driverAdapterError?.cause;
  const constraint = cause?.constraint;
  if (constraint?.index !== undefined) return constraint.index === "Client_developerId_phoneKey_key";
  if (Array.isArray(constraint?.fields)) return constraint.fields.includes("phoneKey");
  return cause?.table === "Client";
}
```

- [ ] **Step 6: The writer**

```ts
// src/lib/sales/activity-log.ts
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { describeActivity, type ActivityEvent } from "./client-activity";

/** A line for a client's file: who did it, what it is about (an offer, hold or comparison id) and the event. */
export type ActivityEntry = { clientId: string; salesAccountId: string; refId?: string | null; event: ActivityEvent };

/**
 * Writes lines on clients' files: the only place ClientActivity rows are made. Call it inside the
 * transaction of the event it records (phase-4 decision 4), after the event's own writes. It first
 * share-locks the clients' rows (FOR KEY SHARE), so a team lead deleting one of them at this moment
 * waits for this transaction; a client deleted a moment earlier simply gets no line.
 * `developerId` is the acting salesperson's developer: a client of any other developer gets no line,
 * whatever id reached here (nothing crosses developers, spec section 3).
 */
export async function logActivity(tx: Prisma.TransactionClient, developerId: string, entries: ActivityEntry[]): Promise<void> {
  if (!entries.length) return;
  const ids = [...new Set(entries.map((e) => e.clientId))];
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Client" WHERE "id" = ANY(${ids}) AND "developerId" = ${developerId} ORDER BY "id" FOR KEY SHARE`;
  const alive = new Set(rows.map((r) => r.id));
  const data = entries
    .filter((e) => alive.has(e.clientId))
    .map((e) => ({ clientId: e.clientId, salesAccountId: e.salesAccountId, refId: e.refId ?? null, ...describeActivity(e.event) }));
  if (data.length) await tx.clientActivity.createMany({ data });
}
```

- [ ] **Step 7: Run the tests, type-check, commit**

Run: `node --import tsx --test src/lib/sales/client-activity.test.ts src/lib/sales/hold-errors.test.ts && npm run typecheck`
Expected: PASS; no type errors.

```bash
git add src/lib/sales/client-activity.ts src/lib/sales/client-activity.test.ts src/lib/sales/activity-log.ts src/lib/sales/hold-errors.ts src/lib/sales/hold-errors.test.ts
git commit -m "A client's file: the line for each event (offers, shares, holds, comparisons, notes, stages, transfers), its one writer, and the phone index error"
```

---

### Task 6: The client service

**Files:**
- Create: `src/lib/sales/client-service.ts`

Server-only; checked by `npm run typecheck` here, and against the database by `scripts/client-scope.ts` (Task 19) and the browser checks (Task 22). Every query goes through `salesClientWhere`, except the phone check (`teamClientWhere`, decision 2) and transfer targets (`transferTargetWhere`).

- [ ] **Step 1: The service**

```ts
// src/lib/sales/client-service.ts
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { logActivity } from "./activity-log";
import { cairoDayEnd } from "./cairo-time";
import {
  CLIENT_STAGES,
  canDeleteClient,
  canEditClient,
  canExportClients,
  canTransferClient,
  registeredWith,
  type ClientActor,
  type ClientChoice,
  type ClientStageValue,
  type NewClient,
} from "./clients";
import { isClientPhoneClash } from "./hold-errors";
import { TX_OPTIONS } from "./hold-service";
import { salesClientWhere, salesComparisonWhere, teamClientWhere, transferTargetWhere } from "./scope";

// A developer's clients (spec sections 3, 4, 5.6 and 9; phase-4 decisions 1, 2, 4 and 5). An agent
// reads and changes their own clients, a team lead the team's (scope.ts salesClientWhere): another
// salesperson's or another company's id finds nothing and gets "not found". One client per phone
// within a developer: checked first to say whose client it is, and guaranteed by the partial unique
// index "Client_developerId_phoneKey_key". Every line of a client's file is written by logActivity, in
// the same transaction as the change.

type Client = typeof db;
type Tx = Prisma.TransactionClient;
export type ActionResult = { ok: boolean; message: string };
export type CreateResult = { ok: true; id: string } | { ok: false; message: string; field?: "phone" };

const GONE = { ok: false, message: "العميل ده مش موجود" } as const;
/** How many clients a list shows; the page says so when it hits it. */
export const CLIENT_LIST_LIMIT = 200;
/** How many lines of a client's file the page shows, newest first. */
export const ACTIVITY_LIMIT = 200;
/** At most this many rows in one export. */
export const EXPORT_LIMIT = 10_000;

export const clientRowSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  stage: true,
  nextFollowUpAt: true,
  createdAt: true,
  updatedAt: true,
  ownerId: true,
  developerId: true,
  owner: { select: { nameAr: true } },
} satisfies Prisma.ClientSelect;
export type ClientRow = Prisma.ClientGetPayload<{ select: typeof clientRowSelect }>;
export type ClientOption = { id: string; name: string; phone: string | null };

/** Locks a client's row until the transaction ends: KEY SHARE to point at it, UPDATE to change it. */
const lockClient = (tx: Tx, id: string, mode: "KEY SHARE" | "UPDATE") =>
  mode === "UPDATE" ? tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${id} FOR UPDATE` : tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${id} FOR KEY SHARE`;

/** The team's client with this phone, if any (decision 2: within one developer only). */
function phoneOwner(client: Client | Tx, me: ClientActor, phoneKey: string, exceptId?: string) {
  return client.client.findFirst({
    where: { ...teamClientWhere(me), phoneKey, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true, name: true, phone: true, email: true, ownerId: true, owner: { select: { nameAr: true } } },
  });
}

/** «العميل ده مسجّل عند …» for a phone that is already a client of the team, or null. */
export async function phoneTakenMessage(me: ClientActor, phoneKey: string | null, exceptId?: string): Promise<string | null> {
  if (!phoneKey) return null;
  const taken = await phoneOwner(db, me, phoneKey, exceptId);
  return taken ? registeredWith(taken.owner.nameAr, taken.ownerId === me.id) : null;
}

/** Digits typed in the search box, without a leading 0 (keys start with the country code). */
const searchDigits = (q: string) =>
  q
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "")
    .replace(/^0+/, "");

export type ClientFilter = { stage?: ClientStageValue; q?: string };

/** The clients list: the latest touched first, with how many are at each stage (for the same search). */
export async function listClients(me: ClientActor, filter: ClientFilter = {}) {
  const scope = salesClientWhere(me);
  const q = filter.q?.trim().slice(0, 100) ?? "";
  const digits = searchDigits(q);
  const search: Prisma.ClientWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          ...(digits.length >= 3 ? [{ phoneKey: { contains: digits } }] : []),
        ],
      }
    : {};
  const [rows, groups] = await Promise.all([
    db.client.findMany({
      where: { AND: [scope, search, filter.stage ? { stage: filter.stage } : {}] },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: CLIENT_LIST_LIMIT,
      select: clientRowSelect,
    }),
    db.client.groupBy({ by: ["stage"], where: { AND: [scope, search] }, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(CLIENT_STAGES.map((s) => [s, 0])) as Record<ClientStageValue, number>;
  for (const g of groups) counts[g.stage] = g._count._all;
  return { rows, counts, total: CLIENT_STAGES.reduce((n, s) => n + counts[s], 0) };
}

/** «متابعات النهارده» (decision 5): due before the end of today on Cairo's calendar, overdue included, soonest first. */
export function dueFollowUps(me: ClientActor, now = new Date()) {
  return db.client.findMany({
    where: { ...salesClientWhere(me), nextFollowUpAt: { lt: cairoDayEnd(now) } },
    orderBy: [{ nextFollowUpAt: "asc" }, { id: "asc" }],
    take: CLIENT_LIST_LIMIT,
    select: clientRowSelect,
  });
}

/** How many follow-ups are due today, for the menu. */
export function dueFollowUpCount(me: ClientActor, now = new Date()) {
  return db.client.count({ where: { ...salesClientWhere(me), nextFollowUpAt: { lt: cairoDayEnd(now) } } });
}

/** A client's file for its owner or a team lead: details, lines newest first, what `me` may do. Null otherwise. */
export async function loadClient(me: ClientActor, id: string) {
  const client = await db.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { ...clientRowSelect, notes: true } });
  if (!client) return null;
  const activity = await db.clientActivity.findMany({
    where: { clientId: client.id, client: salesClientWhere(me) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ACTIVITY_LIMIT,
    select: { id: true, kind: true, text: true, refId: true, createdAt: true, salesAccount: { select: { nameAr: true } } },
  });
  // Comparison lines link to the comparison when `me` may open it (offer lines link from the offers list).
  const comparisonIds = [...new Set(activity.flatMap((a) => (a.kind === "COMPARISON" && a.refId ? [a.refId] : [])))];
  const open = comparisonIds.length
    ? await db.comparison.findMany({ where: { id: { in: comparisonIds }, ...salesComparisonWhere(me) }, select: { id: true } })
    : [];
  return {
    client,
    activity,
    openComparisons: new Set(open.map((c) => c.id)),
    can: { edit: canEditClient(me, client), transfer: canTransferClient(me, client), delete: canDeleteClient(me, client) },
  };
}

/** A new client of mine. A phone already in the team is refused with whose client it is. */
export async function createClient(
  me: ClientActor,
  input: NewClient & { notes: string | null; stage: ClientStageValue; nextFollowUpAt: Date | null },
): Promise<CreateResult> {
  const taken = await phoneTakenMessage(me, input.phoneKey);
  if (taken) return { ok: false, message: taken, field: "phone" };
  try {
    const created = await db.client.create({
      data: {
        developerId: me.developerId,
        ownerId: me.id,
        name: input.name,
        phone: input.phone,
        phoneKey: input.phoneKey,
        email: input.email,
        notes: input.notes,
        stage: input.stage,
        nextFollowUpAt: input.nextFollowUpAt,
      },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  } catch (e) {
    // Someone saved the same phone a moment ago: the index refused this one.
    if (!isClientPhoneClash(e)) throw e;
    return { ok: false, message: (await phoneTakenMessage(me, input.phoneKey)) ?? "الرقم ده لسه اتسجّل لعميل، جرّب تاني", field: "phone" };
  }
}

/** Changes a client's details (its owner or a team lead). A phone that is another client's is refused. */
export async function updateClient(me: ClientActor, id: string, input: NewClient & { notes: string | null }): Promise<ActionResult> {
  const found = await db.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
  if (!found) return GONE;
  const taken = await phoneTakenMessage(me, input.phoneKey, found.id);
  if (taken) return { ok: false, message: taken };
  try {
    const { count } = await db.client.updateMany({
      where: { id: found.id, ...salesClientWhere(me) },
      data: { name: input.name, phone: input.phone, phoneKey: input.phoneKey, email: input.email, notes: input.notes },
    });
    return count ? { ok: true, message: "اتحفظ ✓" } : GONE;
  } catch (e) {
    if (!isClientPhoneClash(e)) throw e;
    return { ok: false, message: (await phoneTakenMessage(me, input.phoneKey, found.id)) ?? "الرقم ده لسه اتسجّل لعميل تاني" };
  }
}

/** The stage and next follow-up. A new stage writes a STAGE line, in the same transaction. */
export async function updateClientStatus(me: ClientActor, id: string, s: { stage: ClientStageValue; nextFollowUpAt: Date | null }): Promise<ActionResult> {
  return db.$transaction(async (tx): Promise<ActionResult> => {
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
    if (!found) return GONE;
    // Locked, then read: two changes at once each log the stage they really changed from.
    await lockClient(tx, found.id, "UPDATE");
    const before = await tx.client.findUniqueOrThrow({ where: { id: found.id }, select: { stage: true } });
    await tx.client.update({ where: { id: found.id }, data: { stage: s.stage, nextFollowUpAt: s.nextFollowUpAt } });
    if (before.stage !== s.stage) {
      await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "STAGE", from: before.stage, to: s.stage } }]);
    }
    return { ok: true, message: "اتحفظ ✓" };
  }, TX_OPTIONS);
}

/** A dated note on the client's file. */
export async function addClientNote(me: ClientActor, id: string, text: string): Promise<ActionResult> {
  return db.$transaction(async (tx): Promise<ActionResult> => {
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(me) }, select: { id: true } });
    if (!found) return GONE;
    await logActivity(tx, me.developerId, [{ clientId: found.id, salesAccountId: me.id, event: { type: "NOTE", text } }]);
    // The list puts the client just touched first.
    await tx.client.update({ where: { id: found.id }, data: { updatedAt: new Date() } });
    return { ok: true, message: "الملاحظة اتسجّلت ✓" };
  }, TX_OPTIONS);
}

/** A team lead hands a client to another active salesperson of the developer (a TRANSFER line). */
export async function transferClient(lead: ClientActor, id: string, toId: string): Promise<ActionResult> {
  if (lead.role !== "LEAD") return GONE;
  return db.$transaction(async (tx): Promise<ActionResult> => {
    const found = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true } });
    if (!found) return GONE;
    await lockClient(tx, found.id, "UPDATE");
    const current = await tx.client.findUniqueOrThrow({ where: { id: found.id }, select: { ownerId: true, developerId: true, owner: { select: { nameAr: true } } } });
    if (!canTransferClient(lead, current)) return GONE;
    const target = await tx.salesAccount.findFirst({ where: { id: toId, ...transferTargetWhere(lead) }, select: { id: true, nameAr: true } });
    if (!target) return { ok: false, message: "اختار سيلز شغّال من فريقك" };
    if (target.id === current.ownerId) return { ok: false, message: `العميل عند ${target.nameAr} بالفعل` };
    await tx.client.update({ where: { id: found.id }, data: { ownerId: target.id } });
    await logActivity(tx, lead.developerId, [{ clientId: found.id, salesAccountId: lead.id, event: { type: "TRANSFER", from: current.owner.nameAr, to: target.nameAr } }]);
    return { ok: true, message: `العميل اتنقل لـ ${target.nameAr} ✓` };
  }, TX_OPTIONS);
}

// Deleting a client (the privacy erasure) is in client-erasure.ts (Task 8): it needs the offer cancel
// path, and offer-service.ts imports this file.

/** My own clients for a picker (a new offer, a hold, a comparison), the latest touched first. */
export function myClientOptions(me: ClientActor): Promise<ClientOption[]> {
  return db.client.findMany({
    where: { ...salesClientWhere(me), ownerId: me.id },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 300,
    select: { id: true, name: true, phone: true },
  });
}

/** Who a team lead may hand a client to. */
export async function transferTargets(lead: ClientActor) {
  if (lead.role !== "LEAD") return [];
  return db.salesAccount.findMany({ where: transferTargetWhere(lead), orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, role: true } });
}

/** The team's clients for a team lead's CSV (spec section 9). Nothing for anyone else. */
export async function exportClients(lead: ClientActor) {
  if (!canExportClients(lead)) return [];
  return db.client.findMany({
    where: salesClientWhere(lead),
    orderBy: [{ owner: { nameAr: "asc" } }, { name: "asc" }],
    take: EXPORT_LIMIT,
    select: { name: true, phone: true, email: true, stage: true, nextFollowUpAt: true, createdAt: true, owner: { select: { nameAr: true } } },
  });
}

export type PickedClient = { id: string; name: string; phone: string | null; email: string | null };
const pickedSelect = { id: true, name: true, phone: true, email: true } satisfies Prisma.ClientSelect;

/**
 * Who an offer, a hold or a comparison is for, inside its transaction (decision 3): one `me` may see, by
 * id; or a new one typed in the form. A typed phone that is already my client reuses that client (an
 * email typed now fills in one it lacked; the client keeps its saved name); a colleague's is refused
 * with whose it is; otherwise the client is created as mine. The row stays key-share locked until the
 * transaction ends, so a team lead deleting it waits. A clash with the phone index aborts the
 * transaction: the caller answers it with phoneTakenMessage.
 */
export async function pickClient(tx: Tx, me: ClientActor, choice: ClientChoice): Promise<{ ok: true; client: PickedClient } | { ok: false; message: string }> {
  if ("id" in choice) {
    const found = await tx.client.findFirst({ where: { id: choice.id, ...salesClientWhere(me) }, select: pickedSelect });
    if (!found) return GONE;
    await lockClient(tx, found.id, "KEY SHARE");
    return { ok: true, client: found };
  }
  const typed = choice.new;
  if (typed.phoneKey) {
    const taken = await phoneOwner(tx, me, typed.phoneKey);
    if (taken && taken.ownerId !== me.id) return { ok: false, message: registeredWith(taken.owner.nameAr, false) };
    if (taken) {
      await lockClient(tx, taken.id, "KEY SHARE");
      if (typed.email && !taken.email) await tx.client.update({ where: { id: taken.id }, data: { email: typed.email } });
      return { ok: true, client: { id: taken.id, name: taken.name, phone: taken.phone, email: taken.email ?? typed.email } };
    }
  }
  const created = await tx.client.create({
    data: { developerId: me.developerId, ownerId: me.id, name: typed.name, phone: typed.phone, phoneKey: typed.phoneKey, email: typed.email },
    select: pickedSelect,
  });
  return { ok: true, client: created };
}
```

- [ ] **Step 2: Type-check, lint, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

```bash
git add src/lib/sales/client-service.ts
git commit -m "Client service: lists by stage, today's follow-ups, the client's file, create, edit, stage and follow-up, notes, transfer, pickers and export rows"
```

---

### Task 7: Holds with clients, and a line for every way a hold ends

**Files:**
- Modify: `src/lib/sales/hold-service.ts`, `src/lib/sales/inventory.ts`, `src/lib/sales/my-holds.ts`, `src/app/sales/hold-actions.ts`, `src/components/sales/hold-panel.tsx`, `src/app/sales/units/[id]/page.tsx`, `src/app/sales/holds/page.tsx`
- Create: `src/components/sales/field.tsx`

`hold-service.ts` must not import `client-service.ts` (that one imports `TX_OPTIONS` from here); it looks the client up itself through `salesClientWhere`.

- [ ] **Step 1: Imports and the one place holds end**

In `src/lib/sales/hold-service.ts`, extend the imports:

```ts
import { logActivity, type ActivityEntry } from "./activity-log";
import type { Subject } from "./client-activity";
import { canCancelHold, canConvertHold, effectiveHoldHours, holdExpiry, type AvailabilityValue, type HoldActor, type HoldFacts, type HoldReleaseReasonValue } from "./holds";
import { unitLabel } from "./labels";
import { holdInSales, salesClientWhere, salesUnitWhere } from "./scope";
```

Replace the old `releaseExpired` with:

```ts
/** How a hold ends: released for a reason (by someone, for a cancel), or converted by its holder. */
type HoldEnd = { status: "RELEASED"; releaseReason: HoldReleaseReasonValue; releasedById?: string } | { status: "CONVERTED"; convertedAt: Date };

/** The unit and project each client line names, read inside the transaction. */
async function subjectsOf(tx: Tx, unitIds: string[]): Promise<Map<string, Subject>> {
  const units = await tx.unit.findMany({
    where: { id: { in: unitIds } },
    select: { id: true, building: true, unitNumber: true, typology: { select: { project: { select: { nameAr: true } } } } },
  });
  return new Map(units.map((u) => [u.id, { unit: unitLabel(u), project: u.typology.project.nameAr }]));
}

/**
 * Ends the ACTIVE holds matching `where` and writes a line on the file of each one's client, in the same
 * transaction (phase-4 decision 4). Every hold status change goes through here. updateManyAndReturn
 * returns only the holds this statement changed, so a hold ended twice at the same moment gets one line.
 * The line's author is whoever ended it, or the holder when it ran out or the company ended it. Each
 * line is scoped to the holder's developer (logActivity's developerId): a hold's client is always one of
 * the holder's own developer, and one call can end holds of several developers (an admin import).
 */
async function endHolds(tx: Tx, where: Prisma.UnitHoldWhereInput, end: HoldEnd): Promise<number> {
  const ended = await tx.unitHold.updateManyAndReturn({
    where: { AND: [where, { status: "ACTIVE" }] },
    data: end,
    select: { id: true, unitId: true, clientId: true, salesAccountId: true },
  });
  const withClient = ended.filter((h) => h.clientId !== null);
  if (withClient.length) {
    const subjects = await subjectsOf(tx, [...new Set(withClient.map((h) => h.unitId))]);
    const holders = await tx.salesAccount.findMany({ where: { id: { in: [...new Set(withClient.map((h) => h.salesAccountId))] } }, select: { id: true, developerId: true } });
    const developerOf = new Map(holders.map((a) => [a.id, a.developerId]));
    const byDeveloper = new Map<string, ActivityEntry[]>();
    for (const h of withClient) {
      const subject = subjects.get(h.unitId);
      const developerId = developerOf.get(h.salesAccountId);
      if (!h.clientId || !subject || !developerId) continue;
      const entries = byDeveloper.get(developerId) ?? [];
      byDeveloper.set(developerId, entries);
      entries.push({
        clientId: h.clientId,
        salesAccountId: end.status === "RELEASED" ? (end.releasedById ?? h.salesAccountId) : h.salesAccountId,
        refId: h.id,
        event: end.status === "CONVERTED" ? { type: "HOLD_CONVERTED", ...subject } : { type: "HOLD_RELEASED", reason: end.releaseReason, ...subject },
      });
    }
    for (const [developerId, entries] of byDeveloper) await logActivity(tx, developerId, entries);
  }
  return ended.length;
}

/**
 * Marks the expired ACTIVE holds among `where` as RELEASED (EXPIRED): "released the first time something
 * touches it". Inside a transaction only (it writes client lines too); outside one, call it as
 * `db.$transaction((tx) => releaseExpired(tx, …), TX_OPTIONS)`.
 */
export function releaseExpired(tx: Tx, where: Prisma.UnitHoldWhereInput, now = new Date()): Promise<number> {
  return endHolds(tx, { AND: [where, { expiresAt: { lte: now } }] }, { status: "RELEASED", releaseReason: "EXPIRED" });
}
```

Then replace the bodies that change a hold's status:

`releaseStrayHolds`, its last three lines:

```ts
  if (!stray.length) return 0;
  return endHolds(tx, { id: { in: stray } }, { status: "RELEASED", releaseReason: "OUT_OF_SALES" });
}
```

`releaseHoldsOfAccount`:

```ts
export async function releaseHoldsOfAccount(tx: Tx, salesAccountId: string, now = new Date()): Promise<number> {
  await releaseExpired(tx, { salesAccountId }, now);
  return endHolds(tx, { salesAccountId }, { status: "RELEASED", releaseReason: "ACCOUNT_DISABLED" });
}
```

`releaseHoldsOfUnavailable`, its last two lines:

```ts
  await releaseExpired(tx, { unitId: { in: ids } }, now);
  return endHolds(tx, { unitId: { in: ids } }, { status: "RELEASED", releaseReason: reason });
}
```

- [ ] **Step 2: A hold for a client**

`createHold` takes an optional client:

```ts
/** Holds `unitId` for the salesperson, for the project's (or developer's) hold hours; optionally for one of their clients. */
export async function createHold(
  input: { account: HoldActor; unitId: string; clientNote: string | null; clientId?: string | null },
  { client = db, now = new Date() }: Options = {},
): Promise<HoldResult> {
  const { account, unitId, clientNote } = input;
```

In its transaction, read the unit's label and project name too (step 1's `select`):

```ts
        select: {
          building: true,
          unitNumber: true,
          availability: true,
          typology: { select: { project: { select: { nameAr: true, holdHours: true, developer: { select: { holdHours: true } } } } } },
        },
```

after step 2 (the account check), add:

```ts
      // 2b. The client it is for, if any: one this salesperson may see (scope.ts). Key-share locked, so
      //     a team lead deleting the client waits for this hold (logActivity takes the same lock again).
      let forClient: { id: string; name: string } | null = null;
      if (input.clientId) {
        forClient = await tx.client.findFirst({ where: { id: input.clientId, ...salesClientWhere(account) }, select: { id: true, name: true } });
        if (!forClient) return { ok: false, message: "العميل ده مش موجود" };
        await tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${forClient.id} FOR KEY SHARE`;
      }
```

and replace step 6:

```ts
      // 6. Insert. The partial unique index refuses a second ACTIVE hold (P2002) if one slipped past the lock.
      //    With a client and no note, the note is the client's name: it stays if the client is deleted.
      const hold = await tx.unitHold.create({
        data: { unitId, salesAccountId: account.id, clientId: forClient?.id ?? null, clientNote: clientNote ?? forClient?.name ?? null, expiresAt },
        select: { id: true },
      });
      if (forClient) {
        await logActivity(tx, account.developerId, [
          { clientId: forClient.id, salesAccountId: account.id, refId: hold.id, event: { type: "HOLD_PLACED", unit: unitLabel(unit), project: project.nameAr, until: expiresAt } },
        ]);
      }
      return { ok: true, message: `اتحجزت ليك ✓ لحد ${formatDateTimeAr(expiresAt)}` };
```

(`project` is the existing `const project = unit.typology.project;` just above step 6.)

- [ ] **Step 3: Convert and cancel through `endHolds`**

In `convertHold`'s transaction, replace the three `updateMany` calls:

```ts
      if (!unit) {
        // The unit left this developer's Sales inventory while the hold was being confirmed.
        const released = await endHolds(tx, { id: hold.id }, { status: "RELEASED", releaseReason: "OUT_OF_SALES" });
        return released ? { ok: false, message: "الوحدة مبقتش معروضة لفريق المبيعات، فالحجز ماتأكدش" } : OVER;
      }
      if (unit.availability !== "AVAILABLE") {
        // The unit left the market without its hold being released: end the hold now, so it doesn't
        // linger as ACTIVE on a reserved or sold unit. Status changes outside Sales are the
        // developer's, so the closest reason is PORTAL_STATUS_CHANGE.
        const released = await endHolds(tx, { id: hold.id }, { status: "RELEASED", releaseReason: "PORTAL_STATUS_CHANGE" });
        return released ? { ok: false, message: "الوحدة مبقتش متاحة، فالحجز ماتأكدش" } : OVER;
      }
      const converted = await endHolds(tx, { id: hold.id, salesAccountId: account.id, expiresAt: { gt: now } }, { status: "CONVERTED", convertedAt: now });
      if (!converted) return OVER;
```

`cancelHold`, from `const { count } = …` to the end:

```ts
  try {
    const count = await client.$transaction(
      (tx) => endHolds(tx, { id: hold.id, expiresAt: { gt: now } }, { status: "RELEASED", releaseReason: "CANCELLED", releasedById: account.id }),
      TX_OPTIONS,
    );
    return count ? { ok: true, message: "اتلغى الحجز ✓ الوحدة رجعت متاحة" } : OVER;
  } catch (e) {
    if (isBusy(e)) return BUSY;
    throw e;
  }
}
```

- [ ] **Step 4: The two callers outside a transaction**

`src/lib/sales/inventory.ts`, in `loadSalesUnit`: import `TX_OPTIONS` from `./hold-service` and replace `await releaseExpired(db, { unit: scope }, now);` with

```ts
  await db.$transaction((tx) => releaseExpired(tx, { unit: scope }, now), TX_OPTIONS);
```

`src/lib/sales/my-holds.ts`: import `TX_OPTIONS`; replace `await releaseExpired(db, { salesAccount: { developerId: me.developerId } }, now);` with

```ts
  await db.$transaction((tx) => releaseExpired(tx, { salesAccount: { developerId: me.developerId } }, now), TX_OPTIONS);
```

and add to its `select`: `client: { select: { id: true, name: true, ownerId: true } },`.

Run: `npm run typecheck`
Expected: no errors (`offer-service.ts` already calls `releaseExpired(tx, …)`).

- [ ] **Step 5: A field for server-rendered Sales forms**

```tsx
// src/components/sales/field.tsx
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
```

- [ ] **Step 6: The hold form picks a client**

`src/app/sales/hold-actions.ts`, `holdUnit`:

```ts
export async function holdUnit(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const unitId = f.id("unitId");
  const clientNote = f.text("clientNote", { max: 200 });
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = "اختار العميل من القايمة";
  if (!f.ok) return f.result();
  if (!unitId) return NOT_FOUND;
  const result = await createHold({ account: actor(me), unitId, clientNote, clientId });
  revalidatePath("/sales", "layout");
  return result;
}
```

`src/components/sales/hold-panel.tsx`: add `clients: ClientOption[]` to the props (`import type { ClientOption } from "@/lib/sales/client-service";`, `import { Field, SALES_INPUT, describedBy } from "./field";`), and replace the `<label>` of the AVAILABLE branch with:

```tsx
            {clients.length > 0 && (
              <Field name="clientId" id="hold-client" label="العميل (اختياري)" hint="الحجز هيتسجّل في ملف العميل.">
                <select id="hold-client" name="clientId" defaultValue="" aria-describedby={describedBy("hold-client")} className={SALES_INPUT}>
                  <option value="">من غير عميل</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field name="clientNote" id="hold-note" label="ملاحظة (اختياري)" hint="اسم العميل أو ملاحظة ليك، لحد ٢٠٠ حرف. بتبان ليك ولقادة الفريق بس.">
              <input id="hold-note" name="clientNote" maxLength={200} autoComplete="off" aria-describedby={describedBy("hold-note")} className={SALES_INPUT} />
            </Field>
```

(An `<option>` can't hold `<bdi>`; the phone is isolated with the escapes `\u2068` … `\u2069` in the string instead.) In the HELD branch, the «الحجز لـ» line stays as it is (it reads `hold.clientNote`, which carries the client's name).

`src/app/sales/units/[id]/page.tsx`: load the options with the plans and pass them:

```tsx
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const unit = /^[a-z0-9]{10,40}$/i.test(id) ? await loadSalesUnit(actor, id) : null;
  if (!unit) notFound();
  const [plansByProject, clients] = await Promise.all([salesPlans(me.developer.id, [unit.project.id]), myClientOptions(actor)]);
  const plans = plansForType(plansByProject.get(unit.project.id) ?? [], unit.typologyId);
```

(`import { myClientOptions } from "@/lib/sales/client-service";`) and `<HoldPanel … clients={clients} />`.

- [ ] **Step 7: The holds list links the client**

`src/app/sales/holds/page.tsx`: `HoldItem` gets a `viewer: { id: string; role: "AGENT" | "LEAD" }` prop (pass `viewer={me}` at each use), and the note line becomes:

```tsx
        {(h.client || h.clientNote) && (
          <span className="text-sm break-words text-muted">
            الحجز لـ:{" "}
            {h.client && (h.client.ownerId === viewer.id || viewer.role === "LEAD") ? (
              <Link href={`/sales/clients/${h.client.id}`}>
                <bdi>{h.client.name}</bdi>
              </Link>
            ) : (
              <bdi>{h.clientNote}</bdi>
            )}
          </span>
        )}
```

- [ ] **Step 8: Type-check, lint, look, commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, clean.

On `next dev` (with the test database): hold a unit with a client from the unit page, then read `ClientActivity` in `npx prisma studio` (the client's page comes in Task 10): «حجز مؤقت على …»; cancel it → «… اتلغى»; hold again and confirm → «… اتأكد». At 360 px the hold box's two fields stack, each 44 px tall, and each label is tied to its control.

```bash
git add src/lib/sales/hold-service.ts src/lib/sales/inventory.ts src/lib/sales/my-holds.ts src/app/sales/hold-actions.ts src/components/sales/field.tsx src/components/sales/hold-panel.tsx "src/app/sales/units/[id]/page.tsx" src/app/sales/holds/page.tsx
git commit -m "Holds: optionally for a client; every way a hold ends (expired, cancelled, confirmed, company change, out of Sales, account off) writes a line on the client's file in the same transaction; confirmation time kept"
```

---

### Task 8: Offers on clients, their lines, and erasing a client

**Files:**
- Modify: `src/lib/sales/offers.ts`, `src/lib/sales/offers.test.ts`, `src/lib/sales/offer-service.ts`, `src/app/sales/offer-actions.ts`, `src/components/sales/offer-form.tsx`, `src/app/sales/units/[id]/offer/page.tsx`, `src/app/sales/offers/[id]/page.tsx`, `src/lib/sales/clients.ts`, `src/lib/sales/clients.test.ts`, `src/lib/sales/offer-snapshot.ts`, `src/lib/sales/offer-snapshot.test.ts`, `src/lib/sales/offer-copy.ts`, `src/components/offer/offer-document.tsx`
- Create: `src/lib/sales/client-erasure.ts`

- [ ] **Step 1: Failing test for the form**

In `src/lib/sales/offers.test.ts`, replace the test `"the new-offer form"` with:

```ts
test("the new-offer form: a new client typed in it, or one of my clients", () => {
  const f = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientName: "أحمد علي", clientPhone: "٠١٠١٢٣٤٥٦٧٨", language: "en", validityDays: "5", discountPct: "" });
  assert.deepEqual(readOfferForm(f), {
    unitId: "cunit0000000000001",
    planId: "cplan0000000000001",
    client: { new: { name: "أحمد علي", phone: "01012345678", phoneKey: "201012345678", email: null } },
    language: "en",
    validityDays: 5,
    discountPct: 0,
  });
  assert.equal(f.ok, true);
  // A client picked from the list: the new-client fields are not read (the form hides them).
  const picked = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientId: "cclient00000000001", clientName: "", language: "ar", validityDays: "7" });
  assert.deepEqual(readOfferForm(picked).client, { id: "cclient00000000001" });
  assert.equal(picked.ok, true);
  const bad = form({ clientName: "", clientPhone: "12", clientEmail: "x@", language: "fr", validityDays: "40", discountPct: "3" });
  readOfferForm(bad);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["clientEmail", "clientName", "clientPhone", "language", "planId", "unitId", "validityDays"]);
  const badUnit = form({ unitId: "../x", planId: "cplan0000000000001", clientName: "x", language: "ar", validityDays: "7" });
  readOfferForm(badUnit);
  assert.deepEqual(Object.keys(badUnit.errors), ["unitId"]);
  const badClient = form({ unitId: "cunit0000000000001", planId: "cplan0000000000001", clientId: "../x", language: "ar", validityDays: "7" });
  readOfferForm(badClient);
  assert.deepEqual(Object.keys(badClient.errors), ["clientId"]);
});
```

Run: `node --import tsx --test src/lib/sales/offers.test.ts`
Expected: FAIL (the form still returns `clientName` …).

- [ ] **Step 2: The form reader**

In `src/lib/sales/offers.ts`, replace `import { isDialable, normalizePhone } from "./fields";` with
`import { OFFER_CLIENT_FIELDS, readClientFields, type ClientChoice } from "./clients";`, and replace `readOfferForm`:

```ts
/**
 * The new-offer form. The client is one of mine (clientId) or a new one typed in the same form (phase-4
 * decision 3); the unit, plan, client and limits are checked by the service against the database.
 */
export function readOfferForm(f: FormReader) {
  const unitId = f.id("unitId");
  if (!unitId) f.errors.unitId = "الوحدة مش معروفة، افتح العرض من صفحة الوحدة";
  const planId = f.id("planId");
  if (!planId) f.errors.planId = "اختار خطة السداد";
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = "اختار العميل من القايمة";
  const client: ClientChoice = typedClient ? { id: clientId ?? "" } : { new: readClientFields(f, OFFER_CLIENT_FIELDS) };
  return {
    unitId,
    planId,
    client,
    language: f.oneOf("language", OFFER_LANGUAGES, { required: true }) ?? "ar",
    validityDays: readValidity(f, "validityDays") ?? DEFAULT_OFFER_VALIDITY,
    discountPct: readDiscount(f, "discountPct") ?? 0,
  };
}
```

Run: `node --import tsx --test src/lib/sales/offers.test.ts`
Expected: PASS.

- [ ] **Step 3: The service: an offer is for a client**

In `src/lib/sales/offer-service.ts`, add the imports:

```ts
import { logActivity } from "./activity-log";
import { phoneTakenMessage, pickClient } from "./client-service";
import type { ClientChoice } from "./clients";
import { isBusy, isClientPhoneClash, pgCode } from "./hold-errors";
```

(replacing the existing `isBusy, pgCode` import), and change the input types:

```ts
export type OfferInput = {
  unitId: string;
  planId: string;
  /** One of the salesperson's clients, or a new one typed in the form (client-service.ts pickClient). */
  client: ClientChoice;
  language: OfferLanguage;
  validityDays: number;
  discountPct: number;
};
type SnapshotInput = { clientName: string; clientPhone: string | null; validityDays: number; discountPct: number };
```

In `createOffer`'s transaction, after `if (!decision.ok) return decision;`, pick the client and create the offer on it, with its line:

```ts
      // The client last, after the unit, account and plan locks (client-service.ts pickClient).
      const picked = await pickClient(tx, me, input.client);
      if (!picked.ok) return picked;
      const forClient = picked.client;
      const offer = await tx.salesOffer.create({
        data: {
          token: newOfferToken(),
          developerId: me.developerId,
          salesAccountId: me.id,
          unitId: unit.id,
          paymentPlanId: plan.id,
          clientId: forClient.id,
          clientName: forClient.name,
          clientPhone: forClient.phone,
          clientEmail: forClient.email,
          language: input.language,
          currency: unit.typology.project.currency,
          issuedAt: now,
          validUntil: offerValidUntil(now, input.validityDays),
          snapshot: buildSnapshot(
            unit,
            plan,
            salesperson,
            { clientName: forClient.name, clientPhone: forClient.phone, validityDays: input.validityDays, discountPct: input.discountPct },
            now,
          ) as unknown as Prisma.InputJsonValue,
          discountPct: input.discountPct,
          status: decision.status,
          wasIssued: decision.status === "ISSUED",
        },
        select: { id: true },
      });
      await logActivity(tx, me.developerId, [
        {
          clientId: forClient.id,
          salesAccountId: me.id,
          refId: offer.id,
          event: { type: decision.status === "ISSUED" ? "OFFER_ISSUED" : "OFFER_PENDING", unit: unitLabel(unit), project: unit.typology.project.nameAr },
        },
      ]);
      return { ok: true, id: offer.id, status: decision.status };
```

and in its `catch`, before `isMissingReference`:

```ts
    // The same phone was saved for a client a moment ago (the partial unique index): say whose.
    if (isClientPhoneClash(e)) {
      const key = "new" in input.client ? input.client.new.phoneKey : null;
      return { ok: false, message: (await phoneTakenMessage(me, key)) ?? "الرقم ده لسه اتسجّل لعميل، جرّب تاني" };
    }
```

- [ ] **Step 4: Approve, reject, cancel and share write lines**

`approveOffer`: add `clientId: true` to the offer's `select`, and replace its last line in the transaction:

```ts
      if (count && offer.clientId) {
        await logActivity(tx, lead.developerId, [{ clientId: offer.clientId, salesAccountId: lead.id, refId: offer.id, event: { type: "OFFER_APPROVED", unit: snap.unit.label, project: snap.project.nameAr } }]);
      }
      return count ? { ok: true, message: "اتوافق ✓ والعرض بقى ساري" } : DECIDED;
```

`cancelOffer`: split its transaction body out, so the client erasure (Step 8b) cancels through the very same path inside its own transaction. Replace the whole function with (add `type OfferStatusValue` to the import from `./offers`):

```ts
/** What cancelling needs to know about an offer, read scoped by the actor's developer. */
type CancelFacts = { id: string; salesAccountId: string; developerId: string; status: OfferStatusValue; clientId: string | null; snapshot: Prisma.JsonValue };

/**
 * The cancel's transaction body (phase 3), shared by cancelOffer and the client erasure (client-erasure.ts).
 * Conditioned on the status read, so a parallel approval is never undone silently. An offer that never
 * went out gets a new token, so its link never opens. The row is locked first, so a PDF stored at the
 * same moment is either seen here or not stored at all (offerPdf stores only on an issued offer); its
 * address is cleared and handed back, for the caller to delete after the commit (deleteOfferPdf).
 * `log: false` writes no client line (the erasure deletes the client's file anyway).
 */
export async function cancelOfferTx(tx: Tx, actor: OfferActor, offer: CancelFacts, now: Date, { log = true } = {}): Promise<{ count: number; oldPdf: string | null }> {
  const pending = offer.status === "PENDING_APPROVAL";
  const [row] = await tx.$queryRaw<{ pdfUrl: string | null }[]>`SELECT "pdfUrl" FROM "SalesOffer" WHERE "id" = ${offer.id} FOR UPDATE`;
  const { count } = await tx.salesOffer.updateMany({
    where: { id: offer.id, ...salesOfferWhere(actor.developerId), status: offer.status },
    data: { status: "CANCELLED", cancelledById: actor.id, cancelledAt: now, pdfUrl: null, ...(pending && { token: newOfferToken() }) },
  });
  const snap = asSnapshot(offer.snapshot);
  if (log && count && offer.clientId && snap) {
    // A team lead turning down a colleague's request rejects it; anything else cancels.
    const type = pending && offer.salesAccountId !== actor.id ? "OFFER_REJECTED" : "OFFER_CANCELLED";
    await logActivity(tx, actor.developerId, [{ clientId: offer.clientId, salesAccountId: actor.id, refId: offer.id, event: { type, unit: snap.unit.label, project: snap.project.nameAr } }]);
  }
  return { count, oldPdf: count ? (row?.pdfUrl ?? null) : null };
}

/** Deletes a stored offer PDF after the commit. A failure is logged: the blob's name is random and no row points at it any more. */
export async function deleteOfferPdf(url: string | null): Promise<void> {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return;
  await del(url).catch((e) => console.error("[offer-pdf-delete]", e));
}

/** Cancels an offer (its salesperson or a team lead), or rejects one waiting for approval (a team lead). */
export async function cancelOffer(actor: OfferActor, offerId: string, now = new Date()): Promise<ActionResult> {
  const offer = await db.salesOffer.findFirst({
    where: { id: offerId, ...salesOfferWhere(actor.developerId) },
    select: { id: true, salesAccountId: true, developerId: true, status: true, clientId: true, snapshot: true },
  });
  if (!offer || !canSeeOffer(actor, offer)) return GONE;
  if (!canCancelOffer(actor, offer)) return { ok: false, message: "العرض ده متلغي بالفعل" };
  const pending = offer.status === "PENDING_APPROVAL";
  let result: { count: number; oldPdf: string | null };
  try {
    result = await db.$transaction(async (tx) => {
      await limitLockWait(tx);
      return cancelOfferTx(tx, actor, offer, now);
    }, TX_OPTIONS);
  } catch (e) {
    if (isBusy(e)) return { ok: false, message: BUSY.message };
    throw e;
  }
  if (!result.count) return pending ? DECIDED : { ok: false, message: "العرض ده متلغي بالفعل" };
  await deleteOfferPdf(result.oldPdf);
  return { ok: true, message: pending && offer.salesAccountId !== actor.id ? "اترفض ✓" : "اتلغى ✓" };
}
```

Its behaviour for the salesperson and the team lead is phase 3's, unchanged; only the PDF deletion now logs a failure instead of swallowing it.

`recordShare`: add `clientId: true` to its `select`, and replace everything after the `findFirst`:

```ts
  if (!offer) return;
  const [{ state, snap }] = await withStates(me.developerId, [offer], now);
  if (!canShareOfferNow(me, offer, state)) return;
  // The offer lists each channel once (sentVia); the client's file gets a line for every share (decision 4).
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "SalesOffer" SET "sentVia" = array_append("sentVia", ${channel}::"OfferChannel"), "updatedAt" = now()
      WHERE "id" = ${offer.id} AND "salesAccountId" = ${me.id} AND "developerId" = ${me.developerId}
        AND "status" = 'ISSUED' AND NOT (${channel}::"OfferChannel" = ANY("sentVia"))`;
    if (offer.clientId && snap) {
      await logActivity(tx, me.developerId, [{ clientId: offer.clientId, salesAccountId: me.id, refId: offer.id, event: { type: "OFFER_SHARED", channel, unit: snap.unit.label, project: snap.project.nameAr } }]);
    }
  }, TX_OPTIONS);
}
```

- [ ] **Step 5: A client's offers, and the client on an offer**

Add after `pendingApprovals`:

```ts
/** A client's offers with their state now: an agent sees their own offers on the client, a team lead all of them. */
export async function clientOffers(me: OfferActor, clientId: string, now = new Date()): Promise<OfferRow[]> {
  const rows = await db.salesOffer.findMany({
    where: { clientId, ...salesOfferWhere(me.developerId), ...(me.role === "LEAD" ? {} : { salesAccountId: me.id }) },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: listSelect,
  });
  return (await withStates(me.developerId, rows, now)).map(withLink);
}
```

In `loadOffer`'s `select`, add `client: { select: { id: true, name: true, ownerId: true, developerId: true } },`.

Run: `npm run typecheck`
Expected: errors only in `offer-actions.ts` / `offer-form.tsx` callers, fixed next.

- [ ] **Step 6: The actions**

`src/app/sales/offer-actions.ts`: `createOfferAction` is unchanged in shape (`{ ...input, unitId: input.unitId, planId: input.planId }` now carries `client`). In `emailOfferAction`, after `await db.salesOffer.updateMany(…clientEmail: to…)`, fill in the client's email if it had none:

```ts
  // The client's file gets the address too, if it had none (scoped like every client write).
  if (offer.client) await db.client.updateMany({ where: { id: offer.client.id, ...salesClientWhere(actor(me)), email: null }, data: { email: to } });
```

with `import { salesClientWhere } from "@/lib/sales/scope";`.

- [ ] **Step 7: The form picks a client or adds one**

`src/components/sales/offer-form.tsx`: add `clients: ClientOption[]` to the props (`import type { ClientOption } from "@/lib/sales/client-service";` — a type-only import, safe in a client component), add `const [clientId, setClientId] = useState("");`, and replace the «العميل» fieldset with:

```tsx
      <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="mb-3 p-0 font-display text-lg">العميل</legend>
        {clients.length > 0 && (
          <Field name="clientId" id={`${ids}-clientId`} label="العميل *" hint="اختار من عملائك، أو سجّل عميل جديد هنا." hintId={`${ids}-client`}>
            <select
              id={`${ids}-clientId`}
              name="clientId"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              aria-describedby={`${ids}-client`}
              className={input}
            >
              <option value="">عميل جديد</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {clientId === "" && (
          <>
            <Field name="clientName" id={`${ids}-clientName`} label="اسم العميل *" hint="بيظهر على غلاف العرض، وبيتسجّل في عملائك" hintId={`${ids}-name`}>
              <input id={`${ids}-clientName`} name="clientName" maxLength={100} autoComplete="off" aria-describedby={`${ids}-name`} className={input} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                name="clientPhone"
                id={`${ids}-clientPhone`}
                label="موبايل العميل"
                hint="لو الرقم لعميل من عملائك، العرض هيتسجّل عليه. ولو لعميل زميل، مش هينفع. الرقم اللي برّه مصر اكتبه بكود البلد بعد +. والواتساب هيفتح على الرقم على طول."
                hintId={`${ids}-phone`}
              >
                <input id={`${ids}-clientPhone`} name="clientPhone" type="tel" dir="ltr" maxLength={40} autoComplete="off" aria-describedby={`${ids}-phone`} className={input} />
              </Field>
              <Field name="clientEmail" id={`${ids}-clientEmail`} label="إيميل العميل" hint="اختياري، عشان تبعتله العرض بالإيميل" hintId={`${ids}-email`}>
                <input id={`${ids}-clientEmail`} name="clientEmail" type="email" dir="ltr" maxLength={200} autoComplete="off" aria-describedby={`${ids}-email`} className={input} />
              </Field>
            </div>
          </>
        )}
      </fieldset>
```

(An `<option>` holds plain text only, so the phone is isolated with the `\u2068` … `\u2069` escapes.)

`src/app/sales/units/[id]/offer/page.tsx`: load the options with the plans and pass them:

```tsx
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const unit = /^[a-z0-9]{10,40}$/i.test(id) ? await loadSalesUnit(actor, id) : null;
  if (!unit) notFound();
  const [plansByProject, developer, clients] = await Promise.all([
    salesPlans(me.developer.id, [unit.project.id]),
    db.developer.findUniqueOrThrow({ where: { id: me.developer.id }, select: { offerValidityDays: true, agentDiscountPct: true, leadDiscountPct: true } }),
    myClientOptions(actor),
  ]);
```

and `<OfferForm … clients={clients} />` (`import { myClientOptions } from "@/lib/sales/client-service";`).

- [ ] **Step 8: The offer links its client's file**

`src/app/sales/offers/[id]/page.tsx`: with `const actor = { id: me.id, role: me.role, developerId: me.developer.id };` (use it in the `loadOffer` call too) and `import { canSeeClient } from "@/lib/sales/clients";`, the «العميل» fact becomes:

```tsx
    [
      "العميل",
      offer.client && canSeeClient(actor, offer.client) ? (
        <Link key="client" href={`/sales/clients/${offer.client.id}`}>
          <bdi>{offer.clientName}</bdi>
        </Link>
      ) : (
        <bdi key="client">{offer.clientName}</bdi>
      ),
    ],
```

- [ ] **Step 8b: Deleting a client erases it (failing tests first)**

Decision 1, as revised: deleting a client is the privacy-request path, so its name, phone and email leave every row, in the delete's own transaction.

In `src/lib/sales/clients.test.ts`, add `DELETED_CLIENT_NAME` to the import and append:

```ts
test("an erased client is named «عميل محذوف» wherever it was", () => {
  assert.equal(DELETED_CLIENT_NAME, "عميل محذوف");
});
```

In `src/lib/sales/offer-snapshot.test.ts`, extend the import with `eraseSnapshotClient` and add `import { DELETED_CLIENT_NAME } from "./clients";`, then append:

```ts
test("erasing the client leaves no name or phone in an offer's snapshot, and nothing else changes", () => {
  const snap = { v: SNAPSHOT_VERSION, price: 1, client: { name: "أحمد علي", phone: "01012345678" }, salesperson: { nameAr: "سارة", phone: "01000000000" } };
  const erased = eraseSnapshotClient(snap) as typeof snap;
  assert.deepEqual(erased.client, { name: DELETED_CLIENT_NAME, phone: null });
  assert.deepEqual(erased.salesperson, snap.salesperson);
  assert.equal(erased.price, 1);
  assert.doesNotMatch(JSON.stringify(erased), /أحمد|01012345678/);
  // A snapshot this code can't read (an old shape) still loses its client fields.
  assert.deepEqual(eraseSnapshotClient({ v: 0, client: { name: "x", phone: "y", email: "z" } }), { v: 0, client: { name: DELETED_CLIENT_NAME, phone: null } });
  assert.equal(eraseSnapshotClient(null), null);
});
```

Run: `node --import tsx --test src/lib/sales/clients.test.ts src/lib/sales/offer-snapshot.test.ts`
Expected: FAIL (the two exports don't exist).

Add to `src/lib/sales/clients.ts`:

```ts
/** What an erased client's offers and holds say instead of the client's name (decision 1, revised). */
export const DELETED_CLIENT_NAME = "عميل محذوف";
```

Append to `src/lib/sales/offer-snapshot.ts` (with `import { DELETED_CLIENT_NAME } from "./clients";`):

```ts
/**
 * A stored snapshot with its client erased (a privacy request): the name becomes «عميل محذوف», the phone
 * goes; everything else stays as issued. Works on any stored shape, readable by asSnapshot or not.
 */
export function eraseSnapshotClient(json: unknown): unknown {
  if (!json || typeof json !== "object" || Array.isArray(json)) return json;
  return { ...(json as Record<string, unknown>), client: { name: DELETED_CLIENT_NAME, phone: null } };
}
```

Run the two test files again. Expected: PASS.

The offer page and its PDF print the client's name on the cover (`src/components/offer/offer-document.tsx`, «مقدم إلى»). An erased client reads in the offer's language: in `src/lib/sales/offer-copy.ts` add `deletedClient: "عميل محذوف",` to the Arabic copy and `deletedClient: "Deleted client",` to the English one (the `OfferCopy` check makes both required), and in `offer-document.tsx` (`import { DELETED_CLIENT_NAME } from "@/lib/sales/clients";`):

```tsx
            <span className="t-lg font-medium">{snap.client.name === DELETED_CLIENT_NAME ? c.deletedClient : snap.client.name}</span>
```

The erasure:

```ts
// src/lib/sales/client-erasure.ts
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DELETED_CLIENT_NAME, canDeleteClient, type ClientActor } from "./clients";
import { isBusy } from "./hold-errors";
import { BUSY, limitLockWait, TX_OPTIONS } from "./hold-service";
import { cancelOfferTx, deleteOfferPdf } from "./offer-service";
import { eraseSnapshotClient } from "./offer-snapshot";
import { salesClientWhere, salesOfferWhere, teamHoldWhere } from "./scope";

// Deleting a client (spec section 9; phase-4 decision 1, revised): the privacy-request path, a real
// erasure. Its own module because it needs the offer cancel path, and offer-service.ts imports
// client-service.ts. What it can't reach (emails and WhatsApp messages already sent) the privacy
// policy says.

const GONE = { ok: false, message: "العميل ده مش موجود" };

/**
 * A team lead deletes a client, in one transaction: every offer of the client is renamed «عميل محذوف»
 * without phone or email, in its row and in its snapshot; those still waiting for approval or issued are
 * cancelled through the phase-3 cancel path (cancelOfferTx), and their PDFs deleted after the commit;
 * its holds' notes become «عميل محذوف»; its comparisons only lose the link (their snapshot holds no client
 * data, comparison.ts ComparisonSnapshot); then the client goes, and its file with it (ClientActivity
 * cascades; offers, holds and comparisons get clientId null).
 */
export async function deleteClient(lead: ClientActor, id: string, now = new Date()): Promise<{ ok: boolean; message: string }> {
  if (lead.role !== "LEAD") return GONE;
  const pdfs: string[] = [];
  let offers = 0;
  try {
    const erased = await db.$transaction(async (tx): Promise<boolean> => {
      await limitLockWait(tx);
      const client = await tx.client.findFirst({ where: { id, ...salesClientWhere(lead) }, select: { id: true, ownerId: true, developerId: true } });
      if (!client || !canDeleteClient(lead, client)) return false;
      // The client first, then its offers in id order: a new offer or hold for it waits, or is seen below.
      await tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${client.id} FOR UPDATE`;
      const rows = await tx.salesOffer.findMany({
        where: { clientId: client.id, ...salesOfferWhere(lead.developerId) },
        orderBy: { id: "asc" },
        select: { id: true, salesAccountId: true, developerId: true, status: true, clientId: true, snapshot: true },
      });
      for (const offer of rows) {
        if (offer.status !== "CANCELLED") {
          const { oldPdf } = await cancelOfferTx(tx, lead, offer, now, { log: false });
          if (oldPdf) pdfs.push(oldPdf);
        }
        await tx.salesOffer.update({
          where: { id: offer.id },
          data: { clientName: DELETED_CLIENT_NAME, clientPhone: null, clientEmail: null, snapshot: eraseSnapshotClient(offer.snapshot) as Prisma.InputJsonValue },
        });
      }
      offers = rows.length;
      await tx.unitHold.updateMany({ where: { clientId: client.id, ...teamHoldWhere(lead) }, data: { clientNote: DELETED_CLIENT_NAME } });
      await tx.client.delete({ where: { id: client.id } });
      return true;
    }, TX_OPTIONS);
    if (!erased) return GONE;
  } catch (e) {
    if (isBusy(e)) return BUSY;
    throw e;
  }
  for (const url of pdfs) await deleteOfferPdf(url);
  // For the record of privacy requests: which client of which company, who, and how much was erased; never who the client was.
  console.info("[client-delete]", { developer: lead.developerId, client: id, by: lead.id, offers, pdfs: pdfs.length });
  return { ok: true, message: "العميل اتمسح ✓ واسمه ورقمه وإيميله اتشالوا من عروضه وحجوزاته" };
}
```

(A snapshot is never null on a stored offer: the column is required. `eraseSnapshotClient` returns the same JSON type it gets for objects, so the cast is safe.)

- [ ] **Step 9: Check, look, commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, clean.

On `next dev`: a new offer with a new client and phone `01012345678` → the offer is made, and the client exists (Prisma Studio) with phone key `201012345678` and a line «طلع عرض سعر على …». A second offer typing `+20 101 234 5678` reuses the same client. As a colleague, typing the same phone answers «العميل ده مسجّل عند (الاسم)» and makes nothing. Picking a client from the list hides the three fields. Approve, reject, cancel and a WhatsApp tap each add their line; cancelling still works as in phase 3 (an offer waiting for approval gets a new token). At 360 px the select and fields are 44 px tall. (The erasure is exercised by `scripts/client-scope.ts` in Task 19 and from the client's page in Task 10.)

```bash
git add src/lib/sales/offers.ts src/lib/sales/offers.test.ts src/lib/sales/offer-service.ts src/app/sales/offer-actions.ts src/components/sales/offer-form.tsx "src/app/sales/units/[id]/offer/page.tsx" "src/app/sales/offers/[id]/page.tsx" src/lib/sales/clients.ts src/lib/sales/clients.test.ts src/lib/sales/offer-snapshot.ts src/lib/sales/offer-snapshot.test.ts src/lib/sales/offer-copy.ts src/components/offer/offer-document.tsx src/lib/sales/client-erasure.ts
git commit -m "Offers are for a client: pick one or add one in the form (a colleague's phone is refused with whose client it is); issuing, approval, rejection, cancelling and every share write a line on the client's file. Deleting a client erases it: its offers become «عميل محذوف» without phone or email (snapshots too) and are cancelled, its holds' notes too"
```

---

### Task 9: Clients screens, part 1: the list, today's follow-ups, a new client

**Files:**
- Create: `src/app/sales/client-actions.ts`, `src/components/sales/client-badges.tsx`, `src/components/sales/client-list.tsx`, `src/components/sales/client-fields.tsx`, `src/app/sales/clients/page.tsx`, `src/app/sales/clients/new/page.tsx`

Load the design skills first (see Conventions). Read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/redirect.md` and `revalidatePath.md`.

- [ ] **Step 1: The actions**

```ts
// src/app/sales/client-actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FormReader, type FormState } from "@/lib/admin/form";
import { deleteClient } from "@/lib/sales/client-erasure";
import { addClientNote, createClient, transferClient, updateClient, updateClientStatus } from "@/lib/sales/client-service";
import { readClientForm, readClientStatus, readNote, type ClientActor } from "@/lib/sales/clients";
import { requireSales, type SalesUser } from "@/lib/sales/session";

// Each action re-reads the session (requireSales signs out a disabled account) and hands the client
// service the salesperson; the service scopes every query (scope.ts salesClientWhere), so a colleague's
// or another company's client id answers «العميل ده مش موجود».

const actor = (me: SalesUser): ClientActor => ({ id: me.id, role: me.role, developerId: me.developer.id });
const GONE: FormState = { ok: false, message: "العميل ده مش موجود" };
/** The menu's follow-up count and every list read clients, so the whole Sales area is refreshed. */
const refresh = () => revalidatePath("/sales", "layout");

/** A new client of mine; then its file. */
export async function createClientAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const details = readClientForm(f);
  const status = readClientStatus(f);
  if (!f.ok) return f.result();
  const result = await createClient(actor(me), { ...details, ...status });
  if (!result.ok) return { ok: false, message: result.message, errors: result.field ? { [result.field]: result.message } : undefined };
  refresh();
  redirect(`/sales/clients/${result.id}`);
}

export async function updateClientAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const id = f.id("clientId");
  const details = readClientForm(f);
  if (!f.ok) return f.result();
  if (!id) return GONE;
  const result = await updateClient(actor(me), id, details);
  refresh();
  return result;
}

export async function updateClientStatusAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const id = f.id("clientId");
  const status = readClientStatus(f);
  if (!f.ok) return f.result();
  if (!id) return GONE;
  const result = await updateClientStatus(actor(me), id, status);
  refresh();
  return result;
}

export async function addClientNoteAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const id = f.id("clientId");
  const text = readNote(f);
  if (!f.ok || !text) return f.result("اكتب الملاحظة");
  if (!id) return GONE;
  const result = await addClientNote(actor(me), id, text);
  refresh();
  return result;
}

/** A team lead hands the client to another active salesperson. */
export async function transferClientAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const id = f.id("clientId");
  const to = f.id("ownerId");
  if (!to) f.errors.ownerId = "اختار السيلز";
  if (!f.ok || !to) return f.result();
  if (!id) return GONE;
  const result = await transferClient(actor(me), id, to);
  refresh();
  return result;
}

/** A team lead deletes the client (a privacy request); then the list. */
export async function deleteClientAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const id = new FormReader(data).id("clientId");
  if (!id) return GONE;
  const result = await deleteClient(actor(me), id);
  if (!result.ok) return result;
  refresh();
  redirect("/sales/clients?deleted=1");
}
```

- [ ] **Step 2: Badges**

```tsx
// src/components/sales/client-badges.tsx
import { FOLLOW_UP_LABELS, STAGE_LABELS, type ClientStageValue, type FollowUpState } from "@/lib/sales/clients";

// The unit and offer badges' shapes (state-badge.tsx): filled for a sale, brass for what is open, a
// ring for what is over. A ring, not a border, so every badge is the same height.
const pill = "inline-flex shrink-0 items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";
const STAGE_STYLE: Record<ClientStageValue, string> = {
  NEW: "bg-brass-soft text-brass-dark",
  CONTACTED: "bg-divider text-body",
  NEGOTIATING: "bg-brass-soft text-brass-dark ring-1 ring-brass/40",
  WON: "bg-brand text-white",
  LOST: "text-muted ring-1 ring-inset ring-line-strong",
};

/** A client's stage: جديد, اتكلمنا, بنتفاوض, اشترى or مكمّلش. */
export function StageBadge({ stage, className = "" }: { stage: ClientStageValue; className?: string }) {
  return <span className={`${pill} ${STAGE_STYLE[stage]} ${className}`}>{STAGE_LABELS[stage]}</span>;
}

/** A follow-up due today, or one whose time has passed. */
export function FollowUpBadge({ state, className = "" }: { state: Exclude<FollowUpState, "LATER">; className?: string }) {
  const style = state === "OVERDUE" ? "text-red-700 ring-1 ring-inset ring-red-700/40 dark:text-red-300" : "bg-brand/10 text-brand";
  return <span className={`${pill} ${style} ${className}`}>{FOLLOW_UP_LABELS[state]}</span>;
}
```

- [ ] **Step 3: The list**

```tsx
// src/components/sales/client-list.tsx
import Link from "next/link";
import { formatDateTimeAr } from "@/lib/format";
import type { ClientRow } from "@/lib/sales/client-service";
import { followUpState } from "@/lib/sales/clients";
import { FollowUpBadge, StageBadge } from "./client-badges";

/** Clients as rows: name (to the file), phone, owner for a team lead, next follow-up, stage. */
export function ClientList({ clients, now, showOwner = false }: { clients: ClientRow[]; now: Date; showOwner?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {clients.map((c) => {
        const due = followUpState(c.nextFollowUpAt, now);
        return (
          <li key={c.id} className="flex flex-col gap-2 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <Link href={`/sales/clients/${c.id}`} className="inline-flex min-h-11 items-center font-medium text-ink no-underline hover:underline sm:min-h-0">
                <bdi>{c.name}</bdi>
              </Link>
              {(c.phone || showOwner) && (
                <span className="text-sm break-words text-muted">
                  {c.phone && <bdi dir="ltr">{c.phone}</bdi>}
                  {c.phone && showOwner && " · "}
                  {showOwner && c.owner.nameAr}
                </span>
              )}
              {c.nextFollowUpAt && (
                <span className={`text-sm ${due === "OVERDUE" ? "text-red-700 dark:text-red-300" : "text-body"}`}>المتابعة: {formatDateTimeAr(c.nextFollowUpAt)}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
              {due && due !== "LATER" && <FollowUpBadge state={due} />}
              <StageBadge stage={c.stage} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
```

- [ ] **Step 4: The fields**

```tsx
// src/components/sales/client-fields.tsx
import { toCairoLocal } from "@/lib/sales/cairo-time";
import { CLIENT_STAGES, STAGE_LABELS, type ClientStageValue } from "@/lib/sales/clients";
import { Field, SALES_INPUT, describedBy } from "./field";

type Details = { name: string; phone: string | null; email: string | null; notes: string | null };

/** Name, phone, email and the standing note, for a new client or its edit form. `prefix` keeps ids unique on the page. */
export function ClientDetailsFields({ prefix, client }: { prefix: string; client?: Details }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <>
      <Field name="name" id={id("name")} label="الاسم *">
        <input id={id("name")} name="name" maxLength={100} autoComplete="off" defaultValue={client?.name ?? ""} aria-describedby={describedBy(id("name"), false)} className={SALES_INPUT} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="phone" id={id("phone")} label="الموبايل" hint="عميل واحد لكل رقم في الشركة؛ لو الرقم مسجّل لزميل هتعرف عند مين. الرقم اللي برّه مصر اكتبه بكود البلد بعد +.">
          <input id={id("phone")} name="phone" type="tel" dir="ltr" maxLength={40} autoComplete="off" defaultValue={client?.phone ?? ""} aria-describedby={describedBy(id("phone"))} className={SALES_INPUT} />
        </Field>
        <Field name="email" id={id("email")} label="الإيميل">
          <input id={id("email")} name="email" type="email" dir="ltr" maxLength={200} autoComplete="off" defaultValue={client?.email ?? ""} aria-describedby={describedBy(id("email"), false)} className={SALES_INPUT} />
        </Field>
      </div>
      <Field name="notes" id={id("notes")} label="ملاحظات" hint="بيدوّر على إيه، ميزانيته، أي حاجة تفيدك. لحد ٢٠٠٠ حرف.">
        <textarea id={id("notes")} name="notes" rows={3} maxLength={2000} defaultValue={client?.notes ?? ""} aria-describedby={describedBy(id("notes"))} className="admin-input text-base sm:text-sm" />
      </Field>
    </>
  );
}

/** The stage and the next follow-up (a Cairo time; empty for none). */
export function ClientStatusFields({ prefix, stage = "NEW", nextFollowUpAt = null }: { prefix: string; stage?: ClientStageValue; nextFollowUpAt?: Date | null }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="stage" id={id("stage")} label="المرحلة">
        <select id={id("stage")} name="stage" defaultValue={stage} aria-describedby={describedBy(id("stage"), false)} className={SALES_INPUT}>
          {CLIENT_STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      <Field name="nextFollowUpAt" id={id("follow")} label="المتابعة الجاية" hint="بتوقيت القاهرة. سيبها فاضية لو مفيش متابعة.">
        <input
          id={id("follow")}
          name="nextFollowUpAt"
          type="datetime-local"
          dir="ltr"
          defaultValue={nextFollowUpAt ? toCairoLocal(nextFollowUpAt) : ""}
          aria-describedby={describedBy(id("follow"))}
          className={`${SALES_INPUT} tabular-nums`}
        />
      </Field>
    </div>
  );
}
```

- [ ] **Step 5: «عملائي» / «العملاء»**

```tsx
// src/app/sales/clients/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/admin/fields";
import { ClientList } from "@/components/sales/client-list";
import { SALES_INPUT } from "@/components/sales/field";
import { SalesShell } from "@/components/sales/sales-shell";
import { CLIENTS_NOUN, countAr, formatCountAr as num } from "@/lib/format";
import { ERASED_MESSAGE } from "@/lib/sales/client-erasure";
import { CLIENT_LIST_LIMIT, dueFollowUps, listClients } from "@/lib/sales/client-service";
import { CLIENT_STAGES, STAGE_LABELS, canExportClients, type ClientStageValue } from "@/lib/sales/clients";
import { requireSales } from "@/lib/sales/session";

export const metadata: Metadata = { title: "العملاء" };

const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
const listHref = (stage?: string, q?: string) => {
  const p = new URLSearchParams();
  if (stage) p.set("stage", stage);
  if (q) p.set("q", q);
  const s = p.toString();
  return s ? `/sales/clients?${s}` : "/sales/clients";
};
const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm no-underline sm:min-h-9";

// The salesperson's clients (a team lead: the team's, with each owner): today's follow-ups first, then
// every client by stage, with a search by name, phone or email. The filters live in the address.
export default async function SalesClientsPage({ searchParams }: PageProps<"/sales/clients">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const params = await searchParams;
  const typedStage = one(params.stage);
  const stage = (CLIENT_STAGES as readonly string[]).includes(typedStage) ? (typedStage as ClientStageValue) : undefined;
  const q = one(params.q).slice(0, 100);
  const now = new Date();
  const [due, list] = await Promise.all([dueFollowUps(actor, now), listClients(actor, { stage, q })]);
  const lead = me.role === "LEAD";
  const shown = stage ? list.counts[stage] : list.total;
  return (
    <SalesShell
      me={me}
      title={lead ? "العملاء" : "عملائي"}
      actions={
        <div className="flex flex-wrap gap-2">
          {canExportClients(actor) && (
            // A plain link: the browser downloads the file (a Link would fetch it as a page).
            <a href="/sales/clients/export" className="press admin-btn-ghost min-h-11 sm:min-h-9">
              تصدير CSV
            </a>
          )}
          <Link href="/sales/clients/new" className="press admin-btn min-h-11 sm:min-h-9">
            عميل جديد
          </Link>
        </div>
      }
    >
      {params.deleted === "1" && (
        <p role="status" className="admin-panel m-0 text-sm text-brand">
          {ERASED_MESSAGE}
        </p>
      )}
      <Panel title={`متابعات النهارده (${num(due.length)})`}>
        {due.length ? (
          <ClientList clients={due} now={now} showOwner={lead} />
        ) : (
          <p className="m-0 text-sm text-muted">مفيش متابعات النهارده. حدّد «المتابعة الجاية» من ملف أي عميل.</p>
        )}
      </Panel>
      <section aria-labelledby="clients-title" className="admin-panel flex flex-col gap-4">
        <h2 id="clients-title" className="font-display text-xl">
          {shown ? countAr(shown, CLIENTS_NOUN) : "مفيش عملاء"}
          {stage && <span className="text-muted"> · {STAGE_LABELS[stage]}</span>}
          {q && <span className="text-muted"> فيهم «{q}»</span>}
        </h2>
        <form method="get" action="/sales/clients" role="search" className="flex flex-col gap-1.5 text-sm sm:max-w-md">
          <label htmlFor="clients-q" className="font-medium text-ink">
            دوّر
          </label>
          <div className="flex gap-2">
            {stage && <input type="hidden" name="stage" value={stage} />}
            <input id="clients-q" name="q" type="search" defaultValue={q} maxLength={100} autoComplete="off" aria-describedby="clients-q-hint" className={`${SALES_INPUT} min-w-0 flex-1`} />
            <button type="submit" className="press admin-btn min-h-11 shrink-0 sm:min-h-10">
              دوّر
            </button>
          </div>
          <span id="clients-q-hint" className="text-xs text-muted">
            بالاسم أو الرقم أو الإيميل.
          </span>
        </form>
        <nav aria-label="المراحل" className="flex flex-wrap gap-1.5">
          {[undefined, ...CLIENT_STAGES].map((s) => {
            const current = s === stage;
            return (
              <Link
                key={s ?? "all"}
                href={listHref(s, q)}
                aria-current={current ? "page" : undefined}
                className={`${chip} ${current ? "bg-brass-soft font-medium text-brass-dark" : "text-body ring-1 ring-inset ring-line hover:bg-ink/5"}`}
              >
                {s ? STAGE_LABELS[s] : "الكل"}
                <span className="text-xs text-muted tabular-nums">{num(s ? list.counts[s] : list.total)}</span>
              </Link>
            );
          })}
        </nav>
        {list.rows.length ? (
          <ClientList clients={list.rows} now={now} showOwner={lead} />
        ) : (
          <p className="m-0 rounded-2xl border border-dashed border-line-strong px-5 py-6 text-sm text-muted">
            {q || stage ? (
              <>
                مفيش عملاء كده. <Link href="/sales/clients">امسح البحث</Link>.
              </>
            ) : (
              <>
                لسه مفيش عملاء. <Link href="/sales/clients/new">سجّل أول عميل</Link>، أو اعمل عرض سعر والعميل هيتسجّل معاه.
              </>
            )}
          </p>
        )}
        {list.rows.length >= CLIENT_LIST_LIMIT && (
          <p className="m-0 text-xs text-muted">بيظهر أحدث {num(CLIENT_LIST_LIMIT)} عميل. دوّر بالاسم أو الرقم عشان توصل للباقي.</p>
        )}
      </section>
    </SalesShell>
  );
}
```

- [ ] **Step 6: A new client**

```tsx
// src/app/sales/clients/new/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { createClientAction } from "@/app/sales/client-actions";
import { ClientDetailsFields, ClientStatusFields } from "@/components/sales/client-fields";
import { SalesShell } from "@/components/sales/sales-shell";
import { requireSales } from "@/lib/sales/session";

export const metadata: Metadata = { title: "عميل جديد" };

// A new client, owned by the salesperson who adds it. A phone already in the team is refused with whose client it is.
export default async function NewClientPage() {
  const me = await requireSales();
  return (
    <SalesShell me={me} title="عميل جديد">
      <Link href="/sales/clients" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">→</span> {me.role === "LEAD" ? "العملاء" : "عملائي"}
      </Link>
      <section aria-label="بيانات العميل" className="admin-panel flex max-w-3xl flex-col gap-5">
        <AdminForm action={createClientAction} submitLabel="سجّل العميل" pendingLabel="جارٍ التسجيل…" submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
          <ClientDetailsFields prefix="new" />
          <div aria-hidden="true" className="border-t border-divider" />
          <ClientStatusFields prefix="new" />
        </AdminForm>
      </section>
    </SalesShell>
  );
}
```

- [ ] **Step 7: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

On `next dev` as an agent: add a client with a follow-up later today → it is in «متابعات النهارده» and in the list; one at 23:30 Cairo time today is listed, one tomorrow at 00:30 isn't; an overdue one shows «متأخرة». The stage chips filter and keep the search; searching `0101234` finds the client by phone. Adding the same phone as a colleague: «العميل ده مسجّل عند …» under the phone field. As a lead: every team client with its owner, and «تصدير CSV» (the route comes in Task 18). 360 px and 1280 px: no horizontal page scroll, the chips wrap, every target 44 px.

```bash
git add src/app/sales/client-actions.ts src/components/sales/client-badges.tsx src/components/sales/client-list.tsx src/components/sales/client-fields.tsx src/app/sales/clients/page.tsx src/app/sales/clients/new/page.tsx
git commit -m "Sales clients: «عملائي» (the team's for leads) with today's follow-ups, stages and search; a new client, one per phone in the company"
```

---

### Task 10: Clients screens, part 2: the client's file

**Files:**
- Create: `src/components/sales/client-timeline.tsx`, `src/app/sales/clients/[id]/page.tsx`

Load the design skills first.

- [ ] **Step 1: The timeline**

```tsx
// src/components/sales/client-timeline.tsx
import Link from "next/link";
import { formatDateTimeAr } from "@/lib/format";
import { ACTIVITY_KIND_LABELS, type ActivityKindValue } from "@/lib/sales/client-activity";

export type TimelineLine = { id: string; kind: ActivityKindValue; text: string; createdAt: Date; author: string; href: string | null };

/** Everything done for a client, newest first: what, who and when; a line links to its offer or comparison when the viewer may open it. */
export function ClientTimeline({ lines }: { lines: TimelineLine[] }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {lines.map((l) => (
        <li key={l.id} className="flex gap-3 border-b border-divider py-3 first:pt-0 last:border-0 last:pb-0">
          <span className="admin-badge h-fit shrink-0">{ACTIVITY_KIND_LABELS[l.kind]}</span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={`m-0 text-sm break-words text-ink ${l.kind === "NOTE" ? "whitespace-pre-line" : ""}`}>
              {l.href ? (
                <Link href={l.href} className="inline-flex min-h-11 items-center sm:min-h-0">
                  {l.text}
                </Link>
              ) : (
                l.text
              )}
            </p>
            <span className="text-xs text-muted">
              {l.author} · <time dateTime={l.createdAt.toISOString()}>{formatDateTimeAr(l.createdAt)}</time>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
```

- [ ] **Step 2: The page**

```tsx
// src/app/sales/clients/[id]/page.tsx
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { addClientNoteAction, deleteClientAction, transferClientAction, updateClientAction, updateClientStatusAction } from "@/app/sales/client-actions";
import { FollowUpBadge, StageBadge } from "@/components/sales/client-badges";
import { ClientDetailsFields, ClientStatusFields } from "@/components/sales/client-fields";
import { ClientTimeline, type TimelineLine } from "@/components/sales/client-timeline";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { formatDateAr, formatDateTimeAr, telHref } from "@/lib/format";
import { loadClient, transferTargets } from "@/lib/sales/client-service";
import { followUpState } from "@/lib/sales/clients";
import { ROLE_LABELS } from "@/lib/sales/fields";
import { clientOffers } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber } from "@/lib/sales/share";

export const metadata: Metadata = { title: "ملف العميل" };

const touch = "press min-h-11 justify-center sm:min-h-0";

// A client's file (spec 5.6) for its owner or a team lead: details, stage and next follow-up, a note,
// the client's offers with their state now, and everything done for them, newest first. A team lead
// can hand the client to another salesperson or delete it. A colleague's or another company's client
// is "not found", like a unit of another company.
export default async function SalesClientPage({ params }: PageProps<"/sales/clients/[id]">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const { id } = await params;
  const file = /^[a-z0-9]{10,40}$/i.test(id) ? await loadClient(actor, id) : null;
  if (!file) notFound();
  const { client, can } = file;
  const now = new Date();
  const [offers, targets] = await Promise.all([clientOffers(actor, client.id, now), transferTargets(actor)]);
  const offerIds = new Set(offers.map((o) => o.id));
  const lines: TimelineLine[] = file.activity.map((a) => ({
    id: a.id,
    kind: a.kind,
    text: a.text,
    createdAt: a.createdAt,
    author: a.salesAccount.nameAr,
    href:
      a.refId && a.kind === "OFFER" && offerIds.has(a.refId)
        ? `/sales/offers/${a.refId}`
        : a.refId && a.kind === "COMPARISON" && file.openComparisons.has(a.refId)
          ? `/sales/comparisons/${a.refId}`
          : null,
  }));
  const due = followUpState(client.nextFollowUpAt, now);
  const tel = telHref(client.phone ?? undefined);
  const wa = whatsappNumber(client.phone);
  const facts: [string, ReactNode][] = [
    ["الموبايل", client.phone && <bdi dir="ltr">{client.phone}</bdi>],
    ["الإيميل", client.email && <bdi dir="ltr" className="break-all">{client.email}</bdi>],
    ["السيلز", client.ownerId === me.id ? null : client.owner.nameAr],
    [
      "المتابعة الجاية",
      client.nextFollowUpAt && (
        <span className="inline-flex flex-wrap items-center gap-2">
          {formatDateTimeAr(client.nextFollowUpAt)}
          {due && due !== "LATER" && <FollowUpBadge state={due} />}
        </span>
      ),
    ],
    ["اتضاف", formatDateAr(client.createdAt, "long")],
  ];

  return (
    <SalesShell me={me} title={<bdi>{client.name}</bdi>} actions={<StageBadge stage={client.stage} className="text-sm" />}>
      <Link href="/sales/clients" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">→</span> {me.role === "LEAD" ? "العملاء" : "عملائي"}
      </Link>

      {/* The result of every form here, above everything: some of them change what the page shows. */}
      <HoldStatus top>
        {/* On a phone the stage, follow-up and note come first (what a salesperson does most); from a wide
            screen they are a column beside the file. */}
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="flex flex-col gap-6 lg:order-last lg:w-96 lg:shrink-0">
            <section aria-labelledby="status-title" className="admin-panel flex flex-col gap-4">
              <h2 id="status-title" tabIndex={-1} className="font-display text-xl">
                المرحلة والمتابعة
              </h2>
              <AdminForm action={updateClientStatusAction} submitClassName={`${touch} admin-btn`}>
                <input type="hidden" name="clientId" value={client.id} />
                <ClientStatusFields prefix="status" stage={client.stage} nextFollowUpAt={client.nextFollowUpAt} />
              </AdminForm>
            </section>

            <section aria-labelledby="note-title" className="admin-panel flex flex-col gap-4">
              <h2 id="note-title" tabIndex={-1} className="font-display text-xl">
                ملاحظة
              </h2>
              <AdminForm action={addClientNoteAction} submitLabel="سجّل الملاحظة" pendingLabel="جارٍ التسجيل…" resetOnSuccess submitClassName={`${touch} admin-btn-ghost`}>
                <input type="hidden" name="clientId" value={client.id} />
                <Field name="text" id="note-text" label="إيه اللي حصل؟" hint="بتتسجّل في النشاط بتاريخها واسمك.">
                  <textarea id="note-text" name="text" rows={3} maxLength={2000} aria-describedby={describedBy("note-text")} className="admin-input text-base sm:text-sm" />
                </Field>
              </AdminForm>
            </section>

            {can.transfer && targets.some((t) => t.id !== client.ownerId) && (
              <section aria-labelledby="transfer-title" className="admin-panel flex flex-col gap-4">
                <h2 id="transfer-title" tabIndex={-1} className="font-display text-xl">
                  نقل العميل
                </h2>
                <AdminForm action={transferClientAction} submitLabel="انقل العميل" pendingLabel="جارٍ النقل…" submitClassName={`${touch} admin-btn-ghost`}>
                  <input type="hidden" name="clientId" value={client.id} />
                  <Field name="ownerId" id="transfer-to" label="لمين؟" hint="سيلز شغّال من فريقك. النقل بيتسجّل في النشاط.">
                    <select id="transfer-to" name="ownerId" defaultValue="" aria-describedby={describedBy("transfer-to")} className={SALES_INPUT}>
                      <option value="" disabled>
                        اختار السيلز
                      </option>
                      {targets
                        .filter((t) => t.id !== client.ownerId)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nameAr} · {ROLE_LABELS[t.role]}
                          </option>
                        ))}
                    </select>
                  </Field>
                </AdminForm>
              </section>
            )}

            {can.delete && (
              <section aria-labelledby="delete-title" className="admin-panel flex flex-col gap-3">
                <h2 id="delete-title" tabIndex={-1} className="font-display text-xl">
                  مسح العميل
                </h2>
                <p className="m-0 text-sm leading-relaxed text-pretty text-muted">
                  لو العميل طلب مسح بياناته: ملفه ونشاطه بيتمسحوا نهائي، واسمه ورقمه وإيميله بيتشالوا من كل عروضه وحجوزاته (بتبقى «عميل محذوف»)، حتى العروض القديمة اللي اتعملت قبل ملفات العملاء برقمه أو إيميله، وعروضه اللي لسه سارية أو مستنية موافقة بتتلغي. الحجوزات القديمة اللي اتكتب اسمه عليها كملاحظة قبل ملفات العملاء مش بتتمسح. لو بس مكمّلش، غيّر المرحلة لـ «مكمّلش» بدل المسح.
                </p>
                <AdminForm
                  action={deleteClientAction}
                  submitLabel="امسح العميل"
                  pendingLabel="جارٍ المسح…"
                  submitClassName={`${touch} admin-btn-danger`}
                  confirmText={`تمسح ${client.name} نهائي؟ ملفه ونشاطه هيتمسحوا، وعروضه (حتى القديمة برقمه أو إيميله) هتتلغي وتبقى باسم «عميل محذوف». الملاحظات المكتوبة على حجوزات قديمة مش هتتمسح. مفيش رجوع.`}
                >
                  <input type="hidden" name="clientId" value={client.id} />
                </AdminForm>
              </section>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-6">
            <section aria-labelledby="client-title" className="admin-panel flex flex-col gap-5">
              <h2 id="client-title" tabIndex={-1} className="font-display text-xl">
                البيانات
              </h2>
              <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 text-sm min-[420px]:grid-cols-2">
                {facts
                  .filter(([, v]) => v)
                  .map(([label, value]) => (
                    <div key={label} className="flex min-w-0 flex-col gap-0.5">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="m-0 font-medium break-words tabular-nums">{value}</dd>
                    </div>
                  ))}
              </dl>
              {client.notes && <p className="m-0 rounded-xl bg-ink/[0.035] p-4 text-sm whitespace-pre-line">{client.notes}</p>}
              {(tel || wa) && (
                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                  {tel && (
                    <a href={tel} className={`${touch} admin-btn-ghost`}>
                      اتصال
                    </a>
                  )}
                  {wa && (
                    <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={`${touch} admin-btn-ghost`}>
                      واتساب <span className="sr-only">(بيفتح برّه الصفحة)</span>
                    </a>
                  )}
                </div>
              )}
              {can.edit && (
                <details className="border-t border-divider pt-4">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium sm:min-h-0">تعديل البيانات</summary>
                  <div className="mt-4">
                    <AdminForm action={updateClientAction} submitClassName={`${touch} admin-btn`}>
                      <input type="hidden" name="clientId" value={client.id} />
                      <ClientDetailsFields prefix="edit" client={client} />
                    </AdminForm>
                  </div>
                </details>
              )}
            </section>

            <section aria-labelledby="offers-title" className="admin-panel flex flex-col gap-4">
              <h2 id="offers-title" className="font-display text-xl">
                عروض العميل
              </h2>
              {offers.length ? (
                <OfferList offers={offers} showOwner={me.role === "LEAD"} />
              ) : (
                <p className="m-0 text-sm text-muted">مفيش عروض للعميل ده لسه. افتح وحدة من المخزون، اضغط «عرض سعر» واختاره.</p>
              )}
            </section>

            <section aria-labelledby="activity-title" className="admin-panel flex flex-col gap-4">
              <h2 id="activity-title" className="font-display text-xl">
                النشاط
              </h2>
              {lines.length ? <ClientTimeline lines={lines} /> : <p className="m-0 text-sm text-muted">لسه مفيش نشاط. العروض والحجوزات والمقارنات والملاحظات بتتسجّل هنا.</p>}
            </section>
          </div>
        </div>
      </HoldStatus>
    </SalesShell>
  );
}
```

- [ ] **Step 3: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

On `next dev`: the file of a client with an offer, a hold and a note shows them newest first, the offer line linking to the offer; changing the stage adds «المرحلة اتغيّرت من … لـ …» and only once for one change; the follow-up field shows the saved Cairo time and an empty field clears it. As an agent, a colleague's client's address `/sales/clients/<id>` gives the not-found page, and there is no transfer or delete. As a lead: transfer to an active colleague (the list has no disabled accounts), then the owner changes and a TRANSFER line appears; delete asks first and lands on the list with «العميل اتمسح ✓ …»; the client's offers now say «عميل محذوف» with no phone or email and show «اتلغى», `/o/<token>` of one of them shows the cancelled banner and «مقدم إلى عميل محذوف» (English offer: "Prepared for Deleted client"), and its holds' notes say «عميل محذوف». 360 px: forms first, every target 44 px, nothing scrolls sideways; 1280 px: the forms in a side column.

```bash
git add src/components/sales/client-timeline.tsx "src/app/sales/clients/[id]/page.tsx"
git commit -m "Sales: the client's file with stage, follow-up, notes, offers and everything done for them; team leads transfer or delete a client"
```

---

### Task 11: The menu: clients and today's follow-ups

**Files:**
- Modify: `src/components/sales/sales-shell.tsx`, `src/components/sales/sales-nav.tsx`

Load the design skills first.

- [ ] **Step 1: The shell reads today's count**

`src/components/sales/sales-shell.tsx`: add `import { dueFollowUpCount } from "@/lib/sales/client-service";`, make the shell async and pass the role and count to the menu:

```tsx
/** Header and frame for every signed-in /sales page. Reads today's follow-ups for the menu's badge. */
export async function SalesShell({ me, title, children, actions }: { me: SalesUser; title: ReactNode; children: ReactNode; actions?: ReactNode }) {
  const due = await dueFollowUpCount({ id: me.id, role: me.role, developerId: me.developer.id });
```

and `<SalesNav role={me.role} due={due} />`.

- [ ] **Step 2: The menu**

```tsx
// src/components/sales/sales-nav.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FOLLOW_UPS_NOUN, countAr, formatCountAr } from "@/lib/format";

type NavLink = { href: string; label: string; leadLabel?: string; also?: string; leadsOnly?: boolean; due?: boolean };

const LINKS: NavLink[] = [
  // A unit page belongs to the inventory.
  { href: "/sales", label: "المخزون", also: "/sales/units/" },
  // A client's file belongs to the clients list; its badge counts today's follow-ups.
  { href: "/sales/clients", label: "عملائي", leadLabel: "العملاء", also: "/sales/clients/", due: true },
  { href: "/sales/holds", label: "حجوزاتي" },
  // An offer's page belongs to «عروضي».
  { href: "/sales/offers", label: "عروضي", also: "/sales/offers/" },
  { href: "/sales/me", label: "ملفي" },
];

/** The sales menu links; marks the page the salesperson is on, and counts today's follow-ups. */
export function SalesNav({ role, due }: { role: "AGENT" | "LEAD"; due: number }) {
  const pathname = usePathname();
  return LINKS.filter((link) => !link.leadsOnly || role === "LEAD").map((link) => {
    // The page itself is "page"; a page inside the section (a unit under «المخزون») is "location".
    const current = pathname === link.href ? "page" : link.also !== undefined && pathname.startsWith(link.also) ? "location" : undefined;
    return (
      <Link
        key={link.href}
        href={link.href}
        aria-current={current}
        // The public site's menu pill (nav-links.tsx), 44 px tall on phones so it's easy to tap.
        className={`inline-flex min-h-11 items-center rounded-full px-3 no-underline sm:min-h-9 ${
          current ? "bg-brass-soft font-medium text-brass-dark hover:text-brass-dark" : "text-body hover:bg-ink/5 hover:text-ink"
        }`}
      >
        {role === "LEAD" && link.leadLabel ? link.leadLabel : link.label}
        {link.due && due > 0 && (
          <span className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums">
            <span aria-hidden="true">{formatCountAr(due)}</span>
            <span className="sr-only">، {countAr(due, FOLLOW_UPS_NOUN)} النهارده</span>
          </span>
        )}
      </Link>
    );
  });
}
```

(`leadsOnly` is used by «الفريق» in Task 17, «المقارنة» joins in Task 14.)

- [ ] **Step 3: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean (every page already awaits inside the Sales layout's `<Suspense>`, so an async shell needs nothing else).

On `next dev`: with two follow-ups due today the menu shows «عملائي ٢» (a lead: «العملاء» with the team's count); a screen reader reads «عملائي، متابعتين النهارده»; with none, no badge. The menu marks «عملائي» on a client's file. 360 px: the menu wraps on two lines at most, every pill 44 px.

```bash
git add src/components/sales/sales-shell.tsx src/components/sales/sales-nav.tsx
git commit -m "Sales menu: «عملائي» («العملاء» for leads) with today's follow-up count"
```

---

### Task 12: Comparison rules and tokens

**Files:**
- Create: `src/lib/sales/comparison.ts`, `src/lib/sales/comparison.test.ts`
- Modify: `src/lib/sales/offer-token.ts`, `src/lib/sales/offer-token.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/lib/sales/comparison.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentBreakdown } from "@/lib/catalog/payment";
import { formatMoney } from "@/lib/format";
import type { SalesPlan } from "./budget";
import {
  COMPARE_MAX,
  asComparisonSnapshot,
  comparisonMessage,
  comparisonUrl,
  parseTray,
  planFigures,
  readUnitIds,
  toggleTray,
  type ComparisonSnapshot,
} from "./comparison";

const A = "cunit0000000000001";
const B = "cunit0000000000002";
const C = "cunit0000000000003";
const D = "cunit0000000000004";
const E = "cunit0000000000005";

test("unit ids from the address or the tray: valid ids, each once, at most four", () => {
  assert.deepEqual(readUnitIds(`${A},${B}`), [A, B]);
  assert.deepEqual(readUnitIds([A, `${B},${A}`]), [A, B], "repeated params, a repeated id");
  assert.deepEqual(readUnitIds(` ${A} , ../x, ${B},,`), [A, B], "spaces and junk");
  assert.deepEqual(readUnitIds([A, B, C, D, E].join(",")), [A, B, C, D]);
  assert.deepEqual(readUnitIds(undefined), []);
  assert.deepEqual(readUnitIds(""), []);
});

test("the tray as stored: JSON of ids; anything else is an empty tray", () => {
  assert.deepEqual(parseTray(JSON.stringify([A, B, A])), [A, B]);
  for (const bad of [null, "", "{", "\"x\"", "{\"a\":1}", "[1,2]"]) assert.deepEqual(parseTray(bad), [], String(bad));
});

test("adding to the tray: in or out; a fifth unit is refused and the tray stays as it was", () => {
  assert.deepEqual(toggleTray([A], B), { ids: [A, B], full: false });
  assert.deepEqual(toggleTray([A, B], A), { ids: [B], full: false });
  const four = [A, B, C, D];
  assert.equal(four.length, COMPARE_MAX);
  assert.deepEqual(toggleTray(four, E), { ids: four, full: true });
  assert.deepEqual(toggleTray(four, D), { ids: [A, B, C], full: false });
});

const plan = (over: Partial<SalesPlan> = {}): SalesPlan => ({
  id: "p1",
  typologyId: null,
  name: { ar: "", en: "" },
  downPaymentPct: 10,
  deliveryPaymentPct: 0,
  years: 8,
  frequency: "MONTHLY",
  ...over,
});

test("each plan's first payment and monthly figure, from the calculator's own math", () => {
  assert.deepEqual(planFigures(4_800_000, [plan()]), [{ name: "10% مقدم · 8 سنين", cash: false, custom: false, down: 480_000, monthly: 45_000, years: 8 }]);
  assert.deepEqual(planFigures(4_800_000, [plan({ years: 0, cashDiscountPct: 10 })]), [{ name: "كاش (خصم 10%)", cash: true, custom: false, down: 4_320_000, monthly: null, years: 0 }]);
  // Paid entirely at contract and handover: no installments, no monthly figure.
  assert.equal(planFigures(4_800_000, [plan({ downPaymentPct: 50, deliveryPaymentPct: 50, years: 3 })])[0].monthly, null);
});

test("a custom schedule's figures are the same as the calculator's and the offer's", () => {
  const stepped = plan({
    downPaymentPct: 10,
    years: 2,
    steps: [
      { monthOffset: 0, pct: 10, kind: "PAYMENT" },
      { monthOffset: 12, pct: 45, kind: "PAYMENT" },
      { monthOffset: 24, pct: 45, kind: "PAYMENT" },
    ],
  });
  const [f] = planFigures(5_000_000, [stepped]);
  const b = paymentBreakdown(5_000_000, stepped);
  assert.equal(f.custom, true);
  assert.equal(f.down, Math.round(b.down));
  assert.equal(f.monthly, Math.round(b.monthly));
});

const snapshot = (units = 2): ComparisonSnapshot => ({
  v: 1,
  developer: { nameAr: "مطور", logoUrl: null, hotline: null },
  salesperson: { nameAr: "سارة", phone: "01000000000", whatsapp: null, email: null },
  units: Array.from({ length: units }, (_, i): ComparisonSnapshot["units"][number] => ({
    id: `u${i}`,
    label: `B1 · 10${i}`,
    project: "ريفان",
    typeCode: "A",
    typeName: null,
    subType: "APARTMENT",
    bedrooms: 3,
    floor: 2,
    view: null,
    buaM2: 150,
    gardenM2: null,
    roofM2: null,
    deliveryYear: 2029,
    price: 5_000_000,
    currency: "EGP",
    plans: [],
  })),
});

test("a stored snapshot is read only when it is one this code knows", () => {
  const s = snapshot();
  assert.equal(asComparisonSnapshot(s), s);
  assert.equal(asComparisonSnapshot({ ...s, v: 2 }), null);
  assert.equal(asComparisonSnapshot(snapshot(1)), null);
  assert.equal(asComparisonSnapshot(null), null);
  assert.equal(asComparisonSnapshot("x"), null);
});

test("the WhatsApp message names each unit and its price; the link follows it", () => {
  const units = [
    { label: "B1 · 101", project: "ريفان", price: 5_000_000, currency: "EGP" as const },
    { label: "V-7", project: "الساحل", price: 250_000, currency: "USD" as const },
  ];
  assert.equal(
    comparisonMessage(units),
    ["مقارنة بين وحدتين:", `• B1 · 101، ريفان: ${formatMoney(5_000_000, "ar", "EGP")}`, `• V-7، الساحل: ${formatMoney(250_000, "ar", "USD")}`, "التفاصيل وخطط السداد على الرابط:"].join("\n"),
  );
  assert.match(comparisonUrl("abc"), /\/c\/abc$/);
});
```

In `src/lib/sales/offer-token.test.ts`, extend the import with `isComparisonToken, newComparisonToken` and append:

```ts
test("a comparison's link uses the same kind of token", () => {
  const t = newComparisonToken();
  assert.equal(isComparisonToken(t), true);
  assert.equal(Buffer.from(t, "base64url").length, 24);
  assert.equal(isComparisonToken("short"), false);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --test src/lib/sales/comparison.test.ts src/lib/sales/offer-token.test.ts`
Expected: FAIL (`./comparison` not found; the aliases don't exist).

- [ ] **Step 3: Token aliases**

Append to `src/lib/sales/offer-token.ts`:

```ts
/** A comparison's link /c/[token] uses the same kind of token: 24 random bytes, base64url. */
export const newComparisonToken = newOfferToken;
export const isComparisonToken = isOfferToken;
```

- [ ] **Step 4: The rules**

```ts
// src/lib/sales/comparison.ts
import { paymentBreakdown } from "@/lib/catalog/payment";
import { UNITS_NOUN, countAr, formatMoney } from "@/lib/format";
import type { Currency, SubType } from "@/lib/property";
import { SITE_URL } from "@/lib/site";
import { planLabel, type SalesPlan } from "./budget";

// Comparisons (spec 5.5; phase-4 decision 6) as pure rules, so they are tested: which unit ids a tray
// or an address may hold, each plan's figures (the calculator's own math, custom schedules included),
// the snapshot a comparison stores, and the WhatsApp message. A comparison freezes its figures when it
// is made; the client's page reads only each unit's availability live.

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;
const ID = /^[a-z0-9]{10,40}$/i;

/** Unit ids as an address or the tray give them ("a,b", or repeated): valid ids, each once, at most four. */
export function readUnitIds(raw: string | string[] | null | undefined): string[] {
  const parts = (Array.isArray(raw) ? raw : [raw ?? ""]).flatMap((s) => s.split(","));
  const ids: string[] = [];
  for (const part of parts) {
    const id = part.trim();
    if (ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, COMPARE_MAX);
}

/** The tray as the browser stores it (a JSON list of ids), by the same rule. Anything unreadable is an empty tray. */
export function parseTray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? readUnitIds(value.filter((x): x is string => typeof x === "string")) : [];
  } catch {
    return [];
  }
}

/** Puts a unit in the tray or takes it out. A fifth unit is refused (`full`) and the tray stays as it was. */
export function toggleTray(ids: string[], id: string): { ids: string[]; full: boolean } {
  if (ids.includes(id)) return { ids: ids.filter((x) => x !== id), full: false };
  if (ids.length >= COMPARE_MAX) return { ids, full: true };
  return { ids: [...ids, id], full: false };
}

/** One plan of a unit, as compared: the first payment and, with installments, the monthly figure (an average on a custom schedule). */
export type ComparisonPlan = { name: string; cash: boolean; custom: boolean; down: number; monthly: number | null; years: number };

/** One unit as a comparison freezes it. */
export type ComparisonUnit = {
  id: string;
  /** Building, then number: "B1 · 101". */
  label: string;
  project: string;
  typeCode: string;
  typeName: string | null;
  subType: SubType;
  bedrooms: number | null;
  floor: number | null;
  view: string | null;
  buaM2: number;
  gardenM2: number | null;
  roofM2: number | null;
  deliveryYear: number;
  /** The unit's price in its project's currency. */
  price: number;
  currency: Currency;
  plans: ComparisonPlan[];
};

export const COMPARISON_SNAPSHOT_VERSION = 1;

/** Everything a comparison shows, as of when it was made (Comparison.snapshot). */
export type ComparisonSnapshot = {
  v: typeof COMPARISON_SNAPSHOT_VERSION;
  developer: { nameAr: string; logoUrl: string | null; hotline: string | null };
  salesperson: { nameAr: string; phone: string; whatsapp: string | null; email: string | null };
  units: ComparisonUnit[];
};

/** Each plan's figures on this price, from catalog/payment.ts (the calculator and offers use the same), whole pounds or dollars. */
export function planFigures(price: number, plans: SalesPlan[]): ComparisonPlan[] {
  return plans.map((p) => {
    const b = paymentBreakdown(price, p);
    return {
      name: planLabel(p),
      cash: b.cash,
      custom: b.custom,
      down: Math.round(b.down),
      monthly: b.cash || b.installmentsTotal <= 0 ? null : Math.round(b.monthly),
      years: p.years,
    };
  });
}

/** A stored snapshot, or null when it isn't one this code can read. */
export function asComparisonSnapshot(json: unknown): ComparisonSnapshot | null {
  if (!json || typeof json !== "object") return null;
  const s = json as Partial<ComparisonSnapshot>;
  if (s.v !== COMPARISON_SNAPSHOT_VERSION || !Array.isArray(s.units) || s.units.length < COMPARE_MIN || !s.developer || !s.salesperson) return null;
  return s as ComparisonSnapshot;
}

/** The client's link to a comparison. */
export const comparisonUrl = (token: string) => `${SITE_URL}/c/${token}`;

/** The WhatsApp message: each unit and its price. The link goes on its own line after it (share.ts whatsappShareUrl). */
export function comparisonMessage(units: Pick<ComparisonUnit, "label" | "project" | "price" | "currency">[]): string {
  return [
    `مقارنة بين ${countAr(units.length, UNITS_NOUN)}:`,
    ...units.map((u) => `• ${u.label}، ${u.project}: ${formatMoney(u.price, "ar", u.currency)}`),
    "التفاصيل وخطط السداد على الرابط:",
  ].join("\n");
}
```

- [ ] **Step 5: Run the tests**

Run: `node --import tsx --test src/lib/sales/comparison.test.ts src/lib/sales/offer-token.test.ts`
Expected: PASS. If the stepped-plan case fails because `paymentBreakdown` rejects those steps, use the sample schedule from `src/lib/catalog/payment.test.ts` instead; the assertion (same figures as `paymentBreakdown`) stays.

- [ ] **Step 6: Commit**

```bash
git add src/lib/sales/comparison.ts src/lib/sales/comparison.test.ts src/lib/sales/offer-token.ts src/lib/sales/offer-token.test.ts
git commit -m "Comparison rules: 2 to 4 unit ids, the tray, each plan's first payment and monthly figure (custom schedules too), the snapshot, the WhatsApp message"
```

---

### Task 13: The comparison service

**Files:**
- Create: `src/lib/sales/comparison-service.ts`

- [ ] **Step 1: The service**

```ts
// src/lib/sales/comparison-service.ts
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { logActivity } from "./activity-log";
import { plansForType } from "./budget";
import { pickClient } from "./client-service";
import { canSeeClient, type ClientActor } from "./clients";
import { COMPARE_MIN, COMPARISON_SNAPSHOT_VERSION, asComparisonSnapshot, planFigures, type ComparisonSnapshot, type ComparisonUnit } from "./comparison";
import { TX_OPTIONS } from "./hold-service";
import { salesPlans } from "./inventory";
import { unitLabel } from "./labels";
import { isComparisonToken, newComparisonToken } from "./offer-token";
import { salesComparisonWhere, salesUnitWhere } from "./scope";

// Comparisons (spec 5.5; phase-4 decision 6). Units come only from the salesperson's developer's Sales
// inventory (scope.ts salesUnitWhere): another company's unit id simply drops out. A comparison stores
// a snapshot of its units' figures; the client's page reads each unit's availability live, never its
// price. With a client, making it and sending it on WhatsApp write lines on the client's file.

export type ComparisonResult = { ok: true; id: string } | { ok: false; message: string };
const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));

/** The units as a comparison shows them now, in the order asked. Ids outside the developer's Sales inventory drop out. */
export async function comparisonUnits(me: ClientActor, unitIds: string[]): Promise<ComparisonUnit[]> {
  if (!unitIds.length) return [];
  const units = await db.unit.findMany({
    where: { id: { in: unitIds }, ...salesUnitWhere(me.developerId) },
    select: {
      id: true,
      building: true,
      unitNumber: true,
      floor: true,
      view: true,
      price: true,
      typologyId: true,
      typology: {
        select: {
          code: true,
          nameAr: true,
          subType: true,
          bedrooms: true,
          buaM2: true,
          gardenM2: true,
          roofM2: true,
          priceFrom: true,
          projectId: true,
          project: { select: { nameAr: true, currency: true, deliveryDate: true } },
        },
      },
    },
  });
  const plans = await salesPlans(me.developerId, [...new Set(units.map((u) => u.typology.projectId))]);
  const byId = new Map(units.map((u) => [u.id, u]));
  return unitIds.flatMap((id): ComparisonUnit[] => {
    const u = byId.get(id);
    if (!u) return [];
    const t = u.typology;
    // A unit in Sales always has a price, its own or its type's starting price (scope.ts).
    const price = Number(u.price ?? t.priceFrom);
    return [
      {
        id: u.id,
        label: unitLabel(u),
        project: t.project.nameAr,
        typeCode: t.code,
        typeName: t.nameAr,
        subType: t.subType,
        bedrooms: t.bedrooms,
        floor: u.floor,
        view: u.view,
        buaM2: Number(t.buaM2),
        gardenM2: dec(t.gardenM2),
        roofM2: dec(t.roofM2),
        deliveryYear: t.project.deliveryDate.getUTCFullYear(),
        price,
        currency: t.project.currency,
        plans: planFigures(price, plansForType(plans.get(t.projectId) ?? [], u.typologyId)),
      },
    ];
  });
}

/** Makes a comparison of 2 to 4 of the developer's units, optionally for one of the salesperson's clients. */
export async function createComparison(me: ClientActor, input: { unitIds: string[]; clientId: string | null }): Promise<ComparisonResult> {
  const units = await comparisonUnits(me, input.unitIds);
  if (units.length < COMPARE_MIN) return { ok: false, message: "اختار وحدتين على الأقل من مخزون شركتك" };
  const account = await db.salesAccount.findFirst({
    where: { id: me.id, developerId: me.developerId, status: "ACTIVE" },
    select: { nameAr: true, phone: true, whatsapp: true, email: true, developer: { select: { nameAr: true, logoUrl: true, hotline: true } } },
  });
  if (!account) return { ok: false, message: "حسابك اتوقف. كلّم الشركة" };
  const { developer, ...salesperson } = account;
  const snapshot: ComparisonSnapshot = { v: COMPARISON_SNAPSHOT_VERSION, developer, salesperson, units };
  return db.$transaction(async (tx): Promise<ComparisonResult> => {
    let clientId: string | null = null;
    if (input.clientId) {
      const picked = await pickClient(tx, me, { id: input.clientId });
      if (!picked.ok) return picked;
      clientId = picked.client.id;
    }
    const comparison = await tx.comparison.create({
      data: {
        token: newComparisonToken(),
        developerId: me.developerId,
        salesAccountId: me.id,
        clientId,
        unitIds: units.map((u) => u.id),
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    if (clientId) await logActivity(tx, me.developerId, [{ clientId, salesAccountId: me.id, refId: comparison.id, event: { type: "COMPARISON_CREATED", units: units.length } }]);
    return { ok: true, id: comparison.id };
  }, TX_OPTIONS);
}

/** One comparison for its salesperson or a team lead, with the client when `me` may see that client. Null otherwise. */
export async function loadComparison(me: ClientActor, id: string) {
  const row = await db.comparison.findFirst({
    where: { id, ...salesComparisonWhere(me) },
    select: {
      id: true,
      token: true,
      createdAt: true,
      sharedAt: true,
      salesAccountId: true,
      snapshot: true,
      salesAccount: { select: { nameAr: true } },
      client: { select: { id: true, name: true, phone: true, ownerId: true, developerId: true } },
    },
  });
  const snap = row && asComparisonSnapshot(row.snapshot);
  if (!row || !snap) return null;
  // A client transferred since to someone `me` can't follow is not shown.
  const client = row.client && canSeeClient(me, row.client) ? { id: row.client.id, name: row.client.name, phone: row.client.phone } : null;
  return { id: row.id, token: row.token, createdAt: row.createdAt, sharedAt: row.sharedAt, mine: row.salesAccountId === me.id, owner: row.salesAccount.nameAr, client, snap };
}

/** My latest comparisons, for the compare page. */
export async function myComparisons(me: ClientActor, take = 10) {
  const rows = await db.comparison.findMany({
    where: { ...salesComparisonWhere(me), salesAccountId: me.id },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, snapshot: true, client: { select: { name: true } } },
  });
  return rows.flatMap((r) => {
    const snap = asComparisonSnapshot(r.snapshot);
    return snap ? [{ id: r.id, createdAt: r.createdAt, client: r.client?.name ?? null, units: snap.units.map((u) => u.label) }] : [];
  });
}

/** Its salesperson opened WhatsApp with it: noted once, and on the client's file when a client is attached. */
export async function recordComparisonShare(me: ClientActor, id: string, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const row = await tx.comparison.findFirst({ where: { id, ...salesComparisonWhere(me), salesAccountId: me.id }, select: { id: true, clientId: true, unitIds: true } });
    if (!row) return;
    const { count } = await tx.comparison.updateMany({ where: { id: row.id, sharedAt: null }, data: { sharedAt: now } });
    if (count && row.clientId) {
      await logActivity(tx, me.developerId, [{ clientId: row.clientId, salesAccountId: me.id, refId: row.id, event: { type: "COMPARISON_SHARED", units: row.unitIds.length } }]);
    }
  }, TX_OPTIONS);
}

/** What the client's page gets: the snapshot without unit ids, and whether each unit is still for sale. */
export type PublicComparison = {
  createdAt: Date;
  snap: Omit<ComparisonSnapshot, "units">;
  units: (Omit<ComparisonUnit, "id"> & { available: boolean })[];
};

/** The comparison behind a client's link. Live state only: which units are still AVAILABLE, never their prices now. */
export async function loadPublicComparison(token: string): Promise<PublicComparison | null> {
  if (!isComparisonToken(token)) return null;
  const row = await db.comparison.findUnique({ where: { token }, select: { createdAt: true, developerId: true, snapshot: true } });
  const snap = row && asComparisonSnapshot(row.snapshot);
  if (!row || !snap) return null;
  const ids = snap.units.map((u) => u.id);
  // A unit sold, reserved, deleted or out of its developer's Sales inventory is no longer available.
  const open = new Set(
    (await db.unit.findMany({ where: { id: { in: ids }, availability: "AVAILABLE", ...salesUnitWhere(row.developerId) }, select: { id: true } })).map((u) => u.id),
  );
  const { units, ...rest } = snap;
  return { createdAt: row.createdAt, snap: rest, units: units.map(({ id, ...u }) => ({ ...u, available: open.has(id) })) };
}
```

- [ ] **Step 2: Type-check, lint, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean. (`comparison-service` imports `inventory.ts`, which imports a type from `components/sales/marked-plan`; type-only, fine on the server.)

```bash
git add src/lib/sales/comparison-service.ts
git commit -m "Comparison service: units from the developer's inventory, a frozen snapshot, an optional client with its lines, the share noted once, the client's read with live availability only"
```

---

### Task 14: The compare tray on the unit page and the search results

**Files:**
- Create: `src/components/sales/compare-tray.tsx`
- Modify: `src/components/sales/unit-results.tsx`, `src/app/sales/page.tsx`, `src/app/sales/units/[id]/page.tsx`, `src/components/sales/sales-nav.tsx`, `src/components/sales/sales-shell.tsx`

Load the design skills first.

- [ ] **Step 1: The tray**

```tsx
// src/components/sales/compare-tray.tsx
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, Plus } from "@phosphor-icons/react";
import { UNITS_NOUN, countAr } from "@/lib/format";
import { COMPARE_MAX, COMPARE_MIN, parseTray, toggleTray } from "@/lib/sales/comparison";

// The units a salesperson picked to compare (phase-4 decision 6), kept in this browser under their own
// account's key. Every storage call is wrapped: with storage blocked (a private window, a locked-down
// phone) the tray lives in memory for this visit, and the pages work the same.

const PREFIX = "aqar-sales-compare:";
const EMPTY: string[] = [];
const memory = new Map<string, string>();
const cache = new Map<string, { raw: string; ids: string[] }>();
const listeners = new Set<() => void>();

function readRaw(owner: string): string {
  const kept = memory.get(owner);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(PREFIX + owner) ?? "[]";
  } catch {
    return "[]";
  }
}

/** The same array while the tray hasn't changed, as useSyncExternalStore needs. */
function snapshot(owner: string): string[] {
  const raw = readRaw(owner);
  const hit = cache.get(owner);
  if (hit?.raw === raw) return hit.ids;
  const ids = parseTray(raw);
  cache.set(owner, { raw, ids });
  return ids;
}

function write(owner: string, ids: string[]) {
  const raw = JSON.stringify(ids);
  memory.set(owner, raw);
  try {
    window.localStorage.setItem(PREFIX + owner, raw);
  } catch {
    // Storage blocked or full: the tray stays in memory for this visit.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  // Another tab changed a tray: read storage again.
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(PREFIX)) {
      memory.clear();
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

function useTray(owner: string) {
  return useSyncExternalStore(subscribe, () => snapshot(owner), () => EMPTY);
}

/** «إضافة للمقارنة»: puts the unit in the tray or takes it out. `compact`: an icon button for a results row. */
export function CompareToggle({ owner, unitId, label, compact = false }: { owner: string; unitId: string; label: string; compact?: boolean }) {
  const ids = useTray(owner);
  const [note, setNote] = useState("");
  const inTray = ids.includes(unitId);
  const toggle = () => {
    const next = toggleTray(ids, unitId);
    setNote(next.full ? `المقارنة فيها ${countAr(COMPARE_MAX, UNITS_NOUN)}، شيل واحدة الأول` : "");
    if (!next.full) write(owner, next.ids);
  };
  const status = (
    <span role="status" aria-live="polite" className="text-xs text-red-700 empty:hidden dark:text-red-300">
      {note}
    </span>
  );
  if (compact) {
    return (
      <span className="flex flex-col items-center">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={inTray}
          className={`press inline-flex size-11 shrink-0 items-center justify-center rounded-full border ${inTray ? "border-brand bg-brand text-white" : "border-line-strong text-body hover:border-brand"}`}
        >
          {inTray ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
          <span className="sr-only">
            {inTray ? "شيل" : "ضيف"} <bdi dir="ltr">{label}</bdi> {inTray ? "من المقارنة" : "للمقارنة"}
          </span>
        </button>
        {status}
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1">
      <button type="button" onClick={toggle} aria-pressed={inTray} className={`press min-h-11 sm:min-h-9 ${inTray ? "admin-btn" : "admin-btn-ghost"}`}>
        {inTray ? (
          <>
            <Check size={18} aria-hidden="true" /> في المقارنة
          </>
        ) : (
          <>
            <Plus size={18} aria-hidden="true" /> إضافة للمقارنة
          </>
        )}
      </button>
      {status}
    </span>
  );
}

/** The bar at the bottom of every Sales page while the tray holds units: how many, «قارن» from two, and «مسح». */
export function CompareTray({ owner }: { owner: string }) {
  const ids = useTray(owner);
  const pathname = usePathname();
  if (!ids.length || pathname === "/sales/compare") return null;
  const ready = ids.length >= COMPARE_MIN;
  return (
    <>
      {/* Room for the bar, so it never covers the end of the page. */}
      <div aria-hidden="true" className="h-24" />
      <div role="region" aria-label="المقارنة" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ground/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <p className="m-0 text-sm">
            {countAr(ids.length, UNITS_NOUN)} للمقارنة
            {!ready && <span className="text-muted"> · ضيف وحدة كمان</span>}
          </p>
          <div className="ms-auto flex gap-2">
            <button type="button" onClick={() => write(owner, [])} className="press admin-btn-ghost min-h-11 sm:min-h-9">
              مسح
            </button>
            {ready ? (
              <Link href={`/sales/compare?u=${ids.join(",")}`} className="press admin-btn min-h-11 sm:min-h-9">
                قارن
              </Link>
            ) : (
              <span aria-disabled="true" className="admin-btn min-h-11 cursor-not-allowed opacity-50 sm:min-h-9">
                قارن
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** On the compare page: takes one unit out of the tray and out of the comparison shown. */
export function RemoveFromCompare({ owner, unitId, label, rest }: { owner: string; unitId: string; label: string; rest: string[] }) {
  const ids = useTray(owner);
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        write(owner, ids.filter((x) => x !== unitId));
        router.replace(rest.length ? `/sales/compare?u=${rest.join(",")}` : "/sales/compare");
      }}
      className="press admin-btn-ghost min-h-11 sm:min-h-9"
    >
      شيل <span className="sr-only"><bdi dir="ltr">{label}</bdi> من المقارنة</span>
    </button>
  );
}

/** Once a comparison is made from the tray, the tray starts empty again. */
export function ClearTray({ owner }: { owner: string }) {
  useEffect(() => write(owner, []), [owner]);
  return null;
}
```

- [ ] **Step 2: The unit page**

`src/app/sales/units/[id]/page.tsx`: `import { CompareToggle } from "@/components/sales/compare-tray";` and replace the «قريبًا» placeholder `<span …>إضافة للمقارنة<span className="admin-badge">قريبًا</span></span>` with:

```tsx
              <CompareToggle owner={me.id} unitId={unit.id} label={unit.label} />
```

- [ ] **Step 3: The search results**

`src/components/sales/unit-results.tsx`: add `owner: string` to the props (`import { CompareToggle } from "./compare-tray";`). In the column-head `<li>`, wrap the existing spans so the head lines up with rows that end in the button:

```tsx
      <li aria-hidden="true" className="hidden border-b border-line pb-2.5 md:flex md:items-end md:gap-2">
        <span className={`grid flex-1 gap-3 px-3 text-xs font-semibold text-muted lg:gap-4 ${COLS}`}>
          {/* the seven existing <span>s, unchanged */}
        </span>
        <span className="w-11 shrink-0" />
      </li>
```

and each row:

```tsx
        <li key={r.id} className="flex items-start gap-2 border-b border-divider last:border-0 md:items-center">
          <Link
            href={`/sales/units/${r.id}`}
            className={`-mx-3 flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl px-3 py-3.5 no-underline transition-colors hover:bg-ground md:mx-0 md:grid md:items-center md:gap-3 lg:gap-4 ${COLS} ${r.state === "SOLD" ? "text-muted" : "text-ink"}`}
          >
            {/* the link's existing children, unchanged */}
          </Link>
          {/* Beside the link, never inside it. Only units a client could still take. */}
          <span className="shrink-0 pt-3 md:pt-0">
            {(r.state === "AVAILABLE" || r.state === "HELD") && <CompareToggle owner={owner} unitId={r.id} label={r.label} compact />}
          </span>
        </li>
```

(keep `-mx-3 … md:mx-0` on the link as it is; the row's `li` no longer carries the grid). In `src/app/sales/page.tsx` pass `owner={me.id}` to `<UnitResults …>`.

- [ ] **Step 4: The menu link and the bar**

`src/components/sales/sales-nav.tsx`, `LINKS`, after «عروضي»:

```ts
  // A comparison's page belongs to the compare page.
  { href: "/sales/compare", label: "المقارنة", also: "/sales/comparisons/" },
```

`src/components/sales/sales-shell.tsx`: `import { CompareTray } from "@/components/sales/compare-tray";` and render `<CompareTray owner={me.id} />` right after `</main>`.

- [ ] **Step 5: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

On `next dev`: «إضافة للمقارنة» on a unit page turns into «في المقارنة» and the bar shows «وحدة للمقارنة · ضيف وحدة كمان»; the ＋ in two search rows makes «٣ وحدات للمقارنة» and «قارن» links to `/sales/compare?u=…`; a fifth unit says «المقارنة فيها ٤ وحدات، شيل واحدة الأول»; «مسح» empties it; another tab follows. In the browser's devtools, block site storage (or run `Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked") } })` before the page script in a fresh tab) and check the tray still works for the visit with no console error. Sold and reserved rows have no button. 360 px: the ＋ is 44 px and doesn't push the row sideways; the bar wraps and doesn't cover the last row.

```bash
git add src/components/sales/compare-tray.tsx src/components/sales/unit-results.tsx src/app/sales/page.tsx "src/app/sales/units/[id]/page.tsx" src/components/sales/sales-nav.tsx src/components/sales/sales-shell.tsx
git commit -m "Sales compare tray: «إضافة للمقارنة» on the unit page and in the results, kept in the browser (memory when storage is blocked), a bar to compare 2 to 4 units"
```

---

### Task 15: Sales comparison screens

**Files:**
- Create: `src/components/comparison/comparison-table.tsx`, `src/app/sales/comparison-actions.ts`, `src/app/sales/compare/page.tsx`, `src/app/sales/comparisons/[id]/page.tsx`, `src/components/sales/comparison-share.tsx`

Load the design skills first.

- [ ] **Step 1: The table (Sales and the client's page)**

```tsx
// src/components/comparison/comparison-table.tsx
import type { CSSProperties, ReactNode } from "react";
import { Money } from "@/components/sales/money";
import type { ComparisonPlan, ComparisonUnit } from "@/lib/sales/comparison";
import { floorLabel, subTypeSingular, viewLabel } from "@/lib/sales/labels";

/** A unit as the table shows it: from a snapshot (without its id on the client's page), with its live availability there. */
export type TableUnit = Omit<ComparisonUnit, "id"> & { available?: boolean };

/** Areas can have a fraction (112.5 م²); Western digits, as prices are written. */
const area = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 1 });
const m2 = (v: number | null) =>
  v ? (
    <>
      <bdi dir="ltr">{area.format(v)}</bdi> م²
    </>
  ) : (
    "—"
  );
/** The pinned row names need an opaque background: the panel's own colour (surface over ground). */
const PINNED: CSSProperties = { background: "linear-gradient(var(--color-surface), var(--color-surface)), var(--color-ground)" };

function Plans({ plans, currency }: { plans: ComparisonPlan[]; currency: TableUnit["currency"] }) {
  if (!plans.length) return <span className="text-muted">مفيش خطط سارية</span>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {plans.map((p, i) => (
        <li key={i} className="flex flex-col gap-0.5">
          <span className="text-xs text-muted">{p.name}</span>
          {p.cash ? (
            <span>
              كاش <Money value={p.down} currency={currency} />
            </span>
          ) : (
            <>
              <span>
                مقدم <Money value={p.down} currency={currency} />
              </span>
              {p.monthly !== null && (
                <span>
                  {p.custom ? "متوسط شهري" : "شهري"} <Money value={p.monthly} currency={currency} />
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Units side by side, phone first: a column per unit, a row per figure, the row names pinned. On a narrow
 * screen the table scrolls sideways inside its own frame; the page itself never does. `head` adds
 * something under a unit's name (the compare page's «شيل»).
 */
export function ComparisonTable<U extends TableUnit>({ units, head }: { units: U[]; head?: (unit: U) => ReactNode }) {
  const rows: [string, (u: U) => ReactNode][] = [
    ["المشروع", (u) => u.project],
    [
      "النموذج",
      (u) => (
        <>
          <bdi dir="ltr">{u.typeCode}</bdi> · {u.typeName ?? subTypeSingular(u.subType)}
        </>
      ),
    ],
    ["الغرف", (u) => (u.bedrooms === null ? "—" : <bdi dir="ltr">{u.bedrooms}</bdi>)],
    ["الدور", (u) => <bdi>{floorLabel(u.floor)}</bdi>],
    ["المساحة", (u) => m2(u.buaM2)],
  ];
  if (units.some((u) => u.gardenM2)) rows.push(["الحديقة", (u) => m2(u.gardenM2)]);
  if (units.some((u) => u.roofM2)) rows.push(["الروف", (u) => m2(u.roofM2)]);
  rows.push(
    ["الإطلالة", (u) => (u.view ? viewLabel(u.view) : "—")],
    ["التسليم", (u) => <bdi dir="ltr">{u.deliveryYear}</bdi>],
    [
      "السعر",
      (u) => (
        <span className="font-display text-base font-medium">
          <Money value={u.price} currency={u.currency} />
        </span>
      ),
    ],
    ["سعر المتر", (u) => (u.buaM2 > 0 ? <Money value={u.price / u.buaM2} currency={u.currency} /> : "—")],
    ["خطط السداد", (u) => <Plans plans={u.plans} currency={u.currency} />],
  );
  return (
    <div role="region" aria-label="جدول المقارنة" tabIndex={0} className="overflow-x-auto rounded-xl">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <td style={PINNED} className="sticky start-0 z-10 w-24 border-b border-line" />
            {units.map((u, i) => (
              <th key={i} scope="col" className="min-w-[9.5rem] border-b border-line px-3 pb-3 text-start align-bottom font-normal">
                <span className="flex flex-col items-start gap-1.5">
                  <bdi dir="ltr" className="font-semibold text-ink">
                    {u.label}
                  </bdi>
                  {u.available === false && (
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-muted ring-1 ring-inset ring-line-strong">الوحدة دي مبقتش متاحة</span>
                  )}
                  {head?.(u)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, cell]) => (
            <tr key={label}>
              <th scope="row" style={PINNED} className="sticky start-0 z-10 w-24 border-b border-divider py-3 pe-3 text-start align-top text-xs font-normal text-muted">
                {label}
              </th>
              {units.map((u, i) => (
                <td key={i} className={`border-b border-divider px-3 py-3 align-top tabular-nums ${u.available === false ? "text-muted" : ""}`}>
                  {cell(u)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: The actions**

```ts
// src/app/sales/comparison-actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FormReader, type FormState } from "@/lib/admin/form";
import { withinRate } from "@/lib/throttle";
import type { ClientActor } from "@/lib/sales/clients";
import { COMPARE_MIN, readUnitIds } from "@/lib/sales/comparison";
import { createComparison, recordComparisonShare } from "@/lib/sales/comparison-service";
import { requireSales, type SalesUser } from "@/lib/sales/session";

const actor = (me: SalesUser): ClientActor => ({ id: me.id, role: me.role, developerId: me.developer.id });
/** Comparisons one salesperson may make in an hour (decision 6: creation is rate-limited). */
const COMPARISONS_PER_HOUR = 30;

/** Makes the comparison of the units on the page, optionally for one of my clients; then its share screen. */
export async function createComparisonAction(_: FormState, data: FormData): Promise<FormState> {
  const me = await requireSales();
  const f = new FormReader(data);
  const unitIds = readUnitIds(f.raw("units"));
  const typedClient = f.raw("clientId");
  const clientId = typedClient ? f.id("clientId") : null;
  if (typedClient && !clientId) f.errors.clientId = "اختار العميل من القايمة";
  if (!f.ok) return f.result();
  if (unitIds.length < COMPARE_MIN) return { ok: false, message: "اختار من وحدتين لـ ٤ وحدات" };
  if (!(await withinRate(`comparison:${me.id}`, COMPARISONS_PER_HOUR, 60))) {
    return { ok: false, message: `عملت ${COMPARISONS_PER_HOUR} مقارنة في الساعة دي. جرّب بعد شوية` };
  }
  const result = await createComparison(actor(me), { unitIds, clientId });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/sales", "layout");
  redirect(`/sales/comparisons/${result.id}?new=1`);
}

/** Called when the salesperson opens WhatsApp with the comparison. */
export async function recordComparisonShareAction(id: string): Promise<void> {
  const me = await requireSales();
  if (typeof id !== "string" || !/^[a-z0-9]{10,40}$/i.test(id)) return;
  await recordComparisonShare(actor(me), id);
  revalidatePath(`/sales/comparisons/${id}`);
}
```

- [ ] **Step 3: The compare page**

```tsx
// src/app/sales/compare/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { Panel } from "@/components/admin/fields";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { createComparisonAction } from "@/app/sales/comparison-actions";
import { RemoveFromCompare } from "@/components/sales/compare-tray";
import { Field, SALES_INPUT, describedBy } from "@/components/sales/field";
import { SalesShell } from "@/components/sales/sales-shell";
import { UNITS_NOUN, countAr, formatDateAr } from "@/lib/format";
import { myClientOptions } from "@/lib/sales/client-service";
import { COMPARE_MIN, readUnitIds } from "@/lib/sales/comparison";
import { comparisonUnits, myComparisons } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";

export const metadata: Metadata = { title: "المقارنة" };

// The units in the address (?u=a,b,c, built by the tray) side by side at today's figures, and a button
// that freezes them into a link for the client. Another company's unit id drops out.
export default async function SalesComparePage({ searchParams }: PageProps<"/sales/compare">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const asked = readUnitIds((await searchParams).u);
  const [units, clients, recent] = await Promise.all([comparisonUnits(actor, asked), myClientOptions(actor), myComparisons(actor)]);
  const ids = units.map((u) => u.id);
  return (
    <SalesShell me={me} title="المقارنة">
      {units.length < asked.length && <p className="admin-panel m-0 text-sm">فيه وحدات مش في مخزون شركتك أو اتشالت، فمش ظاهرة هنا.</p>}
      {units.length >= COMPARE_MIN ? (
        <>
          <section aria-labelledby="compare-title" className="admin-panel flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="compare-title" className="font-display text-xl">
                {countAr(units.length, UNITS_NOUN)} جنب بعض
              </h2>
              <p className="m-0 text-sm text-pretty text-muted">أسعار وخطط النهارده. لما تعمل الرابط بتتحفظ زي ما هي، والعميل بيشوف لو وحدة مبقتش متاحة.</p>
            </div>
            <ComparisonTable units={units} head={(u) => <RemoveFromCompare owner={me.id} unitId={u.id} label={u.label} rest={ids.filter((x) => x !== u.id)} />} />
          </section>
          <section aria-labelledby="link-title" className="admin-panel flex max-w-3xl flex-col gap-4">
            <h2 id="link-title" tabIndex={-1} className="font-display text-xl">
              رابط للعميل
            </h2>
            <AdminForm action={createComparisonAction} submitLabel="اعمل رابط المقارنة" pendingLabel="بنجهّز الرابط…" submitClassName="press admin-btn min-h-11 justify-center sm:min-h-0">
              <input type="hidden" name="units" value={ids.join(",")} />
              <Field name="clientId" id="compare-client" label="العميل (اختياري)" hint="لو اخترت عميل، المقارنة وإرسالها بيتسجّلوا في ملفه.">
                <select id="compare-client" name="clientId" defaultValue="" aria-describedby={describedBy("compare-client")} className={SALES_INPUT}>
                  <option value="">من غير عميل</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.phone ? `${c.name} · \u2068${c.phone}\u2069` : c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </AdminForm>
          </section>
        </>
      ) : (
        <p className="admin-panel m-0 text-sm leading-relaxed text-pretty">
          اختار من وحدتين لـ ٤ وحدات: اضغط «إضافة للمقارنة» في صفحة الوحدة، أو ＋ جنب الوحدة في <Link href="/sales">المخزون</Link>، وبعدين «قارن».
        </p>
      )}
      {recent.length > 0 && (
        <Panel title="آخر مقارناتي">
          <ul className="m-0 flex list-none flex-col p-0">
            {recent.map((c) => (
              <li key={c.id} className="border-b border-divider py-3 first:pt-0 last:border-0 last:pb-0">
                <Link href={`/sales/comparisons/${c.id}`} className="inline-flex min-h-11 flex-wrap items-center gap-x-2 no-underline hover:underline sm:min-h-0">
                  <span className="font-medium text-ink">
                    {c.units.map((label, i) => (
                      <span key={i}>
                        {i > 0 && "، "}
                        <bdi dir="ltr">{label}</bdi>
                      </span>
                    ))}
                  </span>
                  <span className="text-sm text-muted">
                    {c.client ? <bdi>{c.client}</bdi> : "من غير عميل"} · {formatDateAr(c.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </SalesShell>
  );
}
```

- [ ] **Step 4: Sharing**

```tsx
// src/components/sales/comparison-share.tsx
"use client";

import { useRef, useState } from "react";
import { Check, Copy, WhatsappLogo } from "@phosphor-icons/react";
import { recordComparisonShareAction } from "@/app/sales/comparison-actions";

// The offer share panel's buttons (share-panel.tsx), for a comparison: WhatsApp with a ready message
// (to the client's number when there is one), the link to copy, and the page itself.
const button =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink no-underline hover:border-brand hover:text-ink sm:min-h-10 sm:justify-start";

export function ComparisonShare({ id, url, whatsappUrl, toClient }: { id: string; url: string; whatsappUrl: string; toClient: boolean }) {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const link = useRef<HTMLInputElement>(null);
  const copy = () => {
    setNote("");
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      },
      () => {
        link.current?.select();
        setNote("انسخ الرابط من الخانة.");
      },
    );
  };
  return (
    <section aria-labelledby="share-title" className="admin-panel flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="share-title" className="font-display text-xl">
          ابعت المقارنة
        </h2>
        <p className="m-0 text-sm text-pretty text-muted">{toClient ? "الواتساب هيفتح على رقم العميل والرسالة جاهزة." : "الرسالة والرابط جاهزين، اختار انت هتبعتهم لمين."}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={button} onClick={() => void recordComparisonShareAction(id)}>
          <WhatsappLogo size={20} weight="fill" aria-hidden="true" /> واتساب
          <span className="sr-only">(بتفتح برّه الصفحة)</span>
        </a>
        <a href={url} target="_blank" rel="noopener" className={button}>
          افتح المقارنة <span aria-hidden="true">↗</span>
          <span className="sr-only">(بتفتح في تبويب جديد)</span>
        </a>
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor="comparison-link" className="font-medium text-ink">
          رابط المقارنة
        </label>
        <div className="flex gap-2">
          <input
            ref={link}
            id="comparison-link"
            readOnly
            dir="ltr"
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-describedby="comparison-link-status"
            className="admin-input min-h-11 min-w-0 flex-1 text-base text-muted sm:min-h-10 sm:text-sm"
          />
          <button type="button" onClick={copy} className={`${button} shrink-0`}>
            {copied ? <Check size={20} aria-hidden="true" className="text-brand" /> : <Copy size={20} aria-hidden="true" />}
            <span>{copied ? "اتنسخ" : "نسخ"}</span>
          </button>
        </div>
        <p id="comparison-link-status" role="status" aria-live="polite" className="m-0 text-xs text-muted empty:hidden">
          {copied ? "الرابط اتنسخ ✓" : note}
        </p>
      </div>
    </section>
  );
}
```

- [ ] **Step 5: A comparison's page**

```tsx
// src/app/sales/comparisons/[id]/page.tsx
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { ClearTray } from "@/components/sales/compare-tray";
import { ComparisonShare } from "@/components/sales/comparison-share";
import { SalesShell } from "@/components/sales/sales-shell";
import { UNITS_NOUN, countAr, formatDateTimeAr } from "@/lib/format";
import { comparisonMessage, comparisonUrl } from "@/lib/sales/comparison";
import { loadComparison } from "@/lib/sales/comparison-service";
import { requireSales } from "@/lib/sales/session";
import { whatsappNumber, whatsappShareUrl } from "@/lib/sales/share";

export const metadata: Metadata = { title: "مقارنة" };

// One comparison, for its salesperson or a team lead: the frozen figures and, for its salesperson, the
// WhatsApp button and the link. Comparisons don't expire. Arriving from the compare page (?new=1) empties the tray.
export default async function SalesComparisonPage({ params, searchParams }: PageProps<"/sales/comparisons/[id]">) {
  const me = await requireSales();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const { id } = await params;
  const c = /^[a-z0-9]{10,40}$/i.test(id) ? await loadComparison(actor, id) : null;
  if (!c) notFound();
  const fresh = (await searchParams).new === "1";
  const url = comparisonUrl(c.token);
  const number = whatsappNumber(c.client?.phone);
  const facts: [string, ReactNode][] = [
    ["الوحدات", countAr(c.snap.units.length, UNITS_NOUN)],
    [
      "العميل",
      c.client ? (
        <Link href={`/sales/clients/${c.client.id}`}>
          <bdi>{c.client.name}</bdi>
        </Link>
      ) : (
        "من غير عميل"
      ),
    ],
    ["السيلز", c.mine ? null : c.owner],
    ["اتعملت", formatDateTimeAr(c.createdAt)],
    ["اتبعتت على واتساب", c.sharedAt ? formatDateTimeAr(c.sharedAt) : null],
  ];
  return (
    <SalesShell me={me} title="مقارنة">
      {fresh && <ClearTray owner={me.id} />}
      <Link href="/sales/compare" className="press -mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm sm:min-h-0">
        <span aria-hidden="true">→</span> المقارنة
      </Link>
      <section aria-labelledby="facts-title" className="admin-panel flex flex-col gap-4">
        <h2 id="facts-title" className="font-display text-xl">
          {fresh ? "الرابط جاهز ✓" : "تفاصيل المقارنة"}
        </h2>
        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 text-sm min-[420px]:grid-cols-2 lg:grid-cols-3">
          {facts
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="m-0 font-medium break-words">{value}</dd>
              </div>
            ))}
        </dl>
      </section>
      {c.mine && <ComparisonShare id={c.id} url={url} whatsappUrl={whatsappShareUrl(comparisonMessage(c.snap.units), url, number)} toClient={number !== null} />}
      <section aria-label="الوحدات" className="admin-panel">
        <ComparisonTable units={c.snap.units} />
      </section>
    </SalesShell>
  );
}
```

- [ ] **Step 6: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

On `next dev`: from the tray, «قارن» shows the units side by side with today's figures (the down payment of each plan equals the unit page's calculator); «شيل» drops a unit from the page and the tray; making the link with a client lands on «الرابط جاهز ✓», the tray is empty, and the client's file has «اتعملت مقارنة بين …» (linked); the WhatsApp button's `href` is `https://wa.me/20…?text=…` with the units, prices and the link (read it, don't follow it); tapping it once adds «المقارنة بين … اتبعتت على واتساب» once, and «اتبعتت على واتساب» shows. A 31st comparison in an hour is refused (a scratch loop calling the action, or lower the limit temporarily and put it back). `?u=` with another company's unit id shows the notice and only the developer's units. As an agent, a colleague's comparison id is not found; a lead opens it without the share panel. 360 px: the table scrolls inside its frame with the row names pinned and the page doesn't scroll sideways; 1280 px: up to four columns fit.

```bash
git add src/components/comparison/comparison-table.tsx src/app/sales/comparison-actions.ts src/app/sales/compare/page.tsx "src/app/sales/comparisons/[id]/page.tsx" src/components/sales/comparison-share.tsx
git commit -m "Sales comparisons: 2 to 4 units side by side, a frozen link for the client (optionally on a client's file, rate-limited), WhatsApp with a ready message recorded once"
```

---

### Task 16: The client's comparison page `/c/[token]`

**Files:**
- Create: `src/app/c/[token]/layout.tsx`, `src/app/c/[token]/page.tsx`, `src/app/c/[token]/not-found.tsx`, `src/components/comparison/comparison-document.tsx`, `src/components/comparison/load.ts`
- Modify: `src/proxy.ts`, `next.config.ts`, `src/app/robots.ts`

Load the design skills first. Read `layout.md` (root layouts), `not-found.md`, `instant.md`, `proxy.md` and `01-metadata/robots.md` in `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/`, then `src/app/o/[token]/layout.tsx` and `page.tsx`: this route copies their structure.

- [ ] **Step 1: The loader**

```ts
// src/components/comparison/load.ts
import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { loadPublicComparison } from "@/lib/sales/comparison-service";
import { isComparisonToken } from "@/lib/sales/offer-token";

/** The comparison behind a client's link, read once per request; null for a token that isn't one or an unknown one. */
export const publicComparison = cache(async (token: string) => {
  if (!isComparisonToken(token)) return null;
  await connection();
  return loadPublicComparison(token);
});
```

- [ ] **Step 2: The page's body**

```tsx
// src/components/comparison/comparison-document.tsx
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
  const { snap, units, createdAt } = comparison;
  const s = snap.salesperson;
  const tel = telHref(s.phone);
  const wa = whatsappNumber(s.whatsapp ?? s.phone);
  const hotline = snap.developer.hotline && telHref(snap.developer.hotline) ? snap.developer.hotline : null;
  const gone = units.filter((u) => !u.available).length;
  const made = formatDateAr(createdAt, "long");
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-center gap-4">
        {snap.developer.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- an uploaded logo of unknown size, as on the offer
          <img src={snap.developer.logoUrl} alt={snap.developer.nameAr} className="h-12 w-auto max-w-40 object-contain" />
        )}
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-muted">{snap.developer.nameAr}</p>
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

      <p className="m-0 text-xs leading-relaxed text-pretty text-muted">الأسعار وخطط السداد زي ما كانت يوم {made}، وممكن تتغيّر. اتأكد من السعر الحالي قبل أي قرار أو دفع.</p>

      <section aria-labelledby="contact-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <h2 id="contact-title" className="m-0 font-display text-xl">
          للتواصل
        </h2>
        <p className="m-0 font-medium">{s.nameAr}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          {tel && (
            <a href={tel} className={button}>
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
            الخط الساخن لـ {snap.developer.nameAr}:{" "}
            <a href={telHref(hotline)}>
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
```

- [ ] **Step 3: The route**

```tsx
// src/app/c/[token]/layout.tsx
import type { Metadata } from "next";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import "../../globals.css";

// The site's own faces, self-hosted by the build (as the offer page).
const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic", "latin"], weight: ["400", "500", "600"] });
const alexandria = Alexandria({ variable: "--font-alexandria", subsets: ["arabic", "latin"], weight: ["300", "400", "500"] });

// Every comparison is read from the database per request, and the page waits for it, as /o does.
export const instant = false;

export const metadata: Metadata = {
  title: "مقارنة وحدات · AqarArena",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * A root layout under a dynamic segment needs one value at build time (as /o): "-" is never a token, so
 * it prerenders the not-found page and touches no database; every real link renders when asked for.
 */
export function generateStaticParams() {
  return [{ token: "-" }];
}

// The client's comparison is its own root layout: Arabic, right to left, no site header or footer, and
// always light (no theme switch here).
export default function ComparisonLayout({ children }: LayoutProps<"/c/[token]">) {
  return (
    <html lang="ar" dir="rtl" className={`${plexArabic.variable} ${alexandria.variable} antialiased`}>
      <body className="min-h-dvh bg-ground font-sans leading-relaxed text-ink">{children}</body>
    </html>
  );
}
```

```tsx
// src/app/c/[token]/not-found.tsx
import { LogoMark } from "@/components/brand-mark";

// A wrong link looks like this, rendered by the page itself (see page.tsx), as /o does.
export default function ComparisonNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-[14px] bg-brand text-brass-light">
        <LogoMark className="size-10" />
      </span>
      <h1 className="m-0 font-display text-2xl font-light">الرابط ده مش بيفتح مقارنة</h1>
      <p className="m-0 text-body">ممكن يكون الرابط ناقص. اسأل مسؤول المبيعات اللي بعتهولك.</p>
      <p lang="en" dir="ltr" className="m-0 text-sm text-muted">
        This link doesn&apos;t open a comparison. Please ask your sales contact.
      </p>
    </main>
  );
}
```

```tsx
// src/app/c/[token]/page.tsx
import { ComparisonDocument } from "@/components/comparison/comparison-document";
import { publicComparison } from "@/components/comparison/load";
import ComparisonNotFound from "./not-found";

// The client's comparison (spec 5.5). The token is the only key: 24 random bytes. An unknown token gets
// the not-found page rendered here rather than through notFound(), for the reason /o/[token]/page.tsx
// gives (the response has started; notFound() could only answer 200). A path that can't hold a token
// gets a real 404 from the proxy.
export const instant = false;

export default async function ComparisonPage({ params }: PageProps<"/c/[token]">) {
  const comparison = await publicComparison((await params).token);
  if (!comparison) return <ComparisonNotFound />;
  return <ComparisonDocument comparison={comparison} />;
}
```

- [ ] **Step 4: Proxy, headers, robots**

`src/proxy.ts`: import `isComparisonToken` with `isOfferToken` from `@/lib/sales/offer-token`; after the `/o` branch add:

```ts
  // A client's comparison (/c/[token]) is Arabic and never moved under /ar or /en; the same rule as /o.
  if (firstSegment === "c") {
    const [, , token, ...rest] = pathname.split("/");
    if (!token || rest.length > 0 || !isComparisonToken(token)) return linkNotFound(COMPARISON_NOT_FOUND);
    return;
  }
```

and replace `offerNotFound` with one function for both links (the `/o` branch calls `linkNotFound(OFFER_NOT_FOUND)`):

```ts
type NotFoundText = { title: string; heading: string; body: string; english: string };
const OFFER_NOT_FOUND: NotFoundText = {
  title: "عرض سعر · Price offer · AqarArena",
  heading: "الرابط ده مش بيفتح عرض",
  body: "ممكن يكون العرض لسه مستني موافقة، أو الرابط ناقص. اسأل مسؤول المبيعات اللي بعتهولك.",
  english: "This link doesn&#39;t open an offer. Please ask your sales contact.",
};
const COMPARISON_NOT_FOUND: NotFoundText = {
  title: "مقارنة وحدات · AqarArena",
  heading: "الرابط ده مش بيفتح مقارنة",
  body: "ممكن يكون الرابط ناقص. اسأل مسؤول المبيعات اللي بعتهولك.",
  english: "This link doesn&#39;t open a comparison. Please ask your sales contact.",
};

/** A client's link the proxy can tell is wrong (an offer's or a comparison's), as plain HTML with a real 404. */
function linkNotFound(t: NotFoundText) {
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${t.title}</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#edefe9;color:#10231e;font-family:system-ui,sans-serif;text-align:center"><main style="max-width:28rem;padding:1.5rem"><h1 style="font-weight:400;font-size:1.5rem">${t.heading}</h1><p>${t.body}</p><p lang="en" dir="ltr" style="color:#586a63;font-size:.875rem">${t.english}</p></main></body></html>`;
  return new NextResponse(html, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" },
  });
}
```

`next.config.ts`: pull the `/o` headers into one list and use it for both:

```ts
// A client's offer or comparison is never indexed, never kept by a browser or shared cache (it changes
// when it is cancelled, expires or a unit is sold, and the token is the only key), and its link never
// leaves in a Referer. Listed after the site-wide entry, so this Referrer-Policy wins.
const privateLinkHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "private, no-store" },
];
```

and in `headers()`:

```ts
      { source: "/:path*", headers: securityHeaders },
      { source: "/o/:path*", headers: privateLinkHeaders },
      { source: "/c/:path*", headers: privateLinkHeaders },
```

`src/app/robots.ts`: add `"/c/"` to `disallow`, and the comment: `… clients' offers and comparisons are private …`.

- [ ] **Step 5: Check, look, commit**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: clean; the build lists `/c/[token]` (prerendered for `-` only) and the Sales routes from Tasks 9, 10 and 15. If the build reports uncached data outside `<Suspense>` for `/c/[token]`, compare with `/o/[token]` line by line (it builds): same `instant`, same loader with `connection()`, same `generateStaticParams`.

Then `npm run start -- -p 3001` (the build used the test database):
- `curl -sI http://localhost:3001/c/<a real token>`: 200, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`;
- `curl -sI http://localhost:3001/c/x` and `/c/<token>/more`: 404 from the proxy, not a redirect to `/ar`; an unknown but well-formed token: the page's not-found text;
- `curl -s http://localhost:3001/robots.txt` disallows `/c/`;
- mark one of the comparison's units sold in the portal: the page shows «الوحدة دي مبقتش متاحة» on it and the banner above, and every price stays as it was; change a unit's price: the page doesn't change.
360 px and 1280 px: the table scrolls inside its frame, contact buttons are 48 px tall on a phone, nothing scrolls the page sideways; the page is light whatever the device's theme.

```bash
git add "src/app/c/[token]/layout.tsx" "src/app/c/[token]/page.tsx" "src/app/c/[token]/not-found.tsx" src/components/comparison/comparison-document.tsx src/components/comparison/load.ts src/proxy.ts next.config.ts src/app/robots.ts
git commit -m "The client's comparison /c/[token]: frozen figures side by side, live «مبقتش متاحة» badges, the salesperson's contact; noindex, never cached, a real 404 for malformed links"
```

---

### Task 17: The team page

**Files:**
- Create: `src/lib/sales/team.ts`, `src/lib/sales/team.test.ts`, `src/lib/sales/team-service.ts`, `src/app/sales/team/page.tsx`
- Modify: `src/components/sales/sales-nav.tsx`

- [ ] **Step 1: Failing tests**

```ts
// src/lib/sales/team.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { sinceDays, teamRows, teamTotals, type TeamMember } from "./team";

const members: TeamMember[] = [
  { id: "a1", nameAr: "أحمد", role: "AGENT", status: "ACTIVE" },
  { id: "a2", nameAr: "سارة", role: "AGENT", status: "ACTIVE" },
  { id: "l1", nameAr: "منى", role: "LEAD", status: "ACTIVE" },
  { id: "off", nameAr: "كريم", role: "AGENT", status: "DISABLED" },
  { id: "gone", nameAr: "هالة", role: "AGENT", status: "DISABLED" },
];
const counts = {
  offers: new Map([["a1", 4], ["a2", 6], ["off", 1]]),
  holds: new Map([["a1", 3], ["a2", 2]]),
  sales: new Map([["a1", 2], ["a2", 1]]),
  live: new Map([["a2", 1]]),
};

test("one row per salesperson: the most sales first, then offers; zeros where nothing happened", () => {
  const rows = teamRows(members, counts);
  assert.deepEqual(rows.map((r) => r.id), ["a1", "a2", "l1", "off"]);
  assert.deepEqual(rows[2], { id: "l1", nameAr: "منى", role: "LEAD", status: "ACTIVE", offers: 0, holds: 0, sales: 0, live: 0 });
});

test("a disabled salesperson shows only with something in the period, after the active ones", () => {
  const rows = teamRows(members, counts);
  assert.equal(rows.at(-1)?.id, "off");
  assert.equal(rows.some((r) => r.id === "gone"), false);
});

test("totals add up the rows, and the period is the last 30 days", () => {
  assert.deepEqual(teamTotals(teamRows(members, counts)), { offers: 11, holds: 5, sales: 3, live: 1 });
  assert.equal(sinceDays(new Date("2026-11-25T10:00:00Z")).toISOString(), "2026-10-26T10:00:00.000Z");
});
```

Run: `node --import tsx --test src/lib/sales/team.test.ts`
Expected: FAIL (`./team` not found).

- [ ] **Step 2: The rules**

```ts
// src/lib/sales/team.ts

// The team page's figures (spec 5.8; phase-4 decision 7) as pure functions: one row per salesperson
// over the last 30 days, the busiest first. The counting queries are in team-service.ts.

export const TEAM_DAYS = 30;
export type TeamMember = { id: string; nameAr: string; role: "AGENT" | "LEAD"; status: string };
/** Offers issued, holds placed and sales (holds confirmed) in the period; live holds right now. */
export type TeamFigures = { offers: number; holds: number; sales: number; live: number };
export type TeamRow = TeamMember & TeamFigures;
export type TeamCounts = Record<keyof TeamFigures, Map<string, number>>;

/** Where the period starts. */
export const sinceDays = (now: Date, days = TEAM_DAYS) => new Date(now.getTime() - days * 86_400_000);

/** Active salespeople always; a disabled one only when the period has something of theirs. Most sales, then offers, then holds first. */
export function teamRows(members: TeamMember[], counts: TeamCounts): TeamRow[] {
  return members
    .map((m) => ({ ...m, offers: counts.offers.get(m.id) ?? 0, holds: counts.holds.get(m.id) ?? 0, sales: counts.sales.get(m.id) ?? 0, live: counts.live.get(m.id) ?? 0 }))
    .filter((r) => r.status === "ACTIVE" || r.offers + r.holds + r.sales + r.live > 0)
    .sort(
      (a, b) =>
        Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") ||
        b.sales - a.sales ||
        b.offers - a.offers ||
        b.holds - a.holds ||
        a.nameAr.localeCompare(b.nameAr, "ar"),
    );
}

export function teamTotals(rows: TeamRow[]): TeamFigures {
  return rows.reduce((t, r) => ({ offers: t.offers + r.offers, holds: t.holds + r.holds, sales: t.sales + r.sales, live: t.live + r.live }), { offers: 0, holds: 0, sales: 0, live: 0 });
}
```

Run: `node --import tsx --test src/lib/sales/team.test.ts`
Expected: PASS.

- [ ] **Step 3: The counts**

```ts
// src/lib/sales/team-service.ts
import "server-only";
import { db } from "@/lib/db";
import { releaseExpired, salesHoldWhere, TX_OPTIONS } from "./hold-service";
import { salesOfferWhere, salesUnitWhere, teamHoldWhere, type ScopeActor } from "./scope";
import { sinceDays, teamRows, type TeamRow } from "./team";

const byAccount = (rows: { salesAccountId: string; _count: { _all: number } }[]) => new Map(rows.map((r) => [r.salesAccountId, r._count._all]));

/** For a team lead: each salesperson's last 30 days and live holds now. Nothing for an agent. */
export async function teamActivity(lead: ScopeActor, now = new Date()): Promise<TeamRow[]> {
  if (lead.role !== "LEAD") return [];
  const dev = lead.developerId;
  const since = sinceDays(now);
  // Holds whose time ran out are marked released first, so "live" means live.
  await db.$transaction((tx) => releaseExpired(tx, teamHoldWhere(lead), now), TX_OPTIONS);
  const [members, offers, holds, sales, live] = await Promise.all([
    db.salesAccount.findMany({ where: { developerId: dev }, select: { id: true, nameAr: true, role: true, status: true } }),
    // Offers that went out in the period (at once or on approval), as «ملفي» counts them.
    db.salesOffer.groupBy({ by: ["salesAccountId"], where: { ...salesOfferWhere(dev), wasIssued: true, issuedAt: { gte: since } }, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...teamHoldWhere(lead), createdAt: { gte: since } }, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...teamHoldWhere(lead), status: "CONVERTED", convertedAt: { gte: since } }, _count: { _all: true } }),
    db.unitHold.groupBy({ by: ["salesAccountId"], where: { ...salesHoldWhere(dev, now), unit: salesUnitWhere(dev) }, _count: { _all: true } }),
  ]);
  return teamRows(members, { offers: byAccount(offers), holds: byAccount(holds), sales: byAccount(sales), live: byAccount(live) });
}
```

- [ ] **Step 4: The page**

Load the design skills first.

```tsx
// src/app/sales/team/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Panel } from "@/components/admin/fields";
import { HoldStatus } from "@/components/sales/hold-status";
import { OfferList } from "@/components/sales/offer-list";
import { SalesShell } from "@/components/sales/sales-shell";
import { HOLDS_NOUN, OFFERS_NOUN, SALES_NOUN, countAr, formatCountAr as num } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/sales/fields";
import { pendingApprovals } from "@/lib/sales/offer-service";
import { requireSales } from "@/lib/sales/session";
import { TEAM_DAYS, teamTotals } from "@/lib/sales/team";
import { teamActivity } from "@/lib/sales/team-service";

export const metadata: Metadata = { title: "الفريق" };

const FIGURES = [
  ["offers", "عروض طلعت"],
  ["holds", "حجوزات"],
  ["sales", "بيعات"],
  ["live", "حجوزات سارية"],
] as const;

// For team leads only (spec 5.8): offers waiting for approval, and each salesperson's last 30 days.
// An agent gets the not-found page.
export default async function SalesTeamPage() {
  const me = await requireSales();
  if (me.role !== "LEAD") notFound();
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  const [rows, pending] = await Promise.all([teamActivity(actor), pendingApprovals(actor)]);
  const t = teamTotals(rows);
  return (
    <SalesShell me={me} title="الفريق">
      {/* The result of approving or rejecting, above the lists: the row that ran it leaves the page. */}
      <HoldStatus top>
        <Panel title={`مستنية موافقتك (${num(pending.length)})`}>
          {pending.length ? <OfferList offers={pending} decide showOwner /> : <p className="m-0 text-sm text-muted">مفيش عروض مستنية موافقة.</p>}
        </Panel>
        <section aria-labelledby="team-title" className="admin-panel flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="team-title" className="font-display text-xl">
              آخر {num(TEAM_DAYS)} يوم
            </h2>
            <p className="m-0 text-sm text-pretty text-muted">
              الفريق طلّع {t.offers ? countAr(t.offers, OFFERS_NOUN) : "صفر عروض"}، وعمل {t.holds ? countAr(t.holds, HOLDS_NOUN) : "صفر حجوزات"}، و{t.sales ? `باع ${countAr(t.sales, SALES_NOUN)}` : "مفيش بيعات"}. دلوقتي فيه {t.live ? countAr(t.live, HOLDS_NOUN) : "صفر حجوزات"} سارية.
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 border-b border-divider py-3.5 first:pt-0 last:border-0 last:pb-0 md:flex-row md:items-center md:justify-between">
                <span className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {r.nameAr}
                  <span className="admin-badge">{ROLE_LABELS[r.role]}</span>
                  {r.status !== "ACTIVE" && <span className="admin-badge-off">موقوف</span>}
                </span>
                <dl className="m-0 grid grid-cols-4 gap-3 text-center md:w-[28rem] md:shrink-0">
                  {FIGURES.map(([key, label]) => (
                    <div key={key} className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="m-0 font-display text-lg tabular-nums">{num(r[key])}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      </HoldStatus>
    </SalesShell>
  );
}
```

- [ ] **Step 5: The menu**

`src/components/sales/sales-nav.tsx`, `LINKS`, before «ملفي»: `{ href: "/sales/team", label: "الفريق", leadsOnly: true },`.

- [ ] **Step 6: Check, look, commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, clean.

On `next dev` as a lead: the figures match the database (count by hand in Prisma Studio for one salesperson: issued offers since 30 days ago, holds made, holds CONVERTED with `convertedAt` in the period, live holds); approving from «مستنية موافقتك» works here as on «عروضي»; a disabled salesperson with no figures is not listed. As an agent: no «الفريق» in the menu, and `/sales/team` shows the not-found page. 360 px: the four figures sit in one row under the name, nothing scrolls sideways.

```bash
git add src/lib/sales/team.ts src/lib/sales/team.test.ts src/lib/sales/team-service.ts src/app/sales/team/page.tsx src/components/sales/sales-nav.tsx
git commit -m "Sales team page for leads: approvals waiting, and each salesperson's offers, holds and sales of the last 30 days with live holds now"
```

---

### Task 18: CSV export for team leads

**Files:**
- Create: `src/lib/sales/csv.ts`, `src/lib/sales/csv.test.ts`, `src/app/sales/clients/export/route.ts`

Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` first (GET handlers are dynamic; `Response` with headers), and `src/app/sales/offers/[id]/pdf/route.ts`, the existing Sales route handler this one follows.

- [ ] **Step 1: Failing tests**

```ts
// src/lib/sales/csv.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLIENT_CSV_HEADER, CSV_BOM, clientsCsv, csvCell, toCsv } from "./csv";

test("a cell that could run as a formula gets a leading apostrophe", () => {
  assert.equal(csvCell("=SUM(A1:A9)"), "'=SUM(A1:A9)");
  assert.equal(csvCell("+201012345678"), "'+201012345678");
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell("\tx"), "'\tx");
  assert.equal(csvCell("\rx"), "\"'\rx\"", "a carriage return is also quoted");
  assert.equal(csvCell("a=b"), "a=b", "only the first character counts");
});

test("cells with a comma, a quote or a line break are quoted, quotes doubled", () => {
  assert.equal(csvCell("أحمد، علي"), "أحمد، علي", "the Arabic comma is not a separator");
  assert.equal(csvCell("a,b"), "\"a,b\"");
  assert.equal(csvCell("say \"hi\""), "\"say \"\"hi\"\"\"");
  assert.equal(csvCell("two\nlines"), "\"two\nlines\"");
  assert.equal(csvCell("=1,2"), "\"'=1,2\"");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(42), "42");
});

test("a file: UTF-8 byte-order mark first, CRLF lines, a CRLF at the end", () => {
  assert.equal(CSV_BOM, "\uFEFF");
  assert.equal(toCsv(["a", "b"], [["1", null]]), "\uFEFFa,b\r\n1,\r\n");
});

test("the team's clients: owner, stage, phone, email, next follow-up and created date on Cairo's clock", () => {
  const csv = clientsCsv([
    {
      name: "أحمد علي",
      phone: "+20 101 234 5678",
      email: null,
      stage: "NEGOTIATING",
      nextFollowUpAt: new Date("2026-11-26T09:00:00Z"),
      createdAt: new Date("2026-11-24T23:30:00Z"),
      owner: { nameAr: "سارة" },
    },
  ]);
  const [header, row] = csv.slice(1).split("\r\n");
  assert.equal(header, CLIENT_CSV_HEADER.join(","));
  assert.equal(row, "أحمد علي,سارة,بنتفاوض,'+20 101 234 5678,,2026-11-26 11:00,2026-11-25");
});
```

Run: `node --import tsx --test src/lib/sales/csv.test.ts`
Expected: FAIL (`./csv` not found).

- [ ] **Step 2: The CSV**

```ts
// src/lib/sales/csv.ts
import { cairoDate } from "@/lib/catalog/schedule";
import { toCairoLocal } from "./cairo-time";
import { STAGE_LABELS, type ClientStageValue } from "./clients";

// A team lead's export of the team's clients (spec section 9; phase-4 decision 8), as pure functions.

/** Excel reads a UTF-8 file as UTF-8 (Arabic included) only when it starts with a byte-order mark. */
export const CSV_BOM = "\uFEFF";

/**
 * One cell. A value starting with = + - @, a tab or a carriage return could run as a formula in Excel
 * or Sheets (CSV injection), so it gets a leading apostrophe. A cell with a comma, a quote or a line
 * break is quoted, its quotes doubled.
 */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A whole file: the mark, then one CRLF-ended line per row. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return CSV_BOM + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export type ClientExportRow = {
  name: string;
  phone: string | null;
  email: string | null;
  stage: ClientStageValue;
  nextFollowUpAt: Date | null;
  createdAt: Date;
  owner: { nameAr: string };
};

export const CLIENT_CSV_HEADER = ["الاسم", "السيلز", "المرحلة", "الموبايل", "الإيميل", "المتابعة الجاية", "اتضاف"];

/** The team's clients, one row each; times and dates on Cairo's clock. */
export function clientsCsv(rows: ClientExportRow[]): string {
  return toCsv(
    CLIENT_CSV_HEADER,
    rows.map((c) => [
      c.name,
      c.owner.nameAr,
      STAGE_LABELS[c.stage],
      c.phone,
      c.email,
      c.nextFollowUpAt ? toCairoLocal(c.nextFollowUpAt).replace("T", " ") : "",
      cairoDate(c.createdAt),
    ]),
  );
}
```

Run: `node --import tsx --test src/lib/sales/csv.test.ts`
Expected: PASS.

- [ ] **Step 3: The route**

```ts
// src/app/sales/clients/export/route.ts
import { cairoDate } from "@/lib/catalog/schedule";
import { exportClients } from "@/lib/sales/client-service";
import { canExportClients } from "@/lib/sales/clients";
import { clientsCsv } from "@/lib/sales/csv";
import { currentSalesAccount } from "@/lib/sales/session";
import { withinRate } from "@/lib/throttle";

// A team lead's CSV of the team's clients (spec section 9; decision 8). Under /sales so the session
// cookie comes with it. Never cached; logged with the company and the count only, never a client's
// details; at most EXPORTS_PER_HOUR an hour per lead. Agents get 404.

const EXPORTS_PER_HOUR = 10;
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const me = await currentSalesAccount();
  if (!me || me.mustChangePassword) return new Response("Sign in", { status: 401, headers: NO_STORE });
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  if (!canExportClients(actor)) return new Response("Not found", { status: 404, headers: NO_STORE });
  if (!(await withinRate(`clients-export:${me.id}`, EXPORTS_PER_HOUR, 60))) {
    return new Response("صدّرت كتير في الساعة دي. جرّب تاني بعد شوية.", {
      status: 429,
      headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8", "Retry-After": "3600" },
    });
  }
  const rows = await exportClients(actor);
  console.info("[clients-export]", { developer: me.developer.id, count: rows.length });
  return new Response(clientsCsv(rows), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aqararena-clients-${cairoDate(new Date())}.csv"`,
    },
  });
}
```

- [ ] **Step 4: Check, look, commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, clean.

On `next dev` as a lead: «تصدير CSV» downloads `aqararena-clients-YYYY-MM-DD.csv`; it opens in Excel (or LibreOffice set to UTF-8 detection) with the Arabic readable and one row per team client; a client named `=HYPERLINK("x")` shows as text. `curl -sI` with the lead's cookie: `Content-Disposition: attachment…`, `Cache-Control: private, no-store`; the server log has `[clients-export] { developer, count }` and nothing else. With an agent's cookie: 404; without a cookie: the proxy sends it to `/sales/login`. The 11th export in an hour: 429.

```bash
git add src/lib/sales/csv.ts src/lib/sales/csv.test.ts src/app/sales/clients/export/route.ts
git commit -m "Team leads export the team's clients as CSV: UTF-8 with a BOM, formula cells neutralised, never cached, logged with the count only, rate-limited"
```

---

### Task 19: Scope checks against a real database

**Files:**
- Create: `scripts/client-scope.ts`

The unit tests (Tasks 3 and 4) prove the rules and the `where` clauses; this script proves the services apply them, on the throwaway database, with the real code (decision 10). It follows `scripts/hold-race.ts`: refuses any database not on this machine, cleans up after itself.

**It must also cover `logActivity`'s skip and scoping** (added in the review of Tasks 1–5): called directly inside a transaction with the developer X salesperson's `developerId` and three entries (a client of X, a client of developer Y, an id that doesn't exist), it writes exactly one line, on X's client, and none on Y's; and a line for a client deleted just before is skipped without an error. Add these assertions to the script below (it imports `logActivity` from `../src/lib/sales/activity-log`).

**It must also cover these (added in the review of Tasks 6–8):**
- **The erasure reaches offers from before clients existed.** Before deleting the client, insert (with `db.salesOffer.create`, copying an issued offer's fields) two offers of the same developer with `clientId` null: one whose `clientPhone` is the client's number typed another way (`+20 …`), and separately one whose `clientEmail` is the client's email in other case. After `deleteClient`, both read `clientName` «عميل محذوف», `clientPhone` and `clientEmail` null, `status` CANCELLED and a snapshot whose `client` is `{ name: "عميل محذوف", phone: null }`; a third null-client offer with another phone and email is untouched. The result message says old holds' typed notes aren't erased (`ERASED_MESSAGE`).
- **An email share after the erasure doesn't put the address back.** Sequentially: an issued offer of the client, `deleteClient`, then `recordShare(owner, offerId, "EMAIL", { email: "back@example.com" })`: the offer's `clientEmail` stays null and `sentVia` unchanged (the erased offer is cancelled; the email write is inside recordShare's transaction under `status = 'ISSUED'` and `clientName <> «عميل محذوف»`).
- **A just-deleted client answers «العميل ده مش موجود».** After the delete: `createHold({ …, clientId: deletedId })`, `createOffer(…, { client: { id: deletedId } })`, `updateClientStatus` and `addClientNote` on it each return `{ ok: false, message: "العميل ده مش موجود" }` (the client lock finds no row), never a P2003/P2025 error, PLAN_GONE or a throw.
- **Two `endHolds` on the same holds give one line per hold.** A hold for a client with `createHold(…, { now: <400 hours ago> })`, then `releaseExpired` twice in two transactions (and `releaseHoldsOfAccount` after): the first returns 1, the second 0, and the client's file has exactly one EXPIRED line for that hold (`refId` = the hold's id).

- [ ] **Step 1: The script**

```ts
/**
 * Proves the client scope rules against a real database (phase 4, decision 10): an agent can't read or
 * change a colleague's client, nobody crosses developers, one client per phone within a developer,
 * holds, offers and comparisons write the client's file, deleting a client erases its name, phone and
 * email from every row (offers renamed «عميل محذوف» and cancelled, snapshots included, holds' notes too),
 * and deleting a developer still removes everything in one cascade. Runs the real services. It refuses
 * any database that isn't on this machine, so it can't touch the live one.
 *
 *   node --conditions=react-server --env-file=.env --import tsx scripts/client-scope.ts
 *
 * Needs `npx prisma migrate deploy` and `npm run db:seed` first. Cleans up after itself. On the local
 * PGlite database run it alone (no `next start` serving requests at the same time).
 */
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { plansForType } from "../src/lib/sales/budget";
import { deleteClient } from "../src/lib/sales/client-erasure";
import { addClientNote, createClient, dueFollowUps, exportClients, listClients, loadClient, transferClient, updateClientStatus } from "../src/lib/sales/client-service";
import { DELETED_CLIENT_NAME, phoneKey, type ClientActor } from "../src/lib/sales/clients";
import { comparisonUnits, createComparison, loadComparison } from "../src/lib/sales/comparison-service";
import { cancelHold, createHold } from "../src/lib/sales/hold-service";
import { salesPlans } from "../src/lib/sales/inventory";
import { createOffer } from "../src/lib/sales/offer-service";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("client-scope: DATABASE_URL must point at a throwaway database on this machine.");
  }
  const tag = `scope-${Date.now()}`;
  let devY: string | null = null;
  try {
    const units = await db.unit.findMany({
      where: { availability: "AVAILABLE", holds: { none: { status: "ACTIVE" } }, typology: { priceFrom: { not: null }, project: { published: true } } },
      select: { id: true, typology: { select: { project: { select: { developerId: true } } } } },
      take: 200,
    });
    const devX = units[0]?.typology.project.developerId;
    assert.ok(devX, "no available unit in a published project: run npm run db:seed first");
    const [u1, u2] = units.filter((u) => u.typology.project.developerId === devX).map((u) => u.id);
    assert.ok(u1 && u2, "need two available units of one developer");
    devY = (await db.developer.create({ data: { slug: tag, nameAr: tag, nameEn: tag }, select: { id: true } })).id;
    const account = async (developerId: string, suffix: string, role: "AGENT" | "LEAD"): Promise<ClientActor> => {
      const a = await db.salesAccount.create({
        data: { developerId, username: `${tag}-${suffix}`, passwordHash: "x", nameAr: `${tag}-${suffix}`, phone: "01000000000", role, mustChangePassword: false },
        select: { id: true },
      });
      return { id: a.id, role, developerId };
    };
    const agent1 = await account(devX, "a1", "AGENT");
    const agent2 = await account(devX, "a2", "AGENT");
    const lead = await account(devX, "lead", "LEAD");
    const leadY = await account(devY, "leadY", "LEAD");
    const due = { stage: "NEW" as const, nextFollowUpAt: new Date(Date.now() - 60_000), notes: null };
    const person = (name: string, phone: string, email: string | null = null) => ({ name, phone, phoneKey: phoneKey(phone), email, ...due });
    // This run's client: a name, a mobile and an email no other row has, so the erasure check below can search for them.
    const NAME = `عميل ${tag}`;
    const PHONE = `010${String(Date.now()).slice(-8)}`;
    const EMAIL = `${tag}@example.test`;

    // One client per phone within a developer; another developer may have the same person.
    const created = await createClient(agent1, person(NAME, PHONE, EMAIL));
    if (!created.ok) throw new Error(created.message);
    const c1 = created.id;
    const byColleague = await createClient(agent2, person("نفس الرقم", `+20 ${PHONE.slice(1)}`));
    assert.equal(byColleague.ok, false, "a colleague's phone is refused");
    assert.match(byColleague.ok ? "" : byColleague.message, new RegExp(`مسجّل عند ${tag}-a1$`));
    const again = await createClient(agent1, person("تاني", `0020 ${PHONE.slice(1)}`));
    assert.match(again.ok ? "" : again.message, /عندك/);
    const inY = await createClient(leadY, person("عميل المطور التاني", PHONE));
    if (!inY.ok) throw new Error(inY.message);

    // A colleague can't read or change it; agents never delete or export.
    assert.equal(await loadClient(agent2, c1), null);
    assert.equal((await updateClientStatus(agent2, c1, { stage: "LOST", nextFollowUpAt: null })).ok, false);
    assert.equal((await addClientNote(agent2, c1, "x")).ok, false);
    assert.equal((await listClients(agent2)).rows.some((c) => c.id === c1), false);
    assert.equal((await dueFollowUps(agent2)).some((c) => c.id === c1), false);
    assert.equal((await deleteClient(agent2, c1)).ok, false);
    assert.equal((await exportClients(agent1)).length, 0);

    // Its owner and the team's lead see it; another developer's lead doesn't.
    assert.ok(await loadClient(agent1, c1));
    assert.ok(await loadClient(lead, c1));
    assert.ok((await dueFollowUps(lead)).some((c) => c.id === c1));
    assert.ok((await exportClients(lead)).some((c) => c.name === NAME));
    assert.equal(await loadClient(leadY, c1), null);
    assert.equal(await loadClient(lead, inY.id), null);
    assert.equal((await listClients(leadY)).rows.some((c) => c.id === c1), false);
    assert.equal((await exportClients(leadY)).some((c) => c.name === NAME), false);
    assert.equal((await transferClient(leadY, c1, leadY.id)).ok, false);
    assert.equal((await deleteClient(leadY, c1)).ok, false);

    // A stage change; a transfer only to the team's own active salespeople.
    assert.ok((await updateClientStatus(agent1, c1, { stage: "CONTACTED", nextFollowUpAt: null })).ok);
    assert.equal((await transferClient(lead, c1, leadY.id)).ok, false, "never to another developer's salesperson");
    assert.ok((await transferClient(lead, c1, agent2.id)).ok);
    assert.equal(await loadClient(agent1, c1), null, "the old owner no longer sees it");

    // A hold for the client, only by someone who may see it; with no note typed, the note is the client's name.
    assert.equal((await createHold({ account: agent1, unitId: u1, clientNote: null, clientId: c1 })).ok, false);
    const held = await createHold({ account: agent2, unitId: u1, clientNote: null, clientId: c1 });
    assert.ok(held.ok, held.message);
    const hold = await db.unitHold.findFirstOrThrow({ where: { unitId: u1, status: "ACTIVE" }, select: { id: true, clientNote: true } });
    assert.equal(hold.clientNote, NAME);
    assert.ok((await cancelHold(agent2, hold.id)).ok);

    // An issued offer for the client, on the first active plan of the second unit (no discount: limits are 0 by default).
    const unit2 = await db.unit.findUniqueOrThrow({ where: { id: u2 }, select: { typologyId: true, typology: { select: { projectId: true } } } });
    const plan = plansForType((await salesPlans(devX, [unit2.typology.projectId])).get(unit2.typology.projectId) ?? [], unit2.typologyId)[0];
    assert.ok(plan, "the second unit needs an active plan: run npm run db:seed first");
    const offer = await createOffer(agent2, { unitId: u2, planId: plan.id, client: { id: c1 }, language: "ar", validityDays: 7, discountPct: 0 });
    if (!offer.ok) throw new Error(offer.message);
    assert.equal(offer.status, "ISSUED");

    // A comparison: another company's units drop out; a colleague can't open it, the lead can.
    assert.deepEqual(await comparisonUnits(leadY, [u1, u2]), []);
    const comparison = await createComparison(agent2, { unitIds: [u1, u2], clientId: c1 });
    if (!comparison.ok) throw new Error(comparison.message);
    assert.equal(await loadComparison(agent1, comparison.id), null);
    assert.ok(await loadComparison(lead, comparison.id));
    assert.equal(await loadComparison(leadY, comparison.id), null);

    // The client's file has a line for each event, written with it.
    const file = await loadClient(agent2, c1);
    assert.deepEqual(file?.activity.map((a) => a.kind).sort(), ["COMPARISON", "HOLD", "HOLD", "OFFER", "STAGE", "TRANSFER"]);

    // A lead deletes it: a real erasure (decision 1, revised).
    assert.ok((await deleteClient(lead, c1)).ok);
    assert.equal(await db.client.count({ where: { id: c1 } }), 0);
    assert.equal(await db.clientActivity.count({ where: { clientId: c1 } }), 0);
    const erasedOffer = await db.salesOffer.findUniqueOrThrow({ where: { id: offer.id }, select: { clientId: true, clientName: true, clientPhone: true, clientEmail: true, status: true, pdfUrl: true, snapshot: true } });
    assert.deepEqual(
      { ...erasedOffer, snapshot: undefined },
      { clientId: null, clientName: DELETED_CLIENT_NAME, clientPhone: null, clientEmail: null, status: "CANCELLED", pdfUrl: null, snapshot: undefined },
      "renamed and cancelled through the cancel path",
    );
    assert.deepEqual((erasedOffer.snapshot as { client: unknown }).client, { name: DELETED_CLIENT_NAME, phone: null });
    assert.deepEqual(await db.unitHold.findUniqueOrThrow({ where: { id: hold.id }, select: { clientId: true, clientNote: true } }), { clientId: null, clientNote: DELETED_CLIENT_NAME });
    assert.equal((await db.comparison.findUniqueOrThrow({ where: { id: comparison.id }, select: { clientId: true } })).clientId, null);

    // Deleting a developer still removes its accounts, clients and their lines in one cascade (ClientActivity cascades from its author too, Task 1).
    assert.ok((await addClientNote(leadY, inY.id, "ملاحظة")).ok);
    await db.developer.delete({ where: { id: devY } });
    devY = null;
    assert.equal(await db.client.count({ where: { id: inY.id } }), 0);

    // Nothing of the erased client survives anywhere: its name, its phone (as typed and as a key, local
    // and international) and its email, searched in every row of every table that ever held them.
    // (Developer Y's client with the same phone went with Y just above.)
    const traces = [NAME, PHONE, PHONE.slice(1), phoneKey(PHONE) ?? PHONE, EMAIL];
    for (const table of ["Client", "ClientActivity", "SalesOffer", "UnitHold", "Comparison"]) {
      for (const needle of traces) {
        const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "${table}" t WHERE row_to_json(t)::text LIKE $1`, `%${needle}%`);
        assert.equal(n, 0, `${table} still holds ${needle === EMAIL ? "the email" : needle === NAME ? "the name" : "the phone"}`);
      }
    }

    console.log("client-scope OK: agents see only their own clients, leads only their team's, nothing crosses developers; one client per phone; holds, offers and comparisons write the file; deleting a client erases it everywhere.");
  } finally {
    try {
      if (devY) await db.developer.delete({ where: { id: devY } });
      const accounts = { username: { startsWith: tag } };
      await db.comparison.deleteMany({ where: { salesAccount: accounts } });
      await db.salesOffer.deleteMany({ where: { salesAccount: accounts } });
      await db.unitHold.deleteMany({ where: { OR: [{ salesAccount: accounts }, { releasedBy: accounts }] } });
      await db.client.deleteMany({ where: { owner: accounts } });
      await db.clientActivity.deleteMany({ where: { salesAccount: accounts } });
      await db.salesAccount.deleteMany({ where: accounts });
    } catch (e) {
      console.error("client-scope: cleanup failed", e);
    }
    await db.$disconnect();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
```

- [ ] **Step 2: Run it**

Run (alone, nothing else using the test database): `node --conditions=react-server --env-file=.env --import tsx scripts/client-scope.ts`
Expected: `client-scope OK: …` and exit code 0. A failing assertion names the rule that broke: fix the service (never the assertion) and rerun. If it hangs past a minute, the PGlite database has wedged: restart it (see "Local testing") and rerun.

- [ ] **Step 3: Type-check, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

```bash
git add scripts/client-scope.ts
git commit -m "Scope check on a real database: colleagues and other developers can't read or change a client, one client per phone, holds, offers and comparisons write the file, deleting a client leaves no name, phone or email in any row"
```

---

### Task 20: The client-data clause in the terms and the privacy policy

**Files:**
- Modify: `src/content/pages.ts`

Spec section 9 (decision 9): what is stored and who sees it; never shared with other developers nor sold; deleted on the developer's request or when the account is closed. Both languages say the same thing (the file's own rule). The text is a draft: it is marked for legal review in the code here and in the roadmap (Task 21).

- [ ] **Step 1: The date and the review mark**

In `src/content/pages.ts`, set `export const PAGES_UPDATED = "2026-11-25";` and put above it:

```ts
// LEGAL REVIEW before launch (spec sections 9 and 12): the AqarArena Sales client-data clauses (privacy
// section 8, terms section 5, in both languages) are a draft by the team, not yet read by a lawyer.
```

- [ ] **Step 2: Privacy, Arabic**

In `PAGES.privacy.ar.sections`, insert before the section headed `"8. التعديلات وطرق التواصل"` (and rename that one `"9. التعديلات وطرق التواصل"`):

```ts
        {
          heading: "8. بيانات العملاء في AqarArena Sales",
          paragraphs: [
            "AqarArena Sales أداة بنقدّمها لفرق مبيعات المطورين. لما سيلز يسجّل عميل، بنحفظ اسمه وموبايله وإيميله لو اتكتب، ومرحلته مع السيلز، ومواعيد المتابعة، والملاحظات، والعروض والحجوزات والمقارنات اللي اتعملتله.",
            "البيانات دي ملك المطور، وAqarArena بتخزّنها بالنيابة عنه بس. بيشوفها السيلز اللي العميل مسجّل عنده وقادة فريق نفس المطور، ومحدش من مطور تاني يقدر يشوفها.",
            "مش بنشارك بيانات العملاء مع أي مطور تاني، ومش بنبيعها، ومش بنستخدمها في أي حاجة غير تشغيل الأداة للمطور ده.",
            "بنمسح بيانات العميل لو المطور طلب (قائد الفريق يقدر يمسح العميل من الأداة)، وبنمسح كل بيانات عملاء المطور لما حسابه يتقفل. المسح بيشمل اسم العميل ورقمه وإيميله في كل عروض الأسعار والحجوزات اللي اتعملتله، ومعاها العروض القديمة اللي اتعملت قبل ملفات العملاء برقمه أو إيميله: العروض بتتلغي وبتبقى باسم «عميل محذوف»، وملفات الـ PDF بتاعتها بتتمسح. الملاحظات اللي السيلز كتبها بإيده على حجوزات قديمة قبل ملفات العملاء مش مربوطة بالعميل، فمش بتتمسح لوحدها. الرسايل والإيميلات اللي اتبعتت للعميل قبل كده عنده هو، ومش في إيدينا نمسحها. لو انت عميل وعايز تعرف بياناتك أو تمسحها، كلّم المطور اللي اتعاملت معاه، أو تواصل معانا وإحنا نوصّل طلبك.",
          ],
        },
```

- [ ] **Step 3: Privacy, English**

In `PAGES.privacy.en.sections`, insert before `"8. Changes and contact"` (renamed `"9. Changes and contact"`):

```ts
        {
          heading: "8. Client data in AqarArena Sales",
          paragraphs: [
            "AqarArena Sales is a tool for developers' sales teams. When a salesperson records a client, we store the client's name, mobile number and email if given, their stage with the salesperson, follow-up times, notes, and the offers, holds and comparisons made for them.",
            "This data belongs to the developer; AqarArena only stores it on the developer's behalf. It is seen by the salesperson the client is recorded with and by the team leads of the same developer. No other developer can see it.",
            "We never share client data with another developer, never sell it, and use it for nothing but running the tool for that developer.",
            "We delete a client's data when the developer asks (a team lead can delete a client in the tool), and all of a developer's client data when its account is closed. Deletion covers the client's name, mobile number and email in every price offer and hold made for them, including offers made before client files existed with their mobile number or email: the offers are cancelled and renamed "Deleted client", and their PDF files are deleted. Notes a salesperson typed by hand on holds made before client files existed aren't linked to the client, so they aren't deleted automatically. Messages and emails already sent to the client are in the client's own hands, and beyond our reach. If you are a client and want to see or delete your data, contact the developer you dealt with, or contact us and we will pass your request on.",
          ],
        },
```

- [ ] **Step 4: Terms, Arabic**

In `PAGES.terms.ar.sections`, insert after `"4. حسابات المطورين"`, and rename the following headings `"6. الملكية الفكرية"`, `"7. الروابط الخارجية"`, `"8. حدود المسؤولية"`, `"9. التعديلات والقانون المطبّق"`:

```ts
        {
          heading: "5. AqarArena Sales وبيانات العملاء",
          bullets: [
            "المطور هو المسؤول عن بيانات العملاء اللي فريقه بيسجّلها في AqarArena Sales، وعن إن عنده أساس قانوني لجمعها وموافقة العملاء لما تكون لازمة. AqarArena بتخزّنها وتشغّلها بالنيابة عنه بس.",
            "البيانات دي بيشوفها فريق مبيعات نفس المطور بس، كل واحد حسب دوره، ومش بتتشارك مع مطورين تانيين ولا بتتباع.",
            "بنمسحها لو المطور طلب، أو لما حسابه يتقفل. المسح بيشمل اسم العميل ورقمه وإيميله في عروض الأسعار والحجوزات اللي اتعملتله (والعروض القديمة برقمه أو إيميله)، والعروض دي بتتلغي. الملاحظات المكتوبة بإيد على حجوزات قديمة مش بتتمسح لوحدها.",
            "قائد الفريق بس يقدر يصدّر قايمة العملاء، والمطور مسؤول عن أي نسخة بيصدّرها وعن حمايتها.",
          ],
        },
```

- [ ] **Step 5: Terms, English**

In `PAGES.terms.en.sections`, insert after `"4. Developer accounts"`, and rename the following headings `"6. Intellectual property"`, `"7. External links"`, `"8. Limitation of liability"`, `"9. Changes and governing law"`:

```ts
        {
          heading: "5. AqarArena Sales and client data",
          bullets: [
            "The developer is responsible for the client data its team records in AqarArena Sales, and for having a lawful basis to collect it and the clients' consent where needed. AqarArena only stores and processes it on the developer's behalf.",
            "This data is seen only by the same developer's sales team, each according to their role. It is never shared with other developers and never sold.",
            "We delete it when the developer asks, or when its account is closed. Deletion covers the client's name, mobile number and email in the price offers and holds made for them (and older offers with their mobile number or email), and those offers are cancelled. Notes typed by hand on older holds aren't deleted automatically.",
            "Only a team lead can export the client list, and the developer is responsible for any copy it exports and for keeping it safe.",
          ],
        },
```

- [ ] **Step 6: Check, look, commit**

Run: `npm run typecheck && npm run lint`
Expected: clean.

On `next dev`: `/ar/privacy` and `/en/privacy` show section 8 and number the last section 9; `/ar/terms` and `/en/terms` show section 5 and number through 9; the «آخر تحديث» date is 25 November 2026 in both. Read the two languages side by side: they say the same thing.

```bash
git add src/content/pages.ts
git commit -m "Terms and privacy: the AqarArena Sales client-data clause in Arabic and English (draft, legal review before launch)"
```

---

### Task 21: Docs

**Files:**
- Modify: `README.md`, `docs/ROADMAP.md`

- [ ] **Step 1: README pages table**

After the `/sales/me` row, add:

```markdown
| `/sales/clients` | Sales («عملائي»; «العملاء» for team leads, with each owner): «متابعات النهارده» (due before the end of today in Cairo, overdue included), clients by stage, search by name, phone or email; one client per phone within a developer («العميل ده مسجّل عند …»); the menu counts today's follow-ups |
| `/sales/clients/new` | Sales: a new client (details, stage, next follow-up) |
| `/sales/clients/[id]` | Sales: the client's file: details, stage and next follow-up (Cairo time), notes, the client's offers with their state, and everything done for them newest first (offers, shares, holds, comparisons, notes, stages, transfers); team leads transfer the client to an active colleague or delete it (privacy requests: a real erasure, `src/lib/sales/client-erasure.ts`; its offers are cancelled and renamed «عميل محذوف» without phone or email, snapshots and PDFs included, and its holds' notes too) |
| `/sales/clients/export` | Sales: a team lead's CSV of the team's clients (UTF-8 with a BOM for Excel, formula cells neutralised, never cached, 10 an hour) |
| `/sales/compare` | Sales: 2 to 4 units from the compare tray side by side at today's figures (each plan's down payment and monthly), and a link for the client, optionally on a client's file (30 an hour) |
| `/sales/comparisons/[id]` | Sales: one comparison, its link and WhatsApp with a ready message (recorded on the client's file) |
| `/sales/team` | Sales, team leads only: offers waiting for approval, and each salesperson's offers, holds and sales (confirmed holds) of the last 30 days with live holds now |
| `/c/[token]` | A client's comparison: the units side by side as they were when it was made, «الوحدة دي مبقتش متاحة» on any unit no longer available (read live; prices never are), the salesperson's contact; Arabic, never indexed or cached |
```

Add to the `/sales/units/[id]` row: `; «إضافة للمقارنة»; a hold can be for one of the salesperson's clients`, and to the `/sales/units/[id]/offer` row: `; the client is picked from the salesperson's clients or added in the same step`.

In the `npm test` row, add `clients, comparisons, team figures and CSV` to the list of what is tested.

- [ ] **Step 2: README code organisation**

In "How the code is organised", add:

```markdown
- `src/lib/sales/clients.ts`, `src/lib/sales/client-service.ts`, `src/lib/sales/scope.ts` — clients. A client belongs to one developer and one salesperson: agents see their own, team leads the team's (`salesClientWhere`); nothing crosses developers. One client per phone within a developer: `phoneKey` makes 01…, +20 1… and 0020… one number, and the partial unique index `Client_developerId_phoneKey_key`, written by hand in the `sales_clients` migration (Prisma can't describe it), guarantees it: never drop it. Follow-ups are on Cairo's clock (`src/lib/sales/cairo-time.ts`, which handles Egypt's midnight clock changes). Deleting a client (`src/lib/sales/client-erasure.ts`, team leads only) is a real erasure in one transaction: its offers are cancelled through `cancelOfferTx` (PDF blobs deleted after the commit) and renamed «عميل محذوف» without phone or email, snapshot included (`eraseSnapshotClient`); its holds' notes become «عميل محذوف»; comparisons hold no client data and only lose the link. Any new table or snapshot that copies a client's name, phone or email must be added there and to the search at the end of `scripts/client-scope.ts`.
- `src/lib/sales/client-activity.ts`, `src/lib/sales/activity-log.ts` — a client's file. `logActivity` is the only writer of `ClientActivity`, always inside the transaction of the event (offer issued, pending, approved, rejected, cancelled or shared; hold placed, confirmed or ended in any way, through `endHolds` in `hold-service.ts`; comparison made or sent; note; stage; transfer). Lines are stored as text, so they read the same later.
- `src/lib/sales/comparison.ts`, `src/lib/sales/comparison-service.ts`, `src/components/sales/compare-tray.tsx` — comparisons: a tray in the browser (localStorage, memory when it is blocked), 2 to 4 units of the developer's inventory, a frozen snapshot with each plan's figures from `catalog/payment.ts`, and `/c/[token]`, which reads only each unit's availability live. The CHECK `Comparison_units_count` keeps 2 to 4 units.
- `scripts/client-scope.ts` — the scope rules checked against a local database with the real services (run it with `node --conditions=react-server --env-file=.env --import tsx scripts/client-scope.ts`).
```

- [ ] **Step 3: Roadmap**

Replace `- [ ] AqarArena Sales, step 4: comparisons, clients and follow-ups, team page` with:

```markdown
- [x] AqarArena Sales, step 4: clients (one per phone within a developer; agents their own, leads the team's; stages, notes, follow-ups on Cairo's clock with today's count on the menu; transfer and delete by leads), a file per client with every offer, share, hold, comparison, note, stage and transfer written with the event, offers and holds on clients, comparisons of 2 to 4 units with the client's page `/c/[token]`, the team page, the leads' CSV export, and the client-data clause in the terms and privacy policy
- [ ] Before releasing step 4:
  - [ ] **Legal review** of the client-data clauses (privacy section 8, terms section 5, Arabic and English; `src/content/pages.ts`), spec sections 9 and 12
  - [ ] Run `scripts/client-scope.ts` once against a real PostgreSQL on this machine (a Docker `postgres`, migrated and seeded; the script refuses any other host): the local PGlite database runs one transaction at a time, so the client-phone index and the client locks are never raced locally
```

- [ ] **Step 4: Commit**

```bash
git add README.md docs/ROADMAP.md
git commit -m "Docs: AqarArena Sales clients, follow-ups, comparisons, the team page and the CSV export; legal review before launch"
```

---

### Task 22: Whole-branch verification, release checklist and hand-off

- [ ] **Step 1: Automated checks**

Run, one after another: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: lint and types clean; every test passes (the new files: `cairo-time`, `clients`, `client-activity`, `comparison`, `team`, `csv`, plus the extended `format`, `scope`, `hold-errors`, `offers`, `offer-token`, `offer-snapshot` tests); the build lists `/sales/clients`, `/sales/clients/new`, `/sales/clients/[id]`, `/sales/clients/export`, `/sales/compare`, `/sales/comparisons/[id]`, `/sales/team` and `/c/[token]`.

Then: `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` prints `-- This is an empty migration.`, and `git diff main --stat -- prisma/migrations` shows only the new `sales_clients` folder (no edited migration). Check the new migration has no `DROP` and no `ALTER COLUMN … TYPE`: `grep -nE "DROP|ALTER COLUMN" prisma/migrations/*_sales_clients/migration.sql` prints nothing.

Invisible characters: `git diff main | grep -nP "[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}\x{00A0}]"` prints nothing (the code writes them only as `\u…` escapes).

- [ ] **Step 2: The scope script**

With nothing else using the test database: `node --conditions=react-server --env-file=.env --import tsx scripts/client-scope.ts` prints `client-scope OK: …`.

- [ ] **Step 3: Test data (scratchpad, not committed)**

A scratch script (`node --conditions=react-server --env-file=.env --import tsx <file>`) that, with `hashPassword` from `src/lib/portal/password.ts`, prepares on the throwaway database:
- developer X (the seeded one with the most available units) with discount limits 2% / 5%; developer Y with another published project;
- sales accounts `x-agent1`, `x-agent2` (AGENT), `x-lead` (LEAD) for X, `y-lead` for Y, all `mustChangePassword: false`;
- the passwords in a scratchpad JSON file, never in chat.

- [ ] **Step 4: Browser checks on `next start` at 360 px**

The app's Browser pane doesn't hydrate admin and Sales forms when it is hidden, so drive Chrome directly: build with the worktree `.env`, start `npm run start -- -p 3001` in the background (`NEXT_PUBLIC_SITE_URL=http://localhost:3001`), and reuse the CDP driver `cdp.mjs` from `docs/superpowers/plans/2026-11-16-phase-2-sales-search-and-holds.md` (Task 17, Step 4), with the viewport set to 360 × 800 (and 1280 × 800 for the wide checks). The database serves one transaction at a time: run the scenarios in order, never two at once. Note the result of each:

1. **Clients:** `x-agent1` adds a client with phone `01012345678` and a follow-up an hour from now → «متابعات النهارده» lists it and the menu shows «عملائي ١»; `x-agent2` adding `+20 101 234 5678` gets «العميل ده مسجّل عند x-agent1» under the phone; `x-agent1` adding it again gets «… عندك بالفعل»; `y-lead` can add the same phone for Y. A follow-up tomorrow at 00:30 Cairo time is not in today's list; one yesterday shows «متأخرة».
2. **Scope:** `x-agent2` opening `x-agent1`'s client by its address gets the not-found page; posting `updateClientStatusAction` for it by hand answers «العميل ده مش موجود»; `x-lead` sees the client with its owner; `y-lead` gets not found and an empty list of X's clients; `/sales/team` as `x-agent1` is not found and has no menu link.
3. **The file:** a stage change, a note, a hold for the client (cancelled, then another confirmed), an offer for the client from the new-offer form (picked from the list), its WhatsApp tap, a 3% offer waiting and `x-lead` approving it, a cancel: each adds one line, newest first, the offer lines linked. A hold left to run out (set its `expiresAt` in the past in Prisma Studio, then open the unit) adds «… خلص وقته من غير تأكيد».
4. **Transfer and delete:** `x-lead` transfers the client to `x-agent2` (only X's active salespeople are offered; a disabled account isn't) → `x-agent1` no longer sees it; `x-lead` deletes it after the confirm → «العميل اتمسح ✓ …», the file is gone; its offers are «اتلغى» and named «عميل محذوف» with no phone or email (the share screen is gone; `/o/<token>` shows the cancelled banner and «عميل محذوف» on the cover, in Arabic and English); its hold's note is «عميل محذوف»; with `OFFER_PDF=on` and a test Blob store (only if the user gives one), the issued offer's PDF blob is deleted after the commit. In Prisma Studio or `psql`, search every table for the client's name, phone and email: nothing.
5. **Compare tray:** ＋ on three search rows and «إضافة للمقارنة» on a unit page → «٣ وحدات للمقارنة»; a fifth is refused; the tray survives a reload and follows in a second tab; with site storage blocked it works for the visit without errors.
6. **Comparison:** «قارن» → the units side by side; each plan's down payment equals the unit page's calculator; «شيل» drops a unit; the link made for a client → «الرابط جاهز ✓», the tray is empty, the client's file has the line; WhatsApp's `href` is `https://wa.me/20…?text=…` (read it, don't follow it) and tapping it adds one line once; `?u=` with a unit of Y shows only X's units and the notice.
7. **`/c/[token]`:** the client's page at 360 px and 1280 px shows the snapshot with the date and the salesperson's contact; mark one unit sold in the portal → its «الوحدة دي مبقتش متاحة» badge and the banner; raise a unit's price → the page's price doesn't change. `curl -sI` shows `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`; `/c/x` is a 404 from the proxy (not a redirect to `/ar`); `/robots.txt` disallows `/c/`.
8. **Team page:** as `x-lead`, the figures for `x-agent1` match the database (offers issued, holds made and confirmed in the last 30 days, live holds); approving from «مستنية موافقتك» works.
9. **CSV:** as `x-lead`, «تصدير CSV» downloads a file that starts with the bytes `EF BB BF` (`head -c 3 file | xxd`), opens with readable Arabic, has one row per X client and none of Y's; a client named `=1+1` is written `'=1+1`; the log line has only the developer and the count; as an agent, 404; the 11th export in an hour, 429.
10. **Terms and privacy:** `/ar/privacy`, `/en/privacy`, `/ar/terms`, `/en/terms` show the new sections, numbered in order, dated 25 November 2026.
11. **Developer delete:** in the admin, delete developer Y → it goes, with its accounts, clients, comparisons and lines (no foreign-key error).
12. **Layout:** every new Sales screen at 360 px and 1280 px, light and dark: no horizontal page scroll (the comparison table scrolls inside its own frame), every tap target at least 44 px, each label tied to its control (`htmlFor`) with hints and errors on `aria-describedby`, focus returning to the section heading after a form saves.

Fix anything that fails, re-run Step 1, and commit the fixes in the task they belong to (a new commit, named after it).

- [ ] **Step 5: Code review**

Run the `code-review` skill on the branch diff against `main` and fix what it confirms; re-run Step 1.

- [ ] **Step 6: Release checklist (for the PR description)**

- The migration `sales_clients` only adds (new enums, tables, nullable columns, indexes; one partial unique index and one CHECK by hand; one backfill `UPDATE` of `UnitHold.convertedAt`). The Vercel build runs `prisma migrate deploy` on production: nothing else to run by hand.
- No new environment variables.
- Before launch: the **legal review** of the client-data clauses (spec 9 and 12; roadmap item), and `scripts/client-scope.ts` once on a real PostgreSQL on a local machine (roadmap item).
- After deploy: open `/c/<a real token>` and check its headers (`noindex`, `private, no-store`); `/c/x` is 404.
- The partial unique index `Client_developerId_phoneKey_key` and the CHECK `Comparison_units_count` must never be dropped (README).
- Deleting a client is a real erasure (offers cancelled and renamed «عميل محذوف» without phone or email, snapshots and PDF blobs included; holds' notes too); `scripts/client-scope.ts` proves no name, phone or email survives in any row. Say so in the PR, since phase 3 offers are now cancelled by it.

- [ ] **Step 7: Hand-off**

Report what was built and checked, any scenario that needed a fix, and the two open items (legal review; the scope script on real PostgreSQL). Do **not** clean up: leave the `aqararena-p4-test` database, the worktree `.env`, the `next start` server and the scratchpad files, and list them for the controller. Pushing and opening the PR (base: `main`) happen when the user asks.
