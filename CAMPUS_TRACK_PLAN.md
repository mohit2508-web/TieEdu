# Campus Track — Training Tracker Portal (Full Plan)

Date: 2026-11-21 · Status: plan, waiting for owner go-ahead · Target: MVP live today

A **separate portal** for a college (first client: GLA) that runs its own placement-prep
programme (~500 students, split into batches, one trainer per batch, 4–5 programme heads).

It is **not** built on the existing `/tpo`, `/hq`, `/school` or `/admin` code. Only the
low-level plumbing is shared (Postgres connection, password hashing, JWT, email sender,
pdf-lib). It has its own tables, roles, APIs, pages, layout and login.

---

## 1. Who uses it and what each person sees

| Person | Count | Login | Sees | Never sees |
|---|---|---|---|---|
| **Programme Head** | 4–5 | own email (recommended) or one shared account | every batch, every trainer, every student, all charts, all reports; assigns trainers to batches | the rest of TiEEdu |
| **Trainer** | ~8–12 | own email | only their own batch(es): attendance, marks, readiness, calls, notes, batch reports | other batches, other trainers' data, the rest of TiEEdu |
| **Student** | ~500 | own college email, credentials sent by us | only their own: readiness, attendance, marks, remarks and call notes that are marked "visible to student" | other students, internal notes, trainer metrics, the rest of TiEEdu |
| **TiEEdu super admin** (owner) | 1–2 | existing admin | creates the college (org), imports lists, sends credentials, support | — |

"Sees only this portal" is enforced on the **server**, not only by hiding menus (see §4).

---

## 2. Multi-college / multi-industry structure (answer to "/tpo/instance theek nahi hai to kya karein")

### 2.1 Why not `/tpo/gla` style URLs
- `tpo` is a role name, not a product. This portal serves trainers, heads and students, and later companies.
- Putting the college in the URL (`/tpo/gla`) lets people guess other colleges' URLs and tempts code to read the tenant from the URL. Tenant must come from **the login**, never from the URL.
- It mixes with the old TPO portal, which the owner wants kept apart.

### 2.2 Recommended structure (3 stages, same code throughout)

| Stage | URL | When | What is needed |
|---|---|---|---|
| **1 – Today** | `tieedu.in/track` (login at `/track/login`) | GLA MVP | nothing extra. The user's org is read from their membership after login. Login page can take `?org=gla` only to show the GLA logo. |
| **2 – 2nd/3rd college** | `gla.track.tieedu.in`, `xyz.track.tieedu.in` | when a second client signs | one wildcard DNS record `*.track` + Next.js middleware that maps host → org (for logo/branding only; data access still comes from login) |
| **3 – Big clients** | `placement.gla.ac.in` (their own domain) | premium clients | client adds a CNAME; we add the domain on the org row + TLS certificate |

The owner can sell it white-label: the portal shows **the client's name and logo**; TiEEdu appears only as a small "Powered by TiEEdu" line in the footer (owner decides, D6).

### 2.3 Data hierarchy (works for colleges and industries)

```
Organization  (type: college | company | training_institute)   e.g. GLA University
 └─ Programme  (e.g. "Placement Prep 2027 — Final Year")          weights, dates, target companies
     └─ Batch   (e.g. "Batch A — CSE 1")                           1 lead trainer (+ optional co-trainer)
         └─ Students (members)
```

- Each org has **labels** so the same screens work for industry: college → "Student / Trainer / Programme Head"; company → "Trainee / Mentor / L&D Head". Stored in `trk_orgs.labels`.
- One org can run many programmes (e.g. 3rd-year and final-year), each with its own batches.
- Adding a new college = create org row + import lists. **No new code, no new route.**

### 2.4 Note on the portals already in the repo
`/tpo`, `/hq`, `/school`, `/project-pulse`, `/admin` each grew their own login and shell.
Campus Track is built with a reusable **portal shell** (own layout, own login, scope lock, own
nav) so that later the other portals can move onto the same pattern. That clean-up is **not**
part of today's work.

---

## 3. Feature list (everything the owner asked for)

### 3.1 Programme Head — main dashboard (`/track/head`)

**Top strip (KPI tiles):** total students · average readiness · attendance % (last 7 days) ·
tests this week · students behind · calls made this week · trainers behind.

