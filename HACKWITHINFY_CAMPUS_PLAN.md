# Company Readiness Programme: Detailed Plan (first programme: HackWithInfy)

Written 2026-12-10. Status: **plan only, no code yet**. Section 15 lists the decisions the owner needs to make.

---

## 1. The goal in one line

We sign a season contract with a college. For about 12 weeks we train its eligible students for HackWithInfy with our 3T method (Plan · Train · Test · Track). The college TPO sees every student's progress live on **tpo.tieedu.in**. TiEEdu runs every college from one **Network Control** dashboard.

**What we promise colleges:** measurable readiness, not selections. For example: "X% of your cohort can fully solve 2 of 3 HackWithInfy-level problems in 3 hours by Round 1". We never promise placements or selections. Infosys decides who is selected, and we must not say anything that implies we can influence it.

---

## 2. The timeline (this sets everything)

| When | What happens | Who it applies to |
|---|---|---|
| Now (Dec 2026) | Sign colleges, run the diagnostic | **2028 batch** (now in 3rd year), the main target |
| ~Feb 2027 | HackWithInfy registration opens (it opened on 6 Feb in both 2025 and 2026) | Every eligible student must register |
| ~Early Mar 2027 | Round 1: online coding, 3 problems in 3 hours | |
| ~Apr 2027 | Round 2 / interviews for those who qualify | Qualifiers only |
| Jun 2027 onward | Season 2: a long programme (~9 months) | 2029 batch (now in 2nd year) |

These dates come from past seasons. Re-check them on infosys.com/careers/hackwithinfy as soon as the 2027 notice is out. Section 14 covers what changes if the dates move.

**What this means for us:** from today there are about **12 weeks to Round 1**. Season 1 is therefore a **sprint**. The full engine (Section 11) must be ready within 3 weeks, and sales must start now with a pilot.

---

## 3. What already exists (reuse it, don't rebuild)

| Need | What already exists | State |
|---|---|---|
| TPO dashboard | **tpo.tieedu.in** in readiness mode (`lib/tpoModules.ts`) with HackWithInfy as the default focus company. Includes bands, what to train next, a by-branch view and the students closest to ready | Live; readiness mode commit 9bae742 is on local main |
| Student records, imports, 2FA, PII encryption | Placement Cloud P1 (Student 360, Imports, Security) | Live |
| Skill evidence, L1–L4 levels | Skill Passport P2 (34 skills, sync every 30 min) | Live |
| HackWithInfy company data | `companyProfiles2026.ts` (slug `infosys-hackwithinfy`) + `companyDna2026.ts` (skill needs are **my draft**) | Needs review by the content team |
| Proctored coding contests | **exam.tieedu.in**: judge (`exam/api/src/runner/judge.ts`), contest rules, rescoring, VPN lock, Telegram alerts | Live |
| Practice code runner | `backend/src/lib/codeRunner.ts` (Piston) on tieedu.in | Live (needs the output-limit script) |
| Batches, trainers, attendance, marks | Campus Track (/track) | Live, but a separate portal |
| Courses, lessons | Course Library | Live |
| Interview prep | /mock-interview + Infosys interview prep (20 technical + 12 HR questions) | Live |
| Platform-admin powers across colleges | Pool drives and Vault network approval (`'*'` admin) | Live, but only a small part |

**Conclusion:** about 70% of the platform is already built. What's missing is (a) the **HackWithInfy-specific content**, (b) the **season programme object** that ties a college + HackWithInfy + a season + a cohort together, (c) the **HackWithInfy readiness score**, and (d) the **Network Control** console.

---

## 4. The offer to colleges (what they buy)

### 4.1 Product name
**"TiEEdu HackWithInfy Readiness Programme"**. Always say "prepares students for HackWithInfy". Never say "official", "partner" or "certified by Infosys", and don't use the Infosys logo as if we were partners. Every page and brochure carries a footer: *"HackWithInfy is a programme of Infosys Ltd. TiEEdu is not affiliated with Infosys."*

### 4.2 Packages (recommendation; the owner sets the prices, D1)

| Package | What the college gets | Fits |
|---|---|---|
| **Self-run** | Platform + content + weekly mock contests + TPO dashboard. College faculty teach | Colleges with strong CS faculty |
| **Hybrid** (recommended) | Everything in Self-run + 2 live TiEEdu classes a week (online) + a train-the-trainer session for faculty + daily doubt support | Most colleges |
| **Full delivery** | Everything in Hybrid + a TiEEdu trainer on campus for the bootcamp weeks | Large colleges with budget |

Pricing model (recommended): **per student, per season**, with a minimum cohort (for example 100 students). Section 15, D1, has the options.

### 4.3 The contract covers
- Season dates, cohort size, package, fee and payment milestones (50% on signing, 50% at week 6).
- **Readiness commitment:** if the cohort's measured readiness does not reach the agreed target, part of the fee (for example 20%) comes back as credit for the next season. This is the same model as the Placement Cloud plan, and it is not a placement guarantee.
- Data: the college owns its student data. The DPA template already exists at `ops/tpo/DPA_TEMPLATE_DRAFT.md`, and a lawyer must review it.
- College duties: a lab slot each week for mock contests, one faculty coordinator, a student list within 3 days of signing.

---

## 5. The 3T method for HackWithInfy

HackWithInfy Round 1 is pure problem solving: **3 problems (easy, medium, hard) in 3 hours, with partial scoring on test cases**. Our whole method is built around one measurable skill: **solving problems fully under contest conditions**.

### 5.1 PLAN: every student gets a personal route

1. **Diagnostic contest (Week 0).** A 2-hour proctored contest on exam.tieedu.in with 4 problems of increasing difficulty and 15 MCQs on concepts (complexity, recursion, DP basics).
2. **Tier assignment.** The diagnostic result places every student in a tier:

   | Tier | Who | Target in Round 1 | Track |
   |---|---|---|---|
   | **A: Power** | Solves 2+ diagnostic problems | Fully solve 2–3 problems (Power Programmer / Specialist route) | Advanced: DP optimisation, graphs, segment trees |
   | **B: Core** | Solves 1, partial on the 2nd | Fully solve 2 (DSE route) | Full syllabus at normal depth |
   | **C: Foundation** | Partial or nothing | Fully solve 1 + partial (SE route) | Language + patterns first, then the syllabus |

