# Phase 0 Audit — what is really live on tieedu.in

> Checked 2026-11-24 against the live site (`https://tieedu.in`) and live public API (`/api/...`), logged out.
> Source for the `/everything` page and the TiEEdu Book. Rule: only `Live` items are shown as live.
> Status key: **Live** = opens and works · **Live (thin)** = opens but little or no content yet · **Login** = opens; content needs sign-in · **Not live** = 404 or not deployed · **Retire** = live but should not be promoted.

---

## 1 · Headline numbers (from live API — safe to print)
| What | Live value | Source |
|---|---|---|
| Courses | **32** (23 free, 9 paid) | `/api/courses` |
| Company hubs with prep modules (full Plan·Train·Test·Track) | **7** | `/api/companies` |
| Company guide pages (CTC, rounds, eligibility) | **21** (7 above + 14 guide-only) | `/company/[slug]` all 200 |
| Skill tests | **112** in 11 categories | `/api/skill-test/skills` |
| Interview course | **50** masterclass modules, free | `/api/interview-course/modules` |
| Practice problems | **65** across 11 DSA topics | `/api/practice/home` |
| Company timed tests | Infosys SE (full + 5 sectionals), Wipro iOS (5 milestones + full mock); TCS NQT company set | `/api/practice/tests`, `/companies` |
| Drops (feed posts) | 55 | `/api/drops/count` |
| Career tracks | 5 | `/api/tracks` |
| Store items | 7 digital (in stock) + 5 physical (out of stock) | `/api/store` |
| Students (public counter) | 1,700 | `/api/public/stats` |
| Offer stories on offer wall | **0** | `/api/offers` |
| Sitemap URLs | 227 | `/sitemap.xml` |

## 2 · Courses (32) — branch · price · level · hours
**Free (23):** Digital Electronics (ECE, 5h) · Operating Systems (CSE, 8h) · Basic Electrical Engg (Year 1, 5h) · C Programming (CSE, 13h) · DBMS (CSE, 8h) · Computer Networks (CSE, 8h) · Python Programming (CSE, 14h) · Engineering Mathematics I (Career, 6h) · Signals & Systems (ECE, 8h) · Aptitude & Reasoning Mastery (Career, 4h) · Git & GitHub (Career, 5h) · Cryptography & Network Security (CSE, 46h) · Excel for Students (Career, 3h) · Fluid Mechanics (Mech, 8h) · Generative AI Essentials (AI-DS, 15h) · Linux & Shell (Career, 5h) · SQL & Databases (Career, 5h) · Web Development Bootcamp (Career, 8h) · Prompt Engineering Masterclass (AI-DS, 12h) · Building Apps with LLMs (AI-DS, 20h) · Resume + LinkedIn (Career, 2h) · Thermodynamics (Mech, 8h) · ML Fundamentals (AI-DS, 20h)

**Paid (9, live prices):** AI.FIRST ₹99 · AI Literacy for Everyone ₹99 · Coding Foundations ₹99 · Python for AI ₹99 · Deep Learning ₹99 · Generative AI for Students ₹109 · AutoCAD Fundamentals ₹199 · DSA Mastery ₹219 · Advanced Data Structures ₹1,299

All 32 are certificate-eligible (tiers: foundation / professional / premium). No active offers right now.
Branch pages that work: `year1, cse, ece, eee, mech, civil, ai-ds, career` (note: slug is `year1`, not `year-1`).

## 3 · Company prep — pricing ladder (live)
Modules: 1 = ₹99 · 2 = ₹169 · 3 = ₹219 · 4 = ₹249 (complete pack).
Infosys SE pack ₹169 (2 premium modules: Technical + HR Q&A) · Accenture ₹99 (1 module) · TCS NQT, Wipro iOS: free modules · Cognizant GenC, Mphasis, Wipro Elite: hub live, **0 modules** (guide content only).
> ⚠ TCS NQT ₹219 vs ₹169 is still undecided (memory note) — live shows TCS NQT with 0 premium modules. Needs owner decision before printing.

## 4 · Route-by-route status
### Live — public, real content
`/` · `/about` · `/contact` · `/privacy` · `/terms` · `/refund-policy` · `/cookies` · `/companies` · all 21 `/company/[slug]` · `/company/[slug]/[topic]` · `/compare` + `/compare/[pair]` · `/courses` + 8 branch pages + `/courses/[slug]` · `/tracks` + `/tracks/[slug]` · `/skill-test` · `/verify` · `/interview-course` · `/offer-check` · `/internships` · `/drops` · `/colleges` · `/recruiters` · `/talent` · `/project-pulse` · `/project-pulse/join` · `/aiq` (+ register, practice, leaderboard) · `/login` · `/signup` · `/tpo/login`

