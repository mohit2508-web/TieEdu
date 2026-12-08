# TiEEdu Exam: Separate Exam and Assessment Portal Plan

> Written 2026-12-03. Status: **plan only, nothing built.**
> Working name: **TiEEdu Exam**, served at `exam.tieedu.in`.
> One line: every test, exam, hiring assessment and contest, from TiEEdu, from companies and from colleges, runs on one separate, highly secure portal run by its own team.

---

## 0. Summary

| Question | Answer in this plan |
|---|---|
| What is it? | A separate product, with its own app, API, database, servers, admin logins and team. Companies, colleges and TiEEdu all run their assessments on it. |
| Who uses it? | **Candidates** (students, freshers, any job seeker); **organisations**: companies (hiring), colleges (internal exams), TiEEdu (its own tests, mocks and contests) and contest hosts; and the **TiEEdu Exam Ops team**, which runs the platform. |
| What runs on it? | Hiring drives (multi-round), company assessments, TiEEdu graded tests and mocks, college exams, contests (AIQ, coding, quizzes) and certification exams. |
| What stays on tieedu.in? | Learning and practice: courses, practice problems, daily challenge, prep guides, Drops. Every **graded** exam moves to TiEEdu Exam. |
| How do the two talk? | One-click SSO (a TiEEdu login lands the candidate signed in on TiEEdu Exam) and signed result webhooks back to TiEEdu. This is the protocol already designed in `DRIVE_ASSESSMENT_BRIDGE_PLAN.md`; TiEEdu Exam becomes that plan's "provider". |
| Anti-cheating | Five proctoring levels (§7), from "open" up to "lockdown app + test centre". Each drive picks a level. Every attempt is fully recorded and reviewed. |
| Scale target | **3,000 candidates at the same moment** (3x the 1,000+ ask), proven by a load test before the first paid drive. |
| Trust | Verified company pages, question confidentiality, an append-only audit log, two-person rules, India DPDP Act compliance, published SLA. |

### The honest line about "0% cheating"

No online exam system in the world can promise 0% cheating. A person can always have a second phone held by a friend outside the camera's view. Anyone who promises 0% is lying, and the first company that catches a cheater would stop trusting us.

What we **can** promise, and what companies actually buy:

1. **Every known cheating method is blocked or detected.** That covers tab switching, a second screen, extensions, copy-paste, remote desktop, virtual machines, impersonation, a phone in view, a second person in the room, answer sharing, leaked papers and copied code.
2. **Every attempt is fully recorded**, so any doubt can be checked with evidence.
3. **For the highest-stakes drives**, Level 4 (test centre + lockdown app + invigilator) makes cheating practically impossible.

The site copy and sales pitch must say "**proctored with AI + human review, every attempt recorded**", never "0% cheating" or "100% cheat-proof". The claims checker from Fellowship HQ (`backend/src/fellowship/claims.ts`) should block those phrases on the portal.

---

## 1. Why a separate portal

| Reason | Detail |
|---|---|
| Trust | Companies want an exam platform that is not mixed with a learning site. A separate brand, domain, team and audit trail is what makes them trust it. |
| Security | One breach on tieedu.in must not expose question papers or proctoring video. Separate DB, separate secrets, separate admin realm. |
| Load | Today one 4 vCPU / 8 GB VPS runs tieedu backend, frontend, school app and contestos. A 1,000-candidate drive on that box would take the learning site down too, and the reverse. |
| Team | A dedicated exam team needs its own logins and permissions. The main TiEEdu admin role gets **no** power inside TiEEdu Exam. |
| Product | Companies, colleges and contest hosts are customers of the exam portal, not learners. Their workspaces, pages and billing are different. |

---

## 2. Current state audit (what exists that we reuse)

| Area | What exists today | Use in TiEEdu Exam |
|---|---|---|
| Fellowship assessment engine | `backend/src/fellowship/assessment*.ts`, `testStore.ts`, `scoring.ts`, `grading*.ts`: question bank, four-step review, passages, blueprints with two-person publish, runner, control room, double scoring, two-person release (Postgres). | **Port as the core engine.** It is the most complete and most correct test engine in the repo. |
| Secure mode | `frontend/src/hooks/useSecureMode.ts`: copy/paste block, tab/blur/fullscreen strikes, auto-submit. | Becomes Level 1. Extend with the multi-screen check, devtools heuristics and server-side event logging. |
| Code runner | `backend/src/lib/codeRunner.ts` (Piston), `routes/code.routes.ts`; c/cpp/java/python. | Move to a dedicated judge worker pool with a queue (§9). Piston also needs the output-limit fix noted in memory. |
| Skill tests | `routes/skill-test.routes.ts` + JSON store (`db.json`). | Migrate the graded tests; certificates keep working through the result webhook. |
| Company mock tests | `backend/src/data/companyTests/*` (TCS NQT, Infosys, Wipro, Mphasis, readiness tests). | Move as **TiEEdu mock** assessments. They are TiEEdu mocks, never shown as the company's own test (§4.4). |
| Drives | `routes/drives.routes.ts`, `driveAdmin.routes.ts`, `/mock-drive`, `/drives`, `db/driveBridgeMigrate.ts`. | Hiring drive model and student registration UX. The bridge protocol (opaque launch token + signed events) is reused as-is. |
| TPO portal / Campus Track | `/tpo`, `/track`, `placement_*`, `trk_*`. | Colleges see their students' drive registrations and results through the bridge (aggregates-only rules apply). |
| AIQ quiz | `/aiq`, `routes/aiq.routes.ts`, rank card + signed certificate. | First big contest to host once Phase E7 is live. **AIQ on 20 Dec 2026 stays on the current /aiq.** The exam portal will not be ready by then. |
| Contests / Arena | `contests.routes.ts`, `arena.routes.ts`; also a `contestos-backend` PM2 app on the VPS. | Owner to confirm what contestos is (§14). If it is a contest engine, decide whether to fold it in. |
| Audit ledger | `scripts/audit-ledger.test.ts` (hash-chained audit). | Reuse the pattern for the append-only exam audit log. |
| Claims checker, approvals, tasks with escalation | `backend/src/fellowship/claims.ts`, approvals, tasks. | Reuse for honest copy, two-person rules and "nothing gets stuck" ops. |

---

## 3. Who is who (actors and roles)

### 3.1 Organisations (tenants)

Every customer is an **Organisation** with a type:

| Type | Example | What it can do |
|---|---|---|
| `company` | Any employer | Public verified page, hiring drives, own assessments, use the TiEEdu library, shortlist, reports. |
| `college` | GLA, any college | Internal exams (mid-sem, placement screening), host drives for its students, see its students' results. |
| `tieedu` | TiEEdu itself (one org) | Own graded tests, company-style mocks, certification exams, national contests. |
| `contest_host` | Clubs, sponsors, TiEEdu events | Public contests with registration, leaderboards, prizes, certificates. |

One org can have several **workspaces** later (e.g. a large company with separate business units). Phase 1 is one workspace per org.

### 3.2 Org staff roles (inside each organisation)

| Role | Can do |
|---|---|
| Org Owner | Everything in the org, add/remove staff, billing, agreements. One or two people. |
| Recruiter / Drive Manager | Create drives, map rounds, invite candidates, see results, shortlist. |
| Question Author | Write questions in the org's private bank. Cannot publish alone. |
| Reviewer | Review and approve questions and papers (must be a different person from the author). |
| Proctor (org side) | Watch their own drive's live room, only if the org wants to proctor itself. |
| Viewer | Read-only reports (e.g. HR head, hiring manager). |

### 3.3 TiEEdu Exam Ops team (the separate team)

These are **separate credentials**. They are not tieedu.in admin accounts, and every staff login has mandatory 2FA (TOTP or passkey).

| Role | Does |
|---|---|
| Exam Super Admin (2 people max) | Platform settings, creates ops staff, emergency actions. Login only from allow-listed IPs + passkey. |
| Exam Ops Manager | Owns drive calendar, approves drives going live, assigns proctors, signs off results release. |
| Org Onboarding / KYC | Verifies companies and colleges (§4.2), grants org access, handles agreements. |
| Content Lead + Question Editors | TiEEdu's own question bank, quality, difficulty calibration. |
| Proctor Lead | Builds proctor rosters, handles escalations, final say on integrity flags with a second reviewer. |
| Live Proctors | Watch candidates in the control room (1 proctor per 25–50 candidates at Level 2+). |
| Integrity Reviewers | Post-exam review of amber/red attempts with evidence. |
| Candidate Support | Tickets, technical issues on exam day, appeals intake. |
| Auditor (read-only) | Reads everything, changes nothing. Monthly audit. |
| Finance | Invoices, credits, usage per org (connects to `PAYMENTS_AND_BILLING_PLAN.md`). |

A **break-glass account** is kept sealed (credentials split between two people). Every use is alerted to all super admins.

### 3.4 Candidates

- One **Exam ID** per person (e.g. `TXM-7K3P9Q`), linked to their TiEEdu ID if they have one.
- Candidates without a TiEEdu account can still be invited by a company (off-campus hiring). They sign up on TiEEdu Exam directly with email + phone OTP.
- One profile is reused for every drive: name, photo, verified ID, college, branch, batch, CGPA, backlogs, resume link.

---

## 4. The big modules

```
exam.tieedu.in
├── Public site        → home, companies directory, company pages, open drives, contests, verify a scorecard
├── Candidate app      → profile, my drives, admit cards, system check, exam runner, results, scorecards, appeals
├── Org workspace      → page editor, drives, assessments, question bank, candidates, live room, results, reports, staff, billing
├── Ops console        → onboarding/KYC, drive approvals, calendar, proctor rosters, control room, integrity review, support, audit, finance
├── Proctor console    → live grid, flag queue, messaging, warn/pause/terminate
├── Centre console     → (Level 4) centre setup, seat map, invigilator check-in, attendance
└── Secure browser     → (Level 3) lockdown app on candidate's laptop
```

### 4.1 Public site and company pages ("portfolio pages")

- `/companies`: directory of **verified** organisations, with search and filters (industry, location, hiring now).
- `/c/[slug]`: the company's own page, edited by the company. It shows about, culture, roles they hire for, tech stack, locations, past drives on TiEEdu Exam (counts only), open drives with a Register button, FAQs, and a "TiEEdu Verified" badge with the verification date.
- `/drives`: all open drives (public ones), filterable by role, CTC band, batch, location, eligibility.
- `/contests`: upcoming and past contests, leaderboards.
- `/verify/[code]`: anyone can verify a scorecard or certificate (signed, like the existing certificate keys).
- SEO: every company page and open drive is server-rendered with job-posting schema (reuse the SEO work from `SEO_GROWTH_PLAN.md`).

### 4.2 Org onboarding and verification (trust gate)

1. The org signs up (or TiEEdu sends an invite link).
2. **Work-email domain check**: the owner's email must match the company domain, and Gmail is not allowed for companies.
3. **KYC documents**: GSTIN or CIN (company), AISHE code or affiliation (college). An Onboarding staff member checks them and a second staff member approves (two-person rule).
4. The org accepts the **platform agreement** (data processing, question confidentiality, fair-use, candidate privacy) inside the app, with a timestamped record.
5. The org becomes **Verified**: its page goes public, and it can run drives open to everyone. Unverified orgs can only run **private, invite-only** tests with a small cap (e.g. 50 candidates) until verified.
6. Anything suspicious (fake company, job-scam pattern, fee demanded from candidates) leads to suspension. **Rule: no org may charge candidates a fee to sit a hiring test.**

### 4.3 Hiring drives and round mapping

A **Drive** = one hiring event of one org.

```
Drive: "Acme SDE Fresher Hiring 2027"
├── Eligibility: batch 2027, B.Tech/MCA, CGPA ≥ 6.5, backlogs ≤ 1, colleges = [all | list]
├── Registration: open link / college-targeted / invite CSV / TiEEdu-promoted
├── Round 1: Online Assessment  → assessment "Acme OA v3" (Aptitude 30m + Coding 60m), Level 2, slots 10 Jan 10:00 / 14:00
├── Round 2: Technical Assessment → assessment "Acme Tech", Level 3, shortlisted from R1 (top 20% or cutoff 65)
├── Round 3: Interview (outside the exam engine; schedule + result entry only)
└── Outcome: offer / reject / waitlist (optional, the company enters it)
```

- **Round gating**: a round unlocks for a candidate only when the previous round's result is released and they are shortlisted.
- **Shortlist rules**: cutoff score, top N, top N%, per-section minimums, integrity status must be green or cleared, manual override with a reason (logged).
- **Slots**: capacity per slot, so load spreads out; candidates pick a slot or get one assigned; reschedule window.
- **Admit card**: PDF + in-app, with Exam ID, slot, level, rules, system check status, QR.
- **Communication**: email + WhatsApp (reuse the student WhatsApp work once Meta templates are approved) for registration, slot reminder T-24h / T-1h, result.
- **Drive approval**: a drive with more than 500 candidates or Level 3/4 needs Exam Ops Manager approval before it goes live, so the team can plan proctors and servers.

### 4.4 Assessments and question bank

**Question sources** (an assessment can mix them):

| Source | Who sees the questions |
|---|---|
| Org's private bank | Only that org's authors/reviewers + assigned TiEEdu content staff under NDA. Encrypted at rest. |
| TiEEdu Library | Ready-made, calibrated sections (aptitude, reasoning, verbal, CS fundamentals, coding by difficulty). Orgs pick sections and **never see the raw questions**, only topic and difficulty, so the library does not leak. |
| TiEEdu mocks | Company-style mocks made by TiEEdu (e.g. "NQT-style mock"). Always labelled "by TiEEdu"; never presented as the real company's test. |

**Question types**

| Phase | Types |
|---|---|
| E1 | MCQ single, MCQ multi, numeric, fill-in, passage-based sets, coding (c/cpp/java/python; hidden + sample test cases; partial marks), SQL (run against a sandbox DB) |
| E6+ | Subjective/essay (rubric, double human marking), file upload, typing test, audio/video answer (communication round), front-end coding, psychometric/personality, case study |
| Later | Adaptive tests (difficulty adjusts), parametric questions (numbers generated per candidate) |

**Paper building**: **blueprints**, not fixed papers. A blueprint says "Section A: 10 aptitude (4 easy, 4 medium, 2 hard) from pool X". Each candidate gets a different but equally difficult paper. This is the single strongest anti-leak control, because a leaked photo of one paper does not help the next candidate.

**Quality gate** (from Fellowship): author → reviewer → (for org/TiEEdu library) content lead → publish. A paper is published by two different people. After every drive there is an item analysis (difficulty, discrimination, "everyone got it wrong", option never chosen). Bad questions can be voided before release, and scores are recomputed with an audit note.

### 4.5 Candidate journey (exam day)

1. **Before**: register → complete profile → upload a photo + ID once (verified) → download/open the admit card → run the **system check** (camera, mic, browser version, screen count, network speed, secure browser installed for Level 3) → take a free **demo test** to learn the interface.
2. **Lobby** opens 30 min before the slot. The candidate signs in and the paper is pre-loaded **encrypted**.
3. **Identity**: live photo, face matched against the registered photo; ID card held up to the camera (Level 2+); proctor approval for flagged mismatches.
4. **Environment**: Level 2+ requires a 360° room scan with the webcam, desk scan, and the **phone as a side camera** (scan a QR, the phone streams the side view of the desk and screen) where the drive enables it.
5. **Rules**: read and accept (recorded).
6. **Start**: at slot time the server releases the paper key. The timer is **server-side**; the screen only displays it.
7. **During**: autosave of every answer (debounced, plus every 10 s); the proctor can message the candidate; there is a visible watermark with the Exam ID (§7.3); network drops are handled (§9.4).
8. **Submit**, or auto-submit at time end / strike limit. The candidate gets a submission receipt with a hash of their answers (proof for disputes).
9. **After**: provisional result or "result on [date]"; scorecard when the org releases; **appeal window** (question objection / integrity flag appeal) of 48–72 h.

### 4.6 Results, scorecards and reports