3. **Personal plan page** (tieedu.in/hwi): a daily countdown to Round 1 (the existing countdown with the red cross), this week's topics, a daily problem quota (A: 5/day, B: 4/day, C: 3/day), and the next mock date.
4. **Re-tiering every 3 weeks** based on mock results, so students can move up.
5. **Registration check.** In February every student marks "I have registered" and uploads a screenshot. The TPO sees who hasn't registered. A student who never registers can't qualify, so this matters more than it seems.

### 5.2 TRAIN: a 12-week syllabus

Weekly rhythm: **2 live classes (90 min) + 1 lab session + about 25 practice problems + a Sunday mock**. Each topic gets: a short lesson → 3 solved examples → a graded problem set (easy → hard) → an editorial with video.

| Week | Topics | Tier A extra |
|---|---|---|
| 0 | Onboarding, diagnostic contest, contest-platform practice | — |
| 1 | Complexity, arrays, prefix sums, hashing | Difference arrays |
| 2 | Sorting, two pointers, sliding window, binary search (incl. on the answer) | Ternary search |
| 3 | Strings, recursion, backtracking | String hashing, KMP |
| 4 | **Greedy** (heavily tested in HackWithInfy), intervals, heaps | Exchange arguments, proofs |
| 5 | **DP 1:** 1D, knapsack, LIS, subsequences | DP on strings |
| 6 | **DP 2:** grids, interval DP, intro to bitmask DP | Digit DP, DP optimisation |
| 7 | Graphs: BFS/DFS, components, topological sort, DSU | Bridges, SCC |
| 8 | Shortest paths, MST, trees (tree DP basics) | LCA, re-rooting |
| 9 | Number theory: modular arithmetic, sieve, nCr mod p, bit manipulation | Matrix exponentiation |
| 10 | Tier A: segment tree / BIT. Tiers B and C: greedy + DP revision clinic | Lazy propagation |
| 11 | 2 full mock contests + **partial-scoring strategy** (when to brute-force for points) | — |
| 12 | Grand mock, test-day plan, light revision | — |

Teaching rules:
- **Language:** C++ is recommended for tiers A and B; Java and Python are allowed. A Week-0 "language crash" pack covers STL / Collections and fast I/O.
- **Contest skills are taught too:** reading constraints → choosing the complexity, writing brute force first for partial points, testing edge cases, managing the 3 hours (read all 3 problems, solve the easiest first).
- **Doubt support:** a doubt queue per college. A trainer answers within 12 hours, and repeated doubts become new mini-lessons.
- **After Round 1 (April):** a 2-week interview sprint for qualifiers using the existing Infosys interview prep + /mock-interview, with live mock interviews for tier A.

### 5.3 TEST: measured every week, under real conditions

| Test | When | Format | Where |
|---|---|---|---|
| Diagnostic | Week 0 | 4 problems + 15 MCQs, 2 h | exam.tieedu.in (proctored) |
| Topic quiz | End of each topic | 2 problems, 45 min, auto-graded | tieedu.in (codeRunner) |
| **Sunday mock** | Weeks 1–10 | **3 problems, 3 hours, partial scoring**, same as Round 1 | exam.tieedu.in (proctored) |
| Full mocks | Week 11 (×2) | Round 1 replica | exam.tieedu.in |
| **Grand mock** | Week 12 | Round 1 replica, the same time for every college | exam.tieedu.in |

Rules:
- **All problems are original** ("HackWithInfy-style"). Never copy past Infosys problems word for word: copyright risk and leaks.
- Every mock has hidden test cases with **subtask scoring** (for example 30% / 60% / 100% points), the same as real partial scoring.
- **Network leaderboard:** students see their rank across all colleges. Other colleges' names are hidden, and only rank and percentile are shown.
- An editorial video comes out every Monday after the mock. Students see exactly which test cases failed.
- Integrity: exam.tieedu.in proctoring (tab switching, VPN lock) + a plagiarism check that compares code across all submissions in a contest. Flagged cases go to manual review; nothing is decided automatically.

### 5.4 TRACK: one number everyone understands

**HackWithInfy Readiness Score (0–100)**, updated after every mock:

| Part | Weight | How it's measured |
|---|---|---|
| Contest performance | **45%** | Average of the best 2 of the last 3 mocks (score out of 3 problems) |
| Topic mastery | **25%** | Share of the 10 syllabus topics where the student cleared the topic quiz |
| Consistency | **15%** | Days with ≥3 problems solved in the last 21 days |
| Speed and accuracy | **15%** | Time to the first full solve + first-attempt accept rate |

**Bands** (linked to the HackWithInfy role routes):

| Band | Score | Meaning |
|---|---|---|
| **Power-ready** | 80+ | Regularly solves 2–3 problems fully |
| **DSE-ready** | 60–79 | Solves 2 fully |
| **SE-ready** | 40–59 | 1 full + partial |
| **Building** | < 40 | Needs the foundation track |

The weights are a starting guess. After Season 1 we compare the scores with real Round 1 outcomes (students tell us their result) and recalibrate. That calibration over many campuses becomes our moat.

**Alerts (early warning):** no practice for 5 days, a missed mock, a score drop of 15+ points, or not registered by the deadline. The student gets a nudge first. If it continues, the student appears on the TPO's "needs attention" list. TPO Head rules from [college-nudges rules] still apply (the Head approves nudges, reports show aggregates only).

---

## 6. College TPO dashboard (tpo.tieedu.in): what to add

It's already live in readiness mode. Add a **HackWithInfy programme page**:

1. **Season header:** days to Round 1, the week of the syllabus, the cohort size, and the share of students registered on the HackWithInfy portal.
2. **Readiness funnel:** how many students are in each band now vs. 3 weeks ago, with the target line from the contract.
3. **Cohort table:** every student with tier, score, band, last mock, practice streak, attendance and registered yes/no. Filter by branch, section or tier. Clicking a row opens Student 360 (already built).
4. **Mock results:** score distribution for every Sunday mock, which problem stopped most students, and the college's percentile vs. the network average (anonymous).
5. **Topic heatmap:** topic × section, coloured by mastery, so the TPO knows what to ask faculty to revise.
6. **Needs attention:** the alert list from 5.4, with a "send a nudge" button (the Head approves).
7. **Attendance:** live classes + lab slots. The Programme Head uploads attendance as CSV, the same rule as Campus Track.
8. **Weekly report:** a PDF + email every Monday at 9 AM for the TPO and the principal: one page, aggregates only, ready to forward to management.
9. **Season-end report:** for NAAC/NBA files. The accreditation pages already exist.

The TPO **can't** see other colleges' names or data, can't edit scores, and can't see the code students wrote. (D8 is about the last one.)

---

## 7. TiEEdu Network Control (our master dashboard)

A new section for the platform admin (`'*'`) on tpo.tieedu.in → **/tpo/network**. Only TiEEdu super admins can open it, with 2FA. It has these screens:

1. **Network overview:** active colleges, total students, average readiness, this week's mock turnout, revenue this season, renewals due.
2. **Colleges:** one row per college: package, cohort, contract dates, fee paid/due, readiness vs. target, mock turnout, a health colour (green/amber/red). Click to open that college's TPO view in **read-only "view as"** mode (every view is logged in the audit log).
3. **Season control:**
   - Create a season (company = HackWithInfy, Round 1 date, syllabus version).
   - **Release content** week by week to all colleges at once, or per college.
   - **Schedule mocks** across the network (one time for everyone, or a window per college), choose the problem set, and lock or unlock the editorial.
4. **Trainers:** trainer ↔ college assignments, the live class schedule, the doubt queue backlog per trainer, and trainer ratings from students.
5. **Contest integrity:** plagiarism flags, proctoring strikes, review decisions.
6. **Content:** the problem bank (tag, difficulty, used-in-which-mock, solve rate), so we never reuse a problem a college has already seen.
7. **Contracts and money:** contract PDF, milestones, invoices, readiness-commitment status (is a credit due?).
8. **Calibration:** after Round 1, readiness score vs. the real results that students reported, so we can tune the weights.
9. **Alerts:** a college with turnout below 50%, a trainer with a backlog of 20+ doubts, a mock with an abnormal score, or a renewal due within 30 days. Alerts go to Telegram (the exam portal pattern).

---

## 8. Student experience (tieedu.in/hwi)

- **Today card:** the countdown, today's problems, the next class and next mock, the streak.
- **My plan:** the tier, the weekly topic list with progress, and the re-tier date.
- **Practice:** problem sets in the browser with the codeRunner, hints in 3 steps (idea → approach → code), then the editorial.
- **Mocks:** a join link to exam.tieedu.in; after the mock: score, failed test cases, editorial video, network percentile.
- **My readiness:** the score, the band and "what raises your score fastest", for example "DP 2 quiz not cleared: +6".
- **Registration step:** the February checklist with a screenshot upload.
- **Doubts:** ask a question on any problem.

---

## 9. Content we need (the biggest risk)

| Content | Amount | Who makes it | Ready by |
|---|---|---|---|
| Lessons (12 weeks, text + short video) | ~40 lessons | Content team; I can draft the text | Weeks 1–3 before launch, then 1 week ahead |
| Practice problems with tests + editorials | **~300** (tagged by topic/difficulty) | Problem setters (2–3 people) | 100 at launch, then 25/week |
| Mock contest problems (original) | **14 sets × 3 = 42** + 4 diagnostic + reserves = **~55** | Senior problem setters; every problem tested by 2 people | 3 sets at launch, then 1 week ahead |
| Editorial videos | 1 per mock problem | Trainers | Monday after each mock |
| Topic quizzes | 10 × 2 problems | Problem setters | With each topic |
| Language crash pack (C++/Java/Python) | 3 short packs | Content team | Launch |
| Interview sprint (tier A extras) | Add to the existing Infosys prep | Content team | Before April |

**Quality rule:** every mock problem is checked by a second setter (solution + brute force on random tests) before it goes live. A wrong test case in a contest destroys trust fast.

---

## 10. Running it: the people and the weekly routine

**Team for Season 1 (up to ~10 colleges):** 1 programme manager, 3–4 trainers (≈1 trainer per 300 students for live classes), 2–3 problem setters, 1 college success person (onboarding, TPO calls).

**College onboarding (Week 0 playbook):**
1. Contract signed → TPO Head invited on tpo.tieedu.in (the invite exists in the admin Placement tab).
2. Student list imported via CSV (Imports, already built).
3. A 30-min TPO training call + a train-the-trainer session for faculty (Hybrid package).
4. Orientation session for students: why HackWithInfy, how the route works, how to join.
5. Diagnostic contest in the college lab → tiers → plans go live.

**Every week:** Mon: editorial + weekly report goes out → Tue/Thu: live classes → Wed: lab session → Sat: doubt clinic → Sun: mock.
**Every 3 weeks:** re-tiering + a 15-min call with the TPO.

---

## 11. Build plan (engineering)

Order chosen so the first college can start in ~3 weeks:

| Phase | What | Time |
|---|---|---|
| **H0: Programme core** | `pc_programme` (college × company × season × cohort), programme weeks, content release; season record on the network side | 3 days |
| **H1: Plan** | Diagnostic contest template on exam.tieedu.in, tier rules, student /hwi plan page + Today card, registration checklist | 4 days |
| **H2: Train** | HackWithInfy track in the Course Library, problem sets on codeRunner with 3-step hints, doubt queue, class schedule + attendance CSV | 5 days |
| **H3: Test** | Weekly mock series on exam.tieedu.in with subtask scoring; results flowing to tieedu.in (examPortal marker already exists); network leaderboard; code-similarity check | 5 days |
| **H4: Track** | Readiness score + bands + alerts; the HackWithInfy page on tpo.tieedu.in (Section 6); Monday PDF/email report | 5 days |
| **H5: Network Control** | /tpo/network (Section 7): colleges, season control, mock scheduling, trainers, content bank, contracts, alerts | 6 days |
| **H6: After Round 1** | Result self-report, calibration, interview sprint, season-end report, renewal flow | Before April |