### Login — opens, content after sign-in
`/daily` (Daily challenge) · `/calendar` (Test dates & countdown) · `/study-groups` · `/campus` · `/college-leaderboard` · `/my-courses` · `/my-certificates` · `/skill-test/my-certificates` · `/skill-test/skill-passport` · `/mock-drive/*` · `/mock-interview` · `/peer-mock` · `/english-coach` · `/debrief` · `/drive-day` · `/practice` + dsa/companies/tests · `/rewards` · `/streak` · `/welcome` · `/account` · `/tpo/*` · `/project-pulse/teacher|student` · `/school` · `/track` (+ head, admin, app, trainer, attendance, tests, reports, me)

### Live (thin) — exists, don't promote as a big feature yet
| Route | Why |
|---|---|
| `/offers` | Offer wall has **0** stories |
| `/practice` code runner | API says `runner: false` — coding problems can't execute on live (Piston output-limit script pending) |
| Cognizant GenC, Mphasis, Wipro Elite hubs | Hub page live, 0 prep modules |
| 14 guide-only company pages | Guide content only, no practice/test |
| Store physical swag | Out of stock |

### Not live (404 on tieedu.in)
`/fellowship` and all sub-pages · `/hq` — branch `feat/fellowship-hq` not merged/deployed. → **Coming soon** at most, or leave out.
`/track/student` — no such page; student view is `/track/me`, trainer's student view is `/track/student/[id]`.

### Retire / fix before launch
| Item | Issue |
|---|---|
| `/diwali` | Still live and says "50% OFF + Free Membership", but sale ended 10 Nov (`/api/festival` → `active:false`). Cleanup planned for 11 Nov didn't happen. Don't link it; remove or redirect. |
| `/drives` | Redirects to `/mock-drive/drives` — it is **mock drives**, not real placement drives. Copy must say "Mock drives". |
| `/guarantee` | It is an **Accuracy guarantee** (content accuracy), not a placement guarantee. Plan wording fixed. |
| `/study-plan` | Redirects to homepage when logged out — check logged-in behaviour in Phase 2 before listing. |
| Old spelling "TieEdu" | Still visible on `/courses` (13×), `/company/accenture` (5×, incl. page title), `/` (2×). Some may be identifiers; check visible text. |
| Docs/helpbooks | 8 helpbook PDFs + institutional brochure exist in repo (`docs/helpbooks`, `brochure/`) but are **not downloadable on the site** yet → Phase 2 must copy them into `public/downloads/`. |

## 5 · Corrections to the plan's feature list
| Plan said | Reality |
|---|---|
| 31 courses | **32** (Coding Foundations was missing) |
| 21 company hubs | **7 hubs with prep + 14 guide pages** |
| Daily briefing | Daily **challenge** |
| Calendar of drives/events | **Test dates & countdown** |
| Debrief = log a real interview | "**After a rejection**" — learn what to fix |
| Placement drives (real) | **Mock drives** |
| Placement guarantee | **Accuracy guarantee** |
| Campus Track student page `/track/student` | `/track/me` |
| CNS course `published:false` | **Live now** (free, 46h) |
| Fellowship public | **Not deployed** |

## 6 · Screenshot list for Phase 2 (logged-in demo account needed)
Home · /everything hero (after build) · /courses · one course player · /company/tcs-nqt hub · company guide page · /practice · a timed test + result · /mock-drive · /skill-test + certificate · skill passport · /verify result · /offer-check · /drops (phone frame) · /daily · /rewards + store · /tpo dashboard · /tpo/reports · /track/head · /project-pulse teacher + student · /school (phone frame) · /recruiters · /aiq.
> Needs: a demo student account, a demo TPO login, a demo teacher login (no real student data in screenshots).

## 7 · Decisions still needed from owner (unchanged + new)
1. Contact block for booklet (phone, WhatsApp, email, address).
2. TCS NQT price (₹219 vs ₹169).
3. Fellowship: leave out, or show as "Coming soon"?
4. OK to print live numbers above (1,700 students, 32 courses, 112 skill tests, 50 modules)? Offer wall count (0) will not be printed.
5. `/diwali`: remove/redirect now?
6. Team edition of booklet — yes/no.
7. Print-shop file needed, or PDF only?
8. Demo logins for screenshots (student / TPO / teacher).