**Charts (all clickable → filtered list):**
1. **Readiness trend** — line chart, daily average readiness per batch (one line per batch) over the programme.
2. **Readiness bands** — stacked bar per batch: Ready / On track / At risk / Not started.
3. **Attendance trend** — line chart, daily attendance % per batch.
4. **Test performance** — weekly test average per batch (bar) + distribution of scores (histogram).
5. **Trainer scorecard** — table + bar: batch readiness change, attendance marked on time %, marks entered on time %, calls to at-risk students, overdue follow-ups.
6. **Daily activity heatmap** — rows = batches, columns = days; colour = % of students present/active.
7. **Who is behind** — ranked list of students with reasons (see §5.3), with batch and trainer.

**Actions:**
- Create / rename / archive batches.
- **Assign trainer to batch** (and change it; history is kept so old records stay with the old trainer).
- Move a student between batches (history kept).
- Add / deactivate trainers and students; resend login.
- Set readiness weights for the programme (§5.1).
- Create tests (daily/weekly/mock/company) for all batches at once.
- Download any report (§6) — **"Management report" one-click button**.
- Search any student → full student page (same as trainer view + history across batches).
- Audit log: who changed what, when (attendance edits, marks edits, reassignments).

### 3.2 Trainer dashboard (`/track/trainer`)

**Home:** today's session card ("Mark attendance" button) · my batch KPIs · "Needs attention today" list · follow-ups due today · upcoming tests.

**Students list (main screen):** one row per student
`Name · Roll · Attendance % · Last test · Avg marks · Readiness (score + band + arrow) · Last call · Status flag · [Call] [Note] [Open]`
Sort, filter (band, behind, absent today, not called in 7 days), search.

**Attendance:**
- Create a session (date, topic, time) or use the scheduled one.
- Grid: all students pre-filled "Present"; tap to switch Absent / Late / Excused.
- Optional **attentiveness** 1–5 per student (the "kitna attentive hai" ask) — quick tap, default blank.
- Absent → optional reason (dropdown: sick, family, college exam, no reason, other + text).
- Trainer can edit for 48 hours; after that only a Head can edit. Every edit audited.

**Marks:**
- Test types: **Daily test, Weekly test, Mock, Company test** (company tag e.g. Infosys, TCS).
- Enter marks in a grid (keyboard friendly) **or** upload CSV (roll, marks, section marks).
- Per student: marks, max marks, attempted/absent, optional "attentive in test" 1–5, optional time taken.
- Shows batch average, highest, lowest; flags students below pass line.

**Readiness:** computed automatically (§5.1) — trainer sees score, band, trend line and which part is pulling it down.

**Call + call log (new feature):**
1. Trainer taps **Call** on a student row → chooses *Student / Father / Mother / Guardian* (numbers from the import).
2. The system **immediately records the call start time** (click time) and opens the phone dialer (`tel:` link). On desktop it shows the number + a QR code to dial from the phone, and still logs the time.
3. When the trainer comes back to the portal (page becomes visible again) a **"How did the call go?"** sheet opens automatically:
   - Outcome: Connected · No answer · Busy · Switched off · Wrong number
   - Duration (pre-filled from time away, editable)
   - Spoke to (student / parent)
   - Notes (free text — what was discussed)
   - Reason category (absence, low marks, not attentive, motivation, family issue, health, other)
   - Follow-up date (optional → shows in "Follow-ups due")
   - **Visible to student?** (default: yes for call summaries, as the owner asked; trainer can switch to internal)
4. If the trainer closes without filling, the call stays as "Notes pending" and shows on the trainer home until filled.
5. Every call is in the student's timeline with time, who called, outcome, notes.

Honest limit: a `tel:` link cannot read the real call duration or record audio. Real duration and recording need a telephony provider (Exotel / Knowlarity click-to-call, paid, needs consent) — planned as Phase 3, not today.

**Remarks / notes:** add a note anytime (general, praise, concern, absence reason) with "visible to student" switch.

**Student page (trainer view):** profile + parent contacts · readiness trend chart · attendance calendar · marks table + chart vs batch average · full timeline (attendance, tests, calls, notes) · download this student's PDF.

**Reports:** batch report PDF + CSV, student PDF, behind-list PDF (§6).