H0–H3 is the minimum to start a pilot. H4 must land before the first TPO weekly report (week 2 of the pilot). Tests and live checks follow the Placement Cloud pattern.

---

## 12. Sales plan (starting this week)

1. **Pilot first:** 2–3 colleges (GLA, where Campus Track is already used, is the natural first). Offer a pilot price in exchange for a case study and the right to show their aggregate numbers.
2. **Pitch kit:** a 1-page brochure + a 5-minute demo on the sample college (`placementDemoTenant.ts`) + a free **diagnostic for the whole batch**. Diagnostic results are the strongest sales tool: "62% of your 3rd-years are in the Building band today".
3. **Target list:** private engineering colleges in North India with 300+ CS/IT students per batch and where Infosys already runs campus drives.
4. **Deadline pressure is real:** contracts signed after ~15 Jan get a shorter programme (8 weeks). Say this clearly in the pitch.
5. **Renewal:** at season end, the college gets its season report + an offer for the 2nd-year programme (Season 2).

---

## 13. How we know it worked (success metrics)

| Metric | Target for Season 1 |
|---|---|
| Registration on the HackWithInfy portal | 95% of the cohort |
| Average mock turnout | 80% |
| Students moving up at least one band | 50% |
| Students in DSE-ready or above at Round 1 | The contract target per college |
| Readiness score predicting the real Round 1 result | Measured after the season (calibration) |
| College renewal for Season 2 | 70% |

---

## 14. Risks and honest notes

- **Dates move:** if Infosys changes the format or dates, the syllabus stays (it's general DSA) and only the countdown and mock calendar shift. The season record has a single Round 1 date field, so it's a one-place change.
- **Content is the bottleneck:** without ~55 tested mock problems, the Test pillar fails. Hire the problem setters first.
- **Brand and legal:** no Infosys logo, no "official" wording, no copied past-season problems (Section 4.1).
- **No guarantees:** we sell readiness. A selection depends on Infosys, the student's performance on the day and their eligibility.
- **Cheating in mocks** spoils the data the TPO sees. Proctoring + code similarity + manual review, as in 5.3. Never claim 0% cheating.
- **Students drop out mid-season:** alerts + nudges + TPO involvement. Turnout is a contract duty of the college too.
- **Low RAM / server load at the grand mock:** every college writes the same mock at once. The E9d load test of exam.tieedu.in on staging must happen before the first network-wide mock.

---

## 15. Decisions the owner needs to make

| # | Question | My recommendation |
|---|---|---|
| D1 | Pricing model and price | Per student per season, minimum 100 students; three package prices (Self-run < Hybrid < Full) |
| D2 | Who teaches | **Hybrid** as the default package |
| D3 | Pilot colleges | GLA + 1–2 others, at a pilot price |
| D4 | Main language | C++ for tiers A/B, Java/Python allowed |
| D5 | Readiness commitment | Yes: 20% of the fee as credit if the target is missed |
| D6 | Network leaderboard visibility | Rank + percentile only; other college names hidden |
| D7 | Problem setters: hire, or freelance per problem? | Freelance per problem + 1 senior reviewer on salary |
| D8 | Can the TPO see students' code? | No; only scores and topic results |
| D9 | Is the student side included in the college fee, or does the student pay too? | Included in the college fee: no paywall for cohort students |
| D10 | Season 2 (2nd-years) | Plan it after the pilot; sell it at renewal |
| D11 | Where Network Control lives | /tpo/network on tpo.tieedu.in (super admins only) |
| D12 | Readiness score weights (5.4) | Start with these, recalibrate after Round 1 |

After the decisions: H0 → H5 in order (Section 11), with the first pilot college starting ~3 weeks later.

---

## 16. Update 2026-12-10: the student's own focused portal

The owner's input:
1. The owner gives the content for **every role**, not only HackWithInfy.
2. All tests run on **exam.tieedu.in**.
3. Every onboarded student gets **their own portal** showing only their tests, training material and track. Nothing else on it may distract them.

### 16.1 Where it lives
A separate address, **prep.tieedu.in** (name to confirm, D13). It is built the same way as tpo.tieedu.in: Next middleware rewrites `prep.tieedu.in/<path>` → `/prep/<path>` and blocks every other site page on that host.

### 16.2 What the student sees: only 4 tabs
| Tab | Content |
|---|---|
| **Today** | Days to the exam, today's tasks, the next class and next test, the streak |
| **Train** | Only the lessons and problem sets of **their programme + their role + their tier**, released week by week |
| **Test** | Only the tests scheduled for them. "Start" opens exam.tieedu.in through the existing SSO (`/sso/tieedu`), so there's no second login |
| **Track** | Their readiness score, band, mock history, weak topics and "what raises your score fastest" |

Plus a profile menu (password, logout, doubts). There are no courses, feed, drops, store, coins, Agent Lab, other companies or ads.

### 16.3 How the "no distraction" lock works (reuses Campus Track's lock)
- Accounts created by the programme get `portal_scope: 'prep'`. This is the same mechanism as `portal_scope: 'track'` (`backend/src/middleware/trackAuth.ts`, `trackScopeLock`).
- **Server lock:** a `prepScopeLock` runs before every API route, and a prep account can only call the allow-list (prep APIs, auth, its own profile, SSO to the exam portal). Anything else returns 403. So even if a student types a tieedu.in URL, they get nothing.
- **Page lock:** a prep account that opens tieedu.in is redirected to prep.tieedu.in.
- **Students who already have a tieedu.in account** (D14): recommended: they log in on prep.tieedu.in and see only the programme there. Their old tieedu.in account stays as it is, and no data is lost.

### 16.4 Tests: exam.tieedu.in ↔ portal
1. The admin or Network Control schedules a test for a programme/cohort on exam.tieedu.in.
2. The student's Test tab shows it with a time window; "Start" → SSO → proctored exam.
3. When the exam ends, the result comes back through the existing bridge (`exam/api/src/bridge/tieedu.ts`) → the readiness score updates → the TPO and Network Control see it.
4. The exam portal stays the only source of "verified" scores (same rule as Placement Cloud).

### 16.5 Content for every role (owner gives it, the system stays generic)
The programme is not hard-coded for HackWithInfy. It is **company → role → tier → weeks**:

```
Programme (e.g. "HackWithInfy 2027", "Infosys SE", "TCS NQT Digital")
 └─ Role (e.g. Power Programmer / DSE / SE)
     └─ Tier (A / B / C)
         └─ Week 1..N → lessons, problem sets, quiz, mock (exam portal test id)
```

- **Content format:** a template per role (extends `docs/COMPANY_CONTENT_TEMPLATE.md`): a weekly syllabus sheet (CSV/Excel), lessons (doc/markdown + video link), problems (statement + test cases + solution), test papers (for import into exam.tieedu.in).
- **Upload:** in Network Control, under **Content** → choose the programme/role → upload → preview as a student → publish week by week.
- A new company or role = only new content, no new code.

### 16.6 Onboarding a student (no manual work per student)
1. The TPO or our team uploads the student CSV (name, roll, email, branch, programme).
2. The system creates prep accounts (`portal_scope: 'prep'`), puts students in the cohort and sends the invite email with a set-password link. Emails go out only after an explicit "send" click, the same rule as Campus Track.
3. On first login: the diagnostic test → tier → the plan opens.

### 16.7 Build changes
Add **H1b: Student prep portal** (≈5 days, after H0): prep.tieedu.in host setup, `portal_scope: 'prep'` + `prepScopeLock`, the 4-tab app (phone-first, installable as a PWA like /track/app), test listing + SSO handoff, result bridge → readiness. Network Control gets a **Content** screen for programme/role/tier/week uploads.

### 16.8 New decisions
| # | Question | My recommendation |
|---|---|---|
| D13 | Portal address | prep.tieedu.in |
| D14 | Students who already have a tieedu.in account | Same login; on prep.tieedu.in they see only the programme |
| D15 | Can a prep student ever open the rest of tieedu.in? | No, during the season. At season end, unlock and invite them to tieedu.in |
| D16 | Content handover format | Excel syllabus + doc lessons + a problem/test format we fix together (template next) |

---

## 17. Owner decisions 2026-12-10 (second round)

These decisions replace §16.3 and D14/D15 where they differ:

1. **Separate accounts, separate login.** We provide the accounts. prep.tieedu.in has its **own login**, and a tieedu.in login does not work there (the reverse is also true).
2. **tieedu.in is for promotion.** It sells the programme to colleges and to individual students.
3. **Individual students can buy it too.** Every individual purchase shows up in our Network Control dashboard.
4. **The content must not be stolen.** Only a college's registered students (while the college's contract is active) and paid individual buyers can see it.
5. **The content must look and read very well.**

