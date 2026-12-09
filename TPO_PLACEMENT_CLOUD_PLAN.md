# TiEEdu Placement Cloud — TPO Portal Full Plan

Date: 2026-12-09 (v2: +22 features, premium UI prototype, ROI, D13–D15) · Status: PLAN ONLY, waiting for owner decisions (§16) · Working name: **TiEEdu Placement Cloud** (owner may rename, D1)

One line: a college buys it, and the TPO knows — for every student, from 2nd year — what they can really do
(verified, not self-claimed), which of the college's companies they are ready for, what gap stops them,
and TiEEdu closes that gap with company-specific training and tests until the drive day.

---

## 0. What already exists (we build on it, not from zero)

| Piece | Where | State | Used for |
|---|---|---|---|
| /tpo portal foundation | `frontend/src/pages/tpo/*`, `backend/src/routes/placement.routes.ts`, `db/placementMigrate.ts` | P0: college tenancy, role grants, invites, permissions per request | becomes the shell of Placement Cloud |
| Placement tables | `placement_college, placement_access, placement_student, placement_student_season (10th/12th/CPI/backlogs/gap/eligible), placement_company (+alias), placement_drive, placement_offer, placement_programme(+member), placement_target, placement_audit` | schema live in Postgres | student record, drives, offers |
| TPO nudges (Head approval), aggregates-only PDF reports, campus intel, year-on-year | `/tpo/nudges`, `/tpo/reports`, `/tpo/campus-intel` | built | keep, re-skin |
| Campus Track (/track) | separate training portal, GLA | live | stays separate (owner rule); feeds attendance/marks into the passport only if the college turns the link on |
| TiEEdu Exam portal | exam.tieedu.in | live, L0–L4 proctoring, integrity review, bridge to tieedu.in | the ONLY source of "verified" skill scores |
| Company profiles | `backend/src/data/companyProfiles2026.ts` (22 programmes: eligibility, rounds, OA pattern, syllabus) | live | seed of the Company DNA library |
| Company prep packs | Infosys SE, TCS NQT, Wipro, Accenture… lessons, mocks, interview prep | live / partly waiting on content | the "premium content" of the package |
| Recruiter talent search (anonymous, opt-in) | `/talent`, `/recruiters` | built, OFF by default | later: recruiter view of shortlists |
| Offer scam checker, debrief, mock interview, peer mock | `/offer-check`, `/debrief`, `/mock-interview` | built | student side of the package |

Decision: Placement Cloud **is the upgrade of /tpo** (recommended, D2), not a 6th portal. Campus Track keeps its own
sign-in and data, as the owner ruled on 2026-11-21.

---

## 1. Who uses it

| Role | Sees | Cannot |
|---|---|---|
| **TPO Head** | everything of own college; approves exports, nudges, shortlists sent to companies | other colleges |
| **Placement Officer** | all students, companies, drives; creates drives and shortlists | bulk export without Head approval |
| **Department Coordinator** (per branch) | only own branch's students | other branches' named data |
| **Faculty Mentor** | only assigned mentees (20–40) | anyone else |
| **Management viewer** (Director/VC) | aggregates and charts only, no names (existing E2 rule) | named lists |
| **Data Officer** | imports academics, sees import errors | analytics on individuals |
| **Student** | own passport, own matches, own gap plan, drives they are eligible for, Interview Vault | other students' names or ranks |
| **TiEEdu Success Manager** | college setup, content, support — only through "break-glass" access the TPO Head grants for a time window, all logged | silent access |
| **Recruiter** (phase 7, optional) | shortlist the college chose to send, with each student's consent | search the whole college |

---

## 2. The product in eight modules

### M1. Student 360 record ("Skill Passport")
One page per student, built from evidence. Sections:
1. **Identity** — name, roll, branch, batch, photo (optional), contact (masked by default, see §9).
2. **Academics** — 10th, 12th/diploma, semester-wise SGPA + CGPA, live backlogs, history of backlogs, gap years. Imported by Data Officer each semester (Excel/CSV with preview + validation, same pattern as Campus Track import).
3. **Verified skills** — every skill from the taxonomy (§3) with level 0–5, confidence, last tested date, the test that proved it, proctoring level. Only exam-portal results count as "verified".
4. **Self-declared** — projects, GitHub, LeetCode/CodeChef handles, certifications, internships. Shown with a grey "self-declared" tag until TiEEdu or faculty verifies (certificate verify link, GitHub check).
5. **Training** — attendance + marks from Campus Track (if linked), TiEEdu course progress, mock interviews and their rubric scores, communication score.
6. **Company matches** — top companies for this student, band per company, and the gap list (§4).
7. **Placement history** — drives applied, round reached in each, offers, accepted offer, CTC.
8. **Timeline** — every event in date order (test, drive, offer, nudge, note).
9. **Preferences** — roles wanted, locations, higher studies / not interested in placement (opt-out with reason, counts in reports separately).

Students see their own passport; the PDF of it is their "Verified Skill Report" for any recruiter.

### M2. Skill taxonomy & scoring
See §3. Fixed national taxonomy maintained by TiEEdu, so every college and every company speaks the same language.

### M3. Company DNA library
For every company (target: 100 deep + 900 light — see §5):
- **Eligibility** — degrees, branches, batch, CGPA/percent cut-offs (10th, 12th, UG), max live backlogs, max gap, bond.
- **Roles** — role name, CTC, location, mass vs. niche hiring.
- **Rounds** — round type, questions, minutes, sections, elimination (already in the profile format).
- **Required skills** — list of taxonomy skills with *minimum level* and *weight*, marked **must-have** or **good-to-have**.
- **Question intelligence** — topics asked per round, difficulty, frequency, from the Interview Vault (M6).
- **Source + checked date** on every fact (the existing `metric_sources` / "Being verified" pattern).

The college also keeps its **own company list** (`placement_company`) — which companies visited, when, how many offers. A college's company links to a global DNA entry; the college can override cut-offs for its own campus (e.g. "here Infosys takes 6.0 CGPA").

### M4. Match engine (the heart)
Given a company (or a drive), it returns every student in one of five bands, with reasons:

| Band | Rule (v1, tunable) |
|---|---|
| **Not eligible** | fails a hard rule (CGPA, backlogs, branch, gap, batch). Reason shown: "CGPA 6.4 < 6.5" |
| **Ready** | eligible, every must-have skill at required level, company fit ≥ 85 |
| **Almost ready** | eligible, fit 65–84 or at most 2 must-have gaps of 1 level |
| **Building** | eligible, fit 40–64 |
| **Not started** | eligible but no verified evidence yet |

Company fit = Σ wᵢ · min(1, levelᵢ / requiredᵢ) ÷ Σ wᵢ × 100, plus the student's last score on that company's own mock (if any) as a separate signal.

TPO features on top:
- **Shortlist** for a drive: top N by fit, filters (branch, gender if company requires, location preference), lock and export (Head approval).
- **What-if cut-off**: "If Infosys lowers CGPA to 6.0 → +38 eligible, 11 of them Ready." Used when talking to the company.
- **Gap-to-ready**: for "Almost ready" students, the exact missing skills → auto-creates a training plan (M5).
- **Talent pools**: "Top 50 Frontend", "Java backend ready", "Strong communicators" — saved searches that update themselves.
- **Explainability**: every band has a "Why?" panel. No black box. A TPO must be able to defend a shortlist to a student.

