# TiEEdu Index Page + Booklet — Full Plan

> Goal: one beautiful, shareable page — **tieedu.in/everything** — that shows *everything* TiEEdu does, *who* each thing is for, and *what that person should do next*. Plus a printed/PDF **booklet** that covers the same ground in depth.
> Both are built from **one data file**, so the page and the booklet never disagree.
> Written 2026-11-24. Route `/everything` approved. **Phase 0 audit done → `docs/everything/PHASE0_AUDIT.md`** (live statuses, prices, counts; it overrides this section where they differ).

---

## 0 · Principles (non-negotiable)

1. **One source of truth.** Every feature lives once in `frontend/src/lib/atlas/tieeduAtlas.ts`. Page, booklet, sitemap section and search all read it.
2. **Audience first, features second.** Visitors pick "I am a…" and see *their* view. Nobody has to read 150 pages to find their 5.
3. **Every feature card answers 3 questions:** What is it? Who is it for? What do I do (steps + button)?
4. **Honest labels.** Each item carries a status — `Live`, `Beta`, `Coming soon`, `Free`, `Paid`. No invented numbers, no fake testimonials (same voice rules as the institutional brochure).
5. **Brand rules.** Visible text says **TiEEdu**; domain is **tieedu.in**; logo colour never changes; all copy in English; Warm Paper V3 design language; dark mode + mobile from day one.
6. **Public vs internal.** Admin panel and Fellowship HQ are *internal* — they appear only in a separate "Team edition" appendix of the booklet, never on the public page.

---

## 1 · Full feature inventory (what goes on the page)

Grouped by the **3T framework — Plan · Train · Test · Track** — plus Prove, Placements, Community and Portals. Audience codes: **S** student · **F** fresher/job-seeker · **P** parent · **C** college (TPO/Head/leadership) · **T** teacher/trainer · **Sc** school · **R** recruiter · **Fe** fellowship.

### 1.1 Plan — know where you stand and what to do
| Feature | Route | For | What the user does |
|---|---|---|---|
| Onboarding | `/welcome` | S F | Pick year, branch, target companies → personal plan is created |
| Daily challenge | `/daily` | S F | Solves today's challenge, keeps the streak |
| Study plan | `/study-plan` | S F | Follows a week-by-week plan; edits pace |
| Test calendar | `/calendar` | S F | Sees upcoming test dates with countdown |
| Career tracks | `/tracks`, `/tracks/[slug]` | S | Picks a track (Placement-Ready CSE, CS Core, Web Foundations, Core ECE, Placement Pack) |
| Placement Prep Path (2-year roadmap) | PDF + page | S P | Downloads the year-by-year roadmap |
| Company compare | `/compare`, `/compare/[pair]` | S F | Compares two companies (salary, pattern, difficulty) |
| Streak | `/streak` | S | Keeps a daily learning streak |

### 1.2 Train — learn the skill
| Feature | Route | For | What the user does |
|---|---|---|---|
| Course catalogue (32 courses) | `/courses` | S F | Browses by branch: Year 1, CSE, AI-DS, ECE, EEE, Mech, Civil, Career, Tools |
| Courses by branch | `/courses/branch/[slug]` | S | Opens only their branch's courses |
| Readiness test / test-out | `/courses/[slug]/readiness` | S | Takes a short test → skips what they already know, pays less |
| AI.FIRST flagship (₹99) | `/courses/ai-first…` | S F | Future-ready AI course |
| Free courses (e.g. CNS exam course, AI Literacy) | `/courses/[slug]` | S | Learns free; LinkedIn-gated certificate where applicable |
| Company prep hubs (7 full + 14 guides) | `/companies`, `/company/[slug]` | S F | Opens their target company's Plan·Train·Test·Track hub or guide |
| Company guides | `/company/[slug]/[topic]` | S F | Reads exam pattern, syllabus, interview Qs, HR, hiring process, salary, prep plan |
| Prep packs + lesson player | `/prep/[slug]`, `/prep/[slug]/learn/[id]` | S F | Works through a company prep pack (Infosys SE, TCS NQT, Mphasis…) |
| Labs | `/prep/[slug]/lab/...` | S | Hands-on labs (e.g. Wipro iOS Swift) |
| Interview course | `/interview-course` | S F | Structured interview preparation |
| English coach | `/english-coach` | S F | Practises spoken English |
| Drops (reels feed) | `/drops` | S F | Swipes short placement news, tips and quizzes |