### 17.1 Two separate login worlds
| | tieedu.in | prep.tieedu.in |
|---|---|---|
| Who | The public, normal learners | Programme students only |
| Account | Normal sign-up | **Created by us** (college CSV, or automatically after an individual purchase) |
| Login | tieedu.in session | **Its own session cookie, only on prep.tieedu.in** |
| Same email in both? | Allowed: two separate accounts | |

How: prep accounts live in their own table (`prep_account`), separate from tieedu.in users. They have their own password hash, sessions and a 2-device limit (the same rule as tieedu.in). Public sign-up on prep.tieedu.in is **disabled**: the login page only has "Sign in" + "Forgot password". exam.tieedu.in accepts a prep login through the SSO bridge (`/sso/tieedu` gets a `prep` issuer).

### 17.2 Who can see what (entitlements)
Every content request checks **one rule on the server**: *does this account have an active entitlement to this programme, role and week?*

| Entitlement source | Valid while | Who manages it |
|---|---|---|
| **College seat** | The college contract is active and the student is on the college's list | TPO list + our contract dates in Network Control |
| **Individual purchase** | The paid validity (e.g. until Round 1 + 30 days) | Automatic after payment; visible in Network Control |
| **Trial / demo** | A short time we set (e.g. 3 days, Week 1 only) | Us, for sales demos |

If the contract ends, the college removes a student, or a purchase expires, access stops at once (the next request is refused). Track data stays for reports.

### 17.3 Selling on tieedu.in
- **For colleges:** a programme landing page (tieedu.in/programmes/hackwithinfy): what's inside, a sample lesson, a sample problem, the TPO dashboard demo and a "Book a demo for your college" form. The lead goes to Network Control → **Leads**.
- **For individual students:** the same page with a **"Buy for myself"** button → Razorpay checkout (Razorpay is already in the code) → a prep account is created → a login email with a set-password link → the student starts at the diagnostic.
- Individual buyers go into one **"TiEEdu Direct" cohort**, so tracking, mocks, leaderboard and readiness work the same as for a college.
- **Network Control → Sales** shows: every individual purchase (name, email, programme, amount, date, validity, payment id), refunds, revenue per day/programme, college leads and their stage (new → demo → proposal → signed), and conversion from page visit → purchase.
- One rule: if a student's college has bought the programme, the checkout says *"Your college already gives you this. Ask your TPO."* That avoids double payment.

### 17.4 Content protection (anti-theft)
Honest note: nothing on a screen can be made 100% impossible to copy, because a phone camera always works. The goal is to make theft **hard, slow and traceable**, and never to claim "cannot be copied".