### M5. Drive Room (company coming → students ready)
1. Officer creates a drive (company, date, roles, rounds) — eligibility and required skills fill from the DNA.
2. System makes the **eligible list** and the **bands**.
3. One click: **Drive Sprint** — a 7/14/21-day plan for Ready + Almost-ready students: company mocks on the exam portal (secure), topic lessons from the company pack, 1 mock interview, HR prep. Daily countdown on their Today screen (existing DriveCountdown).
4. TPO sees the sprint live: who started, mock scores day by day, who is slipping (bands move).
5. Registration: students confirm interest; the officer sees confirmed / not-interested / no reply.
6. Drive day: round-by-round results entered (or CSV from company) → each student's history updates.
7. Offers recorded (`placement_offer`), accepted/declined, CTC; offer letter uploaded and checked (scam checker).
8. **Debrief** automatically requested from every participant (M6).

### M6. Interview Vault
After every drive every participant gets a short structured form: rounds, questions asked, difficulty, what helped, result. Moderated by TiEEdu. It becomes:
- the company's **question intelligence** (in the DNA, anonymous, across all colleges using TiEEdu — the network effect, see §6);
- a **campus wall** for juniors ("What Infosys asked at our campus in 2026"), with the senior's name only if they allow it.

### M7. Tests (on exam.tieedu.in)
- **Skill Census** each semester from 2nd year: a set of short proctored tests (aptitude, one language, DSA, CS core, communication) — gives every student a passport baseline.
- **Domain tests** on demand: Frontend, Backend, Full-stack, Data, Cloud, Testing, etc.
- **Company mocks** inside sprints.
- Proctoring level per test (L1 browser lock default; L2 camera for high-stakes; L3 SEB / L4 lab for census in college labs).
- Scores flow back through the existing bridge into the passport; integrity holds keep a score "pending" until reviewed.

### M8. Reports and forecast
- **Season dashboard**: eligible, registered, appeared, placed, offers, median/average CTC, by branch, by company. Company-reported counts kept apart from student-derived counts (existing rule).
- **Readiness curve**: % Ready for ≥1 mass recruiter, by semester, from 2nd year to final.
- **Forecast**: expected placement % for the season, from bands × historic conversion per company; shown as a range, never a single promise.
- **One-click PDFs**: management report (aggregates only), NAAC Criterion 5.2 / NIRF placement data sheet, branch report, company report, drive report.
- **Trust report**: how accurate our bands were last season (predicted Ready vs actually selected). Published to the TPO every season.

---

## 2b. New in plan v2 (22 features)

| Area | Feature | What it does |
|---|---|---|
| Student record | Internship & PPO tracker | internships, stipend, PPO offered/converted; counts in reports |
| Student record | Higher studies & startup tracker | GATE/CAT/GRE/abroad admits, startups; NIRF counts higher studies separately |
| Skills & tests | Coding profile sync | public LeetCode/Codeforces/CodeChef/GitHub handles; stats shown as self-declared until checked |
| Skills & tests | Communication & interview scoring | rubric scores from mock interviews (AI grader optional, off by default) feed the Communication skill |
| Companies | JD → company profile draft | paste a JD, get a draft DNA (eligibility, roles, skills); a human approves before use |
| Companies | Recruiter CRM | company contacts, outreach log, MoUs, follow-up reminders, visit history: the TPO's daily job of inviting companies |
| Companies | Drive calendar + clash check | warns when a drive clashes with university exams or another drive for the same students |
| Drives | Drive-day ops | QR check-in, room/panel allocation, live round results entry, company panel link |
| Drives | Placement policy engine | college rules automated: one student one offer, dream / super-dream rules, max applications, no-show penalties |
| Drives | Offer verification & joining tracker | offer letter check (existing scam checker), acceptance, joining date, revoked/delayed offers |
| Intelligence | Early-warning risk score | from Sem 3: students likely to end final year Not ready (low evidence, falling levels, backlogs) |
| Intelligence | Network benchmarks | college vs TiEEdu network averages, aggregates only, shown only when ≥ 5 colleges contribute |
| Engagement | TPO Copilot | ask in plain English ("CSE students Ready for Accenture with no backlog") → filtered list; AI off by default, ids only, never names |
| Engagement | Alumni mentors & referrals | placed seniors volunteer for mock interviews and referrals (opt-in) |
| Engagement | WhatsApp alerts | drive and sprint reminders; needs Meta templates (existing student-WhatsApp work) |
| Reports | Scheduled report email | weekly summary to TPO Head / management (staff only; student nudges stay no-email per E1 rule) |
| Reports | Multi-campus group view | for university groups with several campuses |
| Platform | TPO mobile app (PWA) | Command Center, drives, approvals on the phone |
| Platform | White-label branding | college logo and colours; subdomain later (D10) |
| Platform | Privacy centre | student consent, data export, deletion requests, DPA records |
| Platform | Approvals inbox | one queue for exports, nudges, shortlists, break-glass |
| Platform | Saved views + Ctrl+K | every filter combination saveable and shareable inside the college |

---

## 2c. Wave 3: the features that make every TPO ask for it (v3, 2026-12-09)

Picked from what a placement cell actually does every week: Google Forms for every drive, Excel in each company's format, chasing students who "didn't see the notice", NAAC/NBA/NIRF tables at night, a placement brochure every year, and begging companies to visit.

### A. Kill the TPO's daily manual work
| Feature | What it replaces |
|---|---|
| **One-click apply** | students apply to a drive from their passport; company-specific extra questions only. No new Google Form per drive. |
| **Company-format exports** | each company wants its own Excel columns. Save a template per company once; the eligible list then exports in that format (with Head approval + watermark). |
| **Notice board with read receipts** | official notices in-app + push (+ WhatsApp when live); the TPO sees who opened and who acknowledged. Ends "I never saw it". |
| **Interview scheduler** | slots, panels, rooms or online links, reschedule requests, reminders, clash check with other drives. |
| **Pre-placement talk attendance** | QR attendance for PPTs and mandatory sessions; policy can require it before a student may sit the drive. |
| **Data-correction requests** | student flags a wrong CGPA/branch, Data Officer approves with proof; every change logged. |
| **Document vault** | marksheets, grade sheets, photo, ID, verified once by the college; companies get only what the student consents to. DigiLocker pull later (needs partner approval). |
| **Placement policy sign-off** | every student e-accepts the season's placement policy; debar/appeal workflow if rules are broken. |
| **Helpdesk with SLA** | student queries to the cell as tickets, not WhatsApp chaos; average reply time on the dashboard. |

### B. Management, accreditation, admissions
| Feature | Why management pays |
|---|---|
| **NBA SAR + AICTE + AISHE tables** | besides NAAC 5.2 and NIRF: NBA criterion 4 (placement, higher studies, entrepreneurship) and AISHE placement figures, generated from the same data. |
| **Placement Register** | the official season register (student, company, CTC, offer date, proof) in the format auditors ask for. |
| **Verified placement stats widget** | an embeddable card for the college website, "Verified by TiEEdu" with method and date; counts only offers with uploaded proof. Big for admissions. Wording rules in D17. |
| **Auto placement brochure** | the yearly brochure TPOs make by hand to invite companies: verified stats, branches, talent pools, past recruiters, generated as a PDF. |
| **Training vendor ROI** | colleges pay several training vendors; the before/after skill lift per vendor batch shows which one works (placement_vendor table already exists). |
| **Placement cell budget** | spend on drives, travel, hospitality, vendors; cost per offer. |
| **Mentor workload** | meetings logged per faculty mentor, students not met in 30 days. |