**Course list for the catalogue section** (live: see audit §2 — adds Coding Foundations): AI.FIRST · AI Literacy · Generative AI for Students · Generative AI Essentials · Prompt Engineering Masterclass · Python for AI · Building Apps with LLMs · Machine Learning Fundamentals · Deep Learning · Python Programming · C Programming · DSA Mastery · Advanced DS · SQL & Databases · DBMS · Operating Systems · Computer Networks · Cryptography & Network Security · Web Development Bootcamp · Git & GitHub · Linux & Shell · Excel for Students · Aptitude · Resume course · Engineering Mathematics I · Basic Electrical Engg · Digital Electronics · Signals & Systems · Thermodynamics · Fluid Mechanics · AutoCAD.

**Company pages** (21 — full hubs: TCS NQT, Infosys SE, Accenture, Cognizant GenC, Mphasis, Wipro Elite, Wipro iOS; rest are guides): TCS NQT · TCS CodeVita · Infosys SE · Infosys DSE/SP · HackWithInfy · Wipro Elite NTH · Wipro iOS Swift · Accenture · Cognizant GenC · Cognizant Digital Nurture · Capgemini Exceller · HCLTech · Tech Mahindra · LTIMindtree · Mphasis · IBM ASE · Deloitte USI · NTT Data · Hexaware · Persistent · Virtusa.

### 1.3 Test — practise under real conditions
| Feature | Route | For | What the user does |
|---|---|---|---|
| Practice hub | `/practice` | S F | Coding problems, DSA sheet, topic tests |
| DSA practice | `/practice/dsa` | S F | Solves DSA problems with a code runner |
| Company-wise practice | `/practice/companies/[slug]` | S F | Practises questions in a company's pattern |
| Timed tests + results | `/practice/tests`, `/practice/test/[slug]` | S F | Takes a timed test, gets topic-wise result |
| Mock Drive app | `/mock-drive/*` | S F | Full simulated placement drive: assessment → interview → result |
| Mock interview | `/mock-interview` | S F | Practises a mock interview |
| Peer mock | `/peer-mock` | S | Interviews / gets interviewed by another student |
| Skill tests | `/skill-test` | S F | Takes a proctored skill test → certificate |
| AIQ India 2026 | `/aiq` | S | Registers for the one-day AI quiz (20 Dec 2026), practises, sees leaderboard |

### 1.4 Track — see progress, get nudged
| Feature | Route | For | What the user does |
|---|---|---|---|
| My courses / progress | `/my-courses` | S | Resumes where they stopped |
| After a rejection | `/debrief` | S F | Logs what happened → gets what to fix next time |
| Drive-day mode | `/drive-day` | S F | Checklist on the day of a drive |
| Parent view | `/parent/[token]` | P | Opens private link to see child's progress; weekly email |
| Campus Track | `/track/*` (student: `/track/me`) | C T S | College trainers mark attendance & progress; head sees cohort; student sees own |
| College leaderboard | `/college-leaderboard` | S C | Sees how their college ranks |

### 1.5 Prove — show the world
| Feature | Route | For | What the user does |
|---|---|---|---|
| Certificates | `/my-certificates` | S | Downloads/shares certificates |
| Skill passport | `/skill-test/skill-passport` | S R | One page of all verified skills |
| Public profile | `/p/[handle]` | S R | Shares one link in resume / LinkedIn |
| Verify certificate | `/verify` | R C anyone | Types serial → sees if genuine |

### 1.6 Placements & safety
| Feature | Route | For | What the user does |
|---|---|---|---|
| Mock drives | `/drives` → `/mock-drive/drives` | S F | Takes a simulated company drive |
| Internships | `/internships` | S | Browses internships |
| Offer wall | `/offers` | S P | Sees real offers by students |
| Offer check (fake-offer detector) | `/offer-check` | S F P | Pastes offer → checks if genuine |
| Accuracy guarantee | `/guarantee` | S P | Reports wrong content → gets credited if it was wrong |

### 1.7 Community & rewards
| Feature | Route | For | What the user does |
|---|---|---|---|
| Study groups | `/study-groups` | S | Joins a group |
| Campus page | `/campus`, `/campus/[slug]` | S C | College's own page |
| TiE Coins + Store | `/rewards` | S | Earns coins by learning → redeems in store (swag, 3D showcase) |