| Layer | What we do |
|---|---|
| **Server check on every request** | The entitlement check (§17.2) runs on every lesson, video, problem and PDF. There are no public file links |
| **No bulk access** | Content opens week by week. Nobody can open next week's content early |
| **Videos** | Streamed with short-lived signed links (expire in minutes) and HLS encryption. Recommended: a DRM video host (e.g. VdoCipher or Bunny Stream DRM) so screen-recorders capture a black screen on most devices (D17). No download button |
| **Visible watermark** | Every lesson page, video and PDF shows the student's **name + roll/email + date**, moving faintly across the page (the same idea as the current `CompanyModuleReader` watermark). A leaked screenshot shows who leaked it |
| **Hidden watermark** | Invisible marks in the text (small per-student wording/spacing changes) so a copied text leak can be traced to the account |
| **Reader lock** | Text selection, right-click, print and "save page" are disabled on lessons. These are deterrents, not walls. Code in the practice editor can still be typed and run |
| **Test cases and solutions** | Hidden test cases never reach the browser. Full solutions open only after the student attempts the problem or after the mock closes |
| **Account sharing** | The 2-device limit, alerts on logins from far-apart cities in a short time, and the session ends if the same account is used in two places at once |
| **Scraping detection** | An account opening too many pages too fast (e.g. 40 lessons in 10 minutes) is slowed and flagged in Network Control |
| **Exam papers** | They stay on exam.tieedu.in (proctored); questions are never shown on the prep portal |
| **Legal** | Terms accepted at first login + a clause in the college contract: sharing content ends access; the college is responsible for its students' accounts |

Network Control → **Security** shows: flagged accounts, sharing alerts, scraping flags, and a "trace a leak" tool (paste the leaked text or watermark code → the account).

### 17.5 Content that looks really good
- **Lesson reader:** clean typography (a comfortable reading width, large headings), dark/light mode, syntax-highlighted code, diagrams, maths (KaTeX), tip/warning/"common mistake" boxes, a "Try it" button that opens the example in the code editor.
- **Video player:** chapters, speed 0.75–2×, resume where you stopped, a mini notes pane next to the video.
- **Problem page:** the statement on the left and the code editor on the right (one under the other on phone), sample tests run in place, 3-step hints (idea → approach → code), then the editorial.
- **Progress everywhere:** a tick on each lesson, the week's progress bar, "continue where you left off".
- **Phone first:** most students study on a phone. Everything works at 360 px width and installs as an app (PWA).
- **Your content looks the same as you wrote it:** before publishing, Network Control shows **"preview as a student"** (phone + desktop), so every lesson is checked visually.
- **Content format** (D16 still open): we fix one format for lessons (markdown/doc with headings, code blocks, images, video links) so every role looks consistent.

### 17.6 Build changes
- H1b (student portal) now also covers separate prep accounts + login + sessions, the entitlement check and the reader with watermarks: **≈8 days** instead of 5.
- **H5b: Sales and Security in Network Control** (≈4 days): the purchase list, leads, revenue, flagged accounts, the leak tracer.
- **H7: Selling page on tieedu.in + Razorpay checkout + auto account** (≈3 days).
- DRM video host setup depends on D17.

### 17.7 New decisions
| # | Question | My recommendation |
|---|---|---|
| D17 | Video protection | A DRM host (VdoCipher or Bunny Stream DRM); paid per use, but it's the only real block on screen recording |
| D18 | Individual price and validity | Owner sets the price; validity until Round 1 + 30 days |
| D19 | Can an individual buyer upgrade to the interview sprint after Round 1? | Yes, as a small add-on |
| D20 | What happens to a college student's access after the contract ends | Content locked, track/report data kept for the college; the student can buy individually to continue |

---

## 18. Plans and the Interview Sprint add-on (owner decision 2026-12-10)

The owner's decision: the **Interview Sprint is sold as a priced add-on**, and **universities and individuals have separate plans**. D19 is answered: yes.

### 18.1 What the Interview Sprint add-on contains
2 weeks after Round 1 (or at any time for individual buyers):
- Technical interview prep: DSA explanation, OOP, DBMS, OS, CN, projects, HackWithInfy-specific "explain your solution" practice.
- HR prep: the existing Infosys HR questions + answer frameworks.
- **Live mock interviews** with a TiEEdu interviewer (the number per student depends on the plan) + written feedback.
- AI/self mock interviews on /mock-interview (unlimited).
- Interview readiness score on the Track tab and on the TPO dashboard.

It opens as **its own section** inside the prep portal (a 5th tab, "Interview", visible only when the add-on is bought).

### 18.2 University plans (sold per student per season, minimum cohort)
| Plan | Includes | Interview Sprint |
|---|---|---|
| **Self-run** | Platform + content + mocks + TPO dashboard; college faculty teach | **Add-on**, priced per student |
| **Hybrid** | Self-run + 2 live TiEEdu classes a week + doubt support + faculty training | **Add-on**, priced per student |
| **Full delivery** | Hybrid + an on-campus TiEEdu trainer for bootcamp weeks | **Add-on**, priced per student |

- The college picks the add-on **for the whole cohort** or **only for students who clear Round 1** (cheaper: pay only for qualifiers). The second option is recommended.
- The add-on can be bought at signing or later, from the TPO dashboard ("Add Interview Sprint" → the number of students → an invoice in Network Control).
- Volume pricing: the price per student goes down in steps (e.g. 100–299, 300–599, 600+).

### 18.3 Individual plans (bought on tieedu.in)
| Plan | Includes | Interview Sprint |
|---|---|---|
| **Individual: Self-paced** | Content + practice + all mocks + readiness track | **Add-on** at checkout or later |
| **Individual: Plus** | Self-paced + live classes (joins the TiEEdu Direct batch) + doubt support | **Add-on** at checkout or later |
| **Interview Sprint only** | For students who cleared Round 1 elsewhere | Sold alone |

- Checkout shows the plan + a checkbox "Add Interview Sprint (₹…)". Students can also buy it later from the portal (an "Unlock" button on the Interview tab).
- Validity: the plan is valid until Round 1 + 30 days; the sprint is valid for 30 days from when it opens.