### C. For companies (so they come back every year)
| Feature | What the company gets |
|---|---|
| **Recruiter self-service** | the company logs in, sees only its consented shortlist, enters round results itself and books interview slots. Saves TPO data entry. Admin-verified recruiters only (E4 rule). |
| **Verified profile book** | instead of a stack of resumes: one PDF of verified passports of consenting students (not a resume builder, which the owner excluded earlier). |
| **Campus hiring report** | sent to the company after the drive: applied, appeared, pass rate per round, offer acceptance. Builds the relationship. |
| **Recruiter feedback** | company rates the batch and names skill gaps; feeds Company DNA and next year's training. |
| **Company visit logistics** | checklist for guest house, pickup, labs, rooms, catering, internet. |

### D. For small and tier-3 colleges (the biggest demand driver)
| Feature | Why it sells |
|---|---|
| **TiEEdu pool drives** | many companies never visit small colleges. TiEEdu hosts pool drives across several client colleges, using the exam portal for the online round. The TPO's message to management: "TiEEdu brings companies to us." Needs a TiEEdu corporate-relations person (D16). |
| **Off-campus opportunity feed** | curated jobs/internships matched to each passport; off-campus offers also tracked in the register. |
| **Company connect** | verified recruiters see anonymous, aggregate talent pools across the network and request a drive or pool drive; students stay anonymous until they accept (E4 rules). |
| **Hackathons and contests** | company-branded contests on exam.tieedu.in (E7 is built) as a hiring channel. |

### E. For students (so they use it daily, which keeps the data fresh)
| Feature | |
|---|---|
| **Career path chooser (Sem 1–2)** | interest survey + aptitude baseline, suggested tracks (service, product, data, core, govt, higher studies) |
| **Certificates auto-verify** | NPTEL / Coursera / TiEEdu verify links checked; verified certificates raise confidence, not level |
| **GD evaluator** | faculty score group discussions on a tablet with a rubric; feeds Communication |
| **Full mock drive day** | TiEEdu runs a complete simulated drive (test → GD → technical → HR) before the season |
| **Offer comparison** | CTC breakdown, bond, location, growth, with the scam checker |
| **Alumni first-year outcome** | placed seniors report joining and first-year role; proves placement quality, not just count |

### F. Trust features TPOs will quote
- **Data ownership certificate** in the contract: the college can export everything in one click and leave; we delete within 30 days and send proof.
- **Uptime and drive-day SLA**: 99.5% uptime, a drive-day hotline, status page.
- **Accessibility**: WCAG 2.2 AA, so differently-abled students are not left out (some universities ask for it).

### Top 8 to build first from this wave (recommendation)
1. One-click apply + company-format exports, the most hated manual work.
2. Notice board with read receipts.
3. Recruiter self-service with consented shortlists.
4. NBA/AISHE tables + Placement Register.
5. Auto placement brochure.
6. Training vendor ROI.
7. TiEEdu pool drives (as soon as there are 3+ client colleges in one region).
8. Verified placement stats widget.

They slot in as P4b (A + C, weeks 8–10) and P5b (B + D, weeks 10–13); the pilot date moves about 2 weeks if all 8 are in v1.

---

## 3. Skill taxonomy v1 (D3)

34 skills in 8 domains. Levels: 0 none · 1 basic · 2 working · 3 good (mass-recruiter ready) · 4 strong (product company ready) · 5 expert.

| Domain | Skills |
|---|---|
| Aptitude | Quantitative, Logical reasoning, Verbal ability, Data interpretation |
| Programming | C, C++, Java, Python, JavaScript |
| DSA | Arrays & strings, Linked lists/stacks/queues, Trees & graphs, DP & greedy, Problem solving speed |
| CS core | OOP, DBMS & SQL, Operating systems, Computer networks |
| Web | HTML/CSS, React/frontend frameworks, Node/backend APIs, Full-stack project |
| Data & AI | Excel/analytics, Statistics, Machine learning, Prompt/AI tools |
| Cloud & tools | Git, Linux, Cloud basics (AWS/Azure), DevOps basics, Testing/QA |
| Soft skills | Communication (spoken), Written English, Interview presence |

Level calculation (per skill):
- take verified attempts on tests tagged with this skill;
- weight by proctoring: L0 0.5, L1 0.8, L2+ 1.0;
- recency: half-life 180 days (a 2nd-year score fades by final year unless refreshed);
- level = banded weighted score; **confidence** = low / medium / high from number and freshness of attempts;
- a skill never goes above level 2 from self-declared evidence alone.

---

## 4. "Why not ready?" — the screen that sells

For any student × company the TPO and the student both see:

```
Infosys — Systems Engineer          Band: Almost ready (fit 78)
✓ Eligible  (CGPA 7.1 ≥ 6.0, 0 backlogs, gap 0)
✓ Quantitative      3 / needs 3
✓ Logical           3 / needs 3
✗ Verbal            2 / needs 3   → 6 lessons + 1 test (≈ 5 days)
✗ Pseudo-code/DSA   2 / needs 3   → Infosys pseudo-code set + mock
✓ Communication     3 / needs 2
Next Infosys drive: 14 Jan · Sprint starts 31 Dec
```

This is the product in one card. No other placement tool shows the gap in skill terms tied to a company and a date.

---

## 5. Company coverage — honest plan for "1000 companies"

- 1000 deep profiles cannot be written well in weeks. Coverage plan:
  - **Deep DNA (100)** — mass recruiters + top product/service companies that hire from tier-2/3 campuses (TCS, Infosys, Wipro, Accenture, Cognizant, Capgemini, HCL, Tech Mahindra, LTIMindtree, Deloitte, IBM, Mphasis, Hexaware, Persistent, Zoho, … ). These cover most campus offers. 22 exist; +78 in 8–10 weeks needs content writers (D6).
  - **Light DNA (up to 900+)** — eligibility + roles + required skills, filled from the company's JD. TiEEdu drafts (AI-assisted, human-checked, AI off by default per lib/ai.ts pattern), the college can also add one in 2 minutes.
  - Every college's own visit history adds more companies automatically.
- Each fact keeps a source and a checked date; stale facts (> 12 months) show "Re-check".

---

## 6. USPs — why a TPO must have it

1. **Verified Skill Passport** — skills proved on a proctored exam, not typed into a form. Competitor placement ERPs manage drives and resumes but do not measure skill; prep platforms train but do not run the TPO's drives. We do both, linked.
2. **Company-wise readiness with reasons** — "142 students are Ready for Infosys today; 61 are one skill away; here is the plan." Before the company even arrives.
3. **What-if cut-off simulator** — a negotiation tool for the TPO with recruiters.
4. **Drive Sprint** — shortlisted students get a company-specific plan, mocks and interview prep automatically; the TPO watches progress live.
5. **Interview Vault across campuses** — anonymised questions from every TiEEdu campus. A new client gets years of intel on day one. This grows with every college → hard to copy.
6. **Start in 2nd year** — readiness curve over 4–5 semesters, so final year is not a panic.
7. **NAAC / NIRF / management reports in one click** — saves the TPO days every cycle.
8. **Trust report** — we publish how accurate our predictions were. Nobody else does that.
9. **Outcome-linked pricing** (§12) — we put part of our fee at risk.
10. **Data stays the college's** — DPDP-aligned, exportable, deletable, audited (§9).

What really makes it hard to copy is not the screens (screens can be copied) but: the cross-campus Interview Vault, the calibrated readiness model (tuned on real drive outcomes), the exam portal integrity layer and the company content. Say this honestly; never claim "nobody can copy it".

---

## 7. Screens