### 1.8 Portals (one per audience)
| Portal | Route | For | What they do |
|---|---|---|---|
| TPO portal | `/tpo` (+ analytics, drives, alerts, nudges, reports, campus-intel) | C | Readiness analytics, campus drives, nudges (TPO Head approves), aggregate-only PDF reports |
| For colleges landing | `/colleges` | C | Understands the offer; books a demo |
| Campus Track | `/track/admin`, `/track/head`, `/track/trainer`, `/track/me` | C T S | Trainer / head / student portal |
| Project Pulse | `/project-pulse` | T S | Teacher creates class & tasks, reviews manually; student joins with code and submits |
| School app | `/school` | Sc | School courses, notices, progress (separate school platform) |
| Recruiters | `/recruiters`, `/talent` | R | Admin-verified recruiters browse anonymous talent; contact only after student accepts |
| GLA Fellowship (**not deployed yet**) | `/fellowship` (+ tracks, outcomes, colleges, check-in, test) | Fe C S | Learns about the fellowship, applies, checks in, takes test |
| Mobile / PWA | install prompt | all | Installs TiEEdu as an app on phone |

### 1.9 Internal only (Team edition appendix — never public)
Admin panel (28 tabs: dashboard, users, certificates, XP, claims, orders, payment verify, coupons, company hub, 3T status, pack editor, course builder, skill-test banks, feed, mock drives, candidate reports, offer wall moderation, recruiter verification, support inbox, email, push, broadcast, message log, settings, experiments) · Fellowship HQ (`/hq`: approvals, audit, question bank, claims, colleges, employers, finance, people, sales CRM, support, tasks, team).

> **Phase 0 task:** verify every row above on live tieedu.in and set its status (`Live` / `Beta` / `Coming soon`). Anything not live yet gets `Coming soon` or is left out — never shown as live.

---

## 2 · The index page — `tieedu.in/everything`

### 2.1 Why a new route (not the homepage)
The homepage sells. This page **explains everything** — it is the link you send on WhatsApp/email to students, parents, TPOs, principals, recruiters and the team. Recommended route `/everything` (alternatives: `/guide`, `/explore`). `?for=college` / `?for=parent` etc. opens the right audience tab directly, so you can send a different link to each group.

### 2.2 Page structure (top to bottom)

| # | Section | What it shows | Design idea |
|---|---|---|---|
| 1 | **Hero** | "Everything TiEEdu does — in one place." One-line promise, the 3T mark, search box ("Find any feature…"), two buttons: *Download booklet* · *Start free* | Warm Paper hero, big serif headline, animated 3T ring (Plan→Train→Test→Track) |
| 2 | **"I am a…" picker** | 8 big cards: Student · Fresher · Parent · College/TPO · Teacher · School · Recruiter · Fellowship | Sticky segmented tabs on scroll; selection saved in URL |
| 3 | **Your view** (changes with picker) | For the chosen audience: *What you get* (5–10 cards) → *Your first 3 steps* (numbered) → *Your portal* button → *Your guide PDF* (existing helpbook) | Cards with status chips; step timeline |
| 4 | **The 3T engine** | How Plan · Train · Test · Track connect, with the real features under each | Interactive diagram: hover a stage → its features light up |
| 5 | **Student journey: Year 1 → Offer letter** | Timeline per year (what to do in Y1, Y2, Y3, Y4, after graduation) with linked features | Horizontal scroll timeline on desktop, vertical on mobile |
| 6 | **Feature universe** | All public features as filterable cards (filter by category, audience, Free/Paid, status) | Grid + filter chips + instant search; card → opens drawer with what/who/how + button |
| 7 | **Companies we prepare you for** | 7 full hubs + 14 company guides as logo-free name tiles (no brand logos) with what each hub has (Plan/Train/Test/Track ticks) | Tile wall; click → `/company/[slug]` |
| 8 | **Courses** | 32 courses grouped by branch; Free / ₹ price; level | Tabs by branch |
| 9 | **Portals** | One card per portal with screenshot, who logs in, login button | Device-frame screenshots |
| 10 | **Trust & safety** | Certificate verify, offer-check, aggregate-only college reports, anonymous talent pool, student-accepted contact, honest pricing, refund policy | Calm checklist block |
| 11 | **Events** | AIQ India 2026 (20 Dec), masterclasses | Countdown chip |
| 12 | **Downloads** | Full booklet PDF + all 8 audience helpbooks + institutional brochure + 2-year roadmap | File cards with page count + size |
| 13 | **FAQ** | 12–15 questions across audiences | Accordion, FAQ schema for Google |
| 14 | **Final CTA + contact** | Start free · Book college demo · Contact | Full-width band |

Persistent extras: sticky mini-nav (section dots), **Share** button (WhatsApp / copy link / QR), "Back to top", print stylesheet (page prints neatly as a short summary).