### 18.4 Prices are not hard-coded
Network Control → **Pricing** sets everything:
- per plan: price, GST note, validity, the min cohort (universities), volume tiers
- per add-on: price for universities (per student) and for individuals
- coupons / early-bird dates (for example, colleges that sign before 15 Jan)

Changing a price changes it everywhere (the tieedu.in page, checkout, college invoices) without a code change. Old purchases keep the price they paid.

### 18.5 Where it shows up
- **tieedu.in programme page:** two tabs, **For universities** (the 3 plans + "Book a demo"; no public price unless the owner wants it, D21) and **For students** (individual plans with prices + the add-on).
- **Network Control → Sales:** every row shows plan + add-on; separate revenue lines for plans and for the Interview Sprint; a filter by university / individual.
- **TPO dashboard:** the plan name, seats used / bought, add-on status, a "Buy add-on" button.

### 18.6 Build changes
- Pricing screen + plan/add-on model + checkout add-on + the Interview tab: **≈4 days** added to H5b/H7.

### 18.7 New decisions
| # | Question | My recommendation |
|---|---|---|
| D18 | Prices: individual plans, university plans, add-on (both sides) | The owner sets them in Network Control → Pricing |
| D21 | Show university prices publicly on tieedu.in? | No: "Book a demo" only; prices in the proposal |
| D22 | Live mock interviews per student in the add-on | University: 1; individual: 2 (priced higher) |
| D23 | University add-on billing | Only for students who clear Round 1 |

---

## 19. One portal for every company (owner decision 2026-12-10)

The owner's decision: build the portal so it can later be used **for other companies too**. HackWithInfy is only the **first programme**, not the product. The rule for the whole build: **nothing in the code is named after HackWithInfy or Infosys. Everything company-specific is data**, set up in Network Control.

### 19.1 The core idea: a "Programme"
Everything hangs on one record, the **Programme** (for example "HackWithInfy 2027", "TCS NQT 2027", "Infosys SE 2027", "Wipro Elite NTH 2027", "Accenture 2027"):

| Programme field | HackWithInfy example | TCS NQT example |
|---|---|---|
| Company + programme name, logo rules, disclaimer | Infosys · HackWithInfy | TCS · NQT |
| **Key dates** (any number, named) | Registration ~Feb, Round 1 ~Mar, Interviews ~Apr | Registration, NQT test date, interviews |
| **Roles / outcomes** | Power Programmer, DSE, SE | Ninja, Digital, Prime |
| **Round structure** | 1 coding contest (3 problems, 3 h) + interview | Aptitude MCQ sections + coding + interview |
| **Tiers** + the diagnostic that assigns them | A / B / C | Whatever the content team defines |
| **Syllabus**: weeks × tier × lessons/problems/quizzes | 12-week DSA syllabus | Aptitude + coding + communication weeks |
| **Mock templates** on exam.tieedu.in | Coding contest, partial scoring | Sectional MCQ + coding |
| **Readiness formula** (parts + weights) and **bands** | §5.4 | Its own weights and bands |
| Plans, prices, add-ons | §18 | Its own |
| Landing page content | tieedu.in/programmes/hackwithinfy | tieedu.in/programmes/tcs-nqt |

HackWithInfy is just the first Programme record we create, through the same screens anyone would use for the next one.

### 19.2 What stays the same for every company (built once)
- prep.tieedu.in: login, the 4/5 tabs, reader, video player, problem page, watermarks, entitlements, anti-theft.
- exam.tieedu.in for all tests (coding contests, MCQ sections, essays: the exam portal already supports these round types).
- The readiness engine: it reads the parts and weights from the Programme instead of fixed numbers.
- TPO dashboard: one programme switcher at the top (readiness mode already has focus-company chips; it becomes the programme chips).
- Network Control, Pricing, Sales, Security, checkout.

### 19.3 What changes per company (data only, no code)
Content, dates, roles, tiers, round structure, mock templates, readiness weights, bands, plans and prices, landing page text.

**Adding a new company = Network Control → Programmes → "New programme" wizard:**
1. Company + name + dates
2. Roles + rounds (pick the round types: coding contest / MCQ section / essay / interview)
3. Tiers + the diagnostic test
4. Readiness parts + weights + bands (start from a template: "coding contest", "aptitude-heavy mass hiring", "mixed")
5. Upload syllabus and content (the format from D16) → preview as a student
6. Plans + prices + add-ons
7. Landing page → publish

**Copy a programme:** "HackWithInfy 2027" → "HackWithInfy 2028" in one click (new dates, the same structure and content), so each season doesn't start from zero.

### 19.4 Shared content library (write once, use in many programmes)
Many topics repeat across companies (DP, arrays, OOP, aptitude, HR answers). Lessons and problems sit in **one central library**, each tagged with Skill Passport skills (the 34 skills that already exist). A programme's syllabus **links** to library items instead of copying them. A fix in one lesson fixes it in every programme that uses it. Mock contest problems are the exception: they stay locked to one programme and season so they don't leak between companies.

### 19.5 Student and college with several programmes
- **A student** can be in more than one programme (for example HackWithInfy + TCS NQT). The portal shows a programme switcher; Today merges the tasks with the closest exam first. One login, one prep account.
- **A college** can buy several programmes; each one has its own contract dates, seats and plan. The TPO sees each programme separately + a combined "all programmes" view.
- **Entitlements** are per programme: buying HackWithInfy doesn't open TCS NQT.
- **Skill evidence** is shared: a student who masters DP in HackWithInfy gets credit in every programme that needs DP (through the Skill Passport).

### 19.6 Fit with what exists
- Company data already lives in `companyProfiles2026.ts` and `companyDna2026.ts` (20 companies). A new Programme links to a company there, so the company facts aren't typed twice.
- The existing Infosys SE prep loop and TCS NQT 2027 guide structure can later move into Programmes; nothing has to move now.

### 19.7 Build changes
Designing it generic from day one costs **≈3 extra days** (programme wizard, configurable readiness, programme switcher, copy-a-season, the shared library). Building it for HackWithInfy only and generalising later would cost far more.

