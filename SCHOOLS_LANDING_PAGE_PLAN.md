# TiEEdu for Schools — Premium Landing Page Plan

> Goal: one premium, image-rich page at **tieedu.in/schools** (plus a few deep pages) that shows a
> principal, school owner or trustee **everything TiEEdu can do for their school**, makes them trust us
> in under 2 minutes, and ends with them booking a demo or a pilot.

Written 2026-12-03. Owner inputs needed are listed in §12.
**Build status (2026-12-03, branch `feat/schools-page`, worktree TieEdu-schools, not committed):** phase 1 done (pg_school_lead + `/api/school-leads` + team email `school-lead` + admin tab "School leads" under Sales); phase 2 main page `/schools` done (hero with live HeroDemo, admissions section, live school-website preview, ladder, period, teachers, safety + parents, everything-you-get with Live/Coming labels, compare, steps, demo form, FAQ + FAQ schema). Phase 1–2 committed + pushed 969a580. **Deep pages done (2026-12-03, uncommitted):** shared `SchoolsShell` (top bar with all pages, phone page strip, footer, WhatsApp), `/schools/agent-lab`, `/admissions`, `/website`, `/teachers`, `/parents`, `/safety`, `/pilot`, `/demo?src=`; counts moved to getStaticProps (`lib/schools/stats.ts`), /schools first load 388→236 kB. Not built as pages: `/schools/platform`, `/teacher-assistant`, `/board-prep`, `/olympiad`, `/principal` (features not built yet). Real photos (§7) and §13/§14 features still to do.
Updated 2026-12-03 (3): added §14 G18 — a personalised premium website for every partner school, with section S2c (device mock-ups, theme switcher, live "your school name" preview) and `/schools/website`.
Updated 2026-12-03 (2): page message changed to **admissions growth** — new hero line, new section S2b, deep page `/schools/admissions`, and §14 Admission Growth Engine (G1–G17).
Updated 2026-12-03: added §1.6 (more built features to show), S4b/S4c, four more deep pages, and §13 (19 new features to build for schools, with order).

---

## 0. Summary