- **Scoring**: auto for objective + coding; double human marking for subjective; moderation if the two markers differ beyond a threshold.
- **Two-person release**: results go out only after the drive manager + Exam Ops (for proctored drives) approve.
- **Scorecard** (candidate): total, section scores, percentile, time per section, integrity status (Verified / Under review), a shareable signed link. Orgs choose whether to show the rank.
- **Org reports**: funnel (invited → registered → appeared → passed each round), score distribution, section analysis, college-wise counts, integrity summary, exports (CSV/XLSX/PDF), and an evidence timeline per candidate.
- **College view**: aggregates only (owner's E1/E2/E4 rules). Colleges see how many of their students appeared and qualified, and individual results only for students who consent.
- **Back to TiEEdu**: signed result events feed the skill passport, certificates, the TPO portal and Campus Track.

### 4.7 Contests

- Public registration, team or solo, practice round, live leaderboard (frozen in the last N minutes), plagiarism check before final ranks, certificates (participation / merit / winner), prizes and sponsor branding.
- Formats: quiz (AIQ-style), coding contest (ICPC/IOI-style scoring), hackathon submission round.
- National events become TiEEdu's growth engine (§11).

### 4.8 College exams

- A college org can run internal exams (placement screening, mid-term MCQs, lab exams) with rosters imported from CSV, section/batch-wise slots, and Level 4 centre mode in its own labs.
- Uses the same engine; the college's questions stay private to that college.

---

## 5. Access control and "who gets exam access" (the record)

All of this is recorded and queryable:

| Record | What is kept |
|---|---|
| **Access register** | Every grant: who got access, to which org/drive/bank, which role, granted by, approved by, start/expiry, revoked by/when. Grants to TiEEdu staff on a company's data **expire automatically** (default 30 days). |
| **Candidate access** | For each drive and round: why the candidate can sit it (eligible + registered / invited by X / shortlisted by rule Y / manual add by Z with reason). |
| **Audit log** | Append-only, **hash-chained** (each row includes the hash of the previous one), so nobody, not even the super admin, can quietly edit history. Covers every login, question view, paper publish, score change, result release, integrity decision and export. |
| **Drive runbook** | Per drive: the T-7, T-1, T-0 and T+1 checklist, who ticked each item, and the incidents raised. |
| **Incident log** | Outages, mass flags and leaks: what happened, impact, decision, compensation (re-test / time extension). |
| **Monthly integrity report** | Flags per level, confirmed cheating cases, appeals upheld, false-positive rate. It is shared with orgs to build trust. |

### Two-person rules (maker ≠ checker)

| Action | Maker | Checker |
|---|---|---|
| Verify a new org | Onboarding staff | Second onboarding staff / Ops Manager |
| Publish a paper / blueprint | Author or drive manager | Reviewer |
| Release results | Drive manager | Exam Ops (proctored drives) |
| Change a released score | Anyone with rights | Ops Manager + note to candidate |
| Mark an attempt invalid for cheating | Integrity reviewer 1 | Integrity reviewer 2 / Proctor Lead |
| Terminate a live attempt | Live proctor | Proctor Lead (can be done after the fact within 10 min) |
| Export candidate personal data | Org owner | Logged + candidate-visible in their data log |
| Grant TiEEdu staff access to an org's private bank | Ops Manager | Org Owner must accept |

---

## 6. Operations: how the TiEEdu Exam team runs it day to day

### 6.1 Drive lifecycle (what the ops team does)

| When | Ops task |
|---|---|
| Org onboarded | KYC, agreement, a kickoff call, a demo drive with 5 internal testers. |
| T-14 days | Drive approved; level confirmed; capacity reserved on the calendar; proctor roster requested (Level 2+). |
| T-7 | Paper published (two-person); a dry run by the org on the real paper; candidates get admit cards; system check reminder. |
| T-2 | Proctor roster final; judge workers scaled; load estimate checked against capacity. |
| T-1 | Final reminders; non-ready candidates (failed system check) are called/WhatsApped. |
| T-0 | Control room staffed 1 h before; lobby opens; live dashboard: online, started, flags, errors, server health. |
| T+1 | Integrity review of amber/red; item analysis; result release (two-person); incident report if any. |
| T+3 | Appeals closed; final report to the org; drive closed; evidence retention timer starts. |

### 6.2 Control room (live)

- A grid of all live candidates: status (lobby / in exam / submitted / disconnected), time left, flag count and colour.
- A flag queue sorted by severity, with the video snapshot, event, and buttons: dismiss / warn / message / pause / terminate (two-person).
- Per-candidate actions with a mandatory reason: extend time (for a verified tech issue), reopen after a crash, move to another slot.
- Health panel: API latency, error rate, judge queue length, autosave lag, object storage upload rate.
- Broadcast message to all candidates in a slot (e.g. "Q14 has a typo, read 'n ≥ 1'").

### 6.3 Nothing gets stuck

Reuse Fellowship's tasks-with-escalation. If a KYC is not checked in 24 h, a drive approval is not given in 48 h, a red flag is unreviewed 24 h after the exam, or an appeal is unanswered in 72 h, it escalates to the Ops Manager, then the Super Admin. There is also a daily ops digest email.

### 6.4 Support

- Candidate help: in-app chat during the exam (to proctors), a ticket form outside it, an FAQ, and a "my exam crashed" fast lane.
- Org help: a named account manager for orgs with more than N candidates per year.
- Published policy: what happens on a power cut, a network drop or a platform outage (re-test rules), so nobody argues on the day.

---

## 7. Anti-cheating design (the core)

### 7.1 Proctoring levels (each drive picks one)

| Level | Name | Where | What it adds | Good for |
|---|---|---|---|---|
| L0 | Open | Any device | Server timer, randomised paper | Practice, demo, low-stakes quiz |
| L1 | Secure browser mode | Chrome/Edge desktop | Fullscreen lock, tab/blur strikes, copy/paste/right-click block, **multi-screen block**, devtools heuristics, all events logged on the server | College quizzes, early screening |
| L2 | AI + human proctored | Chrome/Edge desktop + webcam + mic | L1 + webcam on-device AI, periodic snapshots, **entire-screen share** (verified), ID + face match, room scan, optional **phone side camera**, live proctors, post-exam review | Most hiring OAs, contests with prizes |
| L3 | Lockdown app | Windows/macOS laptop with the TiEEdu Secure Browser | L2 + the OS is locked: no other app, no extensions, no screen sharing/remote-desktop apps, no VMs, no second display, no clipboard, no screenshots | Final rounds, high-value hiring, certification |
| L4 | Test centre | College lab / partner centre | L3 + physical invigilator, seat map, QR attendance, ID check at the door, phones deposited, centre network allow-list | Mass hiring with the strictest integrity; "as close to zero as physically possible" |

**Mobile phones are never allowed as the exam device at L1+.** A phone is allowed only as the L2 side camera.

### 7.2 Threat → control matrix

| Cheating method | Control | Level |
|---|---|---|
| Switching tab / window to Google or ChatGPT | Visibility + blur + fullscreen events → strike → auto-submit at limit; server logs every event | L1 |
| Second monitor | `screen.isExtended` + Window Management API check at start and during; the exam won't start with an extended display; at L3 the app counts displays at OS level | L1 / L3 |
| Browser extensions (AI helpers, answer overlays) | A web page **cannot** reliably see extensions, so at L1/L2 detection is partial (DOM mutation watch, injected-element detection, known extension fingerprints). **The lockdown app has no extensions at all**, so for real protection use L3. | L2 partial / L3 full |
| Copy-paste of questions / answers | Blocked + logged; in the code editor, large pastes and typing-speed bursts are flagged | L1 |
| Screenshot / screen recording / sharing the screen to a friend | L2: the entire-screen share reveals other windows; L3: the OS blocks capture and sharing apps (Zoom, AnyDesk, TeamViewer, Discord, OBS) must be closed or the exam won't start | L2 / L3 |
| Remote desktop (friend controls the PC) | L3 detects remote-desktop processes and sessions; L2 flags mouse/keyboard pattern changes | L3 |
| Virtual machine / sandbox tricks | L3 VM detection | L3 |
| DevTools / editing the page / API calls | DevTools heuristics; **the server never trusts the client**: the paper is served one item at a time, answers are validated server-side, the timer is server-side, there is no answer key in the browser, and API calls need a per-attempt signed session + request signing | All |
| Impersonation (someone else sits the test) | Registered photo + ID once; live face match at start and at random times during the test; a proctor reviews mismatches; at L4 the ID is checked at the door | L2+ |
| Phone in hand / reading from a phone | Webcam object detection (phone, book, paper); gaze-away and head-turn patterns; **phone side camera** shows desk and hands | L2 |
| Second person in the room / whispering | Multiple-face detection; audio voice-activity detection + spikes; room scan at start; random re-scan requests | L2 |
| Someone outside the camera dictating | Audio detection; side camera; the time-pressure design (fewer seconds per question); L4 for the strictest drives | L2 / L4 |
| Sharing answers live between candidates | **Different paper per candidate** (blueprint randomisation + shuffled options + parametric values); same-slot pairs analysed after the exam (§7.4) | All |
| Leaked paper (photos posted on Telegram) | Per-candidate variants; **invisible + visible watermark** with Exam ID on every question screen, so a leaked photo identifies who leaked it; leak watch on public channels for big drives; leaked items retired | All |
| Copied / AI-generated code | Code similarity across all candidates (token/AST fingerprinting, MOSS-style), against known public solutions and our own past answers; edit-history replay (we store keystroke-level snapshots of the editor) shows "typed vs pasted"; reviewer sees a diff | All |
| Getting extra time by "crashing" | Server timer keeps running; crash recovery resumes the same attempt; extensions only through a proctor with a reason | All |
| Bot / automated answering | Request signing, rate limits, interaction-pattern checks | All |

### 7.3 Question confidentiality

- Questions are stored encrypted. The paper is decrypted per item for the candidate session only.
- The answer key never leaves the server.
- The screen watermark (faint, tiled) shows Exam ID + time, and there is an invisible per-candidate variation in wording/values (a "canary").
- Org staff see their own questions; TiEEdu library questions are never shown in raw form to orgs.
- Every view of a question by staff is audit-logged.

### 7.4 After the exam: integrity analytics

Each attempt gets an **integrity rating**: Green, Amber or Red.

The rating comes from: strikes; AI webcam events (weighted, with the evidence attached); face-match confidence; screen-share gaps; network pattern; the same IP/device fingerprint for two candidates; answer-pattern similarity (pairs sharing many identical **wrong** answers); response-time anomalies (hard questions solved in seconds); code similarity; paste events.

- **Green**: released normally.
- **Amber**: one reviewer checks; most get cleared.
- **Red**: two reviewers must agree before the attempt is marked invalid. The candidate gets the reason and can appeal once; the appeal goes to a third person.
- The org sees the decision and evidence, and decides whether to offer a **re-test** (often at L3/L4).

The AI only **flags**; **a human always decides.** This protects honest candidates from false positives, and it is what lets us defend every decision to a company.

### 7.5 Lockdown app plan (L3)

- **Step 1 (fast, proven):** integrate **Safe Exam Browser (SEB)**. It is open source, free, and used by universities worldwide on Windows, macOS and iPadOS. We generate an SEB config per drive; our server checks SEB's config-key and browser-exam-key request headers, so the exam only opens inside the right SEB config. Candidates install SEB once (guided in the system check).
- **Step 2 (later, own brand):** the **TiEEdu Secure Browser** (Electron/Tauri), with content protection (screen-capture block), display count, process blocklist, VM and remote-desktop detection, its own webcam pipeline and auto-update. It is worth building only after volume proves the need.
- Linux and Chromebooks are not supported at L3. The system check tells the candidate early, and the org can allow a centre slot instead.

### 7.6 Privacy rules for proctoring (DPDP Act 2023)

- Explicit consent screen before camera, mic and screen capture (what is recorded, why, how long, who sees it).
- **On-device AI**: face/phone/person detection runs in the browser (TF.js / MediaPipe). The server receives events and small snapshots, not continuous video, by default. Full recording is optional per drive.
- Face matching uses embeddings, which are deleted with the attempt evidence.
- Retention: proctoring media for 90 days (or until appeals close + 30 days), scores for 3 years, all configurable per org within platform limits. Deletion is automatic and logged.
- No Aadhaar numbers are stored. ID check is visual (college ID / any govt ID), and DigiLocker can be considered later.
- Candidates can download their own data log and request deletion after the retention window.
- A grievance officer is named on the site.

---

## 8. Architecture

### 8.1 Separation

| Part | Choice |
|---|---|
| Code | Same monorepo, new top-level `exam/` folder: `exam/api` (Node + Express + TypeScript, same style as `backend/`), `exam/web` (Next.js), `exam/proctor-ai` (browser ML bundle), `exam/judge` (code-run workers), `exam/shared` (types). No imports from `backend/` at runtime; shared code is copied into `exam/shared` deliberately. |
| Database | Own PostgreSQL database `tieedu_exam` (tables `ex_*`), own credentials, **separate server** from tieedu.in. Primary + streaming replica. |
| Cache / realtime | Redis: sessions, rate limits, live control-room state, judge queue (BullMQ). |
| Files | S3-compatible object storage (Contabo Object Storage, already used for backups): snapshots, screen frames, ID photos, code archives. Uploaded **directly from the browser with pre-signed URLs**, never through the API. Encrypted, private, short-lived read links for reviewers. |
| Code execution | Separate judge servers running Piston (or Judge0) in sandboxes, behind a queue. No internet, CPU/memory/time/output limits. |
| Edge | Cloudflare in front (DDoS protection, static caching, WAF rules). |
| Auth | Own auth realm: candidate login (email/phone OTP + password, or SSO from TiEEdu); staff login with mandatory 2FA/passkey; super admin IP allow-list. Different JWT secret from tieedu.in. |
| Domains | `exam.tieedu.in` (candidates + public), `exam.tieedu.in/org` (workspaces), `ops.exam.tieedu.in` (ops console, extra IP/2FA rules). |

### 8.2 Diagram

```mermaid
flowchart LR
  subgraph Main["tieedu.in (learning)"]
    TA[TiEEdu API]
  end
  subgraph Exam["TiEEdu Exam (separate servers)"]
    CF[Cloudflare]
    WEB[exam/web Next.js]
    API1[exam/api x2+]
    R[(Redis)]
    PG[(Postgres primary)]
    PGR[(Replica: reports)]
    Q[[Judge queue]]
    J[Judge workers]
    OS[(Object storage: evidence)]
  end
  C[Candidate browser / SEB] --> CF --> WEB
  C --> CF --> API1
  C -->|pre-signed upload| OS
  API1 --> R
  API1 --> PG --> PGR
  API1 --> Q --> J
  TA <-->|SSO introspect + signed result events| API1
```

### 8.3 Data model (main tables, `ex_*`)

| Group | Tables |
|---|---|
| Orgs | `ex_org`, `ex_org_verification`, `ex_org_agreement`, `ex_org_page`, `ex_org_member`, `ex_access_grant` |
| Staff | `ex_staff`, `ex_staff_role`, `ex_staff_2fa`, `ex_staff_session` |
| Candidates | `ex_candidate`, `ex_candidate_profile`, `ex_candidate_identity` (photo/ID refs + verification), `ex_candidate_link` (TiEEdu user id), `ex_consent` |
| Content | `ex_bank`, `ex_question`, `ex_question_version`, `ex_question_review`, `ex_passage`, `ex_test_case`, `ex_blueprint`, `ex_blueprint_section`, `ex_assessment`, `ex_assessment_publish` |
| Drives | `ex_drive`, `ex_drive_round`, `ex_eligibility_rule`, `ex_slot`, `ex_registration`, `ex_invite`, `ex_admit_card`, `ex_shortlist_rule`, `ex_round_status` |
| Attempts | `ex_attempt` (server `started_at/ends_at`, level, status), `ex_attempt_paper` (the candidate's item list + variant seeds), `ex_answer` (latest per item), `ex_answer_event` (append-only history), `ex_code_submission`, `ex_code_run` |
| Proctoring | `ex_proctor_session`, `ex_proctor_event` (type, severity, ts, evidence ref), `ex_evidence` (object key, hash), `ex_proctor_action` (warn/pause/terminate + who), `ex_integrity_score`, `ex_integrity_review`, `ex_appeal` |
| Results | `ex_score`, `ex_section_score`, `ex_result_release`, `ex_scorecard` (signed), `ex_item_stats` |
| Contests | `ex_contest`, `ex_contest_team`, `ex_leaderboard_snapshot`, `ex_certificate` |
| Centres (L4) | `ex_centre`, `ex_centre_seat`, `ex_centre_checkin` |
| Ops | `ex_audit` (hash-chained), `ex_task`, `ex_incident`, `ex_runbook_item`, `ex_notification` |
| Billing | `ex_plan`, `ex_usage` (candidates assessed per org per month), `ex_invoice` (via the shared billing engine) |

### 8.4 API surfaces

- `/v1/public/*`: companies, drives, contests, verify.
- `/v1/candidate/*`: profile, registrations, system check, attempt start/resume, `answers` (batched autosave), `events` (proctor events), `upload-url`, submit, results, appeals.
- `/v1/org/*`: page, staff, banks, questions, blueprints, assessments, drives, rounds, slots, invites, candidates, live room (read), results, shortlist, exports.
- `/v1/ops/*`: verification, approvals, calendar, proctor roster, control room actions, integrity review, incidents, audit, finance.
- `/v1/bridge/*`: SSO introspect + signed events to and from tieedu.in (protocol from `DRIVE_ASSESSMENT_BRIDGE_PLAN.md` §9–§11).
- Realtime: WebSocket (or SSE + polling fallback) for control-room updates, proctor messages and the start signal.
- Later: a **public Org API** (API keys + webhooks) so companies can push candidates from their ATS and pull results.

---

## 9. Scale: 1,000+ candidates at once (target 3,000)

### 9.1 Load estimate for 1,000 concurrent candidates (L2, 2-hour exam)

| Flow | Rate | Notes |
|---|---|---|
| Logins in the lobby | ~1,000 over 30 min | The lobby opens early, so there is no rush at T-0 |
| Exam start | 1,000 in ~1 min | The paper is pre-loaded encrypted; at T-0 only a small key is fetched, which is cheap |
| Autosave | ~100 writes/s | Batched, debounced; one upsert + one append per batch |
| Proctor events | ~20–50/s | Small JSON |
| Snapshots | ~50 uploads/s × ~25 KB | Straight to object storage; ~9 GB per 2-hour exam |
| Screen frames (L2) | ~30 uploads/s × ~60 KB | ~7 GB per exam |
| Code runs (coding round) | ~8–15/s at peak | The heaviest part; needs a judge pool + queue |

The API and database part is modest; a well-built Node service on 2 × 4 vCPU handles it with headroom. **Code execution and media** are the real load, and both are kept off the API servers.

### 9.2 Server plan (starting point; the load test decides)

| Box | Size (start) | Purpose |
|---|---|---|
| exam-app-1, exam-app-2 | 4–8 vCPU / 8–16 GB each | exam/web + exam/api (PM2 cluster), behind Nginx/Cloudflare |
| exam-db | 8 vCPU / 16–32 GB, NVMe | Postgres primary + Redis |
| exam-db-replica | 4 vCPU / 8 GB | Reports, analytics, failover |
| judge-1..N | 8 vCPU / 16 GB each | Code execution; add boxes for big coding drives (2 boxes for ~1,000 coders, to be confirmed by load test) |
| Object storage | Pay per GB | Evidence + files |

These boxes are completely separate from the current tieedu.in VPS.

### 9.3 Performance rules

- Server-side timer: `ends_at` stored; requests after `ends_at + 30 s` grace are rejected; a background job auto-submits.
- Idempotent autosave (client sequence numbers), so retries never duplicate or overwrite newer answers.
- "Run code" limited (e.g. 1 run per 10 s per candidate); "Submit" gets priority in the queue; candidates see their queue position, never a hang.
- Reports read from the replica, never the primary, during live exams.
- No deploys during live slots (deploy freeze calendar from the drive calendar).

### 9.4 Resilience

- **Network drop**: the candidate keeps answering offline; answers are kept in encrypted IndexedDB and synced on reconnect. Time keeps running (policy), and a long disconnect is flagged.
- **Browser crash / laptop restart**: sign in again → resume the **same** attempt, same paper, with the remaining server time.
- **Platform outage**: automatic incident; affected candidates get a time extension or a re-test per published policy; the incident is logged.
- **Backups**: Postgres continuous WAL archiving + nightly full backup to object storage; a restore drill every month.
### 9.5 Stage A: start on the current server (owner choice, 2026-12-03)

The first months run on the **current Contabo VPS** (4 vCPU / 8 GB / 100 GB, shared with tieedu backend, frontend, school app, contestos and Postgres). The code is written so that moving to its own servers later (Stage B) is only an env/DNS change.

**How it runs on the shared box**

- `exam/api` and `exam/web` are their own PM2 processes, with their own Nginx site for `exam.tieedu.in`.
- A separate database `tieedu_exam` on the same Postgres 16 instance, with its own DB user, so the main app's user cannot read exam tables.
- Proctoring media (snapshots, screen frames, ID photos) go **straight to Contabo Object Storage**, never to the server disk (only ~81 GB free).
- Code runs share the existing Piston with a hard cap on parallel runs (e.g. 2–3 at once) and a queue, so a coding test cannot freeze the main site.
- **Deploy freeze**: no deploy or restart of any app on the box during a live exam slot.
- A memory cap per PM2 process, plus an alert if CPU stays above 80% or RAM above 85% during an exam.

**Safe limits on the shared box (estimates; the first load test on this server replaces them with real numbers)**

| Exam type | Safe at the same time |
|---|---|
| MCQ / aptitude, L0–L1 | ~200–300 candidates |
| With coding rounds | ~50–80 candidates coding |
| L2 webcam proctoring (on-device AI, media to object storage) | ~150–200 candidates |

**Main risks of Stage A (accepted for the start)**

1. **One box, one failure**: if the VPS goes down mid-exam, both the exam and tieedu.in go down. A published re-test policy covers this.
2. **Shared CPU**: a traffic spike on tieedu.in (a sale, a viral Drop) slows the exam, and the reverse. Big exams are scheduled away from known spikes.
3. **Code execution** is the first thing that runs out: 4 vCPU cannot run hundreds of coding candidates.

**When to move to Stage B (own servers), whichever comes first**

- A drive needs more than ~300 candidates at once, or more than ~80 coding at once.
- The first **paid company drive** at L2 or above. A paying company should not share a box with the learning site.
- CPU above 70% for long stretches during exams, or any exam-day incident caused by load.
- **Owner's plan (2026-12-03): when a trigger is hit, upgrade the current server** to a bigger Contabo plan (more vCPU/RAM). This fixes CPU and RAM limits. It does not fix the "one box, one failure" risk, so for big paid drives also consider moving only the code-runner (judge) to a second small VPS, which is the cheapest extra step. A dedicated exam VPS (§9.2) stays the long-term option.

- **Before the first paid drive:** a k6/Artillery load test of **3,000 simulated candidates** doing the full flow (login → lobby → start → autosave → events → code runs → submit), plus a failover drill (kill one app server mid-test).

---

## 10. Security baseline

- OWASP top-10 review on every phase; dependency scanning; secrets in env/secret manager only; CSP and strict headers; CSRF protection; rate limits per IP and per account.
- Request signing for attempt APIs (per-attempt key issued at start), so bots and copied API calls fail.
- Encryption at rest for question banks and evidence; TLS everywhere.
- Staff: 2FA required, session timeout, new-device alerts, IP allow-list for super admins, least privilege, access grants expire.
- An **external penetration test** before general launch, and once a year after that.
- Bug bounty / responsible-disclosure page.
- Later trust badges: ISO 27001 roadmap once revenue allows. Until then, publish a clear security page saying what is done.

---

## 11. Making it trusted and making it spread ("viral")

| Lever | How |
|---|---|
| Free start for companies | The first 2–3 drives free (up to a candidate cap), so trying it costs nothing. |
| Verified company pages | Companies get a free, SEO-ranked careers page on a student-heavy platform, which is a reason to sign up even before running a test. |
| One profile, many drives | Candidates fill the profile once and apply anywhere, so every new drive is one click for them. |
| Shareable signed scorecards | "I scored 92 percentile in Acme OA, verified by TiEEdu Exam", shareable on LinkedIn with a verify link. Each share advertises the portal. |
| National contests | AIQ-style events, coding contests, college-vs-college leaderboards, sponsors. These bring thousands of candidates who then see hiring drives. |
| College partnership | Free exam hosting for colleges (internal exams) brings the whole student body onto the portal; companies follow the students. |
| TiEEdu funnel | Every TiEEdu mock, readiness test and certification runs on TiEEdu Exam, so all TiEEdu learners already have Exam IDs. |
| Public integrity report | A monthly "how we keep exams clean" report with numbers. Trust is the product. |
| Case studies | "Company X hired N freshers via TiEEdu Exam", with permission only. |

Pricing ideas (owner decides, §14): per candidate assessed (₹ per attempt, cheaper at volume), per drive packs, an annual plan for frequent hirers, a free tier for colleges, contest sponsorship.

---

## 12. What moves from tieedu.in to TiEEdu Exam

| Current item | Move? | How it shows on tieedu.in after |
|---|---|---|
| Skill tests (graded) + certificates | Yes (E8) | A "Take test" button → SSO → result webhook issues the certificate as now |
| Company mocks (TCS NQT, Infosys, Wipro, Mphasis, readiness) | Yes (E8), labelled TiEEdu mock | The company page links to "Take the mock on TiEEdu Exam" |
| Mock Drive / drives (bridge) | Yes (E3/E8); this portal *is* the provider | Student sees drives and status on tieedu.in, takes them on Exam |
| AIQ quiz | After 20 Dec 2026; next edition on Exam (E7) | /aiq keeps its landing and history |
| Contests / Arena | Yes (E7) | Listing on tieedu.in, play on Exam |
| Fellowship entry test | Yes (E8) | HQ creates the assessment through the org API (TiEEdu org) |
| CNS / AI.FIRST readiness / test-out | Yes (E8) | Same SSO + webhook |
| Practice, daily challenge, Arcade practice agents, course quizzes | **No.** They stay as learning | – |

Old attempts stay readable on tieedu.in; there is no forced data migration of history unless the owner wants it.

---

## 13. Build phases

Each phase ends with unit tests, live checks against a real Postgres (PGlite for CI), a browser check, `next lint` + `tsc`, and an entry in a build log at the end of this file.

| Phase | Scope | Done when |
|---|---|---|
| **E0 Foundations** | `exam/` folder skeleton, separate DB + migrations, auth realm (candidate + staff with 2FA), roles + permissions, access register, hash-chained audit, tasks/escalation, ops console shell, org model, deploy scripts for separate servers | A staff member with 2FA logs in; creating an org and granting access is audited; the audit chain verifies |
| **E1 Content engine** | Port the Fellowship question bank, review flow, passages, blueprints, two-person publish; question types MCQ/multi/numeric/fill/coding/SQL; TiEEdu library; item stats | A blueprint generates different balanced papers per candidate; publish needs two people |
| **E2 Runner (L0/L1) + scale core** | Exam runner UI, lobby, encrypted pre-load + key release, server timer, batched idempotent autosave, offline + resume, L1 secure mode with multi-screen block, judge queue + workers, submission receipt, system check + demo test | Load test: 1,000 simulated candidates pass with p95 autosave under 300 ms; kill-tab/resume works |
| **E3 Orgs, pages, drives** | Org onboarding + KYC + agreement, verified public pages + directory, drives, rounds, eligibility, slots, registration, invites (CSV/link), admit cards, emails/WhatsApp, results, shortlist rules, round gating, reports + exports, bridge SSO with tieedu.in | A test company runs a 2-round drive end to end with 50 test candidates |
| **E4 Proctoring L2** | Consent, ID + face match, room scan, webcam on-device AI events, snapshots + screen share to object storage, phone side camera, control room, proctor console, warn/pause/terminate, integrity scoring, review queue, appeals, retention jobs | A red-team pass of 20 cheating scripts (§7.2): every one is either blocked or flagged with evidence |
| **E5 Lockdown + centres (L3/L4)** | SEB integration (config generation + header verification), system-check install guide, centre console, seat map, QR check-in, invigilator app, network allow-list | An exam opens only inside the right SEB config; a centre exam with 30 seats runs in a college lab |
| **E6 Integrity analytics + more item types** | Answer-pattern collusion, code similarity, edit-history replay, watermark + canary leak tracing, subjective double marking, file/typing/audio answers | Planted collusion pairs and copied code in a test set are caught |
| **E7 Contests + growth** | Contests, teams, live leaderboard with freeze, plagiarism-gated final ranks, certificates, shareable signed scorecards, public integrity report, SEO for pages/drives | One public contest with 500+ real participants |
| **E8 Migration + college exams** | Move skill tests, mocks, Fellowship entry test, CNS/AI.FIRST readiness onto Exam via the TiEEdu org; result webhooks feed certificates, passport, TPO, Campus Track; college workspace for internal exams | Every graded TiEEdu test runs on Exam; tieedu.in shows results as before |
| **E9 Hardening + launch** | 3,000-candidate load test, failover drill, external pen test, DPDP pack (policy, consent text, grievance officer, retention), SLA + incident policy published, pilot with 1 friendly company + 1 college, then general launch | Pen test findings fixed; pilot drive completes with no data loss |
| E10 (later) | Own TiEEdu Secure Browser app, public Org API + ATS integrations, adaptive tests, more languages | – |

Order note: E0→E3 gives a usable portal (no webcam yet) that TiEEdu itself can use for mocks and college quizzes. E4–E5 are what companies pay for, so **no paid company drive is sold above L1 until E4 is done and red-teamed**.

---

## 14. Decisions the owner needs to make

| # | Question | Recommendation |
|---|---|---|
| 1 | Brand and domain: "TiEEdu Exam" at `exam.tieedu.in`? Or a separate brand/domain? | **Decided 2026-12-03 (owner): it stays inside TiEEdu.** It is a TiEEdu product under the TiEEdu brand at `exam.tieedu.in`, not a separate company/brand/domain. |
| 2 | Separate servers: approve a new set of servers (§9.2) for the exam portal? | **Decided 2026-12-03 (owner): start on the current server (Stage A, §9.5)**, and move to own servers when a §9.5 trigger is hit. |
| 3 | Same repo (`exam/` folder) or a new repo? | **Decided 2026-12-03 (owner): inside the TiEEdu repo**, in the `exam/` folder with its own deploy and database. |
| 4 | Who is on the exam team at launch (names for Super Admin ×2, Ops Manager, Onboarding, Proctor Lead, proctors)? | At least 2 super admins + 1 ops manager + 1 proctor lead + proctors per drive size. |
| 5 | Proctors: TiEEdu's own staff, the company's own staff, or both? | Both allowed; TiEEdu staff by default for paid L2+ drives. |
| 6 | Can candidates join without a TiEEdu account (off-campus hiring)? | Yes, with direct Exam signup; link the TiEEdu ID if they have one. |
| 7 | Subjective answers: human marking only, or AI suggestions for markers? | Human marking with rubrics first (same as the Pulse "no AI marking" choice); revisit later. |
| 8 | Full video recording, or snapshots + event clips only? | Snapshots + 10-second clips around flags by default; full video as an option for L3/L4 drives. |
| 9 | Evidence retention period | 90 days, or appeals closed + 30 days. |
| 10 | Pricing model for companies and colleges | Free first 2–3 drives; per-candidate pricing; colleges free for internal exams. |
| 11 | What is `contestos-backend` on the VPS? Fold it into this portal or keep it? | Owner to tell; fold in if it is our contest engine. |
| 12 | Which company and college will pilot? | One friendly company + GLA. |
| 13 | Legal: platform agreement, privacy policy, DPDP consent text, grievance officer name | Needs a lawyer review before launch. |

---

## 15. Risks

| Risk | Mitigation |
|---|---|
| Overclaiming "0% cheating" damages trust | Claims checker blocks it; sell levels + evidence + human review |
| AI false positives hurt honest candidates | AI only flags; two humans decide; appeals; publish the false-positive rate |
| A big drive fails on the day | Load test at 3x, slots, deploy freeze, failover, published re-test policy, ops on call |
| Question bank leaks | Blueprints + variants, watermark + canary tracing, retire leaked items, strict staff access with audit |
| Fake companies / job scams use the portal | KYC + two-person verification, no candidate fees, report-abuse button, fast suspension |
| Privacy complaint (webcam data) | Consent, on-device AI, short retention, data log for candidates, grievance officer |
| Scope is very large | Strict phase order; E0–E3 first gives value early; no paid L2+ sales before E4 is red-teamed |
| Candidates on old laptops / weak internet | System check days before, a light mode at L1, centre slots (L4) as a fallback |

---

## 16. Build log

### E0 Foundations (built 2026-12-03, branch `feat/exam-portal`)

- `exam/api`: its own Express API and its own database (`ex_*` tables, numbered migrations). Config reads only `EXAM_*` variables and refuses to start if `EXAM_DATABASE_URL` equals the main site's `DATABASE_URL`.
- Staff realm: opaque, revocable sessions (only the hash is stored); invite links; 12+ character passwords; **mandatory TOTP 2FA** with replay refusal and 8 recovery codes; lockout; the super-admin IP allow-list is checked at sign-in and on every request.
- 11 roles and the `ex.*` catalogue (a test proves no name is shared with /admin, /tpo or HQ). Approval-gated roles, a cap of 2 super admins, the bootstrap-pair rule with a home-page warning, and protection for the last super admin.
- Organisations with KYC rules (work-email domain, GSTIN/CIN, AISHE), maker → checker verification, suspension, members. TiEEdu itself is seeded as a verified org.
- Access register with second-person approval and automatic expiry; `hasOrgAccess()` for later phases (question banks always need a grant). Requesters see their own requests.
- Tasks with two-level escalation; a 5-minute sweep (expiry, escalation, clean-up).
- Hash-chained audit log, append-only by trigger; `npm run audit:verify`.
- Candidates: sign-up and sign-in with an Exam ID.
- `exam/web`: ops console (home, tasks, organisations, access register, exam team, audit log with chain check), staff sign-in with QR 2FA set-up, invite page, a public placeholder home with honest copy, and candidate sign-up, sign-in and account pages.
- Checks: 23 rule tests + 16 live HTTP checks on PGlite (`npm test`). Browser check in Chromium: 33/33 (full two-person flows across 3 staff, candidate sign-up, no sideways scroll at 390 px, no JS errors). Next build and lint are clean.
- Found and fixed during the browser check: a double redirect on /ops when signed out; requesters could not open the access register; labels wrapped their controls, so a select's accessible name included its option text.
- Not done in E0: emailing invite links (they are copied by hand for now), the org owner's own acceptance of access grants (E3), the daily digest email, and running on the real server (needs the DB, env and Nginx steps in `exam/README.md`).

### E1 Content engine (built 2026-12-04, branch `feat/exam-portal`)

- Generalised from Fellowship HQ's entry-test engine: every organisation has its own **question banks** with its own topics; TiEEdu banks can be **library banks** that any org's blueprint may draw from (orgs never see library questions).
- Question types: single choice, multiple choice (optional part marks), numeric with tolerance, fill-in (accepted answers), coding (languages, reference, sample + hidden tests, time limit), **SQL** (set-up + reference query; the reference runs in a throw-away PGlite inside a worker thread with an 8 s limit, so a bad query cannot block the API).
- **Encrypted at rest**: question text, options, keys, tests and explanations (AES-256-GCM). Only topic, level and type are plain. Another org's bank needs a `question_bank` access grant, even for a super admin.
- **Every save keeps a version**; published assessments pin exact approved versions, so later edits never change a paper someone took.
- Automatic checks on save (key exists, one key for single choice, duplicate options, explanation, source note, enough hidden tests, SQL reference ran) + **near-duplicate detection** (must be confirmed to submit).
- **Blind review**: a reviewer who did not write the version answers choice/numeric/fill questions without the key; a wrong blind answer blocks approval. Coding/SQL reviews must say what was checked. Retiring needs the bank manager and a reason.
- **CSV/JSON import** (up to 500, as drafts; template download; bad rows reported).
- **Blueprints**: sections with minutes, marks and negative marking, slots of bank × topic × level × count, optional one-passage sections; randomised papers need 3× approved questions per slot (fixed: 1×). Checks show coverage, difficulty spread across 20 sample papers (target ±3%) and overlap between two candidates' papers.
- **Two-person publish**: the requester AND the last editor cannot publish; publishing freezes a version (blueprint + pool of exact question versions). A task goes to the Ops Manager.
- Item-analysis maths (p-value, discrimination, flags) is ready for E2 attempts to fill `ex_item_stat`.
- New permissions `ex.item.*`, `ex.bank.manage`, `ex.assessment.*`; web pages: question banks, bank (questions / import / passages / topics), question editor, review queue + blind review, assessments + blueprint editor.
- Checks: API 23 + 15 + 16 + 13 = **67 tests pass**; web typecheck + lint clean. Browser check 20/22 before the last fixes: import problems were hidden after import, and the slot table scrolled sideways on phones. Both are fixed but **not yet re-run in the browser**. Bug found and fixed: the question page crashed right after saving a new question.

### E2 Runner (built 2026-12-04, branch `feat/exam-portal`)

- **Sittings**: staff schedule a published assessment version as an exam: scheduled (everyone together) or window (start any time); L0 practice or L1 secure mode; lobby time; strike limit; optional join code; roster by Exam ID or email. E3 drives will create sittings per round.
- **Paper per candidate**: drawn from the pinned pool with a per-candidate seed (fixed papers share a seed), options shuffled per candidate, no keys / explanations / hidden tests / reference code in what the browser gets (a safety check refuses to send a paper that leaks).
- **Encrypted pre-load + key release**: the paper downloads in the lobby encrypted (AES-GCM, per-attempt key); the server releases the key only at the start time.
- **Server timer**: `ends_at` on the server; writes accepted until `ends_at + 30 s`; auto-submit every 5 s. Scheduled = everyone ends together; window = full time, capped at close. Extra time only by staff, with a recorded reason.
- **Autosave**: device first (localStorage), then batched saves with sequence numbers (an older save never overwrites a newer one); offline answers wait on the device; reload / new tab resumes the same attempt with the same key and timer.
- **L1 secure mode**: full screen required; second screen refused at start and detected during; copy / paste / right-click blocked; devtools heuristic; print-screen flagged. The browser only reports; **the server counts strikes** (one leave = one strike) and submits at the limit.
- **Code and SQL**: candidates run sample tests only (one run at a time, 10 s cool-down); after submit every test is graded through a DB queue with a concurrency limit (`EXAM_JUDGE_CONCURRENCY`, default 2 for Stage A). Piston via `EXAM_PISTON_URL`. Failed grading can be re-run.
- **Scoring**: marks and negative marks per section, part marks on multiple choice if allowed, coding/SQL by fraction of tests; final once grading is done. Scores are not shown to candidates (release is E3).
- **Receipt**: SHA-256 over every final answer, re-computable from the database.
- Staff pages: exams list + scheduling, live roster (10 s refresh, time left, warnings, flags, scores), extra time, force submit, results CSV (spreadsheet-formula safe), cancel before start. Candidate pages: my exams + join code, lobby with device check and countdown, runner (palette, mark for review, coding/SQL run panels, full-screen overlay, submit summary), receipt, system check.
- **Load test script** (`scripts/loadtest.ts`) + dev demo seed (`dev-pglite.ts --demo`, codes DEMO1 / PRAC1).
- **Found by the load test and fixed**: password hashing (bcryptjs) ran on the main thread and froze the API during a sign-in surge (sign-up p50 12 s, other calls ~2.7 s). Switched to scrypt in the thread pool (old bcrypt hashes still verify) and `UV_THREADPOOL_SIZE=8`: sign-up p50 45 ms, join 5 ms, save p95 30 ms (40 candidates, local PGlite; **the 1,000/3,000-candidate run must be done on staging PostgreSQL**).
- Checks: API **91 tests pass**; browser check **27/27** (practice + L1 journeys, offline and back, reload resume, SQL run, receipt, L1 overlay + server strike, staff live roster, phone width, no JS errors); web build + lint clean.
- Not in E2: per-section timers (one timer for the whole test today), a real code editor (plain text area for now), sign-up rate limiting, emails/admit cards (E3).

### E3a Organisation workspace and public pages (built 2026-12-04, branch `feat/exam-portal`)

E3 is built in parts: **E3a** workspace + pages, **E3b** drives/rounds/registration/slots/invites/admit cards, **E3c** results release/shortlists/round gating/reports, **E3d** tieedu.in SSO + result webhooks.

- **Org sign-in (realm `org`)**: an organisation's people sign in separately from staff and candidates, with the same mandatory 2FA, recovery codes, lockout and revocable sessions. The exam team sends the first sign-in invite (usually to the owner) once the org is verified; the owner invites the rest. One email belongs to one organisation; company members must be on the company domain; at most 3 owners. Removing a member or suspending the org ends their sessions at once.
- **Org roles**: owner, recruiter, author, reviewer, proctor, viewer, with their own `org.*` permissions (separate from the exam team's `ex.*`).
- **Platform agreement**: pilot draft text (`content/agreement.ts`, version `pilot-2026-12`) accepted by an owner and stored with the exact text hash; a stale screen cannot accept changed terms. **Needs a lawyer's review before general launch** (§14 item 13).
- **Public page** written by the organisation: tagline, about, website (https only), industry, HQ, offices, size, tech, fresher roles, FAQs. Publishing needs: org verified + agreement accepted + a real description. Wording about fees or guaranteed jobs is refused. The exam team can hide a page with a reason; the org cannot republish a hidden page.
- **Public directory `/companies` and pages `/c/[slug]`**: server-rendered for search engines, Organization structured data, "Verified by TiEEdu on <date>" with the official domain; TiEEdu itself and unverified/suspended orgs are never listed.
- **Candidate profile** (college, degree, branch, passing year, CGPA, backlogs, city): self-declared, range-checked, audited; editing clears any verification. E3b eligibility reads it.
- Ops org page: sign-in invite per member, page status, hide/allow, agreement status.
- Shared web components: one two-factor sign-in flow and one invite page for both staff and organisations.
- Checks: API **103 tests pass** (12 new live checks); browser check **25/25** (invite → 2FA → agreement → page → publish → public directory/page/SSR/404 → domain rule → profile → phone width → no JS errors).
- Not in E3a: logos (needs file storage), emailing invite links (copied by hand for now), college verification of profiles.

### E3b Hiring drives (built 2026-12-04, branch `feat/exam-portal`)

- **Drives** (organisation side): title, role, description, location, pay, eligibility (passing years, degrees, branches, colleges, minimum CGPA, maximum backlogs), registration window, public or invite-only, candidate limit. Needs a verified org with the agreement accepted. Fee/guarantee wording is refused. Once open, eligibility, visibility and the opening date are frozen (fair to people already registered); text and close date can change.
- **Rounds**: up to 8; the first must be an online assessment (one of the org's published assessment versions, L0/L1); later rounds can be interviews. **Slots**: each slot of an assessment round is an E2 sitting (scheduled, start time + test minutes + 15 min buffer) with a seat limit; a slot with bookings cannot be removed.
- **Launch**: checks title, role, description, dates, rounds and a first-round slot. **Above 500 candidates (or no limit) the drive waits for the Ops Manager** (task + `/ops/drives`, approve or send back with a reason); the person who submitted cannot approve.
- **Candidates**: `/drives` (server-rendered list of open public drives from verified orgs), `/drives/[slug]` (eligibility, process, then sign up/sign in and come back). Eligibility is checked against the profile with **exact reasons** ("The minimum CGPA is 7; your profile says 6.5"). Registration needs **explicit consent** to share the profile with that organisation for that drive (stored with the registration, profile snapshot kept). One registration per drive; withdrawing is final and frees the seat.
- **Booking**: round 1 opens on registration; the candidate picks a slot; seats are checked under a row lock (31 people racing for 30 seats → exactly 30 succeed). Moving slots is allowed until 30 minutes before; booking adds the candidate to that slot's exam roster, so the exam shows in "My exams". Later rounds stay locked until a shortlist (E3c).
- **Admit card** (printable, QR) with an admit code; `/verify-admit/<code>` shows genuine/withdrawn with a masked name and Exam ID.
- **Invites**: one link per email, bound to that email; invited candidates must still be eligible; invite-only drives are hidden from lists and pages without a link; links exported as CSV (no email sending yet).
- Company page `/c/[slug]` lists its open drives; "My exams" lists the candidate's drives.
- Dev seed `dev-pglite.ts --drive-demo`: verified Demo Company with a published assessment and an owner with a fixed password and authenticator key (dev only).
- Checks: API **121 tests pass** (5 rule tests + 12 live checks incl. a 50-candidate drive: 45 eligible, 5 told exactly why not, the 30-seat race, slot moves, withdrawal, invite-only rules, >500 approval); browser check **30/30** (org builds and opens a drive → candidate signs up from the drive page, is refused for CGPA with the reason, fixes the profile, consents, registers, books, prints the admit card → QR verify → org sees the registration → invites CSV → ops list → phone width → no JS errors).
- Not in E3b: results, shortlists and round-2 unlock (E3c); email/WhatsApp notifications (no provider configured yet); interview scheduling.

### E3c Results, shortlists, release and reports (built 2026-12-04, branch `feat/exam-portal`)

- **Compute** (organisation): only after every slot of the round has closed and every attempt is graded; builds one row per candidate in the round: appeared or absent, score, maximum, section scores, percentile (ties count half), rank (1, 2, 2, 4), flagged when the exam was submitted at the warning limit. Recompute keeps overrides and interview entries.
- **Shortlist rule** per assessment round: cut-off marks, top N, or top % (of those who qualify on the other rules), plus optional section minimums; ties at the boundary all go through; flagged attempts are held back by default (until E4 review); the organisation chooses whether candidates see their scores.
- **Overrides**: take forward / do not take forward, always with a reason (recorded; candidates see only "Decided by the organisation"). **Interview rounds**: pass/fail per candidate; every candidate needs a result before proposing.
- **Two-person release**: a recruiter or owner proposes (decisions frozen by hash); a different owner of the organisation, or the TiEEdu exam team (`ex.results.release`, `/ops/drives`), releases; if anything changed after proposing, release is refused. Release is final: candidates' round status becomes shortlisted / rejected, and the next round opens for those shortlisted.
- **Candidates** see the decision with a plain reason, their score/percentile/sections if shown, and a result code with a public, masked proof page `/verify-result/<code>`.
- **Report** per drive: funnel per round, score spread (10 buckets), section averages, colleges (registered / shortlisted in the latest round). **CSV** per round (formula-safe), audited.
- Dev seed `--results-demo`: a drive whose round-1 exam already happened (12 candidates, past times) plus a second owner, for trying results end to end.
- Checks: API **137 tests pass** (6 rule tests + the plan's E3 done-when: **a 2-round drive with 50 candidates end to end**: 45 submit, 1 hits the warning limit, 1 times out, 3 absent → compute (refused until the slot closes) → top-10 rule with ties (18) + an override → recruiter proposes, cannot release → owner releases → 19 in round 2 → interview results → TiEEdu Ops releases → 6 final → candidates' results and public proof → report → CSV); browser check **20/20** (compute → rule → override → propose → report → second owner releases → shortlisted/rejected/overridden candidates' views → proof page → phone width → no JS errors).
- Not in E3c: amending a released result (needs a correction flow with notice to candidates), integrity review of flagged attempts (E4), email/WhatsApp result notices, offer tracking.

### E3d tieedu.in bridge: one-click SSO and results back (built 2026-12-04, branch `feat/exam-portal`)

- tieedu.in's side already existed (`backend/src/routes/bridge.routes.ts`: launch tokens, `/introspect`, `/events`). TiEEdu Exam now implements the **provider** side of that contract; a contract test reads tieedu.in's source and fails if the signature format, headers, claims or event fields drift.
- **SSO**: tieedu.in sends the student to `/sso/tieedu?lt=<token>`; the token is removed from the address bar, exchanged server-to-server (signed with the introspect secret; tieedu.in consumes it once; a token seen here before is refused without asking). The student is matched by tieedu.in user id (an Exam ID is created the first time, with no password: SSO-only), put on the exam's roster and signed in on the lobby. Only TiEEdu's own exams are reachable this way. If an Exam account already uses the email, it is **not** linked automatically (an email on tieedu.in is not proof of owning the Exam account).
- **Results back**: `attempt.started` (on start) and `attempt.completed` (when the score is final: score, maximum, percentage, sections, warnings; never "disqualified" automatically, a warning-limit submit is flagged for a person) are written to an **outbox** and sent signed with the webhook secret; retries with back-off (1, 2, 4 … 60 minutes), marked failed after 12 tries; Ops → "tieedu.in link" shows sign-ins, sent/waiting/failed counts and a retry button. Attempts that did not come through tieedu.in send nothing.
- Receipt shows "Back to tieedu.in" (only https return links are accepted).
- Settings: `EXAM_TIEEDU_BRIDGE_URL`, `EXAM_TIEEDU_PROVIDER_CODE`, `EXAM_TIEEDU_INTROSPECT_SECRET`, `EXAM_TIEEDU_WEBHOOK_SECRET` (strict checks; off when unset). Setup steps for both sides in `exam/README.md`.
- Checks: API **150 tests pass** (5 contract tests + 7 live checks against a fake tieedu.in that verifies signatures with its own code: SSO, same user → same Exam ID, replay refused, email clash, unknown exam, bridge off, events signed and sent once each with a retry after a 503, 12-try failure + Ops retry, non-bridge attempts silent); browser check **10/10** (click-through from a launch link to the lobby, exam, receipt with the way back, both events received and verified, used link explained, Ops page).
- **E3 is complete** (E3a–E3d). Before going live: run the bridge once against the real tieedu.in staging with real secrets; tieedu.in must register the provider and point a mock drive test at a TiEEdu sitting.

### E4a Proctoring capture, L2 (built 2026-12-04, branch `feat/exam-portal`)

- **L2 level** for sittings (exam team) and drive rounds (organisations: "Proctored" or "Proctored + phone side camera"). L2 includes everything in L1 (full screen, server-counted warnings, no copy/paste).
- **Consent first** (DPDP): a versioned notice (what is collected, why, who sees it, how long, that sound is NOT recorded, the right to appeal); acceptance is stored with its hash and audited. No picture can be requested before it.
- **Lobby set-up**, checked again by the server before the key is released: camera + microphone → ID card picture → selfie → room scan (4 pictures) → **entire-screen** share (a window or tab share is refused, in the browser and on the server) → phone side camera when the exam asks for it.
- **Pictures** go straight from the browser to S3-compatible storage (Contabo) with signed links that fix the exact type and size; the SigV4 signer is our own code and is tested against AWS's published example. Limits per kind (size, count, minimum gap); ID/selfie/room only in the lobby, snapshots/screens only during the exam; nothing after submit.
- **During the exam**: a camera picture every 10–60 s (set per exam, with jitter), a screen picture every ~30 s, and an extra picture when something is flagged. **On-device AI** (MediaPipe face detector + object detector, served from our domain): no face (3 of the last 4 checks), more than one face, a phone in view. **Voice**: sustained loud sound only, measured on the device, never recorded. Camera off / screen share stopped → the exam is covered by a "turn it back on" screen (timer keeps running) and the event is recorded. All of these are **flags for a person**, never strikes; only leaving the window counts as a warning.
- **Phone side camera**: QR code → `/side-cam/<token>` on the phone (no sign-in; the link is the secret; a new QR replaces the old link); a picture every 20 s, kept awake where the browser allows; the lobby waits until the phone is live; it stops by itself after submit.
- **Exam team**: `/v1/ops/attempts/:id/media` lists an attempt's pictures with 10-minute links (permission + organisation access checked); every view is audited. The review screen is E4c.
- Checks: API **165 tests pass** (6 new rule tests incl. the AWS SigV4 vector; 9 new live checks: consent, upload slots and limits, signed local store, readiness blocking the start, side camera pairing/replacement/limits, L2 strikes vs flags, staff listing with permission check and audit, after-submit, no storage); browser check **25/25, stable over 4 runs** (Chromium with a fake camera/microphone and a real entire-screen share: full lobby set-up → phone page sends pictures → start → AI loaded and reports "no face" → camera stopped → pause screen → turned back on → every picture kind stored → no JS errors).
- Bug found and fixed in the browser check: a camera covered or showing a plain frame gives a tiny JPEG that was refused (minimum lowered to 100 bytes, so a reviewer still gets that picture); "Take ID picture" pressed before the camera's first frame now waits for it.
- Honest limits: automatic **face matching** (ID ↔ selfie ↔ snapshots) is not built; a reviewer compares them. Browser checks can be fooled by someone determined (a helper out of view, a second device off camera); the side camera and human review reduce this, L3 (lockdown app) is for the highest stakes. The AI was checked with a synthetic camera; it must be tried with real webcams and lighting (and tuned) before the first paid L2 drive.
- Not in E4a: live proctor grid and messages (E4b), integrity rating, review queue, appeals and 90-day picture deletion (E4c).


### E4b Live control room (built 2026-12-04, branch `feat/exam-portal`)

- **Control room** per sitting (`/ops/sittings/<id>/live`, linked from the exam page), refreshed every 5 s: counts (registered, lobby, in exam, disconnected, paused/on hold, submitted, needs attention), a health line (events/min, pictures/min, answers saved in the last minute, code-runner queue), a candidate grid (latest picture for L2, status, time left, serious/other flags, warnings, phone side camera, answered) with filters, a **flag queue** (serious first, then newest; with the picture nearest to the flag), candidates' messages (unanswered marked), and "message everyone".
- **Heartbeat**: the lobby and the runner check in every 5–10 s (`/candidate/attempts/:id/live`); silent for 20 s = "disconnected". Writes are thinned (at most one every 8 s per candidate).
- **Actions** (role `ex.proctor.act`: proctors, proctor leads, ops managers): message, warning (shown in red and recorded), pause with a reason, resume, dismiss a flag (recorded; a dismissed flag does not undo a warning), broadcast; extra time (existing `ex.sitting.manage`). Every action is audited; opening the room is audited at most once per 10 minutes per person.
- **Pause** stops that candidate's clock: while paused the server refuses answers, events, runs and submit (423; answers stay on the device and go up after), auto-submit skips the attempt, and on resume the end moves forward by exactly the paused time. The candidate sees why, can still write to the proctors, and the clock reads "Paused".
- **Terminate is two-person** (plan §5): a proctor puts the exam ON HOLD with a reason; a Proctor Lead (`ex.proctor.lead`, a different person) confirms (exam ends, reason "terminated", held back from shortlists like a warning-limit submit) or rejects (exam continues, time given back) within 10 minutes; a task is opened for the leads. If nobody decides in 10 minutes the hold lapses: the candidate continues with the time given back and the lead gets a review task. Nobody can end an exam alone, and nobody is left waiting.
- Candidate side: a messages panel (opens by itself for new messages; warnings in red), "write to the proctors" (one message per 20 s), broadcasts in the lobby too, a pause / on-hold screen, and a receipt that explains an ended exam and the right to appeal.
- Checks: API **178 tests pass** (5 new rule tests; 8 new live checks: heartbeat and disconnected, flag order and dismiss with permissions, messages/warnings/broadcast/help with limits, a 40-minute pause that blocks every write and is not auto-submitted and gives back exactly 40 minutes, two-person terminate incl. "asker cannot decide" and "proctor cannot decide", a lapsed hold with time given back and a task, timeline + audit chain); browser check **19/19** (candidate in the exam ↔ proctor's room: flag, message both ways, pause screen + "Paused" clock, resume, broadcast, dismiss, on hold, lead confirms in a second browser, candidate lands on the receipt, phone width, no JS errors); E4a check still 25/25.
- Not in E4b: organisations proctoring their own drives (needs an org-side room with the same rules), WebSockets (polling is enough at Stage A scale), the health of the whole server (only this exam's numbers), moving a candidate to another slot from the room. Next: E4c (integrity rating, review queue with two reviewers for red, appeals, 90-day picture deletion, the 20-script red-team).

### E4c Integrity rating, review, appeals, retention, red-team (built 2026-12-04, branch `feat/exam-portal`)

- **Rating** (green / amber / red) for every attempt, made when the sitting has closed and every attempt is graded (background job every minute; also "Run integrity check" on the exam page; Compute for a drive round runs it first). Points come from: submitted at the warning limit or ended by proctors, warnings, camera/screen/AI events a proctor did not dismiss (each type capped), live proctor warnings, full marks in under a quarter of the time, and checks **across candidates**: many identical *rare* wrong answers (a common wrong answer is a shared misconception, not evidence), near-identical code after removing names, comments and spacing, and the same network address (one hint only, and ignored when more than 4 share it, like a college lab). Every point has a reason a person can read. Amber ≥ 3, red ≥ 8.
- **Review** (`/ops/integrity`, role `integrity_reviewer` or above): red first; evidence page with the reasons, both programs side by side for a code match, ID + selfie next to the exam pictures, the timeline with proctor actions; opening it is audited. Amber can be cleared by one person. **Invalid always needs two different people**; red needs two votes either way; if two reviewers disagree a Proctor Lead who did not vote decides. Every vote has a note; "invalid" needs the plain reason the candidate will see. Tasks open for reviewers (24 h) and for leads on a disagreement.
- **Results**: an organisation cannot propose a release while any attempt of the round is in review, and must Compute again if decisions changed; an invalid attempt is never taken forward (even with an override) and its reason says it can be appealed. The old "warning limit = held back" rule is replaced by the review.
- **Candidates** see only a final "invalid" with its reason (never a review in progress), and can **appeal once within 14 days**; a Proctor Lead who did not vote decides and writes an answer the candidate reads on the receipt. If an appeal is accepted after a release, a task tells the Ops Manager to inform the organisation and offer a re-test.
- **Retention** (plan §7.6): pictures are deleted from storage 90 days after the exam, or 30 days after an appeal is decided if that is later; never while an appeal is open or a review is unfinished. Each batch is logged in the audit chain.
- **Watermark**: a faint, tiled Exam ID + time over the question screen (does not block clicks).
- **Red-team** (the E4 done-when, `scripts/redteam.test.ts`, run with every `npm test`): 20 scripts against the real API, each BLOCKED or FLAGGED with evidence:
  - Blocked: reading the paper before the start (RT05), a second screen at start (RT03), no full screen (RT04), looking for keys/hidden tests in the browser (RT06), fake "all fine" events to wipe warnings (RT02), touching another candidate's attempt (RT09), replaying old answers / answering questions not in the paper (RT10), "crashing" for more time (RT08), answering after time (RT07), skipping L2 identity steps through the API (RT12), uploading other files through picture links (RT13).
  - Flagged for people: tab switching (RT01, auto-submit + red), phone on camera (RT14), a second person (RT15), pasting (RT16), sharing answers with a friend (RT17), copied code with renamed variables (RT18), sharing a network (RT19, a hint only), a bot with full marks in seconds (RT20).
  - Not accused: honest candidates stay green (RT11).
  - **Honest limits (not claimed):** browser extensions, remote desktop and virtual machines cannot be seen reliably by a web page: that is L3 (Safe Exam Browser). Face matching is by a person comparing the ID, selfie and pictures; no automatic face match. The AI checks were tested with a synthetic camera only.
- Checks: API **213 tests pass** (4 new rule tests; 8 live checks: rating only after close, queue permissions and order, audited evidence, one-person amber clear, two-person invalid, escalation to a lead who did not vote, re-runs never undo decisions, candidate sees only final decisions, one appeal decided by a third person, retention timing with an open and a just-closed appeal, audit chain; the results test now includes the review step; the 22-step red-team); browser check **17/17** (watermark → three leaves → integrity check → reviewer 1 invalid → cannot vote twice → reviewer 2 invalid → candidate sees reason and appeals → lead accepts → candidate sees the answer → phone width → no JS errors); E4a 25/25 and E4b 19/19 still pass.
- **E4 is complete** (E4a–E4c). Before the first paid L2 drive: real-webcam tuning of the AI checks, a private Contabo bucket with CORS, named reviewers and leads, and legal review of the consent notice and appeal wording.

### E5a Safe Exam Browser (L3) + stronger normal-browser lock (built 2026-12-05, branch `feat/exam-portal`)

- Owner decision 2026-12-05: no own extension or desktop app for now; use **Safe Exam Browser** (free, open source) for L3, and lock the normal browser as hard as a web page can. E5b (test centres) and any own app wait for the owner.
- **Normal browser (L1, L2) lock, now stronger:** besides copy/cut/paste events and right-click, the keys Ctrl/Cmd + C, X, V, P, S, F, G, U, Shift+Insert, F12 and Ctrl+Shift+I/J/C are blocked; select-all only works inside your own answer box; dragging text in is blocked; `beforeinput` paste/drop is blocked. Every try is recorded (copy, paste, devtools). Honest limit: a web page cannot block the browser menu, other apps or other devices.
- **L3 = L1 rules inside Safe Exam Browser** (Windows, macOS; not Linux, Chromebooks or phones), for sittings and drive rounds:
  - Each L3 sitting has its own config: `/v1/seb/<id>/config.seb` (plain XML plist; start page = our sign-in → the lobby; keys sent in headers; only our site allowed; quit page `/exams/seb-quit`). It holds no secrets.
  - **The paper key is released only to SEB with this exam's settings:** SEB's `X-SafeExamBrowser-ConfigKeyHash` header (SHA-256 of request URL + Config Key) or, as a second way, SEB's JavaScript API value for our page URL. Our Config Key follows the SEB docs (sorted "SEB-JSON", SHA-256). The exam team can also paste the Config Key / Browser Exam Key SEB shows (exam page → "Safe Exam Browser (L3)"), and any listed key is accepted, so a small difference in how a SEB version computes the key never blocks an exam.
  - **After the start, every answer, event, run and submit needs a token held only by that SEB session**; quitting SEB and continuing in a normal browser is refused (also resume); a reload inside SEB gets a new token and the old one stops working.
  - L3 does not ask for full screen or a second-screen check (SEB locks the computer itself) and does not use the camera (camera and screen sharing inside SEB are not relied on).
  - Lobby outside SEB: what SEB is, the official download link, "Open in Safe Exam Browser" (`seb(s)://` link to our config), "download the exam file (.seb)" as a fallback, and "Check again". Receipt inside SEB: "Exit Safe Exam Browser".
  - Demo: `--demo` adds **LOCK1**.
- Checks: API **224 tests pass** (4 SEB rule tests: JSON order and escaping, key per sitting, settings, header and JS-API checks incl. a hash copied from another request, a page on another site; 7 live checks: .seb only for L3, normal browser refused with the reason, wrong config refused, right config starts, no writes/resume outside that SEB session, replaced tokens, pasted keys and the JS-API path, L1 untouched); browser check **16/16** (a Chromium acting as SEB by sending SEB's header on every request: staff panel and key, .seb download, normal browser refused in the lobby and when continuing, SEB starts without full screen, answers save, keyboard lock, reload continues, submit, exit link, quit page, phone width, no JS errors); E4a 25/25 and E4c 17/17 still pass.
- **Still to do with a real SEB (owner):** install SEB on one Windows PC and one Mac, open LOCK1 from the lobby, and confirm it starts. If SEB says the settings do not match, open the .seb file in SEB's configuration tool, copy its Config Key into the exam page, and try again. The docs leave the exact .seb file layout (plain XML vs gzip) open; if SEB refuses the plain XML file, that is a small change.

### E5b Test centres, L4 (built 2026-12-05, branch `feat/exam-portal`)

- **Centres** (`/ops/centres`, role `ex.centre.manage`: ops managers, proctor leads): name, city, full address, contact on the day, seats as rows × PCs per row (rows A, B, C… from the front), seats not to use (broken PCs), and the **lab's internet addresses** (networks like 103.21.4.0/24 or single addresses; IPv6 too). Seats already given for an upcoming exam cannot be removed from the layout.
- **L4 sittings**: L1 rules in a test centre (or L3 rules if "Lab PCs use Safe Exam Browser" is ticked). Optional spacing leaves every other seat empty (checkerboard: nobody right next to or behind anyone). "Give seats to the roster" shuffles seats (people who registered together are not seated together), skips broken PCs, refuses clearly when there are not enough seats, and only adds new people when run again.
- **Candidates** see the centre, address, contact, their seat, a **door QR code** and an 8-character door code (no look-alike letters). The exam does not open before they are checked in.
- **Door check-in** (`/ops/door`, new role **Centre Invigilator**, also proctors): scan the QR with the phone camera (browser QR detector; typing the code always works) → name, Exam ID, college and seat → tick "I checked a photo ID" → let in. Refusing entry needs a reason. Live **seat map** (front at the top; expected / checked in / in exam / submitted / absent / ended); tap a seat to mark absent, move seat (reason), or **write an incident**, which becomes a flag on the attempt (+5 points) for the integrity review. Notes list; seat list CSV with door codes for printing (formula-safe, audited).
- **Lab network only**: the exam opens and every answer, event, run and submit is accepted only from the centre's networks (a phone hotspot or home Wi-Fi is refused). With no network set the console warns that any network is accepted.
- Not in E5b: centres for company drive slots (drives still choose L1–L3; centre drives later), invigilator assignment per exam (any invigilator can open any centre exam they can see), centre fees/payments.
- Checks: API **236 tests pass** (4 rule tests: seat names, layouts, spacing, shuffled allocation, door codes, network matching incl. IPv6 and mapped IPv4; **the plan's done-when as a live test: a 30-seat centre exam in a college lab** — centre with 2 broken PCs, spacing refused for 30 (16 seats), 30 seats given, no start before check-in, wrong code, ID-check confirmation, home network refused for start and answers, 28 in the exam, 1 absent, 1 refused at the door, a seat move, an incident that reaches the integrity rating, seat list, audit chain); browser check **18/18** (console adds the centre → L4 exam → lobby without a seat → seats given → candidate sees seat and QR → invigilator on a phone types the code, ticks the ID check, lets in → candidate starts → seat map shows "In exam" → incident recorded → phone width → no JS errors); E5a 16/16 and E4c 17/17 still pass.
- **Before the first real centre exam:** get the lab's public internet address from the college IT team (the address our server sees, often one address for the whole lab), try one mock with 2–3 PCs, and check that phones used by invigilators can scan (Chrome on Android); otherwise typing the code works everywhere.

### E6a Written, file and audio answers; blind double marking (built 2026-12-05, branch `feat/exam-portal`)

- E6 split: E6a = answers marked by people; E6b = typing test, code edit-history replay, canary leak tracing, a planted collusion/copied-code test set. Collusion pairs, code similarity and the visible watermark were already built in E4c.
- **Three new question types** in the question bank: **written answer** (word limit 20–3,000), **file upload** (PDF and/or picture), **spoken answer** (recording 15–600 s). Each needs a **marking guide (rubric)** of at least 30 characters; reviewers see it when approving. Candidates see the limits, never the rubric (the leak check now also looks for rubrics).
- **Candidates**: written answers with a live word counter (typing only; paste stays blocked); files uploaded straight to storage (≤ 10 MB, replaceable until submit); recordings made in the browser (≤ the limit, played back, re-recorded, then used; only the chosen recording is sent). An answer can only point at that attempt's own upload for that question (checked on save). Answer files are exam answers: **never deleted** by the 90-day picture clean-up, and not mixed into reviewers' proctoring pictures.
- **Blind double marking** (`/ops/marking`, new role **Marker**; content leads and question editors can mark too): one answer at a time with the question, the rubric and the answer (text, PDF/picture in the page, audio player); no candidate name and no other marker's mark (markers see an 8-character answer code). Marks 0 to the question's marks in steps of 0.5. Two markers each; if they differ by more than 20% of the maximum, a **third marker** (with a written reason) decides and the average of the two closest marks counts. Nobody marks the same answer twice. Blank answers score 0 without marking.
- **Scores** stay "pending" until every such answer is fully marked; then the score is final, the tieedu.in result event goes out, and results/integrity can run (they already wait for final scores).
- Checks: API **247 tests pass** (4 rule tests: item validation, double-marking outcomes, mark steps, scoring without negative marks, rubric leak check; 7 live checks: limits sent and rubric not, upload type/size/question checks, someone else's upload refused, score pending after submit, marking summary and permissions, blind marking with a third marker, final scores 22.5/30 and 15/30 incl. a blank file, answer files kept after 120 days); browser check **13/13** (editor fields → candidate writes, uploads a PDF and records audio with playback → two markers mark blind, see text, PDF and audio, never the name → score final 22.5/30 → no JS errors). Every earlier browser check still passes (E4a 25, E4b 19, E4c 17, E5a 16, E5b 18).
- Fixed on the way: the PDF preview needed framing from our own site (site header now SAMEORIGIN; local files allow only our own pages); the marking page showed "Saved" before the next answer loaded.
- Before real use: pick and train markers; write rubrics with the subject teams; agree how long markers have after an exam (the score waits for them).

### E6b Typing test, writing replay, leak tracing, planted test set (built 2026-12-05, branch `feat/exam-portal`)

- **Typing test** (new question type): a passage of 100–3,000 characters, 30–600 seconds, and a net speed for full marks (15–120 words/min). Candidates see the passage with the typed part coloured (green right, red wrong), a clock that starts at the first key and stops at the limit, and live speed and accuracy. Net speed counts only characters typed correctly. The time used is the longer of the browser's figure and the **server's own clock** (first to last save; anything the browser sends for it is ignored), so a changed browser clock does not help. No negative marks.
- **Writing history** for code, SQL, written answers and typing tests: snapshots at most every 10 s (max 400 per answer) plus every jump. **A jump** = 100+ characters at 15+ characters a second since the previous save (180+ words a minute; the browser saves at least every ~5 s while typing; nothing is judged after an offline gap; the first save of code, which starts from starter code, is not judged). A jump is a flag (`text_jump`, 3 points: one jump is amber, so a person looks). Reviewers get a **writing replay** on the integrity page: a slider through the snapshots, jumps in red.
- **Leak tracing** (`/ops/leaks`, `ex.leak.trace`: ops managers, proctor leads, integrity reviewers): every question a candidate sees carries an **invisible mark** (32 zero-width characters from a random number stored on the attempt), which survives copy and paste. Pasting leaked text names the exact paper. If the mark is gone (retyped), the question is found by its text and the **order of its options** (each randomised paper has its own) narrows down whose paper it was. Every search is audited (without the leaked text). Photos are traced by the visible Exam ID watermark (E4c).
- **Planted test set — the E6 done-when** (`scripts/planted.test.ts`, runs with every `npm test`): 60 candidates — 49 honest (random ability, a common misconception), 3 answer-sharing pairs, 2 copied-code pairs (one renamed with comments added), 1 pasted block of code. Result: **11/11 planted candidates caught (amber or red, each pair naming the partner), 49/49 honest candidates green.**
- **Two false-accusation bugs found by the planted set, and fixed:** (1) many honest candidates wrote the same short standard program and were all flagged as copying → programs under 40 five-token sequences are not compared, and code that matches more than max(4, 10% of the room) people is treated as a common solution; (2) two weak honest candidates shared the common wrong answer on 4 questions and were flagged → only **unusual** shared wrong answers count (an option picked by more than 15% of the room is a common mistake), at least 4 of them and half of the smaller one's wrong answers. Honest limit: a copying ring larger than the common-solution cut-off looks like a common solution to the computer; reviewers can still compare.
- Checks: API **262 tests pass** (5 rule tests: typing score and clocks, jumps and snapshot thinning, invisible marks, leak matching, the mark only where given; 5 live checks: server clock beats a lying browser, steady typing not flagged and a pasted block flagged, history thinned, the jump in the rating, leak traced by mark and by option order with permissions and audit; the planted set); browser check **12/12** (typing test with live speed, accuracy and red typos, scored from speed → leak page names the candidate from copied text, finds the question from retyped text → a pasted SQL block shows in the writing replay with the reason → phone width → no JS errors). Every earlier browser check still passes (E4a 25, E4b 19, E4c 17, E5a 16, E5b 18, E6a 13).
- **E6 is complete.** Demo: `--demo` adds **TYPE1**.

### E7a Contests (built 2026-12-05, branch `feat/exam-portal`)

- E7 split: E7a = contests (this); E7b = shareable signed scorecards, a public integrity report per contest, SEO (sitemap, Event / JobPosting markup) for contests, organisation pages and drives, and a 500-participant load test.
- **Contests** (`/ops/contests`, `ex.contest.manage`: ops managers): on a published assessment, with a web address, one-line pitch, about and rules, quiz or coding, solo or teams of up to 4, security level (L0–L2), registration window, a start time (everyone starts together; the lobby opens 30 minutes before), a board freeze (0–60 min), winners (top 1–10) and merit (top 0–50%), and up to 5 sponsors (links only if https; shown with rel="sponsored"). **Publish** creates the contest exam and an optional **practice round** (open until 5 minutes before the start). Drafts are not public.
- **Coding contests are IOI-style** (part marks from the tests passed; ties by less time). ICPC-style (per-question solve times and penalties) needs live judging and is not built.
- **Registration** (`/contests/<slug>`): sign in, choose a **leaderboard name** (3–30 letters or digits, incl. Indian scripts; no e-mail or link; unique in the contest) and agree that it, the score and the rank are public. The real name is never on the board. Teams: start one (you get an 8-character code; only the captain sees it) or join with the code; full teams refuse more. Registering puts the candidate on the contest exam and the practice round.
- **Leaderboard** (`/contests/<slug>/leaderboard`, refreshes every 15 s, server-cached 10 s): higher score first, then less time; ties share a rank; team score = members' scores added. **Frozen for the public** in the last N minutes (only what was submitted before the freeze); staff always see it live. After the contest it stays provisional ("being checked" marks) until final.
- **Final results** need the contest to have ended, every score final (marking done), the integrity check run and **every integrity review closed**; invalid attempts are not ranked. Then certificates: **winner** (top N ranks; ties share), **merit** (top X% after winners), **participation** (everyone else who finished fairly).
- **Certificates**: the candidate's page (`/certificates`) shows them with the real name, ready to print or save as PDF; anyone can check one at `/verify-certificate/<code>` (name masked, leaderboard name, rank, contest). Candidate menu and public header now link Contests.
- Fixed on the way: Hindi/other Indian-script names were refused (vowel signs are combining marks); **the typing test gave full marks to someone who typed one fast line and stopped** (speed now over the whole time allowed unless the passage is finished, as in any typing test); the candidate menu overflowed on phones after the new links (now wraps).
- Checks: API **274 tests pass** (6 contest rule tests: ranking and ties, teams, freeze, invalid removed, certificate bands, names; 6 live checks: create/validate/publish with practice round and safe sponsor links, registration window/consent/unique names, teams with codes and full teams, a 10-person contest where the public board freezes while staff see all, final results refused before the end and while a review is open, then 9 ranked and 9 certificates with masked public check). Browser check **14/14** (ops form → publish → public list and page → sign in to register → consent → lobby waits for the start → typing contest → leaderboard by public name → certificate with real name → masked public check → fake code refused → phone width → no JS errors). Every earlier browser check still passes (E4a 25, E4b 19, E4c 17, E5a 16, E5b 18, E6a 13, E6b 12).
- Dev seed: a finished demo contest with a winner certificate (sign in as champ@demo-cand.test; code C-DEMOCHAMP1), dev only.
- Not in E7a: contest hosts running their own contests from the organisation workspace (the TiEEdu team runs them for now); hackathon submission rounds; prizes and payouts; e-mail/WhatsApp reminders.

### E7b Share cards, public integrity report, SEO, 500-participant load test (built 2026-12-05, branch `feat/exam-portal`)

- **Share cards** (`/share/<certificate code>`, linked from "My certificates"): leaderboard name (never the real name), rank, "top X%", contest, organiser, "verified result" with the code; checked against our records, so a screenshot cannot be faked into a page. Open Graph title and description for WhatsApp, LinkedIn and X previews; share buttons are plain links (no third-party scripts). No preview image yet (WhatsApp/LinkedIn need a PNG; generating one needs an image library; later).
- **Public integrity report** on the final leaderboard ("How fairness was checked"): finished, checked by people, cleared after a check, found invalid (and %), appeals and appeals decided for the candidate. **Counts of 1–4 are shown as "fewer than 5"** so nobody in a small contest can be singled out. Only after final results.
- **SEO**: `/sitemap.xml` (home, contests and their leaderboards, verified organisation pages, open public drives; drafts, invite-only drives and personal pages never listed); `/robots.txt` (consoles, exams, certificates, verify pages, the API and personal pages disallowed; points to the sitemap); schema.org **Event** (online, free, organiser, sponsors) and canonical/Open Graph tags on contest pages; **JobPosting** (title, organisation, location, valid until registration closes) on public drive pages; organisation pages already had Organization. Site address from `NEXT_PUBLIC_SITE_URL` (default https://exam.tieedu.in).
- **Contest load test** (`scripts/loadtest.ts --contest <slug> --watchers N`, dev contest via `dev-pglite.ts --demo --contest-load`): everyone registers, opens the lobby and downloads the encrypted paper early (as the real lobby does), presses start at the common start time, autosaves, submits, while watchers refresh the public leaderboard every 15 s.
  - **Result on a laptop with PGlite (not a server, not real Postgres): 500 candidates + 200 watchers, no errors, 0 lost saves; save p95 29 ms; start p95 614 ms with all 500 starting in the same second; leaderboard p95 24 ms; submit p95 112 ms.** The first run (everyone opening the exam at the start second instead of in the lobby) showed the paper build as the bottleneck (p95 18.5 s, timeouts): the lobby's early download is what keeps the start fast, so the 30-minute lobby matters for big contests.
  - The plan's done-when ("one public contest with 500+ real participants") needs a real event; this run is the rehearsal. Run it on staging with real Postgres before a large contest.
- Checks: API **275 tests pass** (contest test extended: share card has no real name, top %, the report hides small counts and appears only after final results, the sitemap lists published contests and not drafts); browser check **12/12** (share from "My certificates" → public name, #1, top 1%, verified, no real name, preview title, share links → phone width → final leaderboard with the fairness report → Event markup and canonical on the contest page → sitemap and robots.txt → no JS errors); E7a 14/14 again after the seed change. JobPosting markup is typechecked but not browser-checked (needs an open public drive in the dev seed).
- **E7 is complete** except the real 500-person event.

### E8a Organisation self-service: own question bank, assessments, internal exams (built 2026-12-05, branch `feat/exam-portal`)

- Split: E8a = colleges and companies use the console for their OWN content (this). E8b = moving tieedu.in tests onto the exam portal, behind a per-test switch that is off by default. It changes live tieedu.in code, so it waits for the owner's go-ahead.
- **One rule for organisation scope.** Every org check now goes through `staffSeesOrg()` (access.ts). For an organisation member it allows that one organisation only. It never allows TiEEdu's records (including library questions in raw form) or another organisation's. For TiEEdu staff nothing changed: TiEEdu's own org is open to them, other orgs need the access register.
- **Sign-in:** org members sign in at /org/login as before (password, authenticator app, recovery codes). `requireStaff` accepts an org sign-in only on an allow-list of routes (`services/orgStaff.ts`):
  - banks, items, review, assessments, exams;
  - extra time; cancel; SEB settings.
  - Everything else stays TiEEdu-only and answers 401: proctoring, control room, integrity, re-grading, force-submit, centres, contests, staff, organisations, access register, audit.
  - `/staff/me` stays staff-only. The console uses `/console/me`.
- **Roles → console permissions:**
  - owner: everything in the list above;
  - author: write questions and assessments;
  - reviewer: review questions, publish assessments;
  - recruiter: run exams;
  - proctor and viewer: read-only.
  - The two-person rules still hold inside an organisation: a question's author cannot approve it, and whoever asks to publish an assessment cannot publish it. A one-person college therefore needs a second member.
- **Forced scope:**
  - Banks and assessments are always created in the member's own organisation; any orgId in the request is ignored. An organisation can't create library banks.
  - Assessments need a verified organisation (existing rule).
  - Exams need a verified organisation plus the current agreement accepted, the same gate as drives.
  - No L4 (TiEEdu test centres are booked through the team).
  - L2 proctoring and integrity review are done by the TiEEdu team.
- **Class lists:** pasting emails with "keep as invites" (on by default in the UI) stores unknown emails (`ex_sitting_invite`). The seat is given when someone signs up with that email, for exams still open. Caveat: there is no email verification at sign-up yet, so whoever signs up first with that email gets the seat. Identity checks at L2 cover high-stakes exams; email verification at sign-up is a follow-up.
- **Names:** migration 16 adds the view `ex_person` (staff + org members), so author, reviewer and publisher names show for org members too.
- **Web:**
  - OpsShell org mode: college name, a menu of own screens only, "← Organisation home". Sign-out goes to /org/login. TiEEdu-only pages show a "this screen is for the TiEEdu exam team" card.
  - Bank and assessment forms have no organisation picker and no library option. The exam form has no L4 option. The exam page hides the control room, integrity and re-grade buttons and has the invite option and a "Waiting to sign up" list.
  - /org home has a "Your own tests" section with links by role. The staff and org sign-in pages link to each other.
- Dev: `dev-pglite --college-demo` seeds a verified Demo College with an owner and an HOD reviewer (fixed passwords and authenticator keys).
- Checks:
  - API **288 tests pass** (new orgconsole-live: TiEEdu-only screens refuse org sign-ins; the college sees no library or Acme banks, items, assessments or exams, and Acme can't see the college's; a forced orgId; no library bank; author/reviewer separation; publish needs a second person; agreement gate; no L4; class list with invites claimed at sign-up; a student takes the exam; extra time for own exams only; CSV results; audit entries as org_member, chain intact; suspension locks out at once; staff behaviour unchanged).
  - Browser check **36/36** (org sign-in → home links → console with own menu → bank created in the UI → HOD reviews → owner cannot publish own request, HOD publishes → no L4 → exam page without TiEEdu buttons → 2 invites → student signs up and joins → TiEEdu pages blocked → phone width → sign-out to /org/login → no JS errors).

### E8b tieedu.in skill tests and company mocks on TiEEdu Exam (built 2026-12-07, branch `feat/exam-portal`)

- Scope: **skill tests and company mocks**, which share one engine on tieedu.in (a company mock is a skill with `company_slug`). Course readiness/test-out (CNS, AI.FIRST) and the Fellowship entry test use other engines → E8c.
- **Switch per test, off by default.** tieedu.in Admin → Skill tests → edit an assessment → "Run on TiEEdu Exam" + the on-demand exam id. It is saved through its own checked endpoint (`PUT /api/admin/skill-test/assessments/:id/exam-portal`); the general update ignores `examPortal`. Turning it off sends the next Start back to the built-in runner at once. With the switch off nothing changes.
- **tieedu.in (backend):**
  - Start keeps every existing check (retake limit, company pack / free attempts, in-progress attempt). When the switch is on, it then issues a single-use bridge launch (the same `drive_launch` tokens as mock drives, with `drive_id = '__skill_test__'` and `test_id` = the assessment id) instead of a paper.
  - The existing provenance rule (a result is believed only for a launch TiEEdu issued) covers skill tests too.
  - `/api/bridge/introspect` answers skill-test launches; `/api/bridge/events` turns `attempt.completed` into a normal submitted Attempt (`lib/skillExamPortal.ts`). It is idempotent on the provider attempt id. "started" is ignored on purpose: an in-progress attempt would open the old runner on the next Start.
  - The outcome code (study day, TiE Coins for company mocks, certificate, weak-topic plan) moved unchanged from the submit route into `lib/skillOutcome.ts`; both paths use it, so the same score gives the same certificate.
  - Exam sections stand in for topics. Scores are clamped to 0–100: negative marking can give a negative % on Exam.
  - A warning-limit submit is stored as `examPortal.flagged` for a person; never failed automatically.
- **tieedu.in (frontend):** Start follows the launch link. The return page (`/skill-test/<slug>/assessment?exam=done`) waits for the result and links to the usual result page. After 3 minutes it says where the result will appear. Admin form has the switch; the list shows a "TiEEdu Exam" tag.
- **TiEEdu Exam:**
  - Migration 17: `ex_sitting.on_demand`, `template_id`.
  - Exam team schedules a sitting with Timing = "On demand" (TiEEdu's own assessments; L0–L2 only, because SEB and centres need a fixed exam). It is a template. Each launch gets the student's own short sitting (window opens now, duration + 2 h, never past the template's close; a fresh paper seed). An unfinished one is reused, so pressing Start twice resumes.
  - One attempt per sitting still holds; retakes are new personal sittings; the retake limit stays tieedu.in's.
  - Templates have no roster. A personal sitting is never a launch target itself. The list shows one row per test with counts across students; the test page shows its id for tieedu.in and every student's personal exam.
- Checks:
  - Exam API **289 tests pass**, including a new bridge subtest: personal sitting per launch, resume, separate students, retake = new sitting, tieedu.in's references echoed, refusals.
  - Bridge contract test 5/5.
  - tieedu.in: new `test:skillportal` **8/8**: the switch, admin validation, result → attempt + certificate + weak topics + coins, delivered twice = recorded once, retake, same outcome as the built-in runner, flagged kept, refusals.
  - tieedu.in related suites pass: assessment, drivebridge, festival, tcs, wipro, mphasis, pack, perks.
  - tieedu.in backend tsc and frontend tsc + `next lint`: 0 errors.
  - Browser check **15/15**. The fake tieedu.in runs tieedu.in's real result code. Flow: the exam team creates an on-demand test in the console → a launch lands on a personal exam → take and submit → signed result → tieedu.in attempt with the same (clamped) % and a certificate decision → retake = new personal exam → one row in the list, the student under the test → no JS errors.
  - E8a 36/36 again.
- Not checked: the tieedu.in pages themselves (admin switch, return page) were not browser-tested; that needs tieedu.in running with its Postgres. The full tieedu.in `npm test` could not run in this worktree: some tests copy the real `backend/data/db.json`, and C: (temp files) was full.
- Before going live:
  1. Deploy both sides.
  2. Make sure the `tieedu_exam` provider row and the secrets exist (E3d setup).
  3. Create one on-demand test on Exam with the same questions.
  4. Switch ONE skill test on and take it end to end.
  5. Then switch on more, one at a time.

### E8c Course readiness tests on TiEEdu Exam (built 2026-12-07, branch `feat/exam-portal`)

- Scope: a course's **readiness test** (today AI.FIRST; any course with `readiness`). The CNS course has no readiness test. The Fellowship entry test is a separate subsystem (HQ bank, blueprints, delivery, coding) → **E8d**, with its own design.
- **Switch per course, off by default:** tieedu.in Admin → Courses → the course → "Readiness test on TiEEdu Exam" + the on-demand exam id. It is saved through its own checked endpoint (`PUT /api/course-admin/courses/:id/readiness/exam-portal`); the general course update never touches readiness. The panel lists the module ids that the TiEEdu Exam paper must use as section keys.
- **Start:** the same attempt limit and cooldown as the built-in paper, then a single-use bridge launch (`drive_id = '__course_readiness__'`, `test_id` = the course id). An in-house paper already open is finished in-house.
- **Result** (`lib/readinessExamPortal.ts`): each TiEEdu Exam section whose key is a module id gives that module's correct/total. The in-house rules then apply unchanged:
  - a module is tested out only on a perfect module score (never an untestable module);
  - 2+ warnings or a warning-limit submit void the credits;
  - credits are written into course progress; the offer price and the path choice reset as in-house.
  - Sections whose key is not a module are kept on the attempt (`exam_portal.unmatched_sections`) for the admin and earn nothing. Recording is idempotent per Exam attempt, and the result counts towards the attempt limit.
- **Learner:** Start follows the launch link. Back on `/courses/<slug>/readiness?exam=done`, the page waits for the result and then shows the usual report (modules, credits, offer).
- Exam side: no change (uses E8b's on-demand sittings).
- Checks:
  - tieedu.in new `test:readinessportal` **7/7**: switch; perfect modules tested out and untestable never; credits in progress; offer; warnings and flagged void; unmatched sections; delivered twice = once; **same answers → same credits and offer as the in-house paper**; refusals.
  - Related suites pass: readiness, cns, courses, skillportal, assessment, drivebridge.
  - Backend and frontend tsc: 0 errors; `next lint`: 0 errors.
  - Browser check **11/11**, with the fake tieedu.in running the real readiness code. Flow: the exam paper's section keys become the course's module ids → on-demand test → launch → sit and submit → signed result → module scores equal section scores, tested out equals exactly the perfect sections, credits in progress match, it counts as an attempt → no JS errors.
  - The demo answers gave no perfect section, so the tested-out path is proven by the unit test.
  - E8b 15/15 again.
- Not checked in a browser: tieedu.in's own readiness page and admin panel (needs tieedu.in running with Postgres).
- Before going live: build the AI.FIRST readiness paper on TiEEdu Exam with one section per module (key = module id, e.g. `aif-m3`), make it on demand, switch the course on, and take it once end to end.

### E8d design (proposal, 2026-12-07): the Fellowship entry test on TiEEdu Exam

**Status: design only. No code until the owner answers the decisions below.**

**What exists today.** The Fellowship entry test is already a complete engine inside tieedu.in (HQ phases 2a/2b, `backend/src/fellowship/*`, PostgreSQL `fellow_*`). It has:
- its own question bank with blind solve and a language check;
- blueprints (GLA: 71 items, 150 min, sections A/B1/B2/C weighted 30/20/30/20);
- per-section server timers, autosave and secure mode (3 warnings = submit and a re-sit flag);
- coding with hidden tests;
- a test-day control room (room checklist, seats, extra time, void and re-sit, incidents);
- double scoring (live + an independent flat re-score);
- domain scores and the track rule `gla-v1` (FDE / Development / Standard);
- a two-person release, score cards and pilot statistics.

It passed 57/57 live checks but was never browser-checked, and it has **no camera proctoring, no Safe Exam Browser, no test-centre check-in and no integrity review**. TiEEdu Exam has all of those.

**Options:**

| | A. Exam delivers, HQ decides (recommended) | B. Keep the HQ engine | C. Exam proctors only, HQ runs the paper |
|---|---|---|---|
| Where questions live | TiEEdu Exam (one bank, Exam's review workflow) | HQ | HQ |
| Test day | Exam: L4 in the college labs (seats, door check-in, invigilator, lab-network lock) + optional SEB; control room; integrity review | HQ control room, browser secure mode only | not possible without running two runners at once |
| Scoring | Exam (+ new independent second scorer) | HQ double scoring | — |
| Track rule, release, score cards | HQ, unchanged, fed by Exam results | HQ | — |
| Work | E8d-1 + E8d-2 below (~2 phases) | none now; proctoring gap stays | rejected |

**Recommended: A.** One bank and one runner for every graded TiEEdu test (the goal of §12), and the GLA test gets centre-grade proctoring. Decide **before the GLA questions are written**: if they are already in the HQ bank, a one-time import is needed (E8d-3).

**What A changes:**
- **E8d-1, TiEEdu Exam (gaps the Fellowship test needs, useful for every exam):**
  1. **Timed sections:** a blueprint option where each section has its own server deadline, only the current section is writable, and moving on early is allowed (as HQ does today).
  2. **Topic (domain) scores** per attempt and in the results event (`topics: [{section, key, score, max}]`), so tieedu.in can apply domain cut-offs (coding, python_ai, web).
  3. **Independent second scorer:** a flat re-score at finalisation. A mismatch keeps the score "pending" and opens a task; it is never sent as final.
  4. **Integrity verdict event:** after the review closes, `attempt.reviewed` (clear / invalid) so tieedu.in can hold release while reviews are open and treat "invalid" as a re-sit.
  5. **Late-entry cut-off** for scheduled sittings (e.g. no new starts 30 min after the start).
- **E8d-2, tieedu.in Fellowship (switch per programme, off by default):**
  - Each test slot gets an Exam sitting id: the exam team creates the sittings, L4 at the college centre.
  - "Start test" issues a bridge launch (`drive_id = '__fellowship__'`, `test_id` = slot id), with the existing provenance rule.
  - Results write `fellow_score` (sections with weights, domains, TRACK) from the Exam event. The independent-scorer check is the Exam side's (item 3). Each result is marked `source = 'exam'`.
  - Release keeps its two-person approval. New blockers: results missing for students who started, an integrity review still open, a score pending on Exam. Absent students = no launch, as today.
  - The track rule, score cards and the HQ Results tab stay as they are. The HQ Test-day tab shows a link to the Exam control room instead of its own seat list when the switch is on.
- **E8d-3 (only if questions already exist in the HQ bank):**
  - A one-time export from HQ to Exam's import format. Kinds map 1:1 (mcq_single, mcq_multi, numeric with tolerance, coding with hidden tests); domain → topic; passages → passages.
  - Imported items still go through Exam review (a second person approves). Nothing is approved automatically.
- **Checks:** API tests on both sides; a browser check (launch → L4 check-in → timed sections → submit → domain scores → track preview → release); and a load test at **1.5× the largest GLA slot on staging Postgres** before the real test day.

**Decisions needed from the owner:**
1. A (move to Exam) or B (keep the HQ engine for now)?
2. Are GLA entry-test questions already in the HQ bank? Roughly how many?
3. Test-day level in the GLA labs: L4 (centre check-in + invigilator), L4 + SEB, or L1 only?
4. The GLA test date (it sets the order and the load-test deadline).
5. Who writes and reviews the questions? With A they need TiEEdu Exam staff accounts (question editor / reviewer roles, 2FA).

**Owner decisions (2026-12-07):**
- Option **A**.
- Test day at **L4 + SEB** (L4 sittings with `centre_seb`, built in E5b).
- GLA questions are **not written yet**: they will be written directly on TiEEdu Exam, so E8d-3 (import) is dropped.
- Still open: the GLA test date (it sets the load-test deadline), and who writes and reviews the questions (they need Exam staff accounts).
- Build order: E8d-1 (Exam gaps), then E8d-2 (tieedu.in Fellowship switch).

### E8d-1 Exam gaps for the Fellowship entry test (built 2026-12-07, branch `feat/exam-portal`)

Migration 18. Everything is useful for any exam; nothing changes for exams that don't use it.

- **Timed sections** (blueprint option "Timed sections"):
  - Each section has its own server deadline, and only the current section can be answered or run. The candidate may finish a section early ("Finish this section", in-page confirm) but cannot go back.
  - When a deadline passes, the next section starts *at* that deadline: being offline or idle gains nothing.
  - Moving on early brings the overall end forward. Extra time and paused time extend the current section.
  - An answer in flight at the bell is accepted within the usual grace. After a voluntary move-on the old section locks at once.
  - Pure rules in `runner/sections.ts`; state on the attempt (`section_plan`, `section_index`, `section_started_at`).
  - An answer for a closed section is skipped and reported (`locked`), never the whole batch. The browser drops it, so a late answer can never end the exam.
  - Runner: a section clock ("Section 1 of 3"), only the current section in the navigator, finished and upcoming sections labelled, and an automatic move-on at the deadline.
- **Topic (domain) scores:**
  - Per (section, topic), from each item's topic at its pinned version.
  - Stored on the attempt (`topic_scores`) and sent with `attempt.completed` as `topics`, for cut-offs like coding / python_ai / web.
- **Independent second scorer** (`runner/rescore.ts`):
  - It re-derives every scoring rule in one flat pass and shares no helper with the live scorer.
  - On a disagreement (>0.005) the score stays "pending", nothing is sent, one `score_mismatch` task opens, and the event is audited. Agreeing again makes it final.
  - 500 random answer sheets agree; a changed key is caught.
  - The whole existing suite still passes with it on (coding, negative marking, typing, the planted set), so both scorers agree on all of them.
- **Integrity outcome to tieedu.in:**
  - `attempt.reviewed` (`verdict: clear | invalid`) is sent once the outcome is settled: green by rule, or when people decide. While an attempt is under review, nothing is sent.
  - `attempt.review_changed` is sent if an appeal overturns "invalid". Bridge attempts only.
- **Late-entry cut-off** for scheduled exams (`late_entry_minutes`, scheduling form): no new starts after it.
- **Fixed on the way:** extra time used to recompute the end from the start time, which lost paused time and ignored an early move-on. It now adds to the current end.
- Checks:
  - API **303 tests pass**. New: sections-rules 6/6 (section clock, move-on, writable rules, late entry, 500-sheet scorer agreement, wrong key caught, topics add up to sections); sections-live 8/8; bridge-live checks `topics` and the held, then cleared, `attempt.reviewed`.
  - Browser check **14/14** (demo code `SECT1`): section clock, only the current section, an in-page confirm, moved on and locked, no "finish" on the last section, saves and submits; on a phone, the 1-minute section moves on by itself without submitting; no sideways scroll; no JS errors.
  - E6b 12/12 again (non-timed runner unchanged).

### E8d-2 The Fellowship entry test on TiEEdu Exam (built 2026-12-07, branch `feat/exam-portal`)

- **Switch per programme, off by default.** HQ → programme → Test day → "Run it on TiEEdu Exam" (assessment lead, `hq.results.manage`). Then each slot gets its TiEEdu Exam id ("Set exam", `hq.programme.manage`).
  - Neither can change once a student has started.
  - Section weights default to GLA 30/20/30/20 and must add up to 100.
  - Migration (`ensureFellowExamPortal`, idempotent): `fellow_programme.exam_portal`, `fellow_slot.exam_sitting_id`, `fellow_attempt.source / exam_attempt_id / exam_flagged / integrity`.
- **The paper on TiEEdu Exam:**
  - one scheduled L4 + SEB sitting per slot, with timed sections;
  - section keys `A`, `B1`, `B2`, `C`;
  - in B1/B2 the topic keys are the Fellowship domains (`networking`, `web`, `python_ai`, `coding` …);
  - 1 mark per question, no negative marking;
  - late entry 30 min.
- **Student:** the test page shows "Start on TiEEdu Exam" (or "Continue"). That issues a bridge launch (`drive_id='__fellowship__'`, `test_id` = slot). Introspect answers with the roll number and name.
  - HQ's own runner, slot start and room checklist are refused in this mode, with a pointer to TiEEdu Exam.
  - Extra time is given in TiEEdu Exam's control room; HQ's Test-day tab links to it per slot.
- **Results** (`fellowship/examPortal.ts`, idempotent per Exam attempt):
  - `attempt.started` creates a `fellow_attempt` (source `exam`). HQ's clock never touches it: `sync()` skips exam attempts.
  - `attempt.completed` writes `fellow_score`: section % = score/max, domains from the B1/B2 topics, TRACK from the weights. Sections outside A/B1/B2/C are ignored and logged as an incident.
  - A warning-limit submit means a re-sit.
  - `attempt.reviewed` "invalid" also means a re-sit, with its own reason on the placement. An appeal on Exam that clears it removes the re-sit; after release it is logged for the programme head.
  - A second live attempt for the same student is refused (void first for a re-sit). Results arriving after release are refused.
- **Release** (unchanged, two-person):
  - New blocker: integrity review not decided on Exam.
  - The second check for Exam attempts is TRACK again from the stored sections. Exam itself never sends a score its two scorers disagree on.
  - The track rule `gla-v1`, the absent and re-sit placements, and the score card are unchanged.
- **Checks:**
  - tieedu.in new `fellowship-exam-portal.test.ts` **8/8**. This is the first Fellowship test on real SQL: PGlite with the real migrations, through a swapped pool. It covers the switch and weights, slot exams, launch and claims, results (started, completed, repeat), the integrity blocker, flagged and invalid re-sits, an appeal clearing a re-sit, refusing a second attempt, a two-person release, placements (FDE, re-sit with the right reason, absent), the score card, and a late result refused.
  - `test:hq` (all 11 Fellowship suites) and drivebridge, skillportal, readinessportal, assessment, readiness all pass. Backend and frontend tsc and `next lint`: 0 errors. Exam bridge contract test 5/5.
  - **Browser check 18/18, end to end.** The fake tieedu.in runs the real Fellowship code on PGlite:
    - the exam team writes and publishes a four-section paper (second person publishes), and schedules the slot exam;
    - HQ turns the programme on and links the slot;
    - the student launches and goes through four timed sections in the browser;
    - signed results arrive: TRACK 90, B1 50%, web 0 / python_ai 100 / coding 100;
    - release is blocked until TiEEdu Exam's integrity review is decided, then released by two people;
    - the score card shows FDE with the rule's reasons; no JS errors.
  - The check ran at L0, because L4 needs a door check-in at a real lab; L4 + SEB were browser-checked in E5.
- **Not checked:** tieedu.in's own Fellowship pages (HQ Test-day tab, the student page) in a browser, which needs tieedu.in running with its Postgres. Nor the full tieedu.in `npm test` (needs the real `db.json`; C: is full).
- **Before the GLA test day:**
  - write and review the questions on TiEEdu Exam;
  - one L4 + SEB sitting per slot (the lab's public IP and SEB on the lab PCs);
  - a mock with 2–3 PCs;
  - a load test at 1.5× the largest slot on staging Postgres;
  - deploy both sides, turn the programme on, set each slot's exam id.
- **E8 is complete** once this is committed (E8a–E8d).

### E9 plan (2026-12-07)

E9 is mostly launch work. Parts:

| Part | What |
|---|---|
| E9a | Security pass (this) |
| E9b | Operations: backups and a restore drill, health checks, a deploy freeze during live exams, resource alerts, incident and re-test policy |
| E9c | DPDP: candidate data export and deletion, a retention schedule checked against the code, privacy notice and grievance page (legal review) |
| E9d | 3,000-candidate load test (needs staging Postgres) |
| E9e | Pilot runbook and launch checklist |

The external pen test, legal review, pilot and staging servers need the owner.

### E9a Security pass (built 2026-12-07, branch `feat/exam-portal`)

- **Rate limits** (`lib/rateLimit.ts`; there were none apart from sign-in lockouts):
  - The exam itself, and every signed-in API, is limited **per session** (900/min), never per IP, because a college lab puts 60+ students behind one IP.
  - Per IP only: sign-in, sign-up, invites, 2FA and SSO (300 per 10 min, enough for a whole lab); code lookups, i.e. certificate, scorecard, admit card and share (60/min, against guessing); other public pages (600/min); the phone side camera (per token).
  - 429 with Retry-After. Counted per process. `EXAM_RATE_LIMITS=off` for load tests.
- **Stored XSS fixed.** `lib/site.ts` `ld()` (JSON-LD on contest and drive pages) wrote the escape inside a JS string, where it turns back into "<". So a drive title (set by a company) containing `</script><script>…` would have run on the public drive page. It now escapes `< > &` and U+2028/2029 as JSON unicode escapes. The organisation page uses the same helper. Checked: a hostile title round-trips unchanged and cannot close the script.
- **Next.js advisories:**
  - Exam web upgraded 14.2.11 → **14.2.35**. npm still flags all Next ≤ 16.3; the full fix is Next 16.5 (React 19), **planned before general launch**.
  - Exposure cut now: the image optimizer is off (`images.unoptimized`, and Nginx returns 404 for `/_next/image`); the `/v1` rewrite is dev-only (Nginx proxies `/v1` in production).
  - The app uses no App Router, Server Actions, middleware or `next/image`, and is hosted on Linux.
  - API dependencies: **0 vulnerabilities**.
  - tieedu.in's own frontend is on the same Next 14.2.35: same advisory family, owner to decide.
- **Headers (production):**
  - HSTS (1 year).
  - **Content-Security-Policy in report-only** mode, reporting to `/v1/csp-report` (logged as `[csp] …`, rate-limited, nothing stored).
  - Production-mode browser checks of timed sections (14/14) and L2 proctoring (25/25: camera, screen share, on-device AI in WebAssembly) produced **zero** reports; a deliberate inline script was reported, so the pipe works.
  - Enforce after a clean pilot.
- **/security** page (what is done, what is not claimed, how to report, safe harbour, rules) and **/.well-known/security.txt** (RFC 9116). The contact comes from `NEXT_PUBLIC_SECURITY_CONTACT`; it defaults to security@tieedu.in, which must exist.
- **SQL injection review:** every query uses parameters; the only interpolations are fixed SQL fragments and fixed column names. No findings.
- **`exam/SECURITY_PENTEST_SCOPE.md`** for the external firm: staging only, accounts per role and realm, focus areas, known design choices, reporting and retest.
- **Not done (honest):** request signing for attempt APIs (plan §10). The key would live in the same browser as the candidate, so it only slows a script down. Session-bound limits, the SEB token at L3 and server-side checks carry the weight instead. Revisit if the pen test shows API replay is a problem.
- **Checks:**
  - API **309 tests pass** (new ratelimit test 6/6: rules, sliding window and sweep; live: guessing stopped at 61 with Retry-After; **70 students behind one IP sign up and make 1,400 requests with no 429**; a runaway session is limited without touching others).
  - Exam web: production build OK, lint clean. In production mode, headers checked, the image optimizer returns 404, and `/security` and security.txt are served.

### E9b Operations (built 2026-12-08, branch `feat/exam-portal`)

- **Deploy freeze** (`npm run deploy:guard`, `services/opsHealth.ts` `freezeStatus`):
  - Refuses, with exit code 3 and the reasons, while anyone is writing or in a lobby (seen in the last 10 minutes), or a scheduled exam is running or starts within 60 minutes.
  - Window and on-demand exams freeze only while someone is in them (they stay open for days).
  - Emergency override `DEPLOY_FORCE="what and why"`.
  - Applies to restarts of anything on the shared box.
- **Detailed health check** `GET /v1/health/deep`:
  - Only with `x-health-token` = `EXAM_HEALTH_TOKEN` (24+ characters). No token configured means no route; a wrong token gets 404.
  - Reports database up and latency, the engine heartbeat (the auto-submit loop's last run), grading queue and errors, results waiting or failed for tieedu.in, scores not final after 10 minutes, live exams and process memory.
  - `/v1/health` stays small and public.
- **Monitor** (`npm run monitor`, cron every minute) reads the health check plus host CPU, RAM and disk. Rules in `alertsFor`:
  - CPU > 80% / RAM > 85% are **critical during a live exam**, warnings otherwise.
  - Engine stalled ≥ 60 s, database down or slow, disk < 10%, failed tieedu.in results, grading errors and backlog, stuck scores.
  - Alerts go to `EXAM_ALERT_WEBHOOK`: once, again every 30 minutes while they last, "cleared" when gone. Exit code 2 on anything critical.
- **"Problem on our side: extra time for all"** (exam page; `POST /ops/sittings/:id/extend-all`): everyone still writing gets the same 1–60 minutes, also extending the current timed section, with a message in their exam. A reason is required; audited once for the sitting. Organisations can use it on their own exams.
- **Backups** (`exam/ops/backup.sh`, nightly):
  - `pg_dump` of `tieedu_exam` only, encrypted (AES-256, PBKDF2, passphrase file) before it leaves the server, with a sha256.
  - Uploaded to object storage (daily/, and weekly/ on Sundays). Keeps 3 local, 14 days daily, 8 weekly. Alerts on failure.
- **Restore drill** (`exam/ops/restore-drill.sh`, monthly):
  - newest backup, checksum, decrypt;
  - restore into a scratch database (refuses the live name);
  - audit chain verify and key row counts;
  - drop the scratch database; a one-line result, alert on failure.
  - `exam/ops/.gitattributes` keeps the scripts LF.
- **`exam/OPERATIONS.md`:**
  - cron table;
  - deploy rules;
  - exam-day checklist (day before, 60 minutes before, during, after);
  - incident levels P1–P3 with actions and written notes;
  - **re-test policy draft** (owner approves the wording): lost time given back; more than 15 minutes lost, or answers uncertain, means a free re-test within 7 days with a fresh paper, replacing the disturbed attempt;
  - failover drill;
  - contacts to fill in.
- **Checks:**
  - API **315 tests pass**. New: ops-live 6/6:
    - alert rules, plus repeat and clear;
    - the freeze for nothing, an idle open window, a scheduled slot soon, a cancelled slot, and someone writing;
    - the deep health check (no token configured, wrong token, right token, live counts);
    - extra time for all (+10 minutes exactly, the message, the audit chain);
    - **the real monitor script against a live API and a webhook**: API "down" alerted once, not repeated, then cleared.
  - The rate-limit test was made timing-proof (parallel batches) after one slow run crossed a window.
  - Exam web: tsc and lint clean.
- **Not run here:** `backup.sh` and `restore-drill.sh` (no Postgres tools on this PC). Both pass `bash -n`, and their URL and date helpers were checked. **First real run on the server is required**, and the first restore drill must be watched.

### E9c Privacy, DPDP Act 2023 (built 2026-12-08, branch `feat/exam-portal`)

- **Download my data** (My profile → "Download my data"; `GET /v1/candidate/my-data`, `services/privacy.ts` `exportMyData`). One JSON file with:
  - the account and profile;
  - every exam: own answers, events, pictures (when taken and deleted), proctoring consent, integrity decision, messages;
  - appeals, drives, contests, certificates, test-centre seats;
  - sign-in sessions and attempts, and the candidate's own actions in the audit log.
  - **Never** question text, answer keys or the password hash. Audited.
- **Delete my account** (My profile; `POST /v1/candidate/account/delete`, with the password unless the account signs in through tieedu.in, and DELETE typed):
  - **Refused, with the reason**, while an exam is running or an integrity review or appeal is open. That evidence must stay until it is decided.
  - Otherwise, at once:
    - name, email and phone replaced, tieedu.in link removed, status `deleted`;
    - profile deleted, all sessions revoked, sign-in records and invites deleted;
    - taken off future rosters; drive registrations withdrawn with their profile copy cleared;
    - contest names replaced; certificates marked withdrawn (verify says withdrawn, share cards stop working);
    - pictures and files queued for deletion (removed by the background job within a minute);
    - writing replay deleted; device details and IPs on consent cleared.
  - **Exam scores stay, without a person**, for the retention period.
  - Audited as `candidate.erased` (no personal data in the entry). The same email can start a new account.
- **Retention schedule** (`RETENTION` in `services/privacy.ts`; run daily by the engine, in batches; idempotent):
  - pictures 90 days (as before);
  - after **3 years** answers, events, the paper and device details are removed (the score stays);
  - accounts with no sign-in and no exam for 3 years are anonymised like a deletion;
  - sessions 30 days after they end; sign-in attempts 90 days; results sent to tieedu.in 90 days.
  - The hash-chained audit log keeps ids and IPs of past actions (security logging); the notice says so.
- **Migration 19:** candidate status `deleted` and `deleted_at`, `ex_certificate.withdrawn_at`, `ex_media.erase_requested`, `ex_attempt.stripped_at`.
- **/privacy** notice (plain words):
  - what is collected and why; who sees it;
  - how long it is kept (the same numbers as the code);
  - rights: see, correct, delete, withdraw proctoring consent, nominate;
  - the Grievance Officer, and the Data Protection Board of India.
  - Names come from `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_GRIEVANCE_NAME` and `NEXT_PUBLIC_GRIEVANCE_EMAIL`.
  - It says "being reviewed by our lawyers" until `NEXT_PUBLIC_PRIVACY_REVIEWED=1`. Sign-up links to it.
- **Checks:**
  - API **320 tests pass**. New: privacy-live 5/5:
    - refused mid-exam;
    - the export has everything and leaks no question, key or hash;
    - delete: DELETE required, wrong password refused; the person is gone, signed out, can't sign in, off future rosters, pictures removed, the score kept, the audit chain intact, the email reusable;
    - retention after 3 years: answers gone, score kept, inactive accounts anonymised, old sign-in records gone, idempotent.
  - Browser check **13/13**: sign-up privacy link; delete refused mid-exam; download as JSON with own answer and no keys; the delete form explains what stays and stays disabled until DELETE; deleted; cannot sign in; privacy notice content; phone width; no JS errors.
- **Needs the owner and a lawyer:**
  - the legal entity name, Grievance Officer name and email, and that mailbox;
  - legal review of `/privacy` (and of the 3-year score retention, and whether an organisation may keep its own downloaded results);
  - **children:** contests or school exams with under-18s need verifiable parental consent under the Act. Not built yet; decide before any under-18 event.

### E9e Launch readiness and the pilot (built 2026-12-08, branch `feat/exam-portal`)

- **`npm run launch:check`** (`services/launchCheck.ts`) runs on the server with the production `.env` and prints GO / NO-GO, with a fix for every problem.
  - **Blocking:**
    - not production;
    - site address not https, insecure cookies;
    - no proxy trust; no super-admin IP limit;
    - migrations pending; audit chain broken;
    - fewer than 2 super admins with an authenticator app;
    - TiEEdu's organisation missing; no health token.
  - **To check:**
    - staff without 2FA; no alert webhook;
    - failed tieedu.in results;
    - no object storage (L2 and file answers);
    - no code runner; no tieedu.in bridge;
    - fewer than 20 approved questions or no published assessment;
    - no verified pilot company or college.
- **`exam/LAUNCH_CHECKLIST.md`:** every open item from E0–E9 in one place:
  - decisions; legal; server and accounts;
  - tests that need real things (staging load test, SEB on real machines, L4 lab mock, real-webcam tuning, tieedu.in pages, pen test);
  - **the pilot** (one company and one college, with before, on-the-day and after pass marks, including "CSP produced no reports, then enforce");
  - general launch.
  - README points to it.
- **Checks:**
  - `launch-check.test.ts` **3/3**: a ready server is GO; each blocker and warning; a fresh database is clearly NO-GO.
  - tsc clean.
  - Before this phase the full API suite passed 320/320. The full suite could **not** be re-run after it: the PC ran out of memory (C: is full, so Windows cannot grow the page file; PGlite's WebAssembly failed to allocate), and then `npx` itself could not start.
  - The changed and new tests pass on their own: launch-check 3/3, rules 25/25, privacy 5/5, drive 13/13. **Re-run `npm test` once C: has free space.**
- **E9d** (the 3,000-candidate load test) needs staging Postgres. The script is ready (`scripts/loadtest.ts`, with `EXAM_RATE_LIMITS=off`); it is on the checklist.

### Branch state (2026-12-08)

- `feat/exam-portal` pushed to origin at `e0318a8`.
- Then `origin/main` (15 commits) was merged **into** the branch locally as `32993e6`.
  - The only conflict was `backend/package.json` test lists, resolved by keeping both sides.
  - Merging the branch into `main` is now a fast-forward.
- The merge is **not pushed yet**: with C: full the PC ran out of memory, so the frontend typecheck and the test suites could not run. Backend, exam API and exam web typecheck clean.
- **Next, once C: has space:**
  1. frontend and backend typecheck and tests;
  2. exam `npm test`;
  3. push the branch;
  4. the owner decides when to merge into `main` (it ships the tieedu.in switches, all off by default).