### 7.1 TPO Head — "Command Center" (/tpo)
- Top line: season name, days to next drive, **Ready for ≥1 company: 62% (+4 this month)**, placed so far, offers, median CTC.
- **Next drives** strip: each drive card shows Eligible / Ready / Almost / sprint progress ring.
- **Branch × domain heatmap**: rows branches, columns skill domains, colour = average level. Click a cell → student list.
- **Readiness curve** by batch (2nd → final year).
- **Alerts**: "38 final-year students have no verified test in 90 days", "CSE-B verbal average dropped", "Accenture drive in 9 days: 22 Almost-ready students not started sprint".
- **Pending approvals**: exports, nudges, shortlists.

### 7.2 Students (/tpo/students)
Table-first workbench: search, filters (branch, batch, band for company X, skill ≥ level, CGPA range, backlogs, placed/unplaced, opted-out), saved views, column picker, bulk actions (add to pool, nudge, assign mentor). Row click → **side drawer** with the passport; full page on demand. Keyboard: `/` search, `j/k` move, `Enter` open.

### 7.3 Companies (/tpo/companies)
Library of DNA cards: logo, roles, CTC, cut-offs, rounds, **your campus: Ready / Almost / Eligible counts**, last visit, offers last 3 seasons. Company page: requirements, question intel, match list, what-if slider.

### 7.4 Drives (/tpo/drives) — Drive Room (M5): pipeline board Eligible → Registered → Round 1 → … → Offer.

### 7.5 Talent pools, Reports, Interview Vault, Settings (roles, mentors, integrations, data & privacy, audit log).

### 7.6 Student app (inside tieedu.in, "My placement")
Passport, **My companies** (Ready / Almost / Eligible with "Why"), gap plan with daily tasks, upcoming drives + countdown, sprint, debrief form, Interview Vault for their campus. No ranks with names; percentile band only (D12).

### 7.7 Mentor / Department Coordinator — same screens, scoped to their students.

### 7.8 Global search (Ctrl+K): any student, company, drive, report from anywhere.

---

## 8. UI system (research summary + choice)

What works for data-heavy admin tools (the pattern used by the best modern B2B products — Linear, Stripe Dashboard, Notion databases, Airtable):
- **Left rail + top bar**, content-first; no heavy hero banners inside the app.
- **Table-first with a side drawer** — TPOs live in lists; opening a student must not lose the list.
- **Command palette** (Ctrl+K) + keyboard shortcuts for power users; big clear buttons for occasional users.
- **Saved views** instead of re-applying filters.
- **Explain every number** — hover or "Why?" on every band and KPI, with its source.
- **Empty states that say what to do** ("Import academics to see eligibility") — never fake zeros (already the /tpo rule).
- **Mobile**: TPOs check on the phone between meetings → Command Center, drive cards and student drawer must work at 390 px; heavy tables become cards.