### 3.3 Student view (`/track/me`)
- Welcome + programme name + days left.
- **Readiness score** gauge (0–100) + band + trend line + "what will raise it" (e.g. "Attendance is 68% — attend the next 5 sessions to reach 75%").
- Attendance: %, calendar (present/absent/late), absence reasons recorded.
- Marks: every test with marks, max, **batch average** (no other names), trend chart.
- Trainer remarks marked visible.
- Calls/talks with them or their parents that are marked visible: date, who called, summary, reason recorded.
- Upcoming tests / sessions.
- Nothing else: no other student, no rank list with names, no internal notes, no trainer metrics, no TiEEdu menus.

### 3.4 Super admin (owner) — inside existing `/admin`, one small tab "Campus Track"
- Create org (name, slug, type, logo, colour, labels), programme, batches.
- **Import** students / trainers / heads from Excel/CSV with preview, validation and duplicate check.
- Send credentials (only after owner says go), see activation status, resend.
- Impersonate-free support: view org stats only.

---

## 4. Isolation — "they see only this portal, nothing else of TiEEdu"

1. **Separate accounts with a scope lock.** Trainer, head and viewer logins the portal creates have `portal_scope = 'track'`. **Students are not locked** (owner's call, 22 Nov 2026): a student's login is a normal TiEEdu account that opens both `/track` and the main app. The main site's account menu shows "My training" (`track_member`), and the student portal header shows "TiEEdu app". At boot, `syncTrackAccounts()` unlocks students an earlier version had locked. Students follow the normal 2-device limit.
   - **Separate sign-in for the portal (students).** The portal keeps its own session: `portal: 'track'` on login, refresh, logout, forgot and reset gives its own cookie (`tieedu_trk_refresh`), its own session rows, an access token marked `pt: 'track'` and its own 2-device limit. A student's main-app login does not open `/track` (401 `track_login`), and a portal token opens nothing outside `/api/track` and auth. Signing in or out of one never touches the other, so both apps can be installed side by side (manifest ids `/` and `/track`). Staff tokens of either kind still open the portal. Frontend: `lib/trackSession.ts`.
2. **Server lock (the real guarantee):** a middleware runs before every `/api/*` route. If the token's user has `portal_scope = 'track'`, only `/api/track/*` and the auth endpoints (login, refresh, logout, set/reset password) are allowed. Everything else → `403`. So even typing a TiEEdu URL or calling an API directly shows nothing.
3. **Frontend lock:** `_app` checks the scope; any page outside `/track/*` redirects to the user's home (`/track/head`, `/track/trainer` or `/track/me`). The `/track` layout has **no TiEEdu header, footer, nav, popups, sale banners, chat, push prompts**.
4. **Data scope on every query:** every table has `org_id`; every query takes `org_id` from the signed-in membership (never from the client). Trainer queries also filter on batches where they are the assigned trainer. Student queries filter on their own member id. Tests assert this (like `school-tenant.test.ts`).
5. **App install:** `/track` gets its own PWA manifest (name = college name, icon = college logo, start URL `/track`). "Install app" on phone → opens straight into the portal. If they log in with these credentials in the TiEEdu mobile app, the app shows only the `/track` view (same scope lock).
6. **Email conflict:** if a student's email already has a normal TiEEdu account, we do **not** merge silently — we list them for the owner (decision D4).

---

## 5. Rules and formulas

### 5.1 Readiness score (0–100), per student, recomputed on every change + nightly snapshot

| Component | Default weight | How it is measured |
|---|---|---|
| Weekly / mock / company tests | 40% | average % of marks, recent tests weigh more (last 4 tests ×1.5) |
| Daily tests | 20% | average % of last 10 daily tests |
| Attendance | 20% | present % (late = 0.5) over the programme |
| Attentiveness | 10% | average of trainer's 1–5 ratings (sessions + tests) → % ; if never rated, its weight is shared to the others |
| Consistency | 10% | % of last 14 days with attendance or a test attempt; minus if 3+ absences in a row |

- Weights are editable per programme by a Head (must total 100). Change is audited and old snapshots are kept.
- **Bands:** Ready ≥ 70 · On track 50–69 · At risk < 50 · Not started (no data yet).
- Student sees the score and the breakdown in plain words.

### 5.2 Trainer "behind" score (for Heads)
A trainer is flagged **behind** if any of these is true for the last 7 days:
- attendance not marked on the session day for > 1 session,
- marks not entered within 48 h of a test,
- at-risk students not called in 7 days > 30% of their at-risk list,
- follow-ups overdue > 5,
- batch average readiness fell 5+ points while others rose.

### 5.3 Student "behind" reasons (shown as chips)
Attendance < 75% (14 days) · 2+ absences in a row · last weekly test < 40% · readiness fell 10+ points in a week · no attempt in last 3 daily tests · at-risk and not called in 7 days · attentiveness ≤ 2 in 3 sessions.

All thresholds are config values, listed in one file, owner can change.

---

## 6. Reports (PDF + CSV, one click)

| Report | Who | Contents |
|---|---|---|
| **Management report** (one click) | Head | cover (college logo, programme, date range) · KPI tiles · readiness trend chart · bands per batch · attendance trend · test averages · trainer scorecard · top 10 improvers · behind list with reasons · calls summary |
| **Programme CSV** | Head | one row per student: name, roll, branch, batch, trainer, attendance %, sessions, absences, avg daily %, avg weekly %, readiness, band, last call, calls count, behind reasons |
| **Batch report** PDF + CSV | Trainer (own batch), Head (any) | same as above for one batch + per-test marks table |
| **Trainer report** PDF | Head | one trainer: compliance, calls, batch trend |
| **Student report** PDF | Trainer, Head (student downloads own) | profile, readiness breakdown + trend, attendance calendar, all marks, visible remarks; internal notes only in the staff copy |
| **Behind list** PDF + CSV | Trainer, Head | students behind + reasons + last contact |
| **Attendance register** CSV | Trainer, Head | student × session matrix |
| **Call log** CSV | Trainer, Head | every call with outcome and notes |

- Filters on all: date range, batch, band.
- PDF built server-side with pdf-lib (charts drawn as vectors — same method as `lib/collegeReport.ts`), so the numbers in the PDF always equal the dashboard.
- CSV opens in Excel (UTF-8 with BOM).
- Every download is written to the audit log (who, which report, when).
- Note: the "aggregates only" rule (E2) was for reports on TiEEdu's own students. Here the college gave us the data and runs the programme, so **named** reports go to its own heads and trainers. Owner to confirm (D7).

---

## 7. Data model (Postgres, tables prefixed `trk_`, own migration file `db/trackMigrate.ts`)

```
trk_orgs            id, slug, name, type, logo_url, theme_color, labels jsonb, custom_domain, status, created_at
trk_programmes      id, org_id, name, starts_on, ends_on, weights jsonb, thresholds jsonb, status
trk_members         id, org_id, user_id, role(head|trainer|student|viewer), name, email, phone,
                    roll_no, branch, section, year, parent1_name, parent1_relation, parent1_phone,
                    parent2_name, parent2_relation, parent2_phone, status(active|inactive), created_at
trk_batches         id, programme_id, org_id, name, schedule jsonb, status
trk_batch_trainers  batch_id, member_id, role(lead|co), from_at, to_at          -- history
trk_batch_students  batch_id, member_id, from_at, to_at                          -- history
trk_sessions        id, batch_id, org_id, date, topic, starts_at, ends_at, created_by
trk_attendance      session_id, member_id, status(present|absent|late|excused), attentiveness 1-5,
                    reason_code, reason_text, marked_by, marked_at          UNIQUE(session_id, member_id)
trk_tests           id, programme_id, batch_id NULL(=all), org_id, kind(daily|weekly|mock|company),
                    title, company_tag, date, max_marks, sections jsonb, pass_pct
trk_scores          test_id, member_id, marks, section_marks jsonb, attempted, attentiveness,
                    minutes_taken, entered_by, entered_at                   UNIQUE(test_id, member_id)
trk_calls           id, org_id, student_id, caller_id, spoke_to(student|father|mother|guardian),
                    started_at, duration_min, outcome, reason_code, notes, follow_up_on,
                    follow_up_done_at, visible_to_student, status(pending_notes|done), edited_at
trk_notes           id, org_id, student_id, author_id, kind(general|praise|concern|absence),
                    text, visible_to_student, created_at
trk_readiness_daily member_id, date, score, band, parts jsonb            PK(member_id, date)
trk_audit           id, org_id, actor_id, action, entity, entity_id, before jsonb, after jsonb, at
trk_credentials     member_id, invite_sent_at, activated_at, last_login_at
```
Indexes on `(org_id, …)` for every hot query. 500 students × ~100 sessions = 50k attendance rows — small.

---

## 8. API (`/api/track/*`, own router, own guard `middleware/trackAuth.ts`)

```
POST /api/track/auth/login · /refresh · /logout · /set-password · /forgot
GET  /api/track/me                         → role, org branding, home path
# Head
GET  /api/track/head/overview?from&to      → KPIs + all chart series
GET  /api/track/head/trainers              → scorecard
GET  /api/track/head/behind
CRUD /api/track/head/batches, /assign-trainer, /move-student, /members, /tests, /weights
GET  /api/track/head/audit
# Trainer (scoped to own batches)
GET  /api/track/trainer/home
GET  /api/track/trainer/students?batch&filter
POST /api/track/trainer/sessions           PUT /sessions/:id/attendance
POST /api/track/trainer/tests/:id/scores   POST /tests/:id/scores.csv
POST /api/track/trainer/calls (start)      PUT /calls/:id (finish notes)
POST /api/track/trainer/notes
GET  /api/track/students/:id               (head or own trainer)
# Student
GET  /api/track/me/summary
# Reports
GET  /api/track/reports/:kind.(pdf|csv)?scope&from&to
# Super admin
POST /api/admin/track/orgs, /import (preview + commit), /send-credentials
```

---

## 9. Screens (frontend `pages/track/*`, own layout `components/track/TrackShell.tsx`)

```
/track/login                 college-branded login, forgot password
/track/set-password          from the invite email
/track/head                  dashboard (charts)
/track/head/batches          batches + assign trainers
/track/head/trainers         scorecard, trainer page
/track/head/students         all students, search, filters
/track/head/reports          report centre
/track/head/settings         weights, thresholds, tests, audit
/track/trainer               home
/track/trainer/students      main list (call / note / open)
/track/trainer/attendance    session grid
/track/trainer/tests         tests + marks grid / CSV
/track/trainer/reports
/track/student/[id]          student page (trainer + head)
/track/me                    student view
```

Design: clean, premium, desktop-first with full mobile support (trainers will call from phones).
Left rail on desktop, bottom tabs on phone; light + dark; college colour as accent (logo colour
never changed). Charts with **Recharts** (pinned version), same palette across screens and PDFs.
All UI text in plain English. Empty states and loading skeletons on every screen. Tables:
sticky header, sort, search, CSV export.

---

## 10. Onboarding the GLA data (credentials)

1. Owner sends Excel/CSV with columns:
   `name, email, phone, roll_no, branch, section, year, batch, parent1_name, parent1_relation, parent1_phone, parent2_name, parent2_relation, parent2_phone`
   + a trainer sheet `name, email, phone, batch(es)` + a heads sheet `name, email, phone`.
2. Admin import shows a preview: rows OK, bad emails, bad phones (Indian 10-digit normalised to +91), duplicates, emails already on TiEEdu.
3. Commit creates org members + user accounts (`portal_scope='track'`) + batch links.
4. **Credentials email** (after owner's explicit go): "Your GLA Placement Prep portal is ready — set your password" with a one-time link valid 7 days. No plain passwords in email (safer; if a mail is forwarded, nobody can log in after it is used). If the owner insists on a password in the mail, we generate a random one and force change on first login.
5. Activation tracker: who has not logged in → resend button.

---

## 11. Security and privacy checklist
- Tenant and batch scoping on every query + tests that prove a trainer of batch A gets 403/empty for batch B, a student for another student, and a track user for any non-track API.
- Phone numbers shown only to the student's own trainer(s) and heads; never to students.
- Internal notes never sent to the student API (filtered on the server, not hidden in UI).
- Rate limit on login; lock after 10 failed tries for 15 min.
- Audit log for every edit and every report download.
- Shared head account (if chosen) is **read-only** viewer; edits need a named account.
- Backups: tables live in the main Postgres, covered by the existing backup.

---

## 12. Build order — TODAY (MVP), hour by hour

Branch: `feat/campus-track` from `main` (not on `feat/fellowship-hq`).

| # | Block | Est. | Output |
|---|---|---|---|
| 1 | Migration `trk_*` tables + store layer with org scoping | 1 h | tables, typed store functions |
| 2 | Auth: track login, `portal_scope` lock middleware, set-password flow, `/track` layout + frontend redirect | 1.5 h | isolated login working |
| 3 | Admin import (CSV/Excel preview + commit), org/batch/trainer assignment | 1.5 h | GLA data loadable |
| 4 | Trainer: students list, attendance grid, tests + marks grid/CSV | 2 h | daily work possible |
| 5 | Readiness engine + behind rules + nightly snapshot | 1 h | scores everywhere |
| 6 | Call flow (log on click, return sheet, pending notes, follow-ups) + notes | 1 h | calls tracked |
| 7 | Head dashboard with charts + trainer scorecard + assign/move | 1.5 h | main dashboard |
| 8 | Student view | 0.5 h | `/track/me` |
| 9 | Reports: CSV (all kinds) + PDFs (management, batch, student) | 1.5 h | one-click downloads |
| 10 | Tests (scoping, isolation, readiness, CSV import) + `tsc` + `next lint` + browser check desktop + phone | 1 h | green checks |
| 11 | Load GLA data, send credentials (after go), handover note | 0.5 h | live |

Total ≈ 13 hours of work. If the day is short, cut order: PDFs for trainer/student (keep management PDF + all CSVs) → heatmap → PWA install. Core (login lock, attendance, marks, readiness, calls, head dashboard, student view, CSV + management PDF) stays.

## 13. Later phases
- **Phase 2 (week 1):** PWA install, WhatsApp/SMS absence alert to parents (with opt-in), auto-import daily tests taken on TiEEdu practice, weekly email digest to heads, Hindi/English toggle for parents.
- **Phase 3:** telephony click-to-call (real duration + optional recording with consent), subdomains per college, custom domains, industry labels pack, multi-programme comparisons, year-on-year.
- **Phase 4:** portal-shell clean-up for `/tpo`, `/hq`, `/school`.

## 14. Decisions needed from the owner (defaults used if no answer)

| # | Question | Default |
|---|---|---|
| D1 | Heads: individual logins or one shared login? | individual logins (audit shows who changed what); a shared read-only viewer also possible |
| D2 | Readiness weights in §5.1 OK? | yes, as written |
| D3 | Can students see batch average and their percentile (no names)? | batch average yes, percentile no |
| D4 | Students who already have a TiEEdu account — separate track account or link? | separate track-only account |
| D5 | Credentials email: set-password link or password in mail? | set-password link |
| D6 | Show "Powered by TiEEdu" in footer? | yes, small |
| D7 | Named student reports for college heads/trainers OK (unlike E2 aggregates rule)? | yes, for this programme |
| D8 | Call summaries visible to student by default? | yes (as asked), trainer can mark internal |
| D9 | Attendance edit window for trainers | 48 hours |
| D10 | URL for GLA today | `tieedu.in/track` |

## 15. Inputs needed today
1. Student list (columns in §10), trainer list with batch mapping, heads list.
2. GLA logo + programme name + start/end dates.
3. Test plan: which daily/weekly tests, max marks (or "trainers will create").
4. Go-ahead to send credential emails.

---

## 16. Build status (2026-11-21)

Built on branch `feat/campus-track` (worktree `d:\New folder (3)\TieEdu-track`), not committed yet.

- Backend: `backend/src/track/` (db, engine, store, importer, reports), `middleware/trackAuth.ts`, `routes/track.routes.ts`, scope lock + mount in `server.ts`, `portal_scope` on users, track password resets to `/track/set-password`, track accounts exempt from the 2-device limit (needed for a shared head login, D1).
- Frontend: `pages/track/*` (login, set-password, head dashboard, batches, people & import, settings & audit, trainer home, students, student page, attendance, tests & marks, calls, reports, student view, admin organisations), `components/track/*`, `lib/trackApi.ts`, `/track` excluded from the site shell, own manifest + icon.
- Checks: `npm run test:track` (67 unit checks), a live HTTP suite against PGlite (97 checks), backend + frontend `tsc`, `next lint` on all track files, and a headless-Chrome pass over every screen (desktop, 390 px phone, dark mode) with demo data.
- Changed from the plan: readiness history is computed from rows instead of a nightly snapshot table (same numbers, no cron); Excel files are imported as CSV ("Save as CSV").
- Not done: real call duration/recording (needs Exotel-type service, Phase 3); subdomains/custom domains (stage 2–3); credential emails are only sent when a head/admin presses "Send logins".
