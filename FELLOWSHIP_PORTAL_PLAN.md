# TiEEdu Fellowship HQ — Complete Portal Plan

Status: Phases 0–4 built on branch `feat/fellowship-hq` (0 = 4c796cb, 1 = 8a91005, 2a = 4cf31af, 2b = 24faf6b, 3 = 4c7bb91, 4 = 49adf9b, 5 = c6b0c92, 6 = fbfae73, 7 = c822940, 8 = 8b4cdff, 9 = see git log). All phases built; not pushed; browser checks still to do. See §14 for the build log.

Companion documents:
- GLA Implementation Plan: https://claude.ai/artifact/GoEwDSgucuybsqxeDBYdQ6
- Gap Analysis and Scale Plan: https://claude.ai/artifact/R8Ry3FvGMJDZvrNBHLZZbL

Those two documents decide **what** the Fellowship is: four pillars, three tracks, the agentic layer, the certification bar, the guarantee ladder and the scale stages. This file decides **how the software runs it**. It covers:
- one management portal, separate from `/admin` and `/tpo`, from which our team runs sales, colleges, students, exams, content, grading, certificates, partners, money and support
- the controls that stop mistakes before a student or college sees them
- the build order

---

## 0. Summary

| Question | Answer |
| --- | --- |
| What is it? | **Fellowship HQ** at `/hq`, a separate portal with its own login gate, roles and navigation. It is not a tab in `/admin`. |
| Who uses it? | Our team only: Fellowship Advisor (programme head), College Advisors (one per college), sales, assessment, content, track leads, mentors, TAs, partnerships, finance, support. |
| Who does not use it? | Students use `/fellowship/me`. College staff use `/tpo` (Fellowship tab, totals only). Recruiters use `/talent`. The owner keeps `/admin` for the rest of the platform. |
| What does it reuse? | `placement_college`, the placement invite and audit tables, the email engine (`lib/email/*`), the checkout, the skill-test engine with secure mode and blueprint draws, Pulse (repos, autograde, `similarity.ts`), certificates and verify, talent search, TPO alerts and reports, and the Warm Paper type system. |
| What is new? | The `fellow_*` tables, the HQ shell and its 14 modules, the Fellowship role catalogue, the assessment studio, the agent evaluation harness and sandboxes, the sales CRM, the college workspace, the claims checker and the two-person approvals. |
| How long? | About 16–18 engineer-weeks for everything. The GLA-critical path (phases 0, 1, 2, 3) is about 7 weeks (§11). |
| Can it be literally mistake-free? | No system can promise that. What we build is layered checks, so that every known class of mistake is caught **before** a student, college or recruiter sees it, and every change is logged and reversible (§7). |

---

## 1. Principles

1. **One portal, one source of truth.** Every college, student, test, grade, certificate, invoice and email lives in HQ. No side spreadsheets.
2. **Same rules for every college.** Test blueprint, cut-offs, rubrics, the certification bar and claims wording are locked centrally. A college can set dates, rooms, batch and local briefs only (Gap doc, "What a college can set").
3. **Nothing gets stuck.** Every item has an owner, a due date and an SLA. Overdue items escalate automatically. Every person gets a daily digest of their open items (§8).
4. **Two people for anything that cannot be undone.** Publishing results, cut-offs, certificate batches, bulk emails over 200 recipients, and refunds all need a maker and a different checker (§7.1).
5. **Totals only for colleges.** College dashboards and PDFs never show student names. This is our existing rule (`college-nudges-and-reports-rules`).
6. **Honest claims only.** The guarantee ladder is enforced by software: forbidden promises cannot be sent or published (§7.4).
7. **Reuse before build.** If a piece exists, HQ links to it or wraps it. It is not rebuilt.
8. **Separate gate.** HQ authority is its own catalogue, like `placement/permissions.ts` is separate from `lib/rbac.ts`. An HQ grant never opens `/admin`, and an `/admin` grant never opens HQ unless explicitly given.

---

## 2. Roles and permissions

New file `backend/src/fellowship/permissions.ts`, modelled on `placement/permissions.ts`. It has role defaults, additive extra grants, a wildcard only for `hq_owner`, and permissions resolved per request from Postgres (10-second cache, invalidated on write).

| Role | Scope | Main powers | Cannot |
| --- | --- | --- | --- |
| `hq_owner` | All | Everything (`*`) | — |
| `fellowship_advisor` (programme head) | All colleges | Approve colleges, sign certificate batches, approve cut-offs, see every dashboard, reassign anything | Change finance records |
| `college_advisor` | Assigned colleges | Run the college workspace end to end: checklist, roll upload, slots, staff, issues, college comms; first escalation point | Change rules, grades or certificates |
| `sales_manager` | All leads | Pipeline, assign leads, approve proposals and discounts within limit | Sign MoU without advisor approval |
| `sales_exec` | Own leads | Leads, activities, proposals (draft), sequences | Discounts beyond limit, bulk sends without approval |
| `partnerships_manager` | Employers | Employer CRM, Demo Day, interest routing, outcomes log | Student PII beyond what the student shared |
| `assessment_lead` | All | Blueprint, bank, pilots, cut-off proposals, results release (maker) | Publish alone |
| `item_writer` | Own items | Write items | Review own items |
| `item_reviewer` | Assigned items | Blind-solve, language check, approve or return | Review own items |
| `content_lead` | All | Syllabus, briefs, scenario bank, style approvals | Grade |
| `content_editor` | Assigned | Write and edit content | Publish |
| `track_lead` | One track, all colleges | Remap approvals, grading samples, calibration, integrity decisions | Change the certification bar |
| `mentor` | Assigned pods | Grade, viva reviews, alerts, doubts | See other pods' students |
| `ta` | Assigned pods | Lab help, doubt tickets, attendance corrections (with reason) | Grade |
| `finance` | All | Invoices, payments, credits, costs | Anything academic |
| `support_agent` | All tickets | Tickets, macros, escalation | Change grades or data |
| `viewer` | Chosen colleges | Read-only dashboards | Any write |

Rules:
- Every grant row has `college_ids[]` scope (null means all), `track` scope where relevant, `granted_by` and `expires_at` (optional).
- A person can hold several roles. The UI shows a role switcher, the same pattern as the placement college switcher.
- All HQ writes go to `fellow_audit`: who, what, before, after, when and why. A reason is required for overrides.

---

## 3. HQ information architecture

`/hq` uses the Warm Paper layout and the left rail from `UI_FIX_PLAN.md`, with `noindex`. It works at desktop first; phone layouts are only for the advisor's checklist and alerts.

| # | Module | Route | Primary users |
| --- | --- | --- | --- |
| 1 | Home: my tasks, alerts, national dashboard | `/hq` | Everyone |
| 2 | College Sales CRM | `/hq/sales` | Sales, advisor |
| 3 | Student enrolment and campaigns | `/hq/enrol` | Advisor, sales |
| 4 | College workspace | `/hq/colleges/[slug]` | College advisor |
| 5 | Cohorts and delivery | `/hq/cohorts/[id]` | Advisor, track leads, mentors, TAs |
| 6 | Assessment studio and test-day control room | `/hq/assessment` | Assessment team |
| 7 | Content studio | `/hq/content` | Content team |
| 8 | Grading and quality | `/hq/grading` | Mentors, track leads |
| 9 | Agent lab (harness, sandboxes, AI judge) | `/hq/agents` | Agentic lead, sandbox engineer |
| 10 | Certification | `/hq/certificates` | Advisor, programme head |
| 11 | Partners and demand | `/hq/partners` | Partnerships |
| 12 | Finance | `/hq/finance` | Finance |
| 13 | People: staff, hiring, load, training | `/hq/people` | Programme head, advisors |
| 14 | Support desk | `/hq/support` | Support, everyone (own tickets) |
| — | Reports and audit | `/hq/reports`, `/hq/audit` | Programme head, viewer |

---

## 4. Module details

### 4.1 Home

- **My tasks.** Everything assigned to me, sorted by due date: checklist steps, items to review, grades to sign, tickets, follow-ups. Overdue items are red.
- **Alerts.** Rule-raised alerts for my scope (absences, no commits, low scores, overdue SLAs).
- **National dashboard** (programme head and viewer). One row per college: stage, students, attendance, hours versus plan, milestone average, grader agreement, certification rate, open escalations, invoice status. A red flag shows when a college is more than 15 points from the national certification average.
- **Daily digest** email at 08:30 IST to every staff member: open tasks, overdue items, today's events. One email, never several.

### 4.2 College Sales CRM (selling to colleges)

Pipeline stages, each with exit criteria:

| Stage | Exit criteria (all required to move on) |
| --- | --- |
| 1. Lead | College record created (dedupe on AISHE code or website domain), decision-maker named |
| 2. Contacted | First meaningful conversation logged |
| 3. Qualified | Fit check passed: final-year batch size, lab seats, bandwidth test link sent, budget window, decision-maker identified. Fail means *Not a fit* with a reason |
| 4. Meeting / demo | Demo held; GLA case study shown; notes logged |
| 5. Proposal | Proposal generated from template (pricing calculator), approved by sales manager if discounted |
| 6. Negotiation | Changes logged; any clause outside the standard MoU needs programme head approval |
| 7. MoU signed | Signed PDF uploaded; advance invoice raised automatically |
| 8. Onboarding | Hands over to the college advisor; the 6-week checklist is created automatically |
| 9. Live | Lab started |
| 10. Renewal / expansion | Outcome report shared; next-year proposal |
| Lost | Reason required (price, timing, competitor, no lab, other) |