Visual choice (D11):
- Colours: TiEEdu deep teal `#0B4F4A` as the main ink/band, white surfaces, warm grey neutrals; logo orange `#F84109` only for the logo and one primary accent (logo colour never changes — standing rule). Band colours: Ready = green `#146C45`, Almost = amber `#B7791F`, Building = blue `#2563EB`, Not eligible = grey, with icons + text so colour-blind users are fine.
- Type (v2): **Geist** for the whole portal (Vercel's open-source face, OFL, crisp at 13–14 px, tabular numbers, 600 weight with -0.03em tracking for headings). Mukta Devanagari stays loaded only for Hindi text. Scale 12/13/14/16/20/24/32/40.
- Charts: **Apache ECharts** (animated line/area, funnel, heatmap, radar, sankey, scatter, gauge, fan-chart forecast). One teal series leads; logo orange marks the one thing that matters; band colours fixed. Every chart has a table view and a "Why?" source.
- Motion: count-up KPIs, chart entrance (1.1 s ease-out), smooth what-if updates (0.7 s), tab fade; all off under reduced-motion.
- Prototype of every main screen: brochure/placement-cloud/plan.html (artifact).
- Density switch: Comfortable / Compact (tables).
- Accessibility: WCAG 2.2 AA, focus rings, 44 px touch targets, charts have table view, reduced-motion.
- Dark mode via existing tokens.
- White-label: college logo + name top-left, "Powered by TiEEdu" footer (D10).

---

## 9. Security & privacy (no data leak)

Threats we design for: another college reading our data; a staff member mass-downloading phone numbers to sell; a student seeing others' records; a stolen TPO password; a bug that skips a permission check; insider at TiEEdu.

1. **Tenant isolation, two walls** — (a) every query scoped by `college_id` from the login grant (already the /tpo rule: tenant from login, never URL); (b) **Postgres Row-Level Security** policies on every `placement_*` table with `SET app.college_id` per request, so a forgotten WHERE still returns nothing. Automated cross-tenant tests in CI.
2. **Roles & least privilege** — §1 table; permission strings checked per route (`requirePlacementScope`, already built); coordinators/mentors scoped to branch/mentees at the query level.
3. **Strong sign-in for staff** — TOTP 2FA mandatory for TPO Head/Officer/Data Officer; 30-min idle timeout; device list with remote sign-out; optional campus IP allow-list.
4. **PII protection** — mobile, parent mobile, personal email, address encrypted at field level (AES-GCM, key outside DB); masked in UI (`98•••••312`); "Reveal" is logged.
5. **Export control** — bulk exports need TPO Head approval; every file watermarked (who, when, college); CSV formula-injection escaped; download links expire in 10 minutes; max rows per day per user.
6. **Anomaly alerts** — >150 profile views/hour or >3 exports/day by one account → alert to TPO Head + TiEEdu security, account auto-paused if extreme.
7. **Audit log** — append-only, hash-chained (exam portal pattern): views of named records, edits, exports, approvals, logins. TPO Head can read it.
8. **TiEEdu staff access** — break-glass only: TPO Head grants time-boxed access; every action logged and shown to the college.
9. **DPDP Act 2023 alignment** — college = Data Fiduciary, TiEEdu = Data Processor under a signed **Data Processing Agreement**; purpose limited to training & placement; student notice + consent for recruiter sharing and cross-campus Vault; student can download/correct their data; retention: deleted/anonymised N years after graduation (college sets N); breach notification process. Lawyer review before first contract.
10. **AI** — off by default; when on, no names/contacts sent to the model (ids only).
11. **App security** — rate limits, CSP, HSTS, input validation, dependency audit, no secrets in repo, encrypted backups + monthly restore drill, **external VAPT before first paid college**, security page + `security.txt` (exam portal already has this pattern).

---

## 10. Scale & load

Sizing target: 100 colleges × average 8,000 students = 800k students; 34 skills → ~27M skill-level rows; 1,000 companies.
- **Precompute** `student_skill_level` (one row per student × skill) and `company_match` (student × company band) — recomputed by a job queue on events (new score, new academics import, DNA change), not on every page view.
- Shortlist for a 20,000-student college = indexed read of `company_match`; target p95 < 300 ms.
- Heavy reports/PDFs generated in background, cached, emailed link.
- Indexes per (college_id, …); partition big tables by college when > 10M rows.
- Exam load stays on exam.tieedu.in (separate server).
- Stage A: current Contabo Postgres; Stage B (≥ 20 colleges): bigger DB server + read replica for reports; load test 2,000 concurrent staff/students before Stage B.

---

## 11. Data model additions (on top of placement_* tables)

| Table | Purpose |
|---|---|
| `skill` (global) | taxonomy: id, domain, name, level descriptors |
| `skill_evidence` | student, skill, source (exam attempt id / course / mentor), raw score, proctor level, date, status (pending/valid/void) |
| `student_skill_level` | derived level, confidence, last_evidence_at |
| `student_academic_term` | semester SGPA, backlogs per term |
| `student_profile_extra` | projects, links, certs, preferences, opt-out |
| `company_dna` (global) | eligibility JSON, roles, rounds, skill requirements, sources, checked_at |
| `college_company_override` | per-college cut-offs/notes |
| `company_match` | college, student, company, band, fit, reasons JSON, computed_at |
| `talent_pool` (+member) | saved searches / pools |
| `drive_candidate` | drive, student, stage, round results, consent |
| `sprint_plan` / `sprint_task` | drive sprint per student |
| `interview_debrief` | drive, student (hidden after moderation), rounds, questions, moderation status, share consent |
| `export_request` | who, what, approved_by, watermark id, expires_at |
| `pii_reveal_log` | who revealed which field of whom |

---

## 12. Selling it

### 12.1 Who buys
TPO Head = champion; Director/Registrar/VC = signs; budget = training & placement budget. Pitch to the TPO: "less Excel, fewer surprises on drive day, reports done for you". Pitch to management: "higher placement %, NAAC/NIRF numbers ready, cost per placement".

### 12.2 The placement claim (D4) — important
Do **not** sell "we guarantee 80–90% placement". Placement depends on how many companies visit, their cut-offs and the market; a promise we cannot control hurts trust, can be challenged as a misleading education claim, and one bad season kills the brand.

Sell this instead (measurable, in our control, still strong):
- **Readiness commitment**: "By the start of final year, at least 80% of eligible, active students will be Ready for at least one mass recruiter on your campus." (active = ≥ 75% sprint/plan completion, defined in the contract)
- **Outcome-linked fee**: if the placement rate of eligible, active students is below the target agreed for that campus (set from its last 3 seasons + improvement), X% of the next year's fee is credited (D4: suggest 20–25%).
- Publish the **trust report** each season.

### 12.3 Packages (starting proposal, D5 — validate with 3 TPOs before printing)

| Package | Contains | Suggested price |
|---|---|---|
| **Track** | Student 360, academics import, company library, match engine, drives, offers, reports | ₹299 / student / year |
| **Track + Test** | + Skill Census each semester + domain tests on exam portal (L1/L2), Interview Vault | ₹699 / student / year |
| **Placement Pro** | + all company packs, Drive Sprints, mock interviews, success manager, outcome-linked fee | ₹1,499 / student / year |
Minimum 300 students; 2nd-year cohorts at 40% off (lifetime value: 3 years). Pilot: one batch, one semester, at cost.

### 12.4 Sales motion
1. **Free Placement Readiness Audit** — we run a 60-min Skill Census for 200 final/pre-final students, and hand the TPO a report: "X% Ready for Infosys/TCS/Accenture today; top gaps." This is the hook.
2. Demo on a **demo tenant** with realistic synthetic data (no real student data in demos).
3. Pilot one batch for a semester.
4. Annual contract + DPA.
5. Reference: GLA (already a Campus Track client) — ask for a quote/case study only after results.

### 12.5 Trust kit (what the TPO receives)
Product deck · 2-page security & privacy sheet · DPA template · sample management report · sample student passport PDF · VAPT summary (after test) · onboarding timeline · support SLA (reply within 4 working hours, drive-day hotline).

### 12.5b ROI framing for the sales meeting
Extra placed = final-year students × assumed improvement; cost per extra placement = annual fee ÷ extra placed. The improvement is always the college's own assumption, never our promise (calculator in the artifact).

### 12.6 Onboarding a college (2 weeks)
Day 1 kick-off → Day 2–4 import students & academics → Day 5 company list mapped to DNA → Week 2 Skill Census in labs → Day 14 first Command Center review with TPO Head.

---

## 13. Build phases & timeline (from owner's go)

| Phase | Weeks | What | Done when |
|---|---|---|---|
| **P0 Decide** | 0–1 | §16 decisions, taxonomy sign-off, UI mock sign-off | owner says yes |
| **P1 Foundation** | 1–3 | RLS tenant walls, staff 2FA, new roles (coordinator/mentor), PII encryption + masking, audit for views, academics term import, student 360 page | cross-tenant tests pass; Student 360 shows real imported data |
| **P2 Skills** | 3–5 | taxonomy, skill tags on exam portal tests, evidence → level pipeline, passport skills section, student "My placement" | a test on exam portal moves a passport level |
| **P3 Companies + Match** | 4–7 | Company DNA (22 → 100 deep), college overrides, match engine + bands + Why, what-if, talent pools | shortlist for a 20k demo college < 300 ms |
| **P4 Drive Room** | 6–9 | drives pipeline, sprint plans, round results, offers, offer check | full drive run on demo tenant |
| **P5 Vault + Reports** | 8–10 | debriefs + moderation, campus wall, management/NAAC/NIRF PDFs, forecast, trust report | PDFs reviewed by a real TPO |
| **P6 Harden + Pilot** | 10–12 | load test, external VAPT, DPA, demo tenant, trust kit, pilot college onboarding | VAPT fixes closed; pilot live |
| **P7 Later** | 12+ | recruiter view with consent, WhatsApp (Meta templates), white-label domains, alumni | — |

Sales work runs in parallel from week 2 (audit test + deck + demo tenant).

Content work in parallel (not code): 78 company DNAs, domain test banks (Frontend, Backend, Full-stack, Data…), Skill Census papers — owner's team (D6).

---

## 14. KPIs we track for ourselves
Colleges live · students with ≥1 verified skill · % Ready for ≥1 company · sprint completion · band accuracy (predicted Ready → selected) · placement % change vs college's last 3 seasons · TPO weekly active · renewals.

## 15. Risks
- Content bottleneck (DNA + test banks) → biggest risk; start writers now.
- Colleges' academic data is messy → strong import validation (already a pattern), Data Officer role.
- Over-promising placement → §12.2 wording, trust report.
- Data leak → §9; VAPT before first paid college.
- Students gaming tests → proctor levels; census in labs at L3/L4.

## 16. Decisions (LOCKED 2026-12-09: owner said "saare decisions recommended wale hi rakho, build shuru karo" → every recommendation below is the decision; D6 writers and D9 pilot date still need names/dates from the owner)
- **D1** Product name (working: TiEEdu Placement Cloud).
- **D2** Build as upgrade of /tpo (recommended) — yes/no.
- **D3** Skill taxonomy v1 (§3) — approve/edit.
- **D4** Claim wording (§12.2) + % of fee at risk (suggest 20–25%).
- **D5** Package prices (§12.3).
- **D6** Who writes the 78 company DNAs + domain tests; deadline.
- **D7** Cross-campus Interview Vault: students opt-in by default ON with clear notice, or OFF? (recommend: ON for anonymous questions, OFF for name).
- **D8** Can department coordinators/mentors see individual students of their scope? (recommend yes, scoped).
- **D9** Pilot college + start date (GLA?).
- **D10** White-label: college subdomain now or later? (recommend later, P7).
- **D11** Portal font Geist everywhere (recommend yes, as in the prototype).
- **D12** Students see percentile band only, no named ranks (recommend yes).
- **D13** Recruiter CRM in the Track package (recommend yes: it is the TPO's daily tool).
- **D14** Placement policy defaults: one offer per student, one dream-offer upgrade allowed; college can change (recommend yes).
- **D15** TPO Copilot (AI): build it, keep OFF until API key + owner yes; ids only, never names (recommend yes).
- **D16** TiEEdu pool drives: hire/assign a corporate-relations person to bring companies (recommend yes, once 3+ colleges in a region).
- **D17** Verified stats widget wording: shows only offers with proof, method and date printed, never "100% placement" (recommend yes).
- **D18** Official notices to students by email too, or in-app + push + WhatsApp only? (E1 nudge rule says no email for nudges; notices are different. Recommend: email allowed for official drive notices only.)
- **D19** Wave 3 top 8 in v1 (pilot +2 weeks) or after pilot? (recommend: 1–4 in v1, 5–8 right after pilot).

## 17. Build log
Branch feat/placement-cloud in worktree D:/New folder (3)/TieEdu-placement (off origin/main 724a80f).

- **P1a (2026-12-09)** backend foundation:
  - db/placementCloudMigrate.ts: placement_academic_term, placement_student_extra (mentor, preferences, opt-out, links, projects), placement_view_log; RLS ENABLE+FORCE with policy on app.college_id ('*' = super admin); placementRlsStatus() reports when the DB role is superuser/BYPASSRLS (then the second wall is OFF, logged at boot and shown in /security/overview).
  - placement/tenant.ts withCollege() (transaction + set_config LOCAL).
  - placement/pii.ts AES-256-GCM (PLACEMENT_PII_KEY), masks; phones encrypted, emails stay plain because /student/link matches by email (still masked + reveal-logged). scripts/placementEncryptPii.ts backfill (dry run by default, --apply). GLA import CLI now encrypts phones.
  - placement/students.ts: scope (hod → grant.scopes.branches/department; faculty_mentor → student_extra.mentor_user_id; management none), workbench list (filters, sort, facets), Student 360, reveal (students.pii, logged), view alarm 150/h → placement_audit 'security', pause at 400/h (429), securityOverview.
  - placement/academics.ts: CSV/tab paste or rows → preview (no writes) → commit (clean or skip_invalid), upsert, audited.
  - New permission placement.students.read (not management).
  - routes/placementCloud.routes.ts at /api/placement: GET /students, GET /students/:roll, POST /students/:roll/reveal, POST /academics/preview|commit, GET /security/overview.
- **P1b (2026-12-09)** staff 2FA: placement/totp.ts (copied from exam), placement/twofa.ts, table placement_staff_2fa; roles super_admin/tpo_head/tpo_officer/data_officer need it; requirePlacementScope answers 403 {code:'placement_2fa_required'} without the step-up cookie tieedu_p2fa (path /api/placement, sliding 30 min, 12 h absolute); /me not gated; routes /2fa/status|setup|enable|verify|signout; 8 recovery codes (hashed, single use); lock 15 min after 5 wrong; PLACEMENT_2FA=off for local demos only.
- Tests: scripts/placement-cloud.test.ts (13, PGlite incl. RLS as a non-superuser role) in npm run test:placement (31+18+13 pass). Backend tsc clean.
- **P1c (2026-12-09)** frontend: /tpo rebuilt as Placement Cloud (Geist vendored in src/styles/fonts/geist, OFL; components/pc/pc.module.css light+dark; grouped left rail, Ctrl+K student search, mobile strip). Pages: /tpo Command Center (real season numbers: rates, branch, company, CGPA bands, offers by month, "worth a call" names only for student-access roles, data health) via GET /api/placement/overview; /tpo/students workbench (URL = saved view, facets, sort, paging, side drawer); /tpo/students/[roll] Student 360 (semester chart, masked contacts with logged Reveal, offers, timeline); /tpo/imports (paste/CSV → check → load); /tpo/security (walls, viewers, alarms). 2FA: TwofaBoundary inside RequirePlacement (above page code, so no page fetches before 2FA), TwoFactorGate (QR, recovery codes, recovery login).
- Visual check: local demo D:/New folder (3)/pc-demo/start.js (backend + PGlite on 5066, 160 sample students, FRESH=1 resets) + next dev 3066; Playwright flow D:/New folder (3)/exam-check/shot-tpo.mjs (UI login → 2FA enrol with real TOTP → all pages, phone 400px, dark) → 0 console errors, no sideways scroll.
- **P2 Skills (2026-12-09)**: placement/skills.ts taxonomy (34 skills / 8 domains; the plan's "36" was a miscount), mapping from tieedu.in skill-test slugs and company-mock/DSA sections, level rules (proctored 1.0 vs practice 0.5, half-life 180 d, drop after 540 d, practice-only max Good, Expert needs 2 proctored, flagged held, one vote per skill per attempt). Tables placement_skill_evidence + placement_skill_level (RLS). placement/skillSync.ts: roster → account by placement_student_link then email, full rebuild per college in one transaction, every 30 min (PLACEMENT_SKILL_SYNC_MIN, 0 = off) + "Update now". APIs: /skills/taxonomy, /skills/summary, POST /skills/sync, /students?skill=&min_level=&sort=skill, Student 360 skills, /student/skills (student's own levels + next tests). UI: /tpo/skills (coverage, branch × domain heatmap, per-skill distribution with links to Good+ lists, rules), Student 360 Verified skills + evidence table, workbench skill filter/column, Command Center Skill Passport card, tieedu.in /skill-test/skill-passport "Placement levels" (also fixed that page showing "Sign in required" on a direct visit). Tests: scripts/placement-skills.test.ts (5). Demo sync: 110 linked, 566 attempts → 682 evidence → 508 levels in ~160 ms.
- Known limit: TiEEdu Exam results do not carry their proctoring level (L1–L4); every Exam result counts as proctored (1.0). Add the level to the bridge payload in P3/P4 if L1 vs L3 should weigh differently.
- **tpo.tieedu.in (2026-12-09, owner's rule: the portal's address is tpo.tieedu.in)**: frontend/src/middleware.ts (tpo host: / → /tpo, /x → /tpo/x, /tpo/x → 308 /x, other site pages 404, robots.txt disallow, X-Robots-Tag noindex; on tieedu.in, /tpo/* → 308 to the portal only when NEXT_PUBLIC_TPO_PORTAL_URL is set at build), lib/tpoHost.ts (router.push/replace/Link keep "/tpo" out of the address bar on the tpo host; installed during render in _app; mainSiteUrl() for links that leave the portal), no service worker on the tpo host, TPO login footer now English ("Are you a student? Sign in to TiEEdu") and points at tieedu.in, invite_url uses PLACEMENT_PORTAL_URL when set. Session on tpo.tieedu.in is separate from tieedu.in (host-only cookies), so staff sign in there once. Server: ops/tpo/setup-tpo-host.sh (finds the main site's Next upstream, adds the nginx block with Host intact + security headers, certbot, SET_ENV=1 adds PLACEMENT_PORTAL_URL / NEXT_PUBLIC_TPO_PORTAL_URL, then rebuild). Checked locally as tpo.localhost:3066: every page clean URL, full profile + reload + back, old /tpo link redirect, /courses 404, sign-out.
- Owner steps for tpo.tieedu.in: (1) Cloudflare A record tpo → 169.58.36.73, DNS only; (2) deploy this branch; (3) sudo CERT_EMAIL=… bash ops/tpo/setup-tpo-host.sh; (4) open https://tpo.tieedu.in/login; (5) sudo SET_ENV=1 bash ops/tpo/setup-tpo-host.sh + rebuild; (6) if Google sign-in is used on the TPO login, add https://tpo.tieedu.in to the Google client's authorised origins.
- **P3 Company DNA + match (2026-12-09)**: data/companyDna2026.ts (20 companies from the 22 profiles; Wipro iOS track and one other not a company programme; eligibility numbers read from each profile's text, text kept in source_text; "set per drive" = null; skill needs = TiEEdu DRAFT from the test patterns, status 'draft' until the content team reviews, D6). Tables placement_company_dna (global, seeded on boot, rows with edited_by are never overwritten) + placement_company_campus (RLS: visits flag + campus cut-offs that win field by field). placement/match.ts: eligibility (unknown facts never fail), branch families (cs/circuit/mech/civil), 'lang' = best of C/C++/Java/Python, bands ready/almost/building/not_started/not_eligible, gaps sorted must-first. placement/companies.ts: facts cached 2 min per college (cleared by skill sync and results import), library counts, detail with what-if (?min_cgpa&max_backlogs, nothing saved), requirement coverage, not-eligible reasons, named lists only with students.read inside scope, campus rules PUT (companies.write, audited), Student 360 company matches. UI: /tpo/companies (library: search, filters, visits badge, band bars), /tpo/companies/[id] (bands, what-if slider + save as campus cut-off, what the company tests vs campus coverage, published vs campus rules with source text, students by band with Why), Student 360 Companies card, nav item. Tests: scripts/placement-companies.test.ts (6). Checked on tpo.localhost: 20 cards, what-if +9 eligible at 5.5, phone 400 px no sideways scroll.
- **P4a Drive Room (2026-12-09)**: tables pc_drive, pc_drive_candidate, pc_policy (all RLS). placement/policy.ts (D14 defaults: one offer, 1 dream upgrade, dream = max(6 LPA, 1.5 × best offer), a no-show sits out 1 drive; seasonOf()). placement/drives.ts: create from the DNA library (campus cut-offs + optional drive cut-off; rounds from the company profile) or custom; every pool student matched once, not-eligible left out, band/fit at start stored, policy decided BEFORE the drive row exists; register/decline/absent/withdraw/reset by pasted roll lists (policy-held skipped unless override, audited); round N cleared + "everyone else out"; offers → placement_offer (company row found or created, season row ensured) so Command Center, 360 and the next drive's policy see them; status open/closed/done/cancelled. Detail: pipeline, sprint (moved up a band since creation, start vs now bands, top gaps with the test to assign), students start→now with reason. Routes under /api/placement/drive-room (not /drives: that is the older Mock drives). UI /tpo/drive-room (+ New drive form, policy card) and /tpo/drive-room/[id]. Tests: scripts/placement-drives.test.ts. Browser: Infosys drive, 12 registered, 8 cleared round 1 / 4 out, 4 offers, Command Center offers 52→56.
- **P4b (2026-12-09)**: tables pc_notice, pc_notice_read, pc_export, pc_export_template (RLS). placement/driveExtras.ts: student identity = placement_student_link, else a UNIQUE email match on the roster; /api/placement/student/drives (my drives, band now, sprint tasks linking to /skill-test/<slug>, /mock-interview, /english-coach, notices for my audience), respond (apply / not interested; refuses closed drive, past register-by, policy hold with its reason, recorded result), notice read/ack (only inside the notice's audience; ack never cleared). TPO: notices to eligible/registered/shortlisted with read + acknowledged counts and names of who has not read (scope applies); company-format export: columns remembered per company, contact columns need students.pii for asker and approver, TPO Head (nudges.approve) approves, a Head's own request is approved at once, only the asker downloads, 10-minute link, watermark lines (asked by, approved by, IST time, ref, purpose), CSV formula injection neutralised, mobile decrypted, download logged in placement_view_log. UI: drive page Notices + "List for the company" cards, Drive Room approvals box for the Head, student page tieedu.in/placement/drives (linked from the Skill Passport "Placement levels"). Tests: scripts/placement-drive-extras.test.ts. Browser: notice to 86, CSV with watermark, student applied + acknowledged, receipts Read 1/86, Acknowledged 1.
- **P5a analytics (2026-12-09)**: placement/analytics.ts. Accreditation sheets from the college's own records (cohort = students with a season row; a past season without rows is "Not recorded", never guessed): NAAC 5.2.1/5.2.2 (5.2.3 not recorded), NBA SAR 4.6 index (X+Y+Z)/N, NIRF 3 graduating years with median salary of placed students' best offer, AISHE placed by gender, branch table with groups under 5 folded, recruiters; higher studies / entrepreneurship from opt-out reasons; CSV per table (aggregates, no approval). Placement Register (named; audit.read + students.read; download logged). Forecast: 90% range = placed now + Σ p(best band) ± 1.645·sd, p from this college's own drive outcomes (trust report) once ≥10 decided per band, else starting estimates (ready 50%, almost 30%, building 12%, not started 5%); basis = companies that visit (else mass recruiters). Early warning (from 3rd semester): no verified skill 30, live backlogs 20, CGPA < 6 20, not eligible for any visiting recruiter 25, not almost-ready 15, no test in 4 months 15, SGPA fall ≥0.7 10, missed drive 10; high ≥50, medium ≥30. UI: /tpo/accreditation (season switch, print/PDF via print CSS, CSV per table, register), /tpo/early-warning, Command Center forecast card with trust report. Tests: scripts/placement-analytics.test.ts.
- **P5b Interview Vault (2026-12-09)**: table pc_debrief (RLS; one per student per drive). placement/vault.ts: student shares per-round questions + difficulty + tip + result (only for drives they registered for, or any company), emails/phone numbers redacted on save, editable while pending; college moderation (interviews.write) → campus wall (name only if the student allowed); D7 network sharing = student did not opt out + college nominates + TiEEdu platform admin ('*') approves, anonymous (company/role/rounds/tips only). askedFor() merges campus + approved network questions (deduplicated) for the company page ("What X asked") and the student's drive card. UI: /tpo/vault (review queue, campus wall by company, TiEEdu network approvals for the platform admin), company page card, student share form + list on tieedu.in/placement/drives. Tests: scripts/placement-vault.test.ts. Browser: shared → number redacted → approved → 4 questions on the company page and the student's card.
- PHASE 5 COMPLETE. Next P6: harden + pilot (load test, external VAPT, DPA, demo tenant, trust kit, pilot college) and the deferred wave-3 items (recruiter self-service, auto placement brochure, training vendor ROI, pool drives, verified stats widget).
- Owner/server TODO before go-live: set PLACEMENT_PII_KEY (+ run backfill --apply), connect the app as a non-superuser DB role so RLS is effective, keep PLACEMENT_2FA unset (on).
- **P6a scale (2026-12-09)**: scripts/placement-scale.ts [N] builds one college on PGlite with the real migrations (N students, 6 semester rows each, ~8 skill levels each, 25% with offers) and times each screen against a budget. At 20,000 students (PGlite, single-threaded WASM, so a real server is faster): students list 75–667 ms, Student 360 33 ms, company library cold 1.4 s, shortlist warm 93 ms, what-if 104 ms, create drive 468 ms, drive detail 389 ms, Command Center 631 ms, skills summary 1.4 s, forecast 668 ms, early warning 1.2 s, accreditation 418 ms. All within budget; no index changes needed.
- **P6a security probe (2026-12-09)**: scripts/placement-probe.test.ts (in test:placement) runs the real router over HTTP (express + PGlite) with two colleges and every role: no token / forged / alg none / unknown user / non-staff; Head without 2FA and with a forged step-up cookie; x-college-id and ?college= swaps; another college's ids on students, reveal, drive, candidates, rounds, offers, status, notices, exports (decide/download), vault moderation, network approval; college_id in a body ignored; CSE HoD vs ECE student, mentor vs non-mentee, management no names / no register; export download only by the asker; student vs other college's drive, notice, debrief; SQL in sort/filter/ids. Found one: GET /drive-room/:id/notices for another college's drive answered 200 with an empty list (no data, but it confirmed nothing either way); now 404 like an unknown id. ops/tpo/SECURITY_PENTEST_SCOPE.md: brief for the external VAPT firm (targets, staging accounts for two colleges, focus areas, known design choices, what we already test).
- **P6a sample college (2026-12-09)**: scripts/placementDemoTenant.ts for sales demos: dry run unless --confirm; slug must start with "sample-" (only those can be removed, --remove deletes every placement_*/pc_* row of that college); 3 batches (graduated 2025-26, final year 2026-27, third year) × --students (default 480), semester results with some dips, skill levels, offers, opt-outs, 6 visiting companies, one open Accenture drive with registrations and a notice; synthetic names, emails at students.example.org, phones 00000xxxxx only when PLACEMENT_PII_KEY is set; no accounts, no email. Skill sync now skips "sample-" colleges (DEMO_SLUG_PREFIX in skillSync.ts) so the made-up levels stay. Test scripts/placement-sample.test.ts.
- **P6b proof, public record, brochure, vendor ROI (2026-12-09)**: placement_offer gains verified_at/verified_by/proof; Drive Room offers are verified at entry ("Drive Room result list"), every other offer needs an officer to record what they checked (offers.write). placement/proof.ts: verifiedStats counts only checked offers (seeking = cohort minus opt-outs without an offer; branches under 5 folded; salary figures need 5 checked salaries); the TPO Head (nudges.approve) publishes a frozen snapshot per season (pc_stats_publish, RLS) only with 30+ seeking and at least one checked offer; take down any time. Public, no sign-in: GET /api/placement/public/stats/:slug and /badge.svg (static SVG, no script, CORP cross-origin) for the college's own website; tieedu.in/placement-record/<slug> shows the snapshots with counts beside every rate and a "how these numbers are made" box ("past placements do not promise future ones"). Recruiter brochure: brochureData (batch by branch and CGPA band, no-backlog share, Good+ verified skills per domain, last season from checked offers, recruiters = checked-offer companies + visiting DNA) + pc_college_profile (intro, highlights, contact; settings.write); printable /tpo/brochure. placement/vendors.ts: vendors (settings.write; fees only with impact.read), programmes and members (training.write; a vendor_trainer only their own scopes.vendor_id), ROI (impact.read): members' checked-test scores before vs after joining (needs 5 with both), placement vs the same CGPA band outside the programme ("expected"), cost per member / per placed / per placement above expected, labelled as a link, not proof. UI: /tpo/offers, /tpo/stats (publish, badge code), /tpo/brochure, /tpo/training; rail items. Tests: scripts/placement-proof.test.ts. Browser (exam-check/shot-p6b.mjs): 52 offers checked → published 52 of 155 → public page + badge → brochure edit/print → vendor + programme + 40 members → ROI; phone 390/400 px no sideways scroll; 0 errors.
- **P6c recruiter self-service + pool drives (2026-12-09)**: placement/recruiterPortal.ts. A college (drives.write) gives a TiEEdu-verified recruiter (db.recruiters status approved; independent of the talent-search switch) access to one drive (pc_drive_recruiter, RLS). Registered students answer "share my profile with <company>?" on their drive card (pc_drive_candidate.share_consent; no answer = no; "no" drops any slot). The recruiter (tieedu.in/recruiter/drives, linked from /recruiters) sees only consenting students: name, college email, branch, CGPA, up to 8 verified skill levels with proctored marks, never phone; each list view goes to placement_view_log as recruiter:<id>. They mark rounds (reject-rest touches consenting students only), record offers (verified, proof "Entered by verified recruiter"), open interview slots (pc_slot; students book one per drive, capacity enforced, pc_slot_booking) and leave feedback (1–5 + skill gaps from the taxonomy + note; pc_recruiter_feedback) shown on the TPO drive page. Removing the recruiter or a TiEEdu suspension cuts access at once. placement/pools.ts: platform admin ('*') creates a pool (pc_pool, global) for one DNA programme and invites 2+ colleges (pc_pool_college, RLS); each TPO joins (a normal drive in their college with their cut-offs/policy, pc_drive.pool_id; the pool's recruiter, if any, gets access) or declines; the admin sees totals per college only (eligible, registered, shared, selected). UI: Recruiter access card on /tpo/drive-room/[id], /tpo/pool (invitations + admin), student consent + slot picker on /placement/drives, /recruiter/drives + [id]. Tests: scripts/placement-recruiter.test.ts. Browser (exam-check/shot-p6c.mjs + pc-demo/add-recruiter.js): attach Infosys recruiter → student shares → recruiter sees 1 of 2 registered, opens 6 slots, clears round 1, rates 4/5 → student books slot → TPO sees 1 agreed, slot 1/1, feedback; phones no sideways scroll; 0 errors. Pool creation UI is for the platform admin and was checked by tests only (the demo has one college).
- **P6 trust kit (2026-12-09)**: ops/tpo/SECURITY_SHEET.md (one-page answers for college management/IT; hosting location, backup schedule, breach timeline and security contact marked [to confirm]; no certification claims), ops/tpo/DPA_TEMPLATE_DRAFT.md (DRAFT for counsel: college = Data Fiduciary, TiEEdu = Processor; purpose, data list, recruiter and cross-campus rules, breach notice, rights help, end-of-contract export + delete; automatic retention marked as not built; Annex C student notice), ops/tpo/ONBOARDING_PLAN.md (8-week pilot with exit checks, production checklist, support terms, no placement-rate promise). Offboarding tool to make the DPA's return-and-delete true: placement/collegeData.ts (tables found from information_schema: every placement_*/pc_* table with college_id) + scripts/placementCollegeData.ts (--export file [--decrypt]; --delete only with --confirm-slug and after the export file is written in the same run). Sample-college removal now uses it; placement-sample.test.ts checks the export (all tables, phones encrypted unless --decrypt, no other college).
- Gaps still open (say so to colleges): external VAPT, backup cron, hosting location statement. (Retention is Head-run anonymisation, not automatic.)
- **P6 data rights (2026-12-09)**: placement/dataRights.ts. Students: GET /student/my-data (every placement_*/pc_* row with their roll in their college, phones decrypted for them, view counts by kind, their correction requests) and POST /student/corrections (16 fields, max 5 open). College: /corrections list (scope: HoD branches, mentor mentees, management none) and decide (imports.write; a reason is needed to keep a record as is; audited). Retention: pc_policy.retention_years (settings.write, 1–30); /retention shows each season, keep-until and due; the TPO Head (nudges.approve) anonymises a due batch only by typing the season again: name → 'Former student', contacts/district null, links/view log/evidence/corrections deleted, extra cleared, debrief names hidden, then roll_no → 'ANON-' + md5(random salt + roll) in every table with roll_no (same code across tables), audited; accreditation counts unchanged (tested). UI: 'Your placement data' card on tieedu.in/placement/drives (download JSON, report a mistake, see replies), /tpo/data-rights (requests queue + retention). Tests: scripts/placement-datarights.test.ts. Browser (exam-check/shot-rights.mjs): download with own phone, CGPA request → TPO 'Mark as fixed' with reply → student sees reply; retention 5 years saved; phones no sideways scroll; 0 errors.