### 2.3 Making it attractive (design spec)
- **Language:** Warm Paper V3 tokens (paper background, serif headings, mono labels, amber accent), existing logo untouched.
- **Motion:** subtle — reveal on scroll, 3T ring animation, card hover lift; all respect `prefers-reduced-motion`.
- **Visuals:** real product screenshots (taken in Phase 2), simple line icons per category, one illustration per audience card. No stock photos, no fake numbers.
- **Systemic:** every card uses the same anatomy — icon · name · one-line what · audience chips · status chip · "How to start" (≤3 steps) · button.
- **Dark mode, mobile (16px gutter, no horizontal scroll), WCAG AA contrast, keyboard navigable.**
- **Speed:** static generation (SSG) from the atlas file; screenshots as WebP; Lighthouse ≥ 90.
- **SEO/share:** title, description, OG image (designed 1200×630), FAQ + ItemList schema, added to sitemap.

### 2.4 Tech plan
| Piece | File |
|---|---|
| Atlas data (single source) | `frontend/src/lib/atlas/tieeduAtlas.ts` — `audiences[]`, `categories[]`, `features[]` (`id, name, what, for[], steps[], route, status, price, category, screenshot, helpbook`), `journey[]`, `faq[]` |
| Page | `frontend/src/pages/everything.tsx` (SSG) |
| Components | `frontend/src/components/atlas/` — `AudiencePicker`, `FeatureCard`, `FeatureDrawer`, `ThreeTRing`, `JourneyTimeline`, `FeatureGrid` (filters + search), `ShareSheet` |
| Screenshots | `frontend/public/atlas/*.webp` |
| Booklet PDF | `frontend/public/downloads/TiEEdu_Booklet_2026-27.pdf` |
| Links in | navbar "More → Everything TiEEdu", footer, homepage strip, all helpbooks' back page, email footer |

---

## 3 · The booklet — "The TiEEdu Book 2026–27"

### 3.1 Format
- A4 portrait, ~44–52 pages, PDF (screen + print-ready). Same brand kit as the institutional brochure.
- Built the same way as the helpbooks: HTML → PDF with headless Chrome + page numbers via pdf-lib. New folder `docs/booklet/` with `booklet.html`, `booklet.css`, `build.mjs` (or extend `docs/helpbooks/build.mjs`).
- Content **generated from `frontend/src/lib/atlas/tieeduAtlas.ts`** for feature pages, hand-written for intro/story chapters.
- Two editions from the same source: **Public edition** (send to everyone) and **Team edition** (adds internal appendix: admin panel + HQ).
- Optional later: a 4-page **pocket version** for WhatsApp.

### 3.2 Chapter plan
| # | Chapter | Pages | Content |
|---|---|---|---|
| — | Cover | 1 | Logo, "The TiEEdu Book 2026–27", tagline, 3T mark |
| — | Contents | 1 | Clickable table of contents |
| 1 | What TiEEdu is | 2 | Mission, who we serve, Technology × Intelligence × Education, what makes us different |
| 2 | The 3T method | 2 | Plan · Train · Test · Track explained with a diagram |
| 3 | Find yourself (audience map) | 1 | One-page map: "If you are X, read chapter Y" |
| 4 | For students | 8 | Journey Year 1 → offer, every student feature with steps, screenshots |
| 5 | For freshers / job-seekers | 3 | Company hubs, mock drive, offer-check, drives |
| 6 | Courses catalogue | 4 | All 32 courses by branch, level, price, certificate |
| 7 | Company prep hubs | 4 | 7 full hubs + 14 guides; what each hub contains |
| 8 | Practice & tests | 3 | Practice hub, Mock Drive app, skill tests, AIQ |
| 9 | Certificates & proof | 2 | Certificates, skill passport, public profile, verify |
| 10 | For parents | 2 | Parent view, weekly email, offer-check, guarantee |
| 11 | For colleges | 5 | TPO portal, Campus Track, reports (aggregates only), nudges (Head approves), Fellowship |
| 12 | For teachers | 2 | Project Pulse teacher + student flow |
| 13 | For schools | 2 | School app |
| 14 | For recruiters | 2 | Verified recruiters, anonymous talent pool, consent-based contact |
| 15 | Rewards & community | 2 | TiE Coins, store, streaks, study groups, Drops |
| 16 | Trust, privacy & pricing | 2 | Honest pricing, refund policy, data rules, certificate verification |
| 17 | Quick-start cards | 2 | One tear-out card per audience: 3 steps + QR to their portal |
| 18 | FAQ + glossary | 2 | |
| — | Back cover | 1 | Contact, website, QR to `/everything` |
| App. | Team edition only | 4 | Admin panel tabs, Fellowship HQ modules, who owns what |