| Question | Answer |
| --- | --- |
| Who reads it? | Principal / director / trustee (the person who decides), the computer or ICT teacher (the person who will use it), and parents (who influence the school). |
| What should they feel? | "This will bring us more admissions and make us the AI school of our city. It is serious, safe and modern. Our teachers can run it. Parents will love it." |
| Main promise | **More admissions, prouder parents, future-ready students.** We show *how* admissions grow (§14), never a made-up % until real school data exists. |
| What should they do? | **Book a free demo** (main action), **Download the school book (PDF)**, **Start a pilot**, or **WhatsApp us**. |
| Where? | `/schools` main page + `/schools/agent-lab`, `/schools/platform`, `/schools/teachers`, `/schools/parents`, `/schools/safety`, `/schools/pilot`, `/schools/demo` (form) + `/schools/thank-you`. |
| Look? | Light, editorial, premium: the **emerald + antique gold + ivory** palette the owner already approved for the schools e-book; Instrument Serif headings; real product screens; Tiko the mascot. Not a dark "AI website" look. The TiEEdu logo colour never changes. |
| Prices? | **Not shown** (owner's decision, 2026-12-02). Every price question goes to "Request a proposal". |
| Numbers? | Only real numbers, read **from the code at build time** (missions, worlds, lessons, badges), never typed by hand. No invented school counts, student counts or testimonials. |
| How long? | About 3–4 weeks of build for everything below; the main page alone (§11, phases 1–3) about 1.5 weeks. |

---

## 1. What we can sell to schools (found in the code)

This is the full list of what exists today. The page must show every item, grouped into 6 "pillars" (§3).
Status: **Live** = works on tieedu.in now, **Built** = in code, needs deploy/owner switch, **Next** = planned.

### 1.1 Agent Lab (Class 3 → 12) — the flagship
| Feature | Where in code | Status |
| --- | --- | --- |
| 5 learning bands: Explorer, Builder, Maker, Creator, Pro (Class 3 to college) | `shared/agent-kit`, `/playground`, `/studio` | Live |
| Drag-and-drop blocks → Flow view → real code, with a simulator world | Blockly editor, `FlowView.tsx`, `/studio` | Live |
| Worlds: Home, City, School, Canteen, Tiko's Street + Maker worlds (School Help Desk, School Inbox, Scheme Finder, Study Planner, Trip Shopper) | `shared/agent-kit/src/worlds/*` | Live |
| Missions, Debug and Predict modes, Boss levels | `MISSIONS`, `mode: debug/predict/boss` | Live |
| Agent Arcade ("trick the agent" — kids find weak spots, learn safety) | `/playground/arcade` | Live |
| Weekly Arena, Team Arena, Agent Jam, Squads, Agent Town, Season pass | `/playground/arena`, `/playground/town` | Live |
| Agent City 3D map (with 2D fallback for weak phones/PCs) | `AgentCity3D.tsx`, `/playground/city` | Live |
| Agent Passport, XP, 36 badges, card album, My Bot avatar | `/agent-lab`, `/agent-lab/cards`, `/agent-lab/bot` | Live |
| Test Bench (students write tests for their agent) | `TestBench.tsx` | Live |
| Mission Maker (students design missions for others; admin approves) | `/api/missions`, admin review | Live |
| **Maker Certificate** — signed PDF, serial, QR verify | `labCertStore.ts`, `labCertPdf.ts` | Live |
| Agent Gallery + Agent Store (student agents shown/requested by companies, guardian consent) | `/playground/gallery`, `/agent-store` | Live |

### 1.2 Teacher tools
| Feature | Where | Status |
| --- | --- | --- |
| Make a class, add students by first name, **print login cards** | `/teach` | Live |
| Children log in with **class code + 3 pictures** — no email or phone | `/playground/join` | Live |
| See every child's stars, who is stuck, **run the class live** | `/teach/[id]` | Live |
| Ready lesson plans, **slides per mission**, printables | `/teach/lessons`, `/teach/slides/[mission]`, `/teach/print/[kind]` | Live |
| Placement check (puts each child at the right level) | `/playground/placement` | Live |

### 1.3 Parents
| Feature | Where | Status |
| --- | --- | --- |
| Guardian consent before anything is shared | `/agent-lab/consent`, `agentlab-consent` email | Live |
| **Weekly summary email** to the parent (opt-in) | `agentlab-weekly` | Built (env `AGENTLAB_WEEKLY_SUMMARY=1`) |
| Replay cards (10-second video of the child's agent saving the day) | `ReplayCard.tsx` | Live |
| Parent page by private link | `/parent/[token]` | Live |

### 1.4 School platform (multi-tenant K-12 app, `school-platform/`)
| Feature | Where | Status |
| --- | --- | --- |
| 6 skill tracks: Coding, AI & Data Science, Robotics & IoT, Web & App, Cyber Safety & Digital Citizenship, Design & Creativity | `SkillTrack` seed | Built |
| Courses with video / activity / project lessons, quizzes, certificates | `Course`, `Lesson`, `Quiz`, `Certificate` | Built |
| School admin: students roster, teachers, teacher-course assignments | `/school/students`, `/school/teachers` | Built |
| School analytics | `/school/analytics` | Built |
| Book an **AI seminar, workshop or trainer visit** | `Booking` (`AI_SEMINAR`, `WORKSHOP`, `TRAINER_VISIT`) | Built |
| Invoices and billing | `/school/billing` | Built |
| Notices to students | `Notice` | Built |
| **White-label: school's own logo and colour** (top plan) | `School.logoUrl/brandColor` | Built |
| Parent consent records, audit log | `ParentConsent`, `AuditLog` | Built |
| Student app (installable PWA) at `/school` | `frontend/src/pages/school` | Live |
| Referral (one school refers another) | `School.referralCode` | Built |

> Note: memory says the school admin was frozen with part of the work in a git stash. Before the page
> calls any of these "Live", we test each one (§11 phase 0). Anything not working is shown as
> "Coming this term" (never as Live).

### 1.5 Events and extras
| Item | Status |
| --- | --- |
| AIQ India 2026 — national AI quiz, 20 Dec 2026, rank card + signed certificate (`/aiq`) | Built — owner confirms if school students can join |
| Agent Lab for Schools book: flipbook + PDF (`/books/agent-lab-for-schools`) | Live |
| Design Thinking and other free courses in the Course Library | Live |

### 1.6 More things already built that the page should show
| Feature | Where | Why a school cares |
| --- | --- | --- |
| **Python / code runner in the browser** | `/practice` | Class 11–12 CS and IP are in Python; practicals run in the browser, nothing to install. |
| **English Coach** (spoken English) | `/english-coach` | Every Indian school and parent wants spoken English. |
| **Skill tests / online tests with secure mode** | `/skill-test` | The school can run unit tests and online exams. |
| **Squads + Team Arena** | `/playground/arena`, squads | Teamwork, house-wise competitions. |
| **Mission Maker + Test Bench** | `/api/missions`, `TestBench.tsx` | Children create and test, not only use. |
| **Daily challenge, streaks, XP, badges** | `/daily`, `/streak` | Children come back every day without teacher pushing. |
| **Course Library** (Design Thinking and others) | `/courses` | Free extra-curricular content. |
| **Books flipbook library** | `/books` | Digital reading shelf. |
| **TiE Coins Store** | `/rewards`, store | Real rewards (swag) for good work. |
| **College prep platform** (companies, placement prep, mock interviews) | `/companies`, `/prep`, `/mock-interview` | Unique story: **"One platform from Class 3 to placement."** |

> Each must pass the phase 0 check (§11) before it is shown as Live. Things meant for college students
> (placement, mock interviews) are shown as "the road ahead for your students", not as school features.

---

## 2. Story of the page (the order a principal's mind works in)

1. **Hook** — "Become the AI school of your city." (in 5 seconds they know what is in it for the school)
1b. **Admissions** — how TiEEdu brings new parents to the school and keeps them (§14).
2. **Proof it is real** — live product, real screens, a 60-second demo they can play right on the page.
3. **What the child gets** — skills, confidence, a certificate, a portfolio.
4. **What the school gets** — a ready programme, admissions value, a branded platform, reports.
5. **Teachers can run it** — no expert needed, lesson plans, slides, training.
6. **Safe for children** — privacy, consent, no open chat.
7. **Parents love it** — weekly emails, replay cards, showcases.
8. **How it starts** — 4 simple steps, a pilot.
9. **Questions answered** — FAQ.
10. **Action** — book demo / download the book / WhatsApp.

---

## 3. Main page `/schools` — section by section

Each section lists: **message**, **content**, **visual/image**, **interaction**.

### S1. Hero (first screen)
- **Headline (serif, large):** "Your school, the AI school of your city."
- **Sub-line:** "More admissions, prouder parents, future-ready students. India's first agent-building lab for Class 3–12 — with everything your school needs to show it off."
- (Old line "Make your school AI-ready. From Class 3 to Class 12." kept as a second option for A/B testing.)
- **Buttons:** `Book a free demo` (gold, primary) · `Download the school book (PDF)` (outline) · small `WhatsApp us`.
- **Visual:** the live **Agent City 3D island** (existing `AgentCity3D` in lite mode, auto-rotating) on the right, with Tiko waving; on phones a still image of it (fast). Behind it a soft ivory paper texture with thin gold lines.
- **Trust strip under hero:** real counts pulled from code — "N missions · N worlds · N lessons · 36 badges · Class 3–12 · Hindi + English (if true)". Plus "Made in India" and "Signed, verifiable certificates".

### S2. "The world is changing" (why now)
- 3 short cards: *AI is now a basic skill* · *Schools that teach it stand out in admissions* · *Children should be builders, not only users.*
- Mention NEP 2020's focus on coding and computational thinking from early classes and CBSE's AI skill subject — **only after the owner checks the exact wording** (§12).
- **Visual:** a simple illustrated timeline: "Calculator → Computer → Internet → AI agents".

### S2b. "How TiEEdu grows your admissions" (the most important section for the owner of the school)
- A 5-step flow graphic: **Free AI workshop for your area → Leads to your school → Open House AI showcase → Admission → Parents stay (growth reports)**.
- Under it, 4 cards: *We bring parents to you* (workshops, directory, Olympiad round) · *Your school all over social media* (weekly posts, branded replay videos) · *Wow on admission day* (reception screen, open house kit) · *Only you in your area* (area exclusivity, if the owner approves).
- **Visual:** a map of a city with the partner school glowing and parents' pins flowing to it (illustration).
- Link → `/schools/admissions`.
- No % or "guaranteed" claim until real data exists (§8).

### S2c. "Your school gets its own premium website" (§14 G18)
- **Big device mock-up:** laptop + tablet + phone side by side showing the website of a **fictional sample school** ("Sunrise Public School — SAMPLE"; never a real school's name or photos). Inside the laptop the page scrolls slowly by itself (home → admissions → AI Lab → gallery).
- **Theme switcher:** 3–4 chips (Classic, Modern, Heritage, Bright) — clicking one changes the mock-up's look instantly.
- **"See your school's website in 10 seconds":** the visitor types their school name, picks a colour and (optionally) adds their logo → the preview re-draws with *their* school name. Everything stays in their browser; nothing is saved unless they send the demo form, and then the preview settings go with the lead so our call starts with "here is your website".
- **Before / after slider:** a generic old-style school website (illustrated, not any real school) vs the TiEEdu website.
- **Feature list beside it:** admissions form that feeds the leads list, live AI Lab wall, gallery, events and notices, Google map, WhatsApp button, your own web address, edit it yourself, fast on phones.
- Link → `/schools/website`.

### S3. "See it in 60 seconds" — live demo on the page
- Embed the existing **HeroDemo** from `/playground/start` (the first mission) in a framed laptop mock-up: the principal drags 3 blocks and watches Tiko's agent save the day.
- Button under it: "Try the full first mission →" (opens `/playground/start?first=1` in a new tab).
- Fallback: a 30-second screen-recorded video (muted autoplay, captions) for slow connections.
- This is the **strongest selling point** — very few school programmes let a principal try the product before the call.

### S4. The 6 pillars (overview grid)
Big cards with an illustration each, each linking to its deep page:
1. **Agent Lab** — build AI helpers, Class 3–12 → `/schools/agent-lab`
2. **Skill tracks** — Coding, AI & Data, Robotics & IoT, Web & Apps, Cyber Safety, Design → `/schools/platform`
3. **Teacher toolkit** — lesson plans, slides, live class view → `/schools/teachers`
4. **School platform** — your own branded portal, roster, reports, billing → `/schools/platform`
5. **Events & certificates** — Arena, Agent Jam, AIQ quiz, signed certificates
6. **Parents & safety** — consent, weekly summaries, privacy first → `/schools/parents`, `/schools/safety`

### S4b. "One platform, Class 3 to placement"
- A long horizontal journey: **Class 3 Explorer → Class 8 Builder → Class 10 Maker + board prep → Class 12 Creator + career guidance → college prep → placement** on TiEEdu.
- Message: "Your students never outgrow TiEEdu." No other K-12 programme can say this.
- **Visual:** a winding road illustration with Tiko growing up at each stop.

### S4c. "Everything else your school gets" (grid of small cards)
Python practicals in the browser · English Coach · online tests · daily challenges and streaks · free courses · books library · rewards store · student portfolio · AI Teacher Assistant · principal reports · Olympiad. Each card has a Live or Coming badge.

### S5. The learning ladder (Class 3 → 12)
- A horizontal staircase graphic: **Explorer (Class 3–5) → Builder (6–8) → Maker (9–10) → Creator (11–12) → Pro** (exact class ranges from `shared/agent-kit` bands, not typed by hand).
- Click a step → it opens a panel: what children build at that level, a real screenshot, a sample mission, which skills it trains.
- **Visual:** each band has its own small Tiko pose illustration.

### S6. A 40-minute period, minute by minute
- Timeline: *5 min story → 10 min teacher shows the mission on the slide → 20 min children build and test → 5 min share and badge.*
- **Visual:** real photo of a classroom (owner supplies, §7) or an illustration; next to it the real `/teach/slides` screen.
- Message: "Fits your existing computer period. No new timetable needed."

### S7. What every child walks away with
- Radar chart of skills (logical thinking, problem-solving, AI safety, testing, teamwork, communication) — same as in the e-book.
- "Can-do" list per band ("I can make an agent that asks before spending money", "I can spot when an AI is being tricked").
- **Agent Passport + Maker Certificate** shown as real images (certificate PDF rendered to PNG with a sample name "Aarav S." clearly marked SAMPLE).
- Portfolio: student agents in the Gallery; best ones can be requested by companies in the Agent Store (with guardian consent).

### S8. What the school gets (the business case for the principal)
Cards:
- **Ready-to-run programme** — lessons, slides, printables, assessments for the whole year.
- **Admissions edge** — "AI Lab" for the open house: a ready **Open House demo kit** (big-screen Agent City, kids demo their agents to visiting parents).
- **Your brand** — your school logo and colour on the student portal (top plan).
- **Reports for management** — class-wise progress, who is stuck, term reports (sample dashboard image with SAMPLE label).
- **Events that bring pride** — inter-house Arena, Agent Jam, national AIQ quiz, certificates on stage.
- **Teacher growth** — training + teacher certificate (if we add one — §12).
- **Low hardware need** — runs in the browser, works on shared lab PCs and low-end phones; 2D fallback.

### S9. Teachers: "No AI expert needed"
- Split screen: left = teacher dashboard screenshot (`/teach/[id]` live view), right = 4 bullets: class in 2 minutes, picture login cards (no email/phone), see who is stuck live, slides and lesson plans for every mission.
- Training path: onboarding session → teacher handbook → help on WhatsApp → term review (confirm what we actually offer, §12).
- **Visual:** printed login card mock-up (real `/teach/print` output, sample names).

### S10. Safety and privacy (very important for Indian schools)
- Icons + plain lines:
  - No email or phone needed for children (class code + pictures).
  - Guardian consent before anything is shared or shown publicly.
  - No open chat or direct messages for under-18; squads use preset messages only.
  - Public names are first name + initial only.
  - Agents in the Arcade teach children to spot tricks, privacy leaks and unsafe requests.
  - Built with India's DPDP Act (children's data) in mind — **wording to be checked by the owner/lawyer**.
- Link → `/schools/safety` with the full detail.

### S11. Parents
- Weekly summary email mock-up (sample), replay card video loop, guardian consent screen.
- Line: "Parents see progress every Sunday. Children show off what they built."

### S12. A sample year
- 3-term table (Term 1 Explorer/Builder basics → Term 2 Maker worlds + Arena → Term 3 Boss levels, Agent Jam, certificate day). Content from the e-book "sample year" chapter.
- No dates (owner rule).

### S13. How we start (4 steps)
1. **Free demo** (30 min, online or at school) →
2. **Pilot** with 1–2 classes (length and terms from owner, §12) →
3. **Teacher onboarding** + setup of classes and the school portal →
4. **Full launch** + term reviews.
- **Visual:** 4-step path with gold numbered seals.

### S14. Compare (without naming any competitor)
Table: *TiEEdu Agent Lab* vs *A typical coding class* vs *Doing nothing*:
rows — builds real AI agents, safety built in, Class 3–12 ladder, teacher toolkit, parent updates, signed certificates, works in browser, your branding.

### S15. Founding Schools programme (instead of fake testimonials)
- "Be one of our first partner schools." Benefits decided by the owner (e.g. priority support, school featured on the page with permission, early access to new worlds).
- When real schools join: logo wall + 1–2 real quotes with written permission. Until then **no logos, no quotes**.

### S16. FAQ (accordion, also used for Google FAQ rich results)
Examples: Which classes? · Do we need new computers? · Do teachers need coding knowledge? · How much time per week? · Is it safe for children? · Does it work in Hindi? · Can parents see progress? · Is there a certificate? · How is it priced? ("Every school is different — request a proposal.") · Can we try first? · What about internet issues?

### S17. Final call to action
- Big emerald band: "Give your students the skill of the decade." → `Book a free demo` + `WhatsApp +91 90272 32332` + `contact@tieedu.in`.
- Small: "Download the school book (PDF)".

### Always visible
- **Sticky top bar on scroll** with "Book a demo".
- **Floating WhatsApp button** (phones).
- **Exit-light nudge** (once, desktop only): "Take the school book with you" → PDF. No pop-up on phones.

---

## 4. Deep pages

| Page | What it holds |
| --- | --- |
| `/schools/agent-lab` | Every band, every world (cards with screenshot), mission modes, Arcade, Arena, Agent City, certificates; embedded flipbook of the school book. |
| `/schools/platform` | The 6 skill tracks with sample course outlines; school portal tour (roster, teachers, analytics, notices, bookings, billing, white-label) as an image carousel; Live / Coming badges. |
| `/schools/teachers` | Teacher toolkit tour, sample lesson plan PDF, sample slide, login card, training path, teacher FAQ. |
| `/schools/parents` | What parents see, consent flow, weekly email, replay card; a shareable page the school can send to parents. |
| `/schools/safety` | Full safety and privacy detail, data we keep / don't keep, consent, moderation, how to request deletion. |
| `/schools/admissions` | The Admission Growth Engine (§14): workshop kit, directory, social media engine, reception screen, open house, PR kit, growth reports, exclusivity, badge. Sample posts and sample reception screen (marked SAMPLE). |
| `/schools/website` | The personalised school website (§14 G18): full-page screenshots of every template on laptop and phone, the live "your school name" preview, a clickable sample site at `sample.tieedu.in` (or `/s/sunrise-sample`), what the school can edit, web address options. |
| `/schools/teacher-assistant` | The AI Teacher Assistant (§13 N2): paper generator, worksheets, lesson plans, report-card remarks — with sample outputs. |
| `/schools/board-prep` | CBSE AI subject + CS/IP prep, browser practicals, practical file (§13 N3). |
| `/schools/olympiad` | Inter-school AI Olympiad: how schools register, levels, leaderboards, certificates (§13 N4). |
| `/schools/principal` | Principal dashboard tour + sample monthly report PDF (§13 N1). |
| `/schools/pilot` | Pilot steps, what we need from the school (a lab or smart class, 1 coordinator), success measures (from `AGENT_LAB_MASTER_PLAN.md` §10), timeline in weeks (no calendar dates). |
| `/schools/demo` | The lead form (§6). |
| `/schools/thank-you` | "We'll call you within 1 working day" (owner confirms the promise), PDF download, "Try the first mission now". |

---

## 5. Look and feel

- **Palette:** emerald (primary), antique gold (accent, buttons), ivory paper (background), deep wine (small highlights) — the e-book palette the owner chose; scoped under a `.schools-theme` token class like `.al-light`, so it does not change the rest of the site. Logo colour stays as is.
- **Type:** Instrument Serif for headlines (already self-hosted), the site's sans for body. Large, calm spacing.
- **Motion:** gentle reveal on scroll, numbers count up, the staircase steps light up one by one; everything off when the user prefers reduced motion.
- **Images:** every section has a real visual (screenshot, photo or illustration) — no section is plain text.
- **Light only** for this page (like Agent Lab), so the premium look is always the same.
- **Phones first:** most principals will open the link from WhatsApp on a phone. Every section must look great at 360 px wide.

---

## 6. Lead capture (so the page actually brings business)

- **Form fields:** school name, city, state, board (CBSE/ICSE/State/IB/other), classes interested in, approx. students, your role (Principal/Director/Teacher/Parent/Other), name, phone (WhatsApp), email, preferred demo time (morning/afternoon), message, consent tick.
- **Backend:** new table `school_lead` in Postgres (never `db.json`) with status `new → contacted → demo booked → pilot → won/lost`, notes, owner; `POST /api/school-leads` with rate limit + honeypot; email to `contact@tieedu.in` on every new lead; **admin tab "School leads"** to work the list. Reuse the email engine and the request-a-quote pattern from the Agent Store.
- **After submit:** thank-you page, PDF download, and a "add to calendar" option if the owner wants self-booking (Calendly-like slots — §12).
- **Tracking:** which section/button brought the lead (`?src=hero|pricing-faq|whatsapp`), UTM tags so posters/WhatsApp campaigns can be measured.
- **Follow-up emails:** a 3-email series (book → what a pilot looks like → teacher toolkit) — **built but switched off until the owner says yes** (same rule as other campaigns).

---

## 7. Images and visuals — exact shot list

We have no AI image tool here; visuals come from 4 sources:

| # | Source | What | Who |
| --- | --- | --- | --- |
| A | **Real product screenshots** | Captured with Playwright from the real pages at 2× and placed in laptop/phone/tablet frames: mission editor, Flow view, Agent City, Arcade, Arena board, Passport, certificate, teacher live view, login cards, slides, school portal analytics. | Us (automatic, re-run when UI changes) |
| B | **Illustrations (SVG)** | Tiko poses per band, the learning staircase, the 40-min clock, safety icons, 4-step path, "why now" timeline — in the emerald/gold style of the e-book. | Us |
| C | **Real photos** | Children using the lab in a classroom, a teacher at the smart board, a certificate day, an open-house demo. Parents' written consent for any child's face; no faces is also fine (hands on keyboard, backs of heads). | **Owner** (from any session done so far, or one photo shoot) |
| D | **AI-made images (optional)** | Hero mood images (e.g. a bright Indian classroom with screens). Must look clearly like illustration, never pretend to be a real partner school. | Owner supplies, we place |

Rules: next/image with AVIF/WebP, each image under ~200 KB, lazy below the first screen, alt text on all. Sample data in any screenshot is marked "Sample".

---

## 8. Content rules (so nothing misleads a school)

- No price, no launch/season dates (owner decisions).
- No school names, logos, student counts or quotes until real and permitted.
- Counts come from code (`MISSIONS.length`, worlds, lessons, `BADGES.length`) through a small `schoolStats.ts` used at build time.
- Every feature carries its true status: Live / Coming this term. Nothing "Coming" is shown as Live.
- NEP / CBSE / DPDP wording checked by the owner before going live.
- English copy (site rule). A Hindi version of the page is a later phase if the owner wants it.

---

## 9. SEO and sharing

- Server-rendered pages, proper titles/descriptions: "AI & Coding Programme for Schools (Class 3–12) | TiEEdu".
- Target searches: *AI curriculum for schools India*, *AI lab for schools*, *coding classes for schools CBSE*, *robotics and AI programme for schools*, *AI for Class 6 students*.
- FAQ schema, Organization + Course schema, sitemap entries, internal links from home page, `/books`, `/playground`, footer ("For schools").
- **WhatsApp/LinkedIn preview image** (1200×630) made for each page — this is how most schools will see the link first.
- City pages later (e.g. `/schools/in/agra`) only if the owner wants local SEO.

---

## 10. Sales kit that comes from the same content

- The existing **school book PDF** (keep in sync with the page; regenerate when content changes).
- A **1-page brochure PDF** (A4, both sides) made from the page — for printing and WhatsApp.
- A **QR poster** for school visits that opens `/schools?src=poster`.
- A short **presentation deck** for the principal meeting (only if the owner wants — §12).

---

## 11. Build order

| Phase | Work | Size |
| --- | --- | --- |
| 0 | Test every school feature on a local run (teach, join, school-platform admin, bookings, white-label, weekly email) and mark Live / Coming. Collect owner inputs (§12). | 1–2 days |
| 1 | `school_lead` table + API + admin "School leads" tab + email alert; `schoolStats.ts`; `.schools-theme` tokens. | 2 days |
| 2 | `/schools` main page S1–S17 with illustrations and placeholder slots for photos; demo embed; sticky CTA; WhatsApp button. | 4–5 days |
| 3 | Screenshot pipeline (Playwright → framed images), certificate and dashboard sample images; drop owner photos in. | 2 days |
| 4 | Deep pages (§4) + `/schools/demo` + thank-you. | 3–4 days |
| 5 | SEO, share images, nav/footer links, sitemap; speed (LCP < 2.5 s on 4G phone), accessibility, Playwright tests for the form and every section; `next lint` + `next build`. | 2 days |
| 6 | Sales kit: 1-page brochure PDF, QR poster, follow-up emails (off until owner says yes). | 1–2 days |
| 7 (later) | Hindi page, founding-school logo wall, city pages, self-booking demo slots, live counts ("children built N agents this week"). | — |

---

## 12. Decisions and inputs needed from the owner

1. **Photos:** do you have real classroom/session photos (with parent consent)? If not, do we go illustration-only for now?
2. **Pilot offer:** is the pilot free? How long (e.g. 4 weeks)? How many classes?
3. **Founding Schools benefits:** what do the first schools get?
4. **Response promise:** "We call back within 1 working day" — OK?
5. **Demo booking:** form only, or self-booking time slots too?
6. **Teacher training:** what exactly do we give (online session, visit, handbook, teacher certificate)?
7. **Hardware / internet wording:** minimum we promise (browser + internet; any offline mode?).
8. **NEP 2020 / CBSE AI subject / DPDP lines:** OK to mention? Exact wording?
9. **School platform:** which parts should be sold now (it was frozen earlier)? White-label and analytics — Live or Coming?
10. **Robotics & IoT track:** do we supply kits or trainers, or is it online only?
11. **AIQ quiz:** can school students take part? Show it on the page?
12. **Hindi:** Hindi version of the page now or later?
13. **Deck:** do you also want a principal-meeting presentation?
14. **AI key and cost:** the AI Teacher Assistant (N2) needs a paid AI API key — monthly budget per school?
15. **Teacher CPD:** OK to say our teacher course counts towards CBSE's yearly teacher training hours? (needs checking with CBSE rules before we claim it)
16. **"AI-Ready School" badge:** who decides a school has earned it, and what are the rules?
17. **Olympiad:** free or paid entry for schools? Who gives prizes?
18. **Offline box:** do we want to sell a school-LAN version (needs a small server at the school)?
19. **CSR / ATL:** do you have CSR partners in mind for government schools?
20. **Order of the new builds (§13):** confirm the recommended order.
21. **Area exclusivity (G15):** do we offer it? How big is an "area" (pin code / km / city), for how long, and what must the school do to keep it?
22. **Revenue model (G16):** may the school charge parents an "AI & Future Skills" fee? Do we suggest a range? (stays off the public page)
23. **Workshops (G1):** do our trainers run them, or the school's teacher with our kit? Who pays travel?
24. **Directory (G2):** only paying partner schools listed, or every school with the badge? Do we charge for leads later?
25. **Social media engine (G5):** which photos may go in posts (child faces only with parent consent)? Who approves each post — the school always?
26. **School website (G18):** included in every plan or only higher plans? Free `<school>.tieedu.in` for all, own domain on top plan — OK? Can the school remove "Powered by TiEEdu"?
27. **Website setup:** do we promise "ready in 48 hours, done for you"? Who writes the school's text (us or the school)?
28. **Server:** OK to set up wildcard `*.tieedu.in` DNS and automatic SSL for custom domains on the Contabo server?

---

## 14. Admission Growth Engine (what makes a school *want* TiEEdu)

A school does not buy a product because it is big. It buys because **it brings more children to the school**.
These features turn TiEEdu into the school's admission partner. On the page they are the main story (S2b).

### A. Bring new parents to the school
**G1. Free Saturday AI Workshop kit (on the school's campus)**
- The school invites children from its area (not only its own students) to a free 2-hour AI workshop.
- We give: a registration page with the school's name (`/w/<school>-<date>`), WhatsApp/poster invite templates, a ready workshop plan (first missions on Agent Lab), name badges, certificates of participation, and a feedback + "interested in admission?" form.
- Every sign-up goes into the school's **admission leads list** (G-CRM below). Parent consent captured.
- **Size:** ~1 week.

**G2. "AI Schools near me" directory on tieedu.in**
- Public page `/ai-schools` + city pages (`/ai-schools/agra`): partner schools with badge, photos, programme level, "Enquire about admission" button.
- Enquiries go straight to the school (email + WhatsApp + the school's leads list) and we keep a count to show the school "TiEEdu sent you N enquiries".
- SEO for "best AI school in <city>", "CBSE school with AI lab near me".
- **Size:** ~1 week.

**G3. Summer / winter AI camp open to outside children**
- Uses the camp plan (§13 N15) with a public registration page; the school can charge a camp fee (extra income) and gets new parents.
- **Size:** ~3 days on top of N15.

**G4. Host an Olympiad round at the school**
- Partner schools can be a **venue** for the district round of the Olympiad (§13 N4): other schools' children and parents come to their campus.
- **Size:** ~2 days on top of N4.

**G-CRM. Admission leads list for the school**
- Simple list inside the school portal: name, child's class, source (workshop / directory / camp / Olympiad / website bot), status (new → called → visited → admitted), follow-up date, WhatsApp button.
- Lets the school (and us) see exactly how many admissions came through TiEEdu — this becomes our proof.
- **Size:** ~4 days.

### B. Social media and word of mouth
**G5. Social media content engine**
- Every week we auto-make 3–5 ready posts from real activity: "Class 5 built 42 agents this week", badge of the week, top agent of the week, event photo frames — with the school's logo and colours.
- Formats: Instagram post, story/reel (short animated video), WhatsApp status, Facebook post. Download or copy caption with one click.
- The school always approves before posting; child photos/names only with parent consent; first name + initial only.
- **Size:** ~1.5 weeks.

**G6. School logo on replay videos and certificates**
- Replay cards and certificates of a partner school carry "<School name> AI Lab · powered by TiEEdu". When parents share on WhatsApp, the school's name travels.
- **Size:** ~2 days.

**G7. PR and launch kit**
- Press release template ("<School> launches AI Lab for Class 3–12"), local newspaper pitch, launch event plan, banner/hoarding/standee designs, photo checklist.
- "First AI agent lab in your city" only if it is true for that city (we check before saying it).
- **Size:** ~3 days (mostly design).

### C. Wow on admission day
**G8. Reception TV display ("AI Lab live")**
- A full-screen page `/display/<school>` for the reception TV or smart board: live count of agents built, this week's leaderboard (first name + initial), newest certificates, Agent City 3D slowly turning, upcoming events. Auto-rotates, no login on screen.
- Every visiting parent sees it in the first minute.
- **Size:** ~4 days.

**G9. Open House AI Showcase kit**
- Script for student presenters, big-screen slides, a 3-minute "try it yourself" mission for visiting parents and children, table-top standee with QR to the school's portfolio wall.
- **Size:** ~3 days.

**G10. Admission brochure material**
- Ready "AI Lab" page for the school's own brochure, website section text, badge files, photo set, numbers from the school's own dashboard (real only).
- **Size:** ~2 days.

**G11. AI aptitude check for new applicants**
- Short, fun logic + AI-thinking activity for children applying to the school; the school gets a simple report; the parent gets a nice card. Never used to reject a child — only to place and impress (wording checked by owner).
- **Size:** ~4 days.

### D. Keep the parents (retention = next year's fees)
**G12. Term growth report to parents**
- After each term, every parent gets a branded report (school logo): level reached, skills radar, best agent, certificates, teacher's line. PDF + WhatsApp link.
- Builds on §13 N11/N12.
- **Size:** ~3 days on top of N11.

**G13. School-branded app**
- The student/parent app shows the school's logo and colours (white-label already in `school-platform`). A small school looks as premium as a big chain.
- **Size:** ~3 days (finish white-label + test).

**G14. Annual Impact Report for the school**
- One beautiful PDF per year: children active, agents built, certificates, events, Olympiad results, photos — for the management, the admission season and the school's website.
- **Size:** ~3 days.

### E. Exclusivity, income and pride
**G15. Area exclusivity**
- "Only one partner school per area" for founding schools (size of area and rules decided by owner, §12 item 21). Shown on the page as **"Check if your area is still open"** — a pin-code check that says *open* / *1 spot left* / *taken* (true data only).
- Creates urgency: if the school next door joins first, this school cannot.
- **Size:** ~2 days.

**G16. "AI & Future Skills" programme the school can charge for**
- Model where the school adds the programme as a paid add-on for parents, so TiEEdu becomes an income line for the school, not a cost. Numbers and split are the owner's call and never shown publicly; shown on the page only as "Ask how the programme can pay for itself."
- **Size:** content only.

**G17. AI-Ready School badge, plaque and ranking**
- Extends §13 N7: gate plaque, website badge (QR-verified), and a public **ranking of AI schools** by city/state (by real activity, only schools that opt in).
- **Size:** ~3 days on top of N7.

### F. The school's own website
**G18. Personalised premium website for every partner school**
- **What the school gets:** a full, modern website, made and hosted by us, that ties every admission feature together:
  - **Home** — hero with campus photos, "Admissions open" banner, principal's message, key highlights.
  - **Admissions** — enquiry form → goes straight into the school's **leads list (G-CRM)**, WhatsApp and email; campus-visit booking; documents list; fee enquiry (the school decides whether to show fees).
  - **AI Lab** — *live* from TiEEdu: agents built this term, leaderboard (first name + initial), certificates, Olympiad results, best student agents (consented only). This updates by itself, so the website never looks old.
  - **About, Faculty, Facilities, Gallery, Events & Notices, Results & Achievements, Contact** (Google map, phone, WhatsApp button).
  - **News** — fed by the social media engine (G5), so new posts appear every week without work.
  - **Badges** — AI-Ready School badge (G17), board affiliation details as given by the school.
- **Web address:** free `<school>.tieedu.in`; the school's own domain (e.g. `sunriseschool.in`) on the top plan, with SSL.
- **Templates:** 3–4 premium themes (Classic, Modern, Heritage, Bright), school logo and colours from the white-label settings. Works well on phones first.
- **Editing:** simple editor in the school portal — change text, photos, notices, events, gallery, faculty; no coding. Our team does the first setup for the school ("done for you" in 48 hours — promise to be confirmed by owner).
- **Speed and SEO:** server-rendered, images optimised, `School` / `LocalBusiness` schema, sitemap, ready for the school's Google Business Profile — so the school shows up for "best school in <area>".
- **Ownership and safety:** the school owns its content; children's photos/names only with parent consent; small "Powered by TiEEdu" in the footer (removable on top plan — owner decides); if the school leaves, we give it an export of its content.
- **Tech:** multi-tenant site in the main Next.js app — host-name routing (`<slug>.tieedu.in` and custom domains → `/site/[slug]`), tables `school_site`, `school_site_page`, `school_site_media` in Postgres; image uploads reuse the existing photo upload; custom domains need wildcard DNS + automatic certificates on the server (Caddy or certbot) — server work by owner.
- **Size:** ~3 weeks (templates 1 wk, editor 1 wk, domains/SEO/live AI Lab block 1 wk).

**G18-showcase. How we show it on our landing page**
- Build the **real templates first**, fill one with the fictional sample school, then take screenshots with Playwright (laptop 1440, tablet 834, phone 390, 2×) and place them in device frames → these are the "sample photos".
- Live "type your school name" preview on `/schools` (S2c) uses the real template in a small iframe with the name/colour passed in — nothing stored.
- A clickable full sample site so a principal can open it on their phone during the call.
- **Photos for the sample school:** no real school's photos. Use licensed stock photos of Indian classrooms/campuses (free-licence sources such as Unsplash/Pexels — licence checked per photo), our own illustrations, or photos the owner supplies. Each partner school later uses its own photos.

### Rules for this whole section
- No "admissions will grow by X%" until we have real data from partner schools, with their permission.
- Every lead and number is real; every sample is marked SAMPLE.
- Children's data never used for marketing without parent consent; schools approve every post.
- Directory and workshops follow the same safety rules as the rest of the platform (§3 S10).

### Recommended order
| Order | Feature | Why |
| --- | --- | --- |
| 1 | G15 Area exclusivity + "Check your area" | Fastest "yes" from a school; costs little |
| 2 | G1 Workshop kit + G-CRM leads list | Direct admission leads, and our proof |
| 3 | G5 Social media engine + G6 logo on shares | Solves a weekly pain; free marketing for both |
| 4 | G8 Reception display + G9 Open House kit | Wow on admission day |
| 5 | G2 Directory | We become a lead source for schools |
| 6 | G12 term report, G13 branded app, G14 impact report | Retention |
| 7 | G7 PR kit, G10 brochure, G11 aptitude, G3 camps, G4 Olympiad venue, G16, G17 | Pride, income and reach |

| 2b | G18 School website (templates + sample first, so the landing page can show it) | The single most visible "wow" for a principal; ties all admission features together |

Total G1–G18: roughly 10–11 engineer-weeks, plus design and owner decisions (§12 items 21–28).
**Suggested overall order:** landing page (§11) → G18 templates + sample site (for S2c) → G15 + G1 + G-CRM → G18 editor + domains → G5/G6 → §13 N2 + N1 → G8/G9 → the rest.

---

## 13. New features to build for schools

Everything here is **new**. On the page each shows as "Coming soon" until built and tested.
Recommended order = the order below (most impact for least work first).

### N1. Principal dashboard + monthly report (management)
- Whole-school view: classes compared, active students, who is stuck, teacher activity, badges and certificates earned, events joined.
- **Monthly PDF report** for the management meeting (auto-made, emailed to the principal on the 1st).
- Built on the `/teach` class data + school-platform analytics; new role "School head" sees all classes of the school.
- **Size:** ~1 week.

### N2. AI Teacher Assistant (biggest seller with teachers)
- **Question paper generator** (class, subject, chapter, marks pattern, difficulty → paper + answer key, PDF/Word).
- **Worksheet maker**, **lesson plan maker** (40-min format), **report-card remarks writer** (from marks + teacher's notes, polite, editable).
- Teacher always reviews before use; nothing goes to students automatically; children's names are not sent to the AI.
- Daily limit per teacher; school plan sets the limit. Needs an AI API key (owner, §12 item 14).
- **Size:** ~1.5 weeks.

### N3. CBSE AI subject + CS/IP board prep
- Lessons, MCQ banks and sample papers mapped to the CBSE AI skill subject (Class 9–10 and 11–12) and Computer Science / Informatics Practices (Python).
- **Browser practicals** on the existing code runner, with auto-checked tasks.
- **Practical file generator** (student's programs + outputs → printable practical file).
- Needs syllabus mapping + question content (owner/content team).
- **Size:** structure ~1 week; content separate.

### N4. Inter-school AI Olympiad
- Schools register; rounds: school round (online, secure mode) → district/state leaderboard → national final (reuse Arena + AIQ engines, rank cards, signed certificates).
- School gets a pride page ("Top 3 in Agra") — free marketing for us, as every school shares it.
- **Size:** ~1 week (engine exists).

### N5. Student portfolio page
- Every student gets one link: agents built, certificates (with QR), badges, Olympiad ranks, projects.
- Minors: first name + initial, guardian consent before it is public; private by default.
- Useful for college and abroad admissions; links to the college prep platform later.
- **Size:** ~4 days.

### N6. Career guidance (Class 9–12)
- Short aptitude and interest test → suggested tech career paths → roadmap of what to learn on TiEEdu → hands over to college prep after Class 12.
- Report for the student and parent (PDF).
- **Size:** ~1 week + question content.

### N7. "AI-Ready School" badge and plaque
- A school that runs the programme for a term and meets set rules (e.g. % students active, certificates earned, one event joined) gets a verifiable badge (QR link to tieedu.in) for its website, a certificate and a printed plaque.
- Rules decided by the owner (§12 item 16).
- **Size:** ~3 days.

### N8. "Our AI Lab" website widget
- One line of code the school pastes on its own website: shows its students' best agents and certificates (consented only), with "Powered by TiEEdu".
- Free backlinks and trust for us.
- **Size:** ~3 days.

### N9. Teacher certification "AI for Teachers"
- Short course in the Course Library: what AI is, running the Agent Lab, using the Teacher Assistant safely, classroom safety.
- Signed teacher certificate; hours shown on it (CPD claim only after checking, §12 item 15).
- **Size:** structure ~3 days; videos by owner.

### N10. Coding homework with auto-check
- Teacher assigns a mission or a Python task with a due date; system checks and gives marks; late/missing list for the teacher.
- **Size:** ~4 days.

### N11. PTM report card (AI skills)
- One page per child for parent-teacher meetings: level, skills radar, badges, teacher's remark (can come from N2), next goal.
- **Size:** ~3 days.

### N12. Parent view upgrade
- The weekly summary becomes a small parent page: progress over time, replay cards, certificates, upcoming events. Private link, no password needed.
- **Size:** ~4 days.

### N13. Parent workshops kit
- Ready sessions the school can host (online by us or at school): "AI and your child", screen time, cyber safety. Slides + handout + feedback form.
- **Size:** ~2 days (content mostly).

### N14. Science exhibition / hackathon kit
- 20+ ready AI project ideas by class, step-by-step guides, display poster templates, judging sheet. School hackathon mode on the Arena engine.
- **Size:** ~4 days + content.

### N15. Camps and clubs
- Summer/winter AI camp (5–10 day plan) and weekend AI club plan, with a camp certificate. Schools can run it themselves or book our trainers (`Booking`).
- **Size:** ~3 days (mostly packaging existing missions).

### N16. Annual Day ceremony kit
- Certificate list for the year, stage slides with student agents, trophy/winner list, printable certificates in one click.
- **Size:** ~2 days.

### N17. Hindi + regional languages
- Agent Lab UI, missions and the schools page in Hindi first; then Marathi, Tamil, Bengali etc. as demand comes.
- **Size:** Hindi ~1.5 weeks (text extraction + translation + checks).

### N18. Low-internet / offline mode
- Phase 1: missions work offline after first load (service worker cache), runs sync when back online.
- Phase 2 (optional): a small "school box" server on the school LAN for schools with very poor internet.
- **Size:** phase 1 ~1 week; phase 2 separate project.

### N19. CSR and Atal Tinkering Lab model (government schools)
- A page and pitch for companies to sponsor the programme in government schools (CSR), and a fit for schools that already have Atal Tinkering Labs.
- Sponsor dashboard: schools covered, children active, certificates earned (aggregates only).
- Exact CSR / ATL rules checked before any claim.
- **Size:** ~1 week.

### Not building
- A full school ERP (attendance, fees, timetable, transport). That market is crowded and pulls us away from AI and skills. If a school asks, we integrate with their ERP later instead.

### Recommended order
| Order | Feature | Why first |
| --- | --- | --- |
| 1 | N2 AI Teacher Assistant | Teachers happy → school buys |
| 2 | N1 Principal dashboard + monthly report | The decision maker sees value every month |
| 3 | N3 CBSE board prep + practicals | Tied to the syllabus, so it is not seen as "extra" |
| 4 | N4 Inter-school Olympiad | Free marketing, new schools come to us |
| 5 | N5 Student portfolio | Completes the "Class 3 to placement" story |
| 6 | N11 PTM report, N12 parent view, N10 homework | Daily-use features |
| 7 | N7 badge, N8 widget, N16 Annual Day kit | Pride and visibility for the school |
| 8 | N6 career, N9 teacher course, N13–N15 kits | Content-heavy, needs owner input |
| 9 | N17 languages, N18 offline, N19 CSR | Reach more schools |

Total for N1–N16: roughly 10–12 engineer-weeks, plus content from the owner. The landing page (§11) comes first, so we can start selling while these are built.