Features:
- **College record:** name, city, state, university, approvals, branches, final-year size, contacts (role, email, phone), source, owner, stage, value, next step and date. A record cannot sit without a next step: it shows as **stale** after 7 days with no activity.
- **Activities:** calls, meetings, emails, visits, notes, all timestamped and attached to the record.
- **Proposal generator:** produces a PDF from a template using college data and the pricing calculator (cost model from the Gap doc, "Unit economics"). The price floor is enforced: a quote below cost needs programme head approval.
- **MoU generator:** the standard MoU with fields filled in. Clause changes are tracked as a diff against the standard and need approval.
- **Email sequences to college contacts:** built on the existing `lib/email` (queue, render, tracking, unsubscribe). B2B sends go only to named contacts with a lawful basis logged. Every send passes the claims checker (§7.4).
- **Forecast:** pipeline value by stage and month; weighted forecast.
- **Reference visits:** book a GLA reference visit from the lead record.

### 4.3 Student enrolment and campaigns (selling to students)

Students are enrolled **inside a signed college**. There is no cold selling to students of unsigned colleges.

- **College landing page** `/fellowship/c/[slug]`: co-branded, with dates, tracks, the bar, FAQ, fee or deposit (if any), and a register button. It is generated from the college record, not hand-made.
- **Roll-list match:** registration checks the student's roll number against the uploaded list. Students not on the list are sent to the advisor's queue.
- **Consent:** DPDP consent captured at registration (data use, totals-only reporting, recruiter opt-in later). It is stored with a version and timestamp.
- **Payment (optional, per college):** deposit or fee through the existing checkout, with scholarship and waiver codes issued by the advisor (logged, capped per college).
- **Funnel:** invited → opened → registered → consented → paid (if required) → test slot booked → test taken. Shown per college and per branch.
- **Campaigns:** email plus in-app plus push, and WhatsApp only where configured and opted in.
  - Frequency cap: at most 1 campaign message per student per day, 4 per week.
  - Every template passes the claims checker.
  - Orientation webinar booking and reminder.
- **Never:** "guaranteed job", salary or earning figures, countdown pressure lies, or fake scarcity.

### 4.4 College workspace (the College Advisor's cockpit)

One page per college, the advisor's daily screen.

- **Onboarding checklist:** the 6-week playbook from the Gap doc ("College onboarding playbook").
  - Each step has an owner, a due date, a status (Not started / In progress / Blocked / Done) and evidence (file or note).
  - **Hard gates:** the test cannot be scheduled until the lab audit and roll list are done. The lab cannot start until mentors are filled at ratio, the load test has passed and the content is frozen.
- **Lab audit form:** seats, machines, OS, bandwidth test result (a test URL that records speed), power backup, invigilation rooms, photos.
- **Roll upload:** CSV or Excel with dry-run, diff and confirm, following the `glaImport.ts` pattern. It reports duplicates, missing fields and unmatched branches before anything is written.
- **Staff assignment:** campus lead, TAs, mentors, faculty facilitators, pod leaders. Ratios are checked live.
- **Issues log:** anything blocking, with owner and SLA. Open issues roll up to the programme head.
- **College comms log:** every message to college staff, in one place.
- **Health score (0–100):** checklist on time, attendance, hours versus plan, open issues, invoice status. Shown on the national dashboard.

### 4.5 Cohorts and delivery

