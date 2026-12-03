# Investor Dashboard — plan

Owner request (2026-12-03): one premium, advanced dashboard that our 2–3 investors
can open. It should feel like the real admin panel and show the whole business —
revenue, payments, school and college deals, website reach, product usage — and
especially what came in **because of each investor**. Investors can look at
everything and change nothing.

Branch `feat/investor-dashboard` (worktree `TieEdu-investor`), based on `origin/main`.

---

## 1. Rules that do not bend

1. **Read-only by construction.** The investor API router answers `GET` only; any
   other method gets `405` before a handler runs. The investor screens have no
   edit, delete or save controls. Changes happen only in the owner's admin screen,
   which needs `role = admin`.
2. **Real numbers only.** Every figure is counted live from the ledgers that hold it
   (orders, HQ sales, HQ finance, schools, users, course progress, certificates).
   Nothing is typed in by hand except deals that have no system record yet, and
   those are labelled "Recorded by TiEEdu". Test payments (`gateway = mock`) are
   never counted, unless `INVESTOR_INCLUDE_TEST=1` is set for a local preview, and
   then every screen shows a "Test data" banner.
3. **No student personal data.** No student name, email, phone, roll number or
   parent detail ever leaves the server on these routes. Students appear only as
   counts. School and college names and deal values are shown (these are
   business facts). Payment rows show date, product, amount and source only.
4. **A data source that is down says so.** If Postgres (HQ, schools) is unreachable,
   that card shows "Source unavailable" — never a zero that looks like a fact.
5. **Every view is logged.** Each investor request writes one line (investor, page,
   time) to the investor view log, which the owner can see.

## 2. Who sees what

| Person | How they get in | What they see |
|---|---|---|
| Investor | Signs in with their own email (normal TiEEdu login). The email must match an **active** investor record. | The full dashboard. Their own "Your impact" section. |
| Owner / admin | `role = admin` | Everything the investors see (with an investor switcher to preview each one), plus the Manage screen. |
| Anyone else | — | "No investor access" page. |

Per-investor settings (owner sets them; defaults in brackets):

- `deal_scope`: `all` — see every deal, other investors' deals marked "Another investor" without the name; or `own` — see only their own deals plus company totals. [`all`]
- `show_amounts`: exact rupees, or growth % and ranges only. [exact]
- `can_print`: may open the print-ready monthly report. [yes]

These three settings answer the open questions from the chat; the owner can change
them per investor at any time.

## 3. Attribution — "because of this investor"

There was no field anywhere saying which deal or payment came through which
investor. This plan adds three ways, from strongest to weakest:

1. **Deals (schools, colleges, corporates).** Each deal in the deal ledger has an
   `investor_id`. A deal can be linked to a live record — an HQ sales lead
   (`fellow_lead`) or a school tenant (`school`) — and then its stage, value and
   student count are read live from that record instead of the ledger.
2. **Investor link for payments.** Each investor gets a ref code (`INV-XXXX`).
   A visitor who lands on `tieedu.in/?ref=INV-XXXX` (with analytics consent) keeps
   that code for 60 days; checkout sends it, the server checks it against active
   investors, and stamps the order with `inv_ref`. Paid orders with that stamp
   count as the investor's revenue.
3. **Reach via the link.** Page views that arrive with the ref code are counted as
   the investor's reach.

## 4. Website reach (new, first-party, anonymous)

Existing page-view tracking only covers email leads. A new count-only beacon:

- Sent on each route change, **only with Analytics consent** (same rule as the
  rest of the site — so the numbers are lower than true traffic, and the screen
  says so).
- Body: path, referrer host, UTM source, investor ref code. No cookie, no IP,
  no user id stored.
- Server keeps daily aggregates: views per day, per page group, per source;
  unique visitors per day via a salted hash that is rotated daily and never
  written to disk.
- Flushed from memory to the store every 5 minutes; history starts on the day this
  ships, and the screen says "Tracking since <date>".
- Admin, investor, HQ, auth, API paths are never counted.

## 5. Screens (`/console/*`, shown to investors as "TiEEdu Administrator"; old `/investor` links redirect)

Own shell (no site navbar), Warm Paper tokens, light and dark, phone-friendly.
Left rail on desktop, scrollable tab strip on phone. Header: live dot + "Last
updated", date range (7d / 30d / 90d / 12m / all), investor name, sign out.

1. **Overview** — KPI tiles with sparklines and change vs previous period
   (revenue, paid orders, schools & colleges live, learners, new sign-ups,
   site visitors); "Your impact" card (deals, revenue and share via this
   investor); revenue area chart; deal funnel; latest milestones; today's live
   ticker (sign-ups, payments today).