Every feature page uses one fixed layout: **What it is · Who it's for · How to use it (steps) · Where to find it (URL + QR) · Screenshot**.

---

## 4 · Share kit (so you can "send to everyone")
- Short links per audience: `tieedu.in/everything?for=student` … `?for=recruiter` (with UTM tags to measure who opens).
- Ready-to-paste WhatsApp / email messages per audience (English), with the link and booklet PDF.
- QR code poster (A4) for college notice boards.
- OG image so the link previews nicely on WhatsApp/LinkedIn.
- Optional: email campaign through existing admin Email tab (only after your go-ahead).

---

## 5 · Phases

| Phase | Work | Output |
|---|---|---|
| **0 · Audit** | Walk every route in §1 on live tieedu.in; mark Live/Beta/Coming soon; confirm prices; collect screenshots list | Verified inventory |
| **1 · Atlas data** ✅ 2026-11-24 | `frontend/src/lib/atlas/{types,tieeduAtlas,validate}.ts` + `scripts/check-atlas.ts` (43 features, 8 audiences, 32 courses, 21 companies, FAQ, journey, chapters; 10 `[FILL]` placeholders) | One source file |
| **2 · Page** ✅ 2026-11-24 | `pages/everything.tsx` + `components/everything/*` (hero + 3T ring, audience picker with `?for=`, 3T engine, journey, searchable feature grid, companies, courses, portals, trust, AIQ, downloads, FAQ + JSON-LD, share bar, sticky nav, drawer); 7 helpbooks rebuilt with TiEEdu spelling and served from `/downloads/`; footer + sitemap links. Checked desktop/390px/dark via headless Chrome. **Not done:** product screenshots (need demo logins), OG image (Phase 4), full `next build` (machine out of memory) | Page on local |
| **3 · Booklet** ✅ 2026-11-24 (draft) | `docs/booklet/{build,render,content}.mjs` + `booklet.css`: atlas → HTML → Chrome PDF, two passes for real contents page numbers, cover/back as full-bleed separate docs, QR per feature (utm_source=tieedu-book), footers with chapter. Public draft 46 pp, team draft 49 pp. `--final` refuses while [FILL] remains; `--final --publish` copies to `/downloads/`. | 2 PDFs |
| **4 · Share kit** ✅ 2026-11-24 | `node docs/share-kit/build.mjs` → `frontend/public/og/everything.png` (1200×630, wired as og:image/twitter:image), `docs/share-kit/TiEEdu_Poster_A4.{pdf,png}` (QR → /everything, utm_source=poster), `docs/share-kit/MESSAGES.md` (WhatsApp + email per audience, utm-tagged). Real `logo.svg` on cover/preview/poster. Shared loader `docs/booklet/loadAtlas.mjs`. Not done: navbar link, helpbook back-page link, email campaign (needs go-ahead). | Kit folder |
| **5 · QA** ✅ 2026-11-24 | Full `next lint`: 0 errors. `next build --no-lint` (into `.next-qa`, `NEXT_DIST_DIR`): passes, `/everything` SSG 16.3 kB. Built HTML: OG/canonical/FAQ+ItemList schema, 0 `[FILL]`, 0 old spelling. Click-through on the production build via Chrome DevTools Protocol: 20/20 (?for=, tabs → URL, drawer open/Escape, 12 → Show all 42, search, Free only, course tabs, hero chips, 390px no h-scroll, downloads/OG served, no console errors). Booklet QRs decoded. Not run: Lighthouse. | Ready to push |
| **6 · Launch** | Push after your OK, verify on live, send links | Live |

Branch: start a fresh `feat/tieedu-everything` from **main** (main already has Practice, AIQ, Campus Track, Coins — the current `feat/fellowship-hq` branch does not).

---

## 6 · Inputs needed from you
1. ~~Route name~~ → `/everything` ✅
2. **Contact block:** phone, WhatsApp, email, address to print in the booklet.
3. **Prices:** confirm current prices (TCS NQT ₹219 vs ₹169 is still open; AI.FIRST ₹99).
4. **What to show as live:** Fellowship, Campus Track, AIQ, CNS course (currently `published:false`), Mphasis (content pending), Store swag (stock 0).
5. **Real numbers** you're happy to print (students, colleges, offers) — or we print none.
6. **Team edition:** do you want the internal appendix at all?
7. **Print:** PDF only, or also a print-shop file (bleed + CMYK)?