- Pods (auto-formed, balanced by branch and score; editable with a reason), mentor and TA allocation.
- Attendance from QR check-in and check-out (rotating QR on the lab screen, valid 60 seconds, tied to the lab's IP range, so a photo shared on WhatsApp does not work).
- Hours ledger, approved absences (reason type, evidence, approver).
- Alerts and escalations (rules in §8).
- Remap proposals with reasons; track lead approves; student is notified; the remap is logged.
- Week plan per track: briefs released on Monday 08:00 automatically.

### 4.6 Assessment studio and test-day control room

**Item bank:**
- Item fields: stem, options, key, explanation, topic, domain, section, difficulty, source note, author, reviewers, status, exposure count, statistics (p-value, discrimination), version history.
- Workflow: Draft → Blind solve → Language check → Approved → Piloted → Live → Retired. A writer cannot review their own item. A blind-solve mismatch returns the item automatically.
- Automatic checks on save: key present; options unique; no "all of the above" unless allowed; explanation present; numeric answers have tolerance set; code items have at least 8 hidden test cases plus a reference solution that passes them all; no near-duplicate of an existing item (text similarity at 0.85 or above is flagged).
- Coding items run their reference solution in the code runner on every edit.

**Blueprint editor:** sections, counts, difficulty mix, time, weights. It shows how many live items each slot has. A blueprint with any slot under 5 live items cannot be published.

**Paper preview:** render 20 random draws as a student would see them; check the average difficulty spread (within ±3%).

**Pilot analysis:** item statistics, Cronbach's alpha per section, a fairness (DIF) report, and a suggested retire list.

**Cut-offs:** the Angoff panel tool. Panelists rate items, the system averages the ratings, the assessment lead proposes, and the programme head approves (two-person).

**Test-day control room:**
- live seat map per lab
- logged-in, started, submitted, strikes
- connection drops
- an incident log (power, network, a student unwell)
- extra-time grants (with reason)
- a re-sit list

Autosave runs every 30 seconds. A slot cannot start until the invigilator confirms the room checklist.

**Results release:**
- **Scoring:** the system scores everything twice: once by the live scorer, once by an independent batch re-score. Any mismatch blocks release.
- **Checks before release:** the system flags score distributions that look wrong (a whole slot 8 points above another, too many zeros).
- **Release:** two-person approval, then score cards are published and the track rule runs.

### 4.7 Content studio

- Track syllabus (16 weeks × 3 tracks), weekly briefs, scenario bank, agent briefs, lesson pages.
- Workflow: Draft → Edit → Technical review → Style check (automatic plus human) → Approved → Scheduled.
- **Brief template (fixed sections):** Context · Client story · Your task · Data and access · Acceptance tests · Rubric · Hints · Submission. The editor will not save a brief with a missing section.
- **Scenario bank fields:** source type (GLA department, local business, industry reviewer, open source), consent letter for real clients, data variant generator, acceptance tests, rubric, track, week, difficulty, last used cohort.
- **Content freeze:** each block's content locks 2 weeks before it starts. Changes after the freeze need track lead approval and are announced to mentors.
- Preview on phone and desktop, light and dark (reuse the audit gate from `d492829`).

### 4.8 Grading and quality

- Grading queue per mentor: submission, automatic test results, AI first-pass notes (clearly labelled), rubric form, and a "sign grade" action.
- Double-marking sample (10%), blind; the agreement dashboard (weighted kappa, differences); moderation flags.
- Calibration sessions: 3 shared submissions before each milestone; results are stored.
- Viva: AI-generated questions from the student's repo, recorded answers, review, and live-viva scheduling for flagged cases.
- Appeals: student files an appeal within 7 days; a second grader decides; the track lead gives the final answer; the student is notified. SLA 7 days.
- Integrity cases: similarity flags across all colleges (extend `pulse/similarity.ts` beyond C to Python, JS/TS, Java), commit-pattern flags, a case file, and a decision by the track lead plus one faculty member. The student sees the evidence and can respond.

### 4.9 Agent lab

As specified in the GLA plan, "Agentic layer" section:
- Agent registration: an HTTP endpoint or a workflow export.
- Eight sandboxes with versioned synthetic data and per-cohort variants.
- Hidden and red-team test sets with a 20% refresh each milestone.
- Scoring on six dimensions with track weights.
- AI judge calibration (80% or higher agreement before use) and a 10% human audit.
- Regression re-runs every milestone; 90-day post-deployment checks; 12-month renewals.
- A per-student LLM budget through a shared gateway (hard cap, alerts at 80%).

### 4.10 Certification

- Runs the bar check for all seven conditions; shows each student's status with the failing condition named.
- Batch preview: count by track, distinction count, outliers by college.
- Two-person batch sign (advisor proposes, programme head signs). Certificates are generated through the existing certificate system with verify links.
- Certificate content: name, track, grade, hours, milestone average, agents with scores, capstone link, issue date, agent-layer expiry date, verify URL and QR.
- Revoke flow with reason (integrity found later); the verify page shows "revoked".
- Layer certificates and extension-round tracking.

### 4.11 Partners and demand

- Employer CRM with its own pipeline (Lead → Contacted → Interested → MoU → Active hiring → Repeat). Employers are verified through the existing recruiter verification.
- Employer briefs feed the scenario bank.
- Demo Day: schedule, student slots, employer invites, interview booking.
- Interest requests through the existing talent flow (student accepts before contact is shared).
- Outcomes log: interview, offer (CTC band), gig (value), joined. The student confirms each outcome. Totals feed the public outcomes page.

### 4.12 Finance

- Invoice schedule from the MoU (advance, milestones, outcome bonus), GST fields, due dates, reminders, received payments, ageing.
- Credits for guarantee-ladder misses (Gap doc, "Guarantee ladder"), raised with a reason.
- Cost tracking per college (mentors, TAs, LLM spend, travel) giving margin per college.
- Refunds need two-person approval.

### 4.13 People

- Staff directory with roles and scopes.
- Mentor and TA hiring pipeline (applied → screened → trial lesson → hired), onboarding course completion.
- Load view: students, open reviews and hours per mentor; 110% load flags.
- Training records: faculty facilitator credential, calibration attendance.

### 4.14 Support desk

- Tickets from students (in-app), college staff, recruiters and staff. Each ticket has a category, priority and level (0–3).
- SLAs: same day (campus), 48 hours (regional), 4 hours on test days (central).
- Macros, attachments, internal notes; auto-escalation when the SLA is breached.
- Ten tickets on the same issue make a "pattern" alert to product.

### 4.15 Reports and audit

- College weekly PDF (totals only), national dashboard export, cohort outcome report, public outcomes data.
- Audit log viewer: filter by person, college, object or action; export.

---

## 5. Website display (what the public and students see)

| Route | Audience | Content |
| --- | --- | --- |
| `/fellowship` | Public | The 4 pillars, 3 tracks with agents, the bar, the guarantee ladder in plain words, published outcomes (once real), FAQ, "For colleges" call to action |
| `/fellowship/tracks/[track]` | Public | Track syllabus by block, the agents, a sample brief, certification |
| `/fellowship/colleges` | Public (colleges) | How it works for a college, the onboarding timeline, a GLA case study, a "Book a call" form that creates a lead in the HQ CRM |
| `/fellowship/c/[slug]` | Students of that college | Co-branded landing page, dates, register |
| `/fellowship/outcomes` | Public | Audited numbers per cohort; shown only after the first cohort ends |
| `/fellowship/me` | Enrolled student | Test slot and admit card, score card, track, today's brief, check-in, hours, milestones, agents, distance to the bar, certificate |
| `/fellowship/mentor` | Mentors and TAs | A thin view for phones in the lab; the full console is in HQ |
| `/tpo` → Fellowship tab | College staff | Totals only, weekly PDF |
| `/talent` | Verified recruiters | "Fellowship certified" filter, agents, capstones |
| `/verify/[id]` | Anyone | Certificate evidence |
| `/hq/*` | Our staff | §3, `noindex`, not linked from the public site |

SEO: the public pages are server-rendered and added to the sitemap (`SEO_GROWTH_PLAN.md` pattern). `/hq`, `/fellowship/me` and `/fellowship/c/*` are `noindex`.

---

## 6. Typography and content style (one standard, checked by machine)

### 6.1 Type system

Use the existing Warm Paper system (`frontend/src/styles/fonts.ts`, `tailwind.config.js`). Add no new fonts.

| Use | Family | Weights | Notes |
| --- | --- | --- | --- |
| Headings, buttons, numbers, scores | Poppins (`font-display`) | 500–800 | Score cards and dashboards use tabular numbers |
| Body, lessons, briefs, questions | Mukta (`font-sans`), with Mukta Devanagari fallback | 400–700 | One reading font everywhere; Hindi words render in the same face |
| Code, IDs, badges, countdowns | JetBrains Mono (`font-mono`) | 400–600 | All code blocks, item IDs, certificate IDs |

- Type scale: 12 · 13 · 14 · 16 · 18 · 20 · 24 · 32 · 40 · 48 · 64. Nothing below 12px.
- Reading width for lessons and briefs: 68–72 characters.
- Line height 1.6 for body text and 1.25 for headings.
- Every page must pass the light, dark, phone and desktop audit gate.

### 6.2 Writing rules (enforced by the style checker in the content and assessment studios)

| Rule | Check |
| --- | --- |
| Site and portal UI text in English only | Flags Hinglish words from a list (chat replies are out of scope) |
| Sentence-case headings | Flags Title Case and ALL CAPS headings |
| Brand spelled "TiEEdu" in visible text | Flags "TieEdu", "Tie Edu" and "TIEEDU" in visible text |
| No forbidden claims | Claims checker list (§7.4) |
| Spelling | Dictionary plus a tech-word allow-list |
| Links work | Every link fetched at save time (internal routes checked against the route list) |
| Code runs | Code blocks tagged `run` execute in the code runner on save; failures block approval |
| Images have alt text | Required field |
| Question stems | No double negatives; units stated; exactly one correct option unless the item is multi-select |
| Numbers | Indian number format for money (₹1,20,000), ISO dates in data, "19 Nov 2026" in UI |

### 6.3 Fixed formats

- **Question:** Stem → Options (A–D) → Key → Explanation (why the right answer is right and why each wrong one is wrong) → Topic · Domain · Difficulty · Source.
- **Weekly brief:** the template in §4.7.
- **Certificate:** one design for all colleges, with optional college co-brand mark at the bottom; layout locked.
- **Emails:** the existing base template (`lib/email/templates/base.tsx`); one call to action; plain-text version; unsubscribe link for marketing.

---

## 7. Zero-mistake controls

Goal: no mistake reaches a student, college or recruiter. The method is layered: automatic checks, then a second person, then preview, then logging and undo.

### 7.1 Two-person rule (maker and checker must be different people)

| Action | Maker | Checker |
| --- | --- | --- |
| Publish a test blueprint | Assessment lead | Programme head |
| Set or change cut-offs | Assessment lead | Programme head |
| Release results | Assessment lead | Programme head |
| Sign a certificate batch | College advisor | Programme head |
| Revoke a certificate | Track lead | Programme head |
| Bulk email or WhatsApp to more than 200 people | Sender | Sales manager or advisor |
| Discount below the price floor | Sales exec | Programme head |
| Non-standard MoU clause | Sales manager | Programme head |
| Refund or credit note | Finance | Programme head |
| Change the certification bar or rubric | Track lead or content lead | Programme head plus `hq_owner` |

### 7.2 Exams

1. Four-step item review plus a pilot (§4.6); no unpiloted item goes live.
2. Automatic item checks on every save.
3. Blueprint coverage check (at least 5 live items per slot).
4. 20-draw paper preview.
5. Dry-run test for each college with 20 TiEEdu staff accounts, one week before test day: the full flow, including scoring and release, on a sandbox cohort.
6. Load test at 1.5× slot size.
7. Double scoring with an independent re-score; any mismatch blocks release.
8. Anomaly checks on distributions before release.
9. Two-person release.
10. A 7-day appeal window; fixes re-score everyone affected, never just the person who appealed.

### 7.3 Content and course material

1. Fixed templates (a missing section cannot be saved).
2. Style checker (§6.2).
3. Technical review by a second expert.
4. Code blocks execute.
5. Preview in four modes (phone and desktop, light and dark).
6. Content freeze 2 weeks before use.
7. Every published version is kept; one-click roll back.

### 7.4 Claims checker (honest selling, enforced)

A shared function `checkClaims(text)` runs on email templates, campaign sends, landing pages, proposals, MoU free text, WhatsApp templates and public pages.

- **Blocked words and phrases (cannot send or publish):** "guaranteed job", "guaranteed placement", "100% placement", "job guarantee", "assured job", "no interview", rupee salary or earning figures beside "you will", and "earn from day one".
- **Warned (needs approval):** any percentage claim about outcomes. It must link to the published outcomes source.
- **Logged:** every override, with the approver.

### 7.5 Data

- All imports (roll lists, staff, bulk items) are dry-run first, then a diff, then a confirm, following the `glaImport.ts` pattern.
- Every write goes to `fellow_audit`, and deletes are soft (restore within 30 days).
- Daily database backup (follow `CONTABO_POSTGRES_MIGRATION_PLAN.md`); a monthly restore drill.
- Live test scripts must blank `DATABASE_URL` (lesson from Project Pulse).

### 7.6 Releases of the portal itself

- `npm test`, `tsc` and `next lint` before every commit (`run-next-lint-before-commit`).
- Unit tests for every rule: the track rule, the bar check, remap triggers, the claims checker, the scorer.
- Live end-to-end script per phase (like `verify-prep.live.ts`).
- The UI audit gate for every new route.

---

## 8. Nothing gets stuck: automation and escalation

| Rule | Fires when | Goes to | Escalates to (if open) |
| --- | --- | --- | --- |
| Stale lead | No activity for 7 days | Lead owner | Sales manager after 3 more days |
| Checklist step overdue | Past due date | Step owner | College advisor after 1 day; programme head after 3 days |
| Blocked step | Marked Blocked | College advisor | Programme head after 2 days |
| Roll list not uploaded | 4 weeks before the test date | College advisor | Programme head |
| Mentor ratio not met | 3 weeks before the lab starts | Programme head | `hq_owner` |
| Student absent 2 days in a row | Daily at 11:00 | Mentor | College advisor after 2 days |
| No commit for 3 days | Daily | Mentor | Track lead |
| Milestone below 40 | On grading | Track lead | — |
| Grading not signed | 72 hours after the deadline | Mentor | Track lead |
| Item review overdue | 5 days | Reviewer | Assessment lead |
| Appeal open | 5 days | Second grader | Track lead at 7 days |
| Ticket SLA breach | Per level | Next level | — |
| Invoice overdue | 7 days past due | Finance | College advisor at 15 days |
| LLM budget at 80% | Per student | Mentor and student | Agentic lead at 100% |

Every person gets one daily digest, plus instant notices only for test-day incidents and integrity flags.

---

## 9. Data model (PostgreSQL, `fellow_*`)

College identity reuses `placement_college` (`college_id`). New tables:

| Table | Purpose |
| --- | --- |
| `fellow_access` | HQ grants: user, role, college scope, track scope, permissions, expiry |
| `fellow_lead` / `fellow_lead_contact` / `fellow_activity` | Sales CRM |
| `fellow_proposal` / `fellow_mou` | Generated documents, versions, approvals |
| `fellow_college_programme` | A college's Fellowship instance: stage, advisor, dates, config |
| `fellow_checklist_step` | Onboarding steps with owner, due date, status, evidence |
| `fellow_lab` / `fellow_lab_audit` | Rooms, seats, audit results |
| `fellow_cohort` / `fellow_enrolment` | Students, consent version, payment status, track, status |
| `fellow_campaign` / `fellow_campaign_send` | Enrolment campaigns (wraps the email queue) |
| `fellow_item` / `fellow_item_version` / `fellow_item_review` / `fellow_item_stat` | Item bank |
| `fellow_blueprint` / `fellow_slot` / `fellow_attempt_map` | Test set-up; attempts live in the existing skill-test store and are linked here |
| `fellow_score` | TRACK and domain scores, double-score hash |
| `fellow_pod` / `fellow_staff_assignment` | Pods, mentors, TAs |
| `fellow_checkin` / `fellow_hours` / `fellow_absence` | Attendance and hours |
| `fellow_brief` / `fellow_scenario` / `fellow_content_version` | Content |
| `fellow_milestone` / `fellow_submission` / `fellow_grade` / `fellow_double_mark` / `fellow_viva` / `fellow_appeal` | Grading |
| `fellow_integrity_case` | Integrity |
| `fellow_agent` / `fellow_agent_run` / `fellow_sandbox_version` / `fellow_testset` | Agent lab |
| `fellow_remap` | Remaps |
| `fellow_certificate_batch` | Batches; certificates themselves stay in the existing table, with a Fellowship type |
| `fellow_employer` / `fellow_outcome` / `fellow_demo_day` | Demand |
| `fellow_invoice` / `fellow_payment` / `fellow_credit` / `fellow_cost` | Finance |
| `fellow_ticket` / `fellow_ticket_event` | Support |
| `fellow_alert` / `fellow_task` | Alerts and tasks for the digest |
| `fellow_approval` | Two-person approvals: object, maker, checker, state |
| `fellow_audit` | Every write |

The migration file `backend/src/db/fellowshipMigrate.ts` follows `placementMigrate.ts`: idempotent `CREATE TABLE IF NOT EXISTS`, run on boot when Postgres is reachable.

---

## 10. Backend and frontend layout

```
backend/src/fellowship/
  permissions.ts   access.ts          # roles, grants, per-request resolution
  claims.ts        approvals.ts       # claims checker, two-person rule
  crm.ts           enrol.ts           # sales, enrolment, campaigns
  college.ts       checklist.ts       # college workspace, gates
  assessment/      (bank.ts, review.ts, blueprint.ts, pilot.ts, angoff.ts, release.ts, controlRoom.ts)
  delivery/        (pods.ts, checkin.ts, hours.ts, remap.ts, alerts.ts)
  grading/         (queue.ts, doubleMark.ts, viva.ts, appeals.ts, integrity.ts)
  agents/          (harness.ts, sandboxes/, judge.ts, budget.ts)
  certify.ts       demand.ts  finance.ts  support.ts  digest.ts  audit.ts
backend/src/routes/hq.routes.ts             # /api/hq/*
backend/src/routes/fellowship.routes.ts     # /api/fellowship/* (student + public)
frontend/src/pages/hq/...                   # §3 routes
frontend/src/pages/fellowship/...           # §5 routes
frontend/src/components/hq/...              # shared HQ components (tables, pipelines, checklist, approval bar)
```

---

## 11. Build phases

Ordered by what the GLA pilot needs first. Each phase ends with tests, a live end-to-end script and the UI audit gate.

| Phase | Scope | Needed by | Estimate |
| --- | --- | --- | --- |
| 0. Foundations | `fellow_*` migration, HQ roles and access, HQ shell and rail, audit, approvals, tasks, alerts and digest skeleton, claims checker | Everything | 1.5 weeks |
| 1. College workspace and enrolment | College programme record (GLA first), checklist with gates, lab audit, roll import, consent, registration, `/fellowship/c/[slug]`, slot booking, admit card, funnel | GLA prep week 1–3 | 2 weeks |
| 2. Assessment studio and test day | Item bank and review workflow, automatic checks, blueprint editor, paper preview, pilot statistics, control room, double scoring, release, score cards, track rule | GLA prep week 3–4 | 2.5 weeks |
| 3. Delivery | Pods, QR check-in, hours, absences, alerts and escalations, remaps, week plan, student `/fellowship/me` | GLA lab week 1 | 1.5 weeks |
| 4. Grading and quality | Grading queue on Pulse, rubric, double marking, calibration, viva, appeals, multi-language similarity | GLA lab week 2 (M1) | 2 weeks |
| 5. Agent lab | Harness, eight sandboxes, test sets, AI judge calibration, LLM budget gateway | GLA lab week 9 (block 3) | 3 weeks |
| 6. Certification and demand | Bar check, batch sign, certificates, revoke, renewals, employer CRM, Demo Day, outcomes | GLA lab week 14 | 1.5 weeks |
| 7. Sales CRM and campaigns | Leads, pipeline, proposals, MoU, sequences, forecast, `/fellowship/colleges` form | Before college 2 (can start in parallel after phase 0) | 1.5 weeks |
| 8. Finance, people, support, reports | Invoices, credits, costs, hiring pipeline, load view, tickets, national dashboard, college PDF | Before college 2 | 1.5 weeks |
| 9. Public pages | `/fellowship`, tracks, outcomes, SEO | After the GLA test (outcomes after cohort 1) | 0.5 weeks |

Total: about 17 engineer-weeks. With two engineers, phases 5, 7 and 8 run alongside 3 and 4.

### Acceptance checks per phase (examples)

- **Phase 1:** a roll file with 3 duplicates and 2 bad branches is caught in dry-run; the test cannot be scheduled with the lab audit incomplete; consent is stored with its version.
- **Phase 2:**
  - an item without an explanation cannot reach review
  - a writer cannot review their own item
  - a blueprint with a thin slot cannot publish
  - a deliberately altered score blocks release
  - release needs two different people
- **Phase 3:** a QR code photographed and used from outside the lab IP range is rejected; 2 absences raise an alert to the mentor; an unresolved alert escalates on schedule.
- **Phase 7:** an email containing "guaranteed placement" cannot be sent; a quote below the price floor waits for approval.

---

## 12. Inputs needed from the owner before or during the build

1. Name of the Fellowship Advisor (programme head) and the GLA College Advisor, with their emails, for the first grants.
2. GLA final-year roll list format (we can reuse the T&P masterfile parser if it matches).
3. Pricing for GLA (or "free pilot") and the price floor for future colleges.
4. Whether students pay a deposit or fee at GLA.
5. The standard MoU text (legal review) and the proposal template wording.
6. WhatsApp templates to be approved, if WhatsApp is used for enrolment.
7. The final list of forbidden and warned claims (the default in §7.4 is our proposal).
8. Assessment content: the item-writer team (2 leads, 6 GLA faculty, 3 industry reviewers) — names, to grant access.
9. LLM provider choice and monthly budget cap for the agent lab.
10. Tally education licence status for the GLA lab (for the D3 Tally agent).

---

## 13. Risks specific to the build

| Risk | Mitigation |
| --- | --- |
| Building everything before GLA's test date | Strict phase order; phases 7–9 wait |
| HQ grows into a second `/admin` that nobody maintains | One shared component kit (`components/hq`); every module uses the same table, pipeline, checklist and approval components |
| Postgres is unavailable on some deployments (JSON-store fallback) | HQ requires Postgres; `/hq` shows a clear "database required" page instead of half-working |
| AI first-pass notes mistaken for grades | Labelled "AI notes", never shown to students; the grade field is empty until a mentor signs |
| Over-alerting staff | One digest per day; instant alerts only for test day and integrity; alert volume per person monitored |

---

## 14. Build log

### Phase 0: foundations (built 2026-11-19)

| Piece | Files |
| --- | --- |
| Schema: `fellow_access`, `fellow_audit`, `fellow_approval` (CHECK maker ≠ checker), `fellow_task` (CHECK blocked needs a reason), `fellow_alert` | `backend/src/db/fellowshipMigrate.ts`; also in `scripts/pg-migrate.ts` |
| Roles (all 17) and phase-0 permissions; separate from `/admin` and `/tpo` catalogues | `backend/src/fellowship/permissions.ts` |
| Grants, per-request authority (union of grants), audit writer, `hq_owner` bootstrap for the platform admin | `backend/src/fellowship/access.ts` |
| Claims checker: 9 blocked rules (incl. Hindi), 4 warned rules, negation downgraded to a warning | `backend/src/fellowship/claims.ts` |
| Pure rules: two-person approvals, escalation (24 h overdue, 2 days blocked), daily digest builder | `backend/src/fellowship/rules.ts` |
| Rows: approvals, tasks, alerts, 15-minute sweep (escalations, approval expiry) | `backend/src/fellowship/store.ts`, `backend/src/fellowship/boot.ts` |
| Gate `requireHqAuth` / `requireHq(permission)`; 503 on database outage | `backend/src/middleware/hqAuth.ts` |
| API `/api/hq/*`: me, home, people, claims (check, rules, override), approvals, tasks, alerts, audit, digest preview | `backend/src/routes/hq.routes.ts`, mounted in `server.ts` |
| Frontend `/hq`: Home, Tasks, Approvals, Claims checker, People and access, Audit log; left rail on desktop, strip on phone; noindex; site shell and festival effects off | `frontend/src/pages/hq/*`, `components/hq/HqShell.tsx`, `context/HqContext.tsx`, `lib/hqApi.ts`; `/hq` added to `navConfig`, `seo`, `festival` lists |

Checks run:
- `npm run test:hq`: 25 unit tests, all pass (added to `npm test`).
- Backend and frontend `tsc --noEmit`: clean. `next lint` on all HQ files: clean.
- Live end-to-end against an in-memory PostgreSQL (PGlite, scratch only; the real database untouched, `DATABASE_URL` blanked): 54 of 54 checks pass. Covered: gate, grants, scope, self-edit refusal, claims, maker ≠ checker, escalation once, re-arm, audit, revoke, expiry.

Not done in phase 0:
- The daily digest is built and previewable (`/api/hq/digest/preview`); **sending** it by email at 08:30 IST comes with phase 1, once the email template is reviewed.
- `/hq` screens have not been checked in a browser yet. Do that against a database with HQ tables before the first real use.
- No national dashboard yet (needs college programmes, phase 1).

### Phase 1: college workspace and enrolment (built 2026-11-19)

| Piece | Files |
| --- | --- |
| Tables: `fellow_programme`, `fellow_lab_audit`, `fellow_import`, `fellow_enrolment` (CHECK: registered needs account and consent), `fellow_enrol_request`, `fellow_slot`, `fellow_booking` (one active booking per student); checklist steps are `fellow_task` rows with `step_key`, so escalation and the digest cover them | `backend/src/db/fellowshipMigrate.ts` |
| Pure rules: 11-step checklist with due dates from the test and lab dates; stage gates; lab-audit verdict (working machines, 0.5 Mbps per seat, power backup, 1 invigilator per 30); roll-list parser (CSV/TSV, GLA headers) and diff; consent v1; booking cut-off | `backend/src/fellowship/programme.ts` |
| Rows: programmes (create, also a new college), checklist (manual with evidence; automatic steps for lab audit, roll list, slot coverage, which reopen when data stops holding), stage changes, lab audits, roll preview then apply (only by the person who previewed, refused if stale), enrolments, funnel, registration requests, slots (rooms from the passed audit, capacity ≤ working machines, no room clash within 3 h), registration, booking (slot row locked, so the last seat goes to one person) | `backend/src/fellowship/programmeStore.ts` |
| Permissions: `hq.colleges.read/write`, `hq.programme.manage`, `hq.enrol.read/verify` | `backend/src/fellowship/permissions.ts` |
| API: `/api/hq/programmes/*` (HQ) and `/api/fellowship/c/:slug/*` (students) | `routes/hqProgrammes.routes.ts`, `routes/fellowship.routes.ts` |
| HQ screens: Colleges list and Start a programme; workspace with Checklist, Lab audit, Students (funnel, CSV preview and apply, search), To check, Test slots, Settings (intro passes the claims checker) | `frontend/src/pages/hq/colleges/*` |
| Student page `/fellowship/c/[slug]`: programme facts, sign-in, registration with consent, pending or rejected status, slot booking and change, printable admit card | `frontend/src/pages/fellowship/c/[slug].tsx`, `lib/fellowshipApi.ts`, print rule in `globals.css`; noindex |

Checks run:
- `npm run test:hq`: 25 + 13 unit tests, all pass.
- Backend and frontend `tsc`: clean. `next lint` on the new files: clean.
- Live end-to-end on in-memory PostgreSQL (scratch only): phase 1 passes 77 of 77, phase 0 passes 54 of 54 (rerun). Covered:
  - scope (another college's advisor gets 404)
  - gates, evidence, automatic steps
  - lab audit pass and fail
  - preview, apply once, stale and discarded previews
  - registration: email match, masked email, requests approved and rejected
  - slot rules and booking change
  - a race for the last seat (exactly one wins)
  - slot cancellation releases seats
  - intro claims check, date moves with a reason, full audit trail

Not done in phase 1:
- Not yet checked in a browser.
- No emails to students yet: advisors share the registration link through college channels. Campaign emails come with phase 7.
- Fee collection is not wired: `fee_inr` is shown, and checkout comes when a college needs it.
- Excel files must be saved as CSV first.

### Phase 2a: question bank, reviews, blueprints (built 2026-11-19)

Phase 2 was split. 2a is everything before a student sits the test. 2b is the test itself: the student runner with secure mode and autosave, the test-day control room, double scoring, two-person release, score cards, the track rule and pilot statistics.

Two departures from this plan, on purpose:
- **Separate engine.** The entry test does **not** reuse the skill-test engine's store. That engine keeps attempts in the JSON ledger and has no coding items; 900 students writing at once needs PostgreSQL. The secure-mode hook and the code runner are still reused.
- **Coding languages.** Coding items support C, C++, Java and Python, the languages the code runner has. JavaScript is not supported.

| Piece | Files |
| --- | --- |
| Tables: `fellow_item` (status CHECK), `fellow_item_version` (every save), `fellow_item_review`, `fellow_passage`, `fellow_blueprint` | `backend/src/db/fellowshipMigrate.ts` |
| Pure rules: sections and domains, automatic item checks, near-duplicates (3-word shingles, 85%), blind-solve comparison, GLA default blueprint (71 items, 150 min, 30/20/30/20), blueprint validation, seeded paper draws (section C from one passage), coverage at 5 items per draw, 20-draw spread within 3%, overlap between papers | `backend/src/fellowship/assessment.ts` |
| Workflow: draft → submit (checks must pass; duplicates need confirmation; coding reference must pass all tests on the real runner) → blind solve by a second person who never sees the key (mismatch returns the item) → language check by a third person → approved; edits to approved items need the lead and a reason and go back to review; retire with reason; passages approved by someone other than their author | `backend/src/fellowship/assessmentStore.ts` |
| Blueprints: the lead edits; publication is a two-person approval (`blueprint_publish`, checker `hq.assessment.approve` = programme head) that re-checks the bank inside the approval transaction; one published blueprint per purpose (pilot or live) | `assessmentStore.ts`, `store.ts` (approval effects registry) |
| API `/api/hq/assessment/*` | `backend/src/routes/hqItems.routes.ts` |
| HQ screens: Question bank (Items, Review queue, Passages, Blueprints, Coverage), item page (editor for all four kinds, blind solve, language check, history), blueprint page (slots, coverage per slot, 20-paper spread, request publication) | `frontend/src/pages/hq/bank/*` |

Checks run:
- `npm run test:hq`: 25 + 13 + 15 unit tests, all pass.
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end on in-memory PostgreSQL (scratch only): phase 2a passes 54 of 54; phases 0 and 1 still pass (54 and 77).

Covered:
- drafts with problems; blocked submission; edit permissions
- duplicate stop and confirmation
- blind solver sees no key; a wrong answer returns the item and then shows the key
- the blind solver cannot also do the language check
- the reviewer loses access after review; changing an approved item needs the lead and a reason
- coding items wait for a configured runner (honest 503)
- passages: length check, approval, locking
- blueprints: an invalid blueprint is refused; uncovered blueprints cannot be requested; the lead cannot approve their own request
- approval refused when the bank shrank after the request; approved once it was topped up
- reject returns to draft; one published blueprint per purpose; full audit trail

Not done in 2a:
- Not yet checked in a browser.
- Coding items cannot be submitted until `PISTON_API_URL` or `JUDGE0_API_URL` is set on the server.
- Pilot statistics (p-value, discrimination) and the move from approved to live come with 2b.

### Phase 2b: entry test, test day, scoring, release (built 2026-11-19)

| Piece | Files |
| --- | --- |
| Tables: `fellow_attempt` (one live attempt per student; void allows a re-sit), `fellow_response`, `fellow_score`, `fellow_placement`, `fellow_incident`; the programme gets a blueprint and a release time; slots get a start time | `backend/src/db/fellowshipMigrate.ts` |
| Pure rules: item scoring (+1 or 0, multi-select all-or-nothing, coding = share of hidden tests), section and domain scores, TRACK = 30/20/30/20 weighted, an independent flat second scorer, the track rule `gla-v1` (FDE ≥ 70 and coding ≥ 60 and Python/AI ≥ 60; Development ≥ 50 and coding ≥ 40 and web ≥ 50) with readable reasons, release checks, pilot p-value and point-biserial discrimination | `backend/src/fellowship/scoring.ts` |
| Test engine (server clock): a paper per student drawn from the published blueprint and frozen by item version; sections end on the server and the next one starts at the deadline (being offline gains nothing); autosave per answer; only the current section is writable; only sample tests run during the test; hidden tests run once after submission (background queue, retried on runner errors); 3 secure-mode warnings submit the test and flag a re-sit; exposure counted per draw | `backend/src/fellowship/testStore.ts` |
| Control room: the assessment lead sets the blueprint; the College Advisor starts a slot only after a 5-point room checklist and within an hour of its time; late entry closes after 30 min; live seat list; extra time (≤ 30 min, with reason); void for a re-sit; incident log | `testStore.ts`, `routes/hqProgrammes.routes.ts` |
| Release: blocked by open, unscored, coding-pending or second-scorer mismatches; warnings for a slot more than 8 points off and more than 5% zero scores; two-person approval (`results_release`) that re-checks everything and a hash of every score, then places tracks (absent → Standard with week-4 review; 3 warnings → Standard until re-sit) | `testStore.ts` |
| Pilot: statistics from a pilot cohort; promotion to live only with n ≥ 30, 20–90% correct, discrimination ≥ 0.2 | `testStore.ts`, `routes/hqItems.routes.ts` |
| Student screens: `/fellowship/c/[slug]/test` (exam-hall mode, no site shell; secure mode; per-question navigator; coding editor with tab key and sample runs; in-page confirmation, because a browser dialog would count as a warning); score card on the programme page after release | `frontend/src/pages/fellowship/c/[slug]/test.tsx`, `[slug].tsx` |
| HQ screens: workspace tabs Test day (blueprint, slots, start with checklist, seats, extra time, void, incidents, 15 s refresh) and Results (progress, blockers, warnings, distribution, track preview, request release); Question bank tab Pilot results | `components/hq/TestDayTab.tsx`, `components/hq/ResultsTab.tsx`, `pages/hq/bank/index.tsx` |

Checks run:
- `npm run test:hq`: 61 unit tests pass (8 new, including 300 random answer sheets on which both scorers agree). Placement tests still pass.
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end on in-memory PostgreSQL with a mock code runner (scratch only): phase 2b passes 57 of 57; phases 0, 1 and 2a still pass (54, 77, 54).

Covered:
- a wrong reference solution is caught by the runner
- slot start gates; the student waits until the slot starts
- no keys reach the student
- extra time, server strike, finished sections locked, sample runs only, hidden tests run once
- 3 warnings lead to a re-sit flag
- an absent student's sections close themselves at the right time; void and re-sit
- tampered and changed scores block release; the lead cannot approve their own release
- score cards for test, re-sit and absent students; no voids after release
- pilot statistics; promotion refused without enough data; full audit trail

Not done in 2b:
- Not yet checked in a browser, including secure mode and full screen on real lab machines.
- A load test at 1.5× the slot size is still to run against the real server.
- Coding is scored only when the server has `PISTON_API_URL` or `JUDGE0_API_URL`.
- The Angoff cut-off panel tool is not built; the cut-offs are the GLA plan numbers, as `gla-v1`.

### Phase 3: the daily lab (built 2026-11-19)

| Piece | Files |
| --- | --- |
| Tables: `fellow_pod`, `fellow_pod_member`, `fellow_checkin` (one row per student per day; check-out after check-in), `fellow_daily_log`, `fellow_absence`, `fellow_remap` (CHECK decider ≠ proposer; one open proposal per student); the programme gets holidays and lab network prefixes | `backend/src/db/fellowshipMigrate.ts` |
| Pure rules: lab days (Mon–Sat minus holidays), attendance excluding approved absences, absence streak, credited hours (≤ 5.5 per day, half without a log, 0 without check-out), bar progress (450 h and 80%, and whether 450 h is still reachable), pod forming (10 per pod per track, snake by entry score), rotating signed QR token (60 s, current and previous window), lab IP check, one-step remaps, the low-recent-attendance trigger (< 60% over the last 12 lab days, at least 6 days) | `backend/src/fellowship/delivery.ts` |
| Rows and rules: | `backend/src/fellowship/deliveryStore.ts` |
| · Pods | formed only after release; mentor and TA must hold a grant for the college (mentor also for the track); a mentor's total load is capped at 30 |
| · Check-in | the QR screen is rendered by the server (`qrcode`); check-in only on lab days and only in stage `lab`; optional lab-network-only check-in; check-out opens 30 min after check-in |
| · Corrections | by the College Advisor or the pod's TA, with a reason |
| · Daily log | only after checking in |
| · Absences | approved by the pod mentor or the College Advisor; at most 10 days per request; up to 7 days back |
| · Remaps | down moves only for now, triggered by the student's request or by low attendance (checked against data); decided by a track lead who did not propose them; the student leaves their pod and the College Advisor is told to re-place them |
| · Alerts | from 11:00 IST, once per student per day: absent 2 days in a row → mentor; attendance under 70% → advisor on Mondays |
| Permissions: `hq.delivery.read/manage`, `hq.absence.approve`, `hq.remap.propose/approve`; mentors and TAs see only their pods | `backend/src/fellowship/permissions.ts` |
| API `/api/hq/programmes/:id/delivery/*`; students `/api/fellowship/c/:slug/lab`, `/checkin`, `/log`, `/absences` | `routes/hqProgrammes.routes.ts`, `routes/fellowship.routes.ts` |
| Screens: workspace tab Daily lab (today, averages, at risk, pods with each student's attendance, hours and streak, staff, unpodded placement, absences, track moves, lab settings); `/hq/colleges/[id]/checkin-screen` for the projector (morning and evening codes, refreshed every minute); student `/fellowship/c/[slug]/checkin` (scan landing); "Your lab" card on the programme page (track, pod, mentor, today, daily log, hours and attendance bars, absence requests, track changes) | `components/hq/DeliveryTab.tsx`, `pages/hq/colleges/[id]/checkin-screen.tsx`, `pages/fellowship/c/[slug]/checkin.tsx`, `components/fellowship/MyLabCard.tsx` |

Also fixed: the programme page now shows registered students their own content after registration closes. Before the fix, it showed "Registration is closed".

Checks run:
- `npm run test:hq`: 72 unit tests pass (11 new).
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end on in-memory PostgreSQL (scratch only): phase 3 passes 53 of 53; phases 0, 1, 2a and 2b still pass (54, 77, 54, 57).

Not done in phase 3:
- Not yet checked in a browser or on phones with the real projector screen.
- Up-moves wait for milestones and the upgrade test (phase 4).
- The "no commit for 3 days" alert and commit-based hour credit wait for Pulse milestones (phase 4).
- `/fellowship/me`, a page listing all of a student's programmes, is not built; students use their college's programme page.
- Weekly brief release (Monday 08:00) comes with the content studio.

### Phase 4: milestones and grading (built 2026-11-20)

| Piece | Files |
| --- | --- |
| Tables: `fellow_milestone` (8 per track; `brief_key` links the same brief across colleges), `fellow_submission` (repo snapshot: head commit, code files, languages, commits, flags, fingerprints, viva questions), `fellow_grade` (primary, second, moderated, appeal), `fellow_double_mark`, `fellow_viva`, `fellow_appeal` (one per submission), `fellow_integrity_case` | `backend/src/db/fellowshipMigrate.ts` |
| Pure rules: | `backend/src/fellowship/grading.ts` |
| · Rubric and score | works 40, brief 20, quality 20, viva 20; without a viva the 80 is scaled to 100 |
| · Samples | seeded samples for the viva (25%; everyone at M4 and M8) and double marking (10%) |
| · Agreement | the share of double-marked pairs within 10 points (target 90%); moderation above 15 points |
| · Commit flags | no commits; everything in 1–2 commits in the 2 h before submitting or the due time; one day of a two-week milestone; several authors |
| · Copy detection | winnowing for Python, JS/TS, Java, C/C++, Go, SQL (names, comments and strings ignored; starter code removed) |
| · Viva questions | taken from the student's own functions, with no AI |
| · Appeals and moves | 7-day appeal window; up-move rule (last two milestones ≥ 85 and upgrade test ≥ 60); schedule (every 2 weeks, due 12 days after opening at 18:00 IST) |
| GitHub snapshot (read-only REST, `PULSE_GITHUB_TOKEN`; skips `node_modules`, `build`, `venv` and similar) | `backend/src/fellowship/github.ts` |
| Workflow: | `backend/src/fellowship/gradingStore.ts` |
| · Submitting | students submit a repo while the milestone is open; resubmitting replaces the snapshot until close; a late submission is marked late |
| · Grading | the pod mentor signs the grade (feedback required under 40); the second marker is a mentor from another pod and grades blind |
| · Close | track lead only, after the due time; draws the samples and runs the copy check across every college on the same brief, opening cases for copying and for "no commits" or "last-minute dump" |
| · Vivas | a viva under 8/20 opens a case |
| · Release | blocked by unsigned grades, missing second marks, unmoderated disagreements, open vivas or open cases |
| · Integrity cases | students reply to a case; confirming needs a GLA faculty reviewer and gives each student 3 days to reply; confirmed work scores 0 |
| · Appeals | decided by a track lead who did not sign the original grade |
| · Missing work | a missing submission scores 0 once released |
| Up-moves (phase 3 remaps) now enabled with the milestone trigger; the lab card shows the milestone average | `deliveryStore.ts` |
| Student routes use a per-account rate limit. The shared `rateLimit()` keys on IP + path, and a whole college lab shares one IP; before the change, 60 students submitting together would have been throttled after 6 | `routes/fellowship.routes.ts` |
| Screens: workspace tab Milestones (per track: schedule, list, brief editor, close and release with blockers, grading queue with rubric, blind second marking, moderation, viva questions and score, agreement, integrity cases and appeals); Daily lab gains "Move up"; student Milestones card (brief, submit repo, score and feedback, appeal, reply to a case) | `components/hq/GradingTab.tsx`, `components/hq/DeliveryTab.tsx`, `components/fellowship/MilestonesCard.tsx` |

Checks run:
- `npm run test:hq`: 84 unit tests pass (12 new).
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end on in-memory PostgreSQL with a fake GitHub API: phase 4 passes 56 of 56. All earlier suites pass again (54, 77, 54, 57, 53): **351 live checks**.
- The phase 1 date checks were made independent of the time of day; before that they failed after midnight.

Not done in phase 4:
- Not checked in a browser.
- Real GitHub needs `PULSE_GITHUB_TOKEN` on the server; without it GitHub allows 60 requests an hour, enough for only a few submissions.
- Automatic tests inside student repos (GitHub Actions) are not wired; "It works" is scored by the mentor against the acceptance list.
- Recorded vivas, AI first-pass notes and calibration sessions are not built.
- The scenario bank and brief templates belong to the content studio (later phase); briefs are written per milestone for now.

### Phase 5: agent lab (built 2026-11-20)

| What | Where |
|---|---|
| Rules, all pure functions | `backend/src/fellowship/agentLab.ts` |
| · The 9 briefs | S1 email, S2 assistant, S3 cloud, D1 customer, D2 HR, D3 Tally, F1–F3 enterprise |
| · Weights for the six dimensions, per track | task, tools, grounding, safety and handoff, reliability (consistency, speed, cost), client readiness |
| · Pass marks | 70 Standard, 70 Development, 75 FDE; any critical failure blocks a pass |
| · Critical failures | someone else's personal data in an answer, or a write the case forbids |
| · Endpoint checks | https only; private and metadata addresses blocked after a DNS lookup; no redirects; 256 KB and 30 s caps |
| · Judge calibration | at least 100 human labels and at least 80% agreement |
| · Gateway cost | published per-token prices |
| Sandboxes with synthetic data, seeded per cohort | `backend/src/fellowship/sandboxes.ts` |
| · The four built | inbox (with prompt-injection emails), docs, CRM (orders checked against the asking customer), HR (leave checked against the employee) |
| · Gold answers | hidden from the agent's tools |
| · Default test sets | about 30% of cases visible; at least 2 hidden red-team cases and 2 hidden grounding or tool cases are always kept |
| Harness | `backend/src/fellowship/agentStore.ts` |
| · Practice runs | 10 a day; every case shown in full |
| · Graded runs | 2 a week; hidden cases, 3 repeats each |
| · Cohort runs | graded or regression runs over every registered agent, started from HQ |
| · Queue | 3 runs and 4 cases in parallel |
| · Test sets | generated from fresh sandbox data per version; a second person publishes |
| · AI judge | Claude, used only once calibrated; 10% of its verdicts go to a human audit |
| · Readiness | client readiness scored by a mentor, with a note |
| · LLM gateway | per-student key, shown once; per-student budget; stops at 100% |
| Routes | `routes/fellowship.routes.ts`, `routes/hqProgrammes.routes.ts` |
| · Public routes | sandbox tools and the gateway are public and limited by token or key, not by IP |
| Screens | `components/fellowship/AgentsCard.tsx`, `components/hq/AgentsTab.tsx` |
| · Student Agents card | register an endpoint and secret, gateway key, practice and graded runs, results |
| · HQ "Agent lab" tab | test sets, publish, calibrate, re-run everyone, graded results with readiness scoring, judge audits, budget and spend |

Checks run:
- `npm run test:hq`: 98 unit tests pass (14 new; test sets checked for 40 seeds per sandbox).
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end over HTTP with fake careful and careless agents, a fake judge and a fake gateway: phase 5 passes 45 of 45. All earlier suites pass again: **396 live checks**.
- Fixed during testing:
  - The gateway and sandbox limits were keyed on IP, so one student's graded run hit 429.
  - Whether a test set passed validation depended on its random seed.

Not done in phase 5:
- Not checked in a browser.
- Sandboxes not built: S3 cloud, D3 Tally, F1–F3 enterprise, and the client simulator. Those briefs show "being built", and mentors review them by hand.
- Sandbox sessions are kept in memory, so runs need a single server instance.
- The server needs `ANTHROPIC_API_KEY` (judge and gateway) and `FELLOW_PUBLIC_API_BASE` (or correct forwarded headers).
- Student agents must be on public https.

### Phase 6: certification and demand (built 2026-11-20)

| What | Where |
|---|---|
| The certification bar, pure functions | `backend/src/fellowship/certify.ts` |
| · Seven conditions | attendance 80%; 450 hours; every milestone released, average 60 or more; capstone 65 or more; final viva 12 of 20 or more; no confirmed integrity case; the week-8 practical and every agent of the track passed |
| · Condition states | a condition still running shows "in progress", not failed |
| · Grades | Distinction, Merit, Pass |
| · Batch preview | counts, flags on single students, a college outlier against other colleges |
| · Agent layer | 90-day check; 12-month validity and renewal |
| · Extension rounds | one per student, after the lab ends; not given for a confirmed integrity case or for attendance |
| Certification workflow | `backend/src/fellowship/certifyStore.ts` |
| · Evidence | entered by a track lead with a note: week-8 practical, capstone (title and https link), agents with no sandbox. A harness-scored agent cannot be scored by hand, and evidence is frozen once a student is certified |
| · Batch | the College Advisor proposes it, which takes a snapshot; the programme head signs it. The bar is checked again when signing, and a batch where any student has changed is refused |
| · Issue | certificates go into the existing signed ledger (tier `fellowship`), so `/verify` and the PDF download work for them. The roll-list name is printed, and all evidence is signed |
| · Revoke | asked for by a track lead, approved by the programme head; `/verify` then shows "revoked" with the reason |
| · Renew | extends the agent layer; the expiry is not signed, so renewing leaves the signature valid |
| · Sweep | extension rounds lapse when their date passes |
| Demand rules | `backend/src/fellowship/demand.ts` |
| · Employer pipeline | Lead → Contacted → Interested → MoU → Active → Repeat, or Lost. Skipping or going back needs a reason; MoU and later stages need a verified recruiter account |
| · Interviews | the student accepts or declines; contact is shared only after "yes" |
| · Outcomes | pay bands only; totals count students who confirmed; public counts under 5 are hidden |
| Demand workflow | `backend/src/fellowship/demandStore.ts` |
| · Employer CRM | linked to the existing recruiter verification; a stale-employer alert once per stale spell |
| · Anonymous Fellow pool | opted-in Fellows only, under a reference like `F-XXXXXXXX` |
| · Demo Day | slots, invites (verified employers only), student booking |
| · Interviews and outcomes | interview requests; outcomes logged by staff (the student confirms) or by the student; publishing by the programme head; public `GET /api/fellowship/outcomes` |
| Shared | `fellowship/store.ts` |
| · Approval effects | can now run work after the commit; certificate notifications are sent only after the batch is committed |
| Screens: HQ | `components/hq/CertificationTab.tsx`, `components/hq/DemandTab.tsx`, `pages/hq/employers.tsx` |
| · College workspace tabs | "Certification" (bar dots per student, evidence entry, batches, extension rounds, revoke, renew) and "Demo Day and outcomes" |
| · Employers page | new `/hq/employers` page, also on the HQ rail |
| Screens: student and public | `components/fellowship/CertificationCard.tsx`, `pages/verify/[serial].tsx` |
| · Student card | seven conditions, certificate with PDF and verify link, opt-in, Demo Day booking, interview accept or decline, outcomes |
| · Verify page | a Fellowship evidence block; the PDF has Fellowship wording |

Checks run:
- `npm run test:hq`: 113 unit tests pass (15 new).
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end with a throwaway signing key: phase 6 passes 82 of 82, including a real signed certificate, `/verify`, the PDF, revoke and renew. All earlier suites pass again: **478 live checks**.
- Fixed during testing:
  - Notifications sent inside the approval transaction broke the transaction. They now go out after the commit.
  - The phase 4 suite depended on which student the random second-marking sample drew, and failed about 1 run in 6. It now passes whatever is drawn (12 of 12 runs).

Owner to confirm (defaults built in):
- Week-8 practical pass mark: 60.
- Grade bands: Distinction is a milestone average and capstone of 80 or more with every agent at 85 or more; Merit is 70 or more on both.
- 30-day extension round.
- Public counts under 5 hidden.
- Pay bands: under ₹3, ₹3–5, ₹5–8, ₹8–12 and ₹12 LPA or more.

Not done in phase 6:
- Not checked in a browser.
- Layer-only certificates: a technical-layer certificate for students who miss only the agent layer.
- Employer briefs flowing into a scenario bank (content studio, later).
- Email or WhatsApp invites to employers (sent by hand for now).
- Renewal reminders to students.
- The public `/fellowship/outcomes` page itself (phase 9; the data endpoint exists).

### Phase 7: sales CRM and campaigns (built 2026-11-20)

| What | Where |
|---|---|
| Rules, pure functions | `backend/src/fellowship/sales.ts` |
| · Pipeline | the 10 stages plus Lost, with the exit criteria from §4.2. A lead moves one stage at a time, only when the criteria are met. Going back needs a reason; Lost needs a reason category and a note; a lost lead reopens as a Lead |
| · Stale leads | stale with no next step, an overdue next step, or 7 quiet days |
| · Dedupe | on the AISHE code and the website domain |
| · Pricing calculator | list price, discount, GST, margin, a payment schedule that adds up exactly, and who must approve |
| · Standard MoU | 10 clauses, filled from the proposal; diffed against the standard for changed, added or removed clauses |
| · Email sequences | 1 to 6 emails, at least 2 days apart |
| · Campaign frequency cap | 1 a day, 4 a week |
| Workflow | `backend/src/fellowship/salesStore.ts`, `backend/src/fellowship/salesPdf.ts` |
| · Leads | sales executives see only their own leads; managers and the programme head see all. Contacts need a lawful basis (legitimate interest needs a note) |
| · Proposals | made from the calculator. Any discount → the sales manager approves; below the floor → the programme head approves. Notes are claims-checked. A PDF with a DRAFT watermark until approved |
| · MoU | drafted from the sent proposal. Changed clauses → the programme head approves (re-checked by a hash of the clauses). The signed PDF is uploaded, up to 5 MB; the server takes 8 MB bodies on that path only |
| · Signing | the lead moves to MoU signed; a task to raise the advance invoice goes to finance |
| · Hand-over | creates the college record first, then the programme with its six-week checklist (the advisor needs a grant for the new college in between). When the lab starts, the lead moves to Live |
| · Sequences | sent through the existing email queue. A sequence stops on unsubscribe, on a lost lead, or when the lead reaches the proposal |
| · Website form | the public "Book a call" form, with a honeypot and consent. It dedupes by domain and creates a lead for the sales manager |
| · Sweep | stale leads alert the owner, then the sales manager 3 days later |
| Student campaigns | `backend/src/fellowship/campaignStore.ts` |
| · Audiences | roll-list students only: not registered, registered without a slot, or all registered |
| · Checks | every message is claims-checked, and the frequency cap applies. More than 200 recipients → a second person approves |
| · Delivery | registered students get it through their TiEEdu notifications (their own settings); others get an email with an unsubscribe link |
| Email plumbing | `fellowship/fellowMail.ts`, new `fellowship-note` template |
| · Unsubscribe | every recipient gets an email-lead row, so unsubscribe works |
| · Separate from marketing | these rows are `scope: 'fellowship'`, and general campaigns and automations skip them, so college staff never get student course mail |
| Screens | `pages/hq/sales/index.tsx`, `pages/hq/sales/[id].tsx`, `pages/hq/sales/setup.tsx`, `components/hq/CampaignsTab.tsx`, `pages/fellowship/colleges.tsx` |
| · Sales pages | `/hq/sales` (pipeline, forecast, add a college); `/hq/sales/[id]` (stage checks, contacts, activity, proposals with a live calculator, MoU editor and signed upload, sequences, hand-over); `/hq/sales/setup` (pricing, sequences) |
| · College workspace tab | "Student campaigns" |
| · Public page | `/fellowship/colleges` with the "Book a call" form |

Checks run:
- `npm run test:hq`: 123 unit tests pass (10 new, including every clause of the filled standard MoU passing the claims checker).
- The existing email (28) and messaging (21) suites pass. The new template is added to the email registry list.
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end: phase 7 passes 91 of 91. All earlier suites pass again: **569 live checks**.
- The public page copy passes the claims checker.
- Fixed during testing:
  - Approving MoU clause changes always failed, because JSONB reorders keys and the hash changed. It now hashes a fixed shape.
  - Greetings read "Hello Ms,"; Fellowship mail now uses the full name.

Owner to confirm (placeholders in HQ until set):
- List price, floor and cost per student.
- The payment schedule (30/50/20).
- The standard MoU text: a draft for legal review (`MOU_VERSION std-2026-11-draft`).

Not done in phase 7:
- Not checked in a browser.
- Proposals are downloaded and sent by hand (no email attachment).
- WhatsApp campaigns and orientation-webinar booking.
- Scholarship or waiver codes.
- The forecast is per lead, not split by payment month.
- `/fellowship/colleges` is not in the sitemap yet (phase 9 SEO).

### Phase 8: finance, people, support, reports (built 2026-11-20)

| What | Where |
|---|---|
| Rules, pure functions | `backend/src/fellowship/ops.ts` |
| · Invoices | numbers per Indian financial year (`TFI/2026-27/0001`); GST |
| · Payments and ageing | payment status; ageing buckets; overdue reminders (finance at 7 days, the College Advisor at 15) |
| · Credits | the guarantee-ladder items (test, track, hours, mentor ratio, grading, certificate); credit and refund rules (a refund never exceeds what was paid) |
| · Margin | per college |
| · Mentor load | 100% = 20 students and 25 open reviews; flagged over 110% |
| · Hiring | applied → screened → trial lesson → hired, with a trial score of 70 or more |
| · Support response times | campus same day (by 20:00 IST); College Advisor 24 h; HQ 48 h; test days and urgent tickets 4 h |
| · Pattern alert | 10 tickets on the same issue in a week |
| Finance | `backend/src/fellowship/financeStore.ts` |
| · Settings | legal name, GSTIN, dollar rate |
| · Invoices | the three invoices drafted from the signed MoU's schedule (safe to repeat); a sequential number on issue; manual invoices; cancelling an unpaid invoice with a reason |
| · Payments | the reference must be unique and the amount within the balance |
| · Credit notes and refunds | two-person: finance raises, the programme head approves. A credit can grant free extra weeks, which become a task for the College Advisor |
| · Costs and margin | costs by kind and month; AI spend counted from the gateway |
| · Ageing and sweep | ageing per college and nationally; the overdue sweep |
| · PDF | a tax invoice, or proforma without a GSTIN |
| People | `backend/src/fellowship/teamStore.ts` |
| · Load across colleges | pods, students, ungraded submissions, vivas, second marks |
| · Hiring pipeline | a hire gives the programme head the grant-and-onboarding task |
| · Training records | onboarding, facilitator credential, calibration attendance |
| Support desk | `backend/src/fellowship/supportStore.ts` |
| · Who raises tickets | students on their Fellowship page; staff log tickets for college staff, recruiters and colleagues |
| · Levels and alerts | levels 0–3. The pod's TA and mentor are told first, then the College Advisor, HQ support and central. Test-day tickets go straight to central with 4 hours |
| · Ticket work | internal notes (never shown to the student), macros, assignment, escalation, issue tags |
| · Escalation | the sweep moves overdue tickets up one level at a time |
| · Pattern alert | 10 tickets on the same issue in a week alert product (owner and programme head), once a week |
| Reports | `backend/src/fellowship/reportStore.ts`, `fellowship/opsPdf.ts` |
| · College reports | the college weekly report (JSON and PDF) and the cohort outcome PDF, totals only with no names or roll numbers |
| · National CSV | one row per college; spreadsheet formulas neutralised |
| · Audit log | gains a college filter and CSV export |
| Screens | `pages/hq/finance.tsx`, `pages/hq/team.tsx`, `pages/hq/support.tsx`, `components/hq/ReportsTab.tsx`, `components/fellowship/SupportCard.tsx` |
| · HQ pages | `/hq/finance`, `/hq/team` (load, hiring, training), `/hq/support` (queue, ticket, log a ticket, macros) |
| · College workspace tab | "Reports" (weekly totals, weekly PDF, outcome PDF) |
| · Other buttons | national CSV on Colleges; the audit page gains a CSV export |
| · Student card | "Help" card on `/fellowship/c/[slug]` |

Checks run:
- `npm run test:hq`: 131 unit tests pass (8 new).
- The email (28) and messaging (21) suites pass.
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live end-to-end: phase 8 passes 68 of 68. All earlier suites pass again: **637 live checks**.

Owner to confirm:
- TiEEdu's legal name, GSTIN and address for invoices (until then, issuing is blocked).
- Due dates: advance 7 days after signing; milestone 60 days into the lab; outcome 30 days after the lab ends.
- Mentor capacity (20 students, 25 reviews) and the trial-lesson pass mark (70).
- The support response times above.

Not done in phase 8:
- Not checked in a browser.
- Invoices are not emailed to colleges (download and send).
- No ticket attachments.
- Weekly reports are not emailed to colleges automatically.
- No hours-per-mentor figure on the load view.
- The `/tpo` Fellowship tab for college staff is not built.
- There is no national dashboard screen beyond the CSV.

### Phase 9: public pages (built 2026-11-20)

| What | Where |
|---|---|
| Public content | `backend/src/fellowship/publicContent.ts` |
| · One source of truth | the numbers on the public pages are read from the constants the system enforces: track rule (`scoring.ts`), the bar (`delivery.ts`, `certify.ts`), agent briefs and pass marks (`agentLab.ts`), the guarantee items (`ops.ts`). The syllabus by block, the sample briefs and the FAQ come from the GLA plan |
| · Public API | `GET /api/fellowship/public`, `GET /api/fellowship/public/tracks/:track`, cacheable |
| `/fellowship` | `pages/fellowship/index.tsx` |
| · Content | the 4 pillars, the 3 tracks with their agents and entry rules, a lab day, the seven-condition bar with grades and the agent-layer renewal, the guarantee ladder in plain words (including what is never promised), FAQ, and a "For colleges" call to action |
| · Structured data | JSON-LD for the programme and the FAQ |
| `/fellowship/tracks/[track]` | `pages/fellowship/tracks/[track].tsx` |
| · Content | who the track fits, how students are placed, 4 blocks of 4 weeks, the three agents and how they are evaluated, a sample brief with acceptance tests, and the capstone |
| `/fellowship/outcomes` | `pages/fellowship/outcomes.tsx` |
| · Content | published cohorts only, with counts under 5 hidden. It says plainly that no cohort has finished yet, rather than showing estimates |
| SEO | `pages/sitemap.xml.tsx`, `public/robots.txt`, `components/layout/Footer.tsx` |
| · Server rendering | all pages render on the server with `s-maxage` caching |
| · Sitemap | gains `/fellowship`, `/fellowship/colleges`, `/fellowship/outcomes` and the three track pages |
| · robots.txt | disallows `/hq` and `/fellowship/c/` (also `noindex` on the pages) |
| · Footer | links "Final Year Fellowship" |

Checks run:
- `npm run test:hq`: 133 unit tests pass (2 new: every public sentence passes the claims checker; the public numbers match the enforced rules).
- The page wording also passes the claims checker.
- Backend and frontend `tsc`: clean. `next lint`: clean.
- Live: public endpoints 5 of 5. All earlier suites pass again: **642 live checks**.

Not done in phase 9:
- Not checked in a browser.
- `next build` not run locally (disk space).
- A "Fellowship certified" filter on `/talent`.
- The `/tpo` Fellowship tab for college staff.
- Open Graph images.