2. **Revenue** — monthly revenue stacked bars (Learners B2C / Institutions B2B),
   by product, average order value, coupon share, investor-attributed revenue
   line; recent payments table (date, product, amount, source — no names).
3. **Deals** — pipeline funnel by stage, deal table (name, type, city, students,
   value, stage, investor, signed date), filters by type/stage/investor, win
   rate, average days to close, top cities, lost-reason counts.
4. **Reach** — visitors and page views over time, sources (Google, Instagram,
   WhatsApp, direct, investor links…), top page groups, sign-up conversion,
   email campaign totals.
5. **Product** — learners, active learners (7d/30d), course enrolments and
   completions, certificates issued, tests taken, sign-up cohorts.
6. **Updates** — milestone feed written by the owner (title, body, date, tag).
7. **Report** — print-ready one-page monthly report with the investor's name as a
   watermark; "Print / Save as PDF" uses the browser.

Plus **Manage** (`/console/manage`, admin only): investors (add, settings, ref
code, deactivate), deals (add/edit/link to HQ lead or school), updates, view log.

## 6. Data model (JSON store, `loadDb`/`saveDb`)

Small, rarely written, must persist everywhere (Postgres is optional in dev), so
the JSON store is used, not Postgres.

- `investors[]`: id, name, firm, email, ref_code, active, deal_scope,
  show_amounts, can_print, created_at, updated_at.
- `investor_deals[]`: id, name, kind (school/college/corporate/other), city, state,
  students, value_inr, received_inr, stage, lost_reason, investor_id|null,
  link {kind: 'hq_lead'|'school', id}|null, signed_on, note, created_at, updated_at.
- `investor_updates[]`: id, title, body, tag, date, created_at.
- `investor_reach`: { since, days: { 'YYYY-MM-DD': { views, uniques, groups{}, sources{}, refs{} } } }.
- `investor_views[]`: investor_id, path, at — capped at 5,000 rows.
- `orders[].inv_ref`: stamped at checkout when a valid code is sent.

## 7. API

Investor (`/api/investor`, session + active investor or admin, GET only):
`/me`, `/snapshot?range=` (one snapshot feeds every screen, cached 30 s),
`/updates`, `/report?month=`. Admin may pass `?as=<investor_id>` to preview.
A month still in progress is compared with the same days of the month before.

Public: `POST /api/investor/beacon` (count-only, rate-limited per IP in memory,
always answers 204).

Admin (`/api/admin/investors`, `requireAdmin`): `GET /` (investors, deals,
updates, view log), `POST /`, `PATCH /:id`, `POST|PATCH|DELETE /deals`,
`POST|DELETE /updates`, `GET /link-options` (HQ leads and schools to link).

## 8. Phases

- **P1 Backend** — store, aggregator, investor API, admin API, beacon, checkout
  `inv_ref` stamp, tests (`npm run test:investor`).
- **P2 Investor screens** — shell, SVG chart kit (area, stacked bars, funnel,
  donut, sparkline), the six screens.
- **P3 Manage screen** — investors, deals, updates, view log.
- **P4 Report + tracking** — print report, beacon + ref capture in `_app`.
- **P5 Checks** — `tsc` both sides, `next lint`, backend tests, browser check.

## 9. Needs from the owner

- Investor names, firms and sign-in emails (added in Manage, not in code).
- Which existing deals came through which investor (add them in Manage, or link
  HQ leads).
- Whether any investor should get `own` scope or ranges-only amounts.
- Note: no school CRM exists yet (`SCHOOLS_LANDING_PAGE_PLAN.md` is unbuilt), so
  school deals start in the deal ledger until that CRM exists.

## 10. Status

- [x] P1 backend — `backend/src/investor/*`, `routes/investor.routes.ts`, checkout stamp, `npm run test:investor` (53 checks pass)
- [x] P2 investor screens — `/investor`, `/revenue`, `/deals`, `/reach`, `/product`, `/updates`
- [x] P3 Manage — `/investor/manage`
- [x] P4 report + tracking — `/investor/report`, `lib/investorTracking.ts` in `_app`
- [x] P5 checks — tsc (both), next lint, backend tests, headless-browser screenshots (light, dark, phone, owner, tooltip) on a scratch copy of dev data, 2026-12-03
- [ ] Not committed yet. After deploy: add real investors and deals in Manage; reach numbers start from deploy day.