| Phase | Change |
|---|---|
| H0 | `programme` with dates/roles/rounds/tiers/readiness config instead of a fixed season record |
| H1–H4 | Everything reads from the programme; no HackWithInfy names in code |
| H5 | Network Control gets **Programmes** (wizard, copy a season, content linking) |

### 19.8 New decisions
| # | Question | My recommendation |
|---|---|---|
| D24 | Second programme after HackWithInfy | TCS NQT 2027 (structure + mock already built; large mass-hiring demand) |
| D25 | Can a college buy a bundle of several programmes at a lower price? | Yes: a "Placement Season bundle" in Pricing |
| D26 | Portal name, now that it's for all companies | prep.tieedu.in stays (company-neutral) |

---

## 20. Build log

**2026-12-10. The owner said "start, build every step yourself, no input needed".** Every open decision uses the recommendation in this plan: D1–D26 as recommended, D18 prices left at ₹0 and switched off until the owner sets them.

Branch `feat/prep-portal` (worktree `D:/New folder (3)/TieEdu-prep`), off local main 050d22d. **Not pushed, not merged.**

### Built
| Part | Where |
|---|---|
| `pp_*` tables (programme, library item, syllabus, cohort, account, member, entitlement, session, progress, test, result, plan, purchase, lead, view, flag, doubt, audit) | `backend/src/pp/db.ts` |
| Pure rules: config templates + validation, tiers, weeks, readiness (configurable parts/weights/bands), alerts, volume pricing, watermark code, hidden text mark, scraping limit, CSV roster | `backend/src/pp/engine.ts` |
| Separate prep login: own table, bcrypt, cookie `pp_session` on `/api/pp` signed with a key derived from JWT_SECRET (a tieedu.in token never verifies here), 2 devices max with "sign out one", invite/set-password links | `backend/src/pp/auth.ts` |
| Programmes, copy-a-season, shared library + syllabus (week/tier/role/add-on), JSON content import, cohorts, roster import (no emails), entitlements (`core` + add-ons), Interview Sprint per student, tests, results, readiness per student/cohort, pricing, public page data, leads, purchase → account + TiEEdu Direct batch, Network overview, sales, flags, leak tracer, account controls, doubts | `backend/src/pp/service.ts` |
| HackWithInfy 2027 seeded as a **draft**: config, 3 roles, 3 tiers, 4 bands, 7 plans (all ₹0 + off), 2 orientation lessons | `backend/src/pp/seed.ts` |
| API `/api/pp`: public, auth, me, admin (TiEEdu admins), tpo (own college only) | `backend/src/routes/pp.routes.ts` |
| TiEEdu Exam: launches as drive `__prep_programme__` with user `pp:<account>`; introspect claims + `attempt.completed` → `pp_result`; the diagnostic sets the tier | `backend/src/pp/bridge.ts`, `routes/bridge.routes.ts` |
| Student portal (prep.tieedu.in → `/pp`): login, set password, devices, Today, Train, protected reader (watermark, copy/print lock, blur on focus loss, quiz, problem + hints + editorial after an attempt, video after the access check, doubts), Test (Start → TiEEdu Exam), Track, Interview section, My doubts | `frontend/src/pages/pp/**`, `components/pp/*` |
| Host routing for prep.tieedu.in (rewrite, noindex, /pp → clean URL) and no site overlays | `frontend/src/middleware.ts`, `lib/ppHost.ts`, `_app.tsx`, `navConfig.ts` |
| Network Control `/tpo/network` (Overview, Programmes + config editor + publish + copy season, Batches + CSV roster + set-password links + progress, Content import + syllabus + student preview, Tests, Pricing, Sales + manual payment confirm, Leads, Security + leak tracer + account controls, Doubts) | `frontend/src/pages/tpo/network/*` |
| College TPO "Training programmes" page (bands, tracks, registration %, mock turnout, needs-attention, CSV export, open Interview Sprint for qualifiers) | `frontend/src/pages/tpo/programmes.tsx`, `components/pp/CohortProgressView.tsx` |
| Selling page tieedu.in/programmes/<slug>: For universities (plans, add-on, Book a demo → Leads) and For students (plans, Interview Sprint add-on or alone, Razorpay checkout → set-password link) | `frontend/src/pages/programmes/[slug].tsx` |
| Server script for the host | `ops/prep/setup-prep-host.sh` |
| Tests: `npm run test:pp` (128 checks: rules, full flow on PGlite, HTTP cookie flow) | `backend/scripts/pp.test.ts` |

### Not done / honest gaps
- **Browser check DONE (2026-12-10).** Local demo `D:/New folder (3)/pp-demo/start.js` (real backend + PGlite, 40-student batch) + `next dev -p 3077`; Playwright `exam-check/shot-pp.mjs` covers the student (desktop + phone), the selling page, the TPO page and every Network Control tab: no console errors, no failed API calls. Bugs found and fixed: `?slug=` left in the address bar after sign-in, links built before the slug was known (`/pp//train`), the mock chart showed no bars, the site cookie banner over portal content, Network Control sent super admins home / to the college picker, batch turnout counted other batches (3400%), and a late joiner was told they "missed" an earlier mock.
- **Content:** only 2 orientation lessons. The owner's team uploads the rest (Network Control → Content, JSON format shown there).
- **Prices:** all ₹0 and off. Set them in Network Control → Pricing, then publish the programme.
- **Video protection:** the video URL is handed out only after the access check, but there is no DRM host yet (D17). YouTube unlisted links can still be shared.
- **Practice code editor:** problems link out (`practice_url`); an in-portal editor using the existing codeRunner is the next step.
- **Emails:** no invite/purchase email is sent automatically (owner rule). Set-password links are copied from Network Control; the buyer gets theirs on screen after paying.
- **Monday PDF report** for TPOs and the Telegram alerts (§7.9) are not built yet; CSV export is.
- **Server go-live:** DNS `prep` A record → `sudo CERT_EMAIL=… bash ops/prep/setup-prep-host.sh` → `SET_ENV=1` → rebuild. Merge/push only on the owner's word.
