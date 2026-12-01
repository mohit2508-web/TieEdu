# Course Library Plan — a structured, author-led, world-class course section

> Goal: turn `/courses` from a mixed list of 31 courses into a **structured library**.
> Every course sits in a clear Category → Subject, every course has a real named author
> with a profile page, the catalogue and course pages look premium, images always
> render properly, and anyone can learn here: an 80-year-old, a student from abroad,
> a first-year engineering student.

Written 2026-12-01. Nothing built yet.

---

## 0. What is wrong today (found in the code)

| Problem | Where | Detail |
|---|---|---|
| Categories are free text and inconsistent | `category:` in each `backend/src/data/*Course/index.ts` | 11 different strings for 31 courses: "AI & Data Science" vs "Artificial Intelligence", "Computer Science" vs "Programming", "Career", "Tools", "Databases", "Web Development"… No hierarchy. |
| Two overlapping groupings | `Course.category` + `Course.branch` (`COURSE_BRANCHES`: cse, ai-ds, ece, eee, mech, civil, career, tools) + `Course.bucket` (A–E) | Three systems that do not agree. A visitor sees a mix, not a library. |
| No authors | `db.instructors` is seeded `[]` (`backend/src/data/db.ts:2318`); `Course.instructor_id` optional | The instructor block exists in `CourseDetailSections.tsx` but never shows because no instructor is on file. One instructor per course only; no author page; no "all courses by this author". |
| No covers | every seed course has `thumbnail_url: ''` | Cards fall back to generated SVG covers. Uploaded covers use `object-cover` in fixed boxes (4:3 desktop, 16:9 mobile, 168×76 card) so the same image gets cropped three different ways and text in covers gets cut. |
| Duplicate / thin courses | `genaiCourse` vs `genaiEssCourse`, `pythonCourse` vs `pyAiCourse`, `dsaCourse` vs `adsCourse`, etc. | No quality bar decides what stays published. |
| Only engineering subjects | — | No Psychology, Biotech, Neural Networks as its own subject, Professional Development as a proper category. |
| No reading-comfort or international support | — | No text-size control, no read-aloud, no plain-language mode, prices only in ₹. |

What already works and is kept: the course engine (modules, lessons, 13 block types, quizzes, exam, project, certificates, readiness test), catalogue filter/sort/facets in `backend/src/lib/catalog.ts`, admin cover editor `CourseThumbnailEditor.tsx`, the `/courses/branch/[slug]` pages.

---

## 1. The structure — Categories → Subjects → Courses

Replace the old free-text `category` string + `branch` + `bucket` with one controlled list of Categories → Subjects, managed in admin (not hard-coded strings).

### 1.1 Categories (top level, ~8)

| Category | Example subjects | Existing courses that move here |
|---|---|---|
| **Academic (University)** | Computer Science, Electronics, Electrical, Mechanical, Civil, Engineering Maths | C, OS, CN, DBMS, ADS, Digital Electronics, BEE, Signals & Systems, Thermodynamics, Fluid Mechanics, Maths-1, CNS |
| **Artificial Intelligence** | AI Literacy, Machine Learning, Neural Networks, Deep Learning, Generative AI, LLM Apps, Prompt Engineering | AI.FIRST, AI Literacy, Python for AI, ML, DL, GenAI, GenAI Essentials, Prompt Eng, LLM Apps |
| **Programming & Software** | Programming Languages, DSA, Web Development, Databases | Python, DSA, Web Dev, SQL |
| **Tools & Technology** | Git, Linux, Excel, CAD | Git, Linux, Excel, AutoCAD |
| **Life Sciences & Biotech** | Biotechnology, Genetics, Bioinformatics, Microbiology | none yet |
| **Mind & Behaviour** | Psychology, Cognitive Science, Learning Science | none yet |
| **Professional Development** | Career & Placement, Communication, Resume & LinkedIn, Aptitude, Leadership | Resume, Aptitude |
| **Everyday Learning** | Digital basics, Safe internet & money, Using AI in daily life | none yet — the "anyone at 80" door |

Rules:
- Every course has exactly **one primary Category + one primary Subject**, plus up to 3 secondary subjects (so Neural Networks can show under AI and under Academic → CSE).
- A Category or Subject with zero published courses is **not shown** on the public site (no empty shelves). Admin can switch on "Coming soon + notify me" per subject once an author is signed.
- Branch pages (`/courses/branch/cse` etc.) stay and redirect (301) to the matching Academic subject page, so old links and SEO keep working.

### 1.2 Second dimensions (filters, not hierarchy)

- **Course type:** University syllabus · Skill course · Career / placement · Exam prep · Short course (< 2 h)
- **Audience:** School student · College student · Working professional · Lifelong learner (any age) · Teacher
- **Level:** Beginner · Intermediate · Advanced (existing `level`)
- **Language** of lessons and captions (existing `audio_language`, `caption_language`)
- **Duration** bands, **Free / Paid**, **Certificate yes / no**
- **University mapping** (Academic only): university + semester + subject code, e.g. "AKTU · Sem 3 · KCS-301", so a student can find "my syllabus".

### 1.3 Data model change (backend/src/data/db.ts)

```ts
interface CourseCategory { id; slug; name; tagline; description; icon; accent_color; cover_url; order; published }
interface CourseSubject { id; slug; category_id; name; description; cover_url; order; published }

Course += {
  category_id: string;         // required after migration
  subject_id: string;          // required after migration
  secondary_subject_ids?: string[];
  course_type: 'syllabus' | 'skill' | 'career' | 'exam_prep' | 'short';
  audiences: Audience[];
  university_map?: { university: string; semester?: number; code?: string }[];
  author_ids: string[];        // replaces instructor_id (kept read-only for back-compat)
  reviewer_ids?: string[];     // "Reviewed by" — subject experts
  last_reviewed_at?: string;   // shown as "Updated Nov 2026"
}
```

Migration: a one-time mapping table (31 rows, in §1.1) fills `category_id`/`subject_id` from today's `category`/`branch`. The old free-text `category`, `branch` and `bucket` stay readable for one release, then are removed. `withCourseDimensions` is updated to fill the new fields.

---

## 2. Authors — every course has a real person behind it

### 2.1 Author profile (extends the existing `Instructor`)

```ts
interface Author {
  id; slug;                     // /authors/<slug>
  name; title;                  // "Professor of Computer Science"
  photo_url;                    // square, min 600×600
  short_bio;                    // 1–2 lines for cards
  bio;                          // markdown, long
  credentials: string[];        // "PhD, IIT Delhi", "15 years teaching"
  expertise_subject_ids: string[];
  languages: string[];
  links: { linkedin?; website?; youtube?; scholar? };
  verified: boolean;            // admin has checked identity + credentials
  consent_at: string;           // author agreed to be listed
  // real numbers only, computed — never typed in:
  stats: { courses; learners; completions; avg_rating? }
}
```

Rules (same honesty rules as the rest of the site): no invented authors, no invented numbers. A stat that has no real data is hidden, not estimated. An author is shown publicly only after `verified` and `consent_at` are set.

### 2.2 Public pages

- **`/authors`** — "Our authors": grid of verified authors, filter by Category, search by name.
- **`/authors/[slug]`** — author page: photo, title, credentials, bio, links, real stats, **all their courses grouped by Category/Subject**, and "Start with this course" (their most-completed beginner course). Person schema for SEO.
- **Course page byline** right under the title: photo + "Written by **Name**, Title" (multiple authors supported) + "Reviewed by …" + "Updated Nov 2026". Click → author page.
- **Course cards** show the author's small photo + name.
- **Catalogue** gets a "Learn from our authors" rail and an **Author** filter.

### 2.3 Admin

- Author manager in course admin: create / edit / verify / hide, photo upload with square crop, consent date.
- Course editor: pick 1+ authors and reviewers.
- Optional later: an author login (reuse `/teach`) where authors see their own course numbers — real enrolments, completions, drop-off lesson, ratings. Read-only at first.

### 2.4 First author

The owner named an author ("Surrander Pengupta" in the request — exact spelling to confirm). No such name exists in the code today. Needs from the owner: exact name, title, photo, bio, credentials, links, written consent, and which courses are theirs (existing ones, or new ones they will write).

---

## 3. Catalogue page redesign (`/courses`)

Order of the page, top to bottom:

1. **Hero** — one line promise ("Learn anything, properly — from real teachers"), large search box with suggestions (courses, subjects, authors), and 4 quick doors: *My university syllabus* · *Get placed* · *Learn AI* · *Just curious*.
2. **Continue learning** (signed-in only — already exists).
3. **Categories grid** — 8 large visual tiles (icon, accent colour, course count, 1-line tagline). This is the "library" moment that should impress.
4. **Featured paths** — the existing learning tracks, presented as "Paths: zero to job-ready in AI", etc.
5. **Learn from our authors** — horizontal rail of verified authors.
6. **Popular this month** / **New** — real enrolment data only.
7. **Full catalogue** with the filter rail: Category → Subject (nested), Type, Audience, Level, Language, Duration, Free/Paid, Certificate, Author.
8. SEO copy block (exists).

New pages:
- **`/courses/[category]`** — category landing: hero with cover, subjects as chips/cards, top authors in this category, all courses grouped by subject.
- **`/courses/[category]/[subject]`** — subject landing: what this subject is, recommended order ("start here → then → then"), courses, authors.
- Route clash check: `/courses/[slug]` is the course page today. Use `/learn/[category]/[subject]` **or** keep `/courses/s/[category]` — decide in Phase 1 (recommended: `/learn/...`, short and clean).

New course card: fixed 16:9 cover, Category colour stripe, title (2 lines max), author photo + name, level · hours · language, free/price, "Certificate" badge, progress bar if enrolled. Same card everywhere (home rails, author page, category page).

---

## 4. Course page redesign (`/courses/[slug]`, 1,846 lines today)

Layout (desktop two columns, mobile one column with a sticky bottom bar):

1. **Breadcrumb** Category › Subject › Course.
2. **Hero** — title, subtitle, author byline, level · hours · lessons · language · captions · last updated, real rating if any, cover or a preview-lesson video on the right.
3. **Sticky enrol card** — price/free, "Start learning" / "Continue", what is included (lessons, quizzes, exam, project, certificate, lifetime access), readiness test link if the course has one.
4. **What you will learn** (outcomes, two-column ticks).
5. **Who this is for / What you need first** (audience, prerequisites — exists).
6. **Syllabus** — modules accordion with lesson titles, durations, free-preview markers; "Expand all".
7. **Try a free lesson** — first lesson readable without login.
8. **About the author(s)** — full card, link to author page, "More courses by this author" row.
9. **University mapping** (Academic) — "Covers AKTU KCS-301 Units 1–5".
10. **Certificate preview** — image of the real certificate for this course.
11. **Reviews** — only real reviews from learners who completed ≥ 30 %; hidden until there are at least 3.
12. **FAQ** and **Related courses** (same subject, then same author).

Lesson reader gets the reading-comfort controls in §6.

---

## 5. Images that always look right

1. **Audit first** — script that lists every course cover, lesson image and author photo: missing, broken URL, wrong size, wrong ratio, no alt text. Output a report before fixing.
2. **One cover spec**: 1600×900 (16:9), text and faces inside the central safe zone. Admin upload rejects images under 1200×675 and shows a live preview of how the card, hero and mobile crops will look (extend `CourseThumbnailEditor.tsx`).
3. **Focal point** stored with each cover (`cover_focus: {x,y}`) and applied as `object-position`, so crops keep the important part.
4. Use the **same 16:9 box** on card, hero and mobile — drop the 4:3 / 168×76 variants that crop differently.
5. **Generated covers stay as fallback** but become Category-themed (Category colour + subject icon + title), so 31 courses without uploads still look designed, not empty.
6. **Lesson images**: max width, tap/click to zoom (lightbox), white backing for transparent PNG diagrams in dark mode, required alt text, lazy-load below the fold, responsive sizes through the Next image optimizer.
7. **Author photos**: square, 600×600 min, circle crop with focal point.

---

## 6. Anyone can learn — 80-year-olds, foreigners, first-timers

### 6.1 Reading comfort (lesson reader + course page)
- **Text size** control A / A+ / A++ (scales the whole lesson, saved per user).
- **High-contrast** and **dyslexia-friendly font** options; respects reduced-motion.
- **Read aloud** button on every lesson (browser speech, no cost), with play/pause and speed.
- Big buttons (min 48 px), one clear "Continue" action, no swipe-only gestures, no timers on lessons.
- **Captions + transcript** for every video (required in the quality bar, §7).

### 6.2 Plain language
- Each lesson starts with a 3-line **"In simple words"** summary written by the author.
- **Glossary** — new `term` block: hard words underlined, tap shows a one-line meaning. Each course has a glossary page.
- Authoring rule: no jargon without a definition the first time it appears.

### 6.3 International learners
- Site copy already English. Each course shows its language clearly.
- **Currency display** — show an approximate USD/EUR price next to ₹ for visitors outside India; checkout still in ₹ via Razorpay international cards (owner to confirm international payments are enabled).
- No India-only assumptions in global courses (Academic category is clearly labelled "Indian university syllabus").
- **Translated editions** later: a course can have language editions (Hindi, etc.) as separate linked versions; the page shows "Also available in …". Owner decides which languages and who translates.

### 6.4 Everyday Learning category
Short, gentle courses for people who are not students — digital basics, safe UPI and scam awareness, using AI tools in daily life — written at the simplest level, large-text by default. Needs an author.

---

## 7. A quality bar — so there are no "useless" courses

### 7.1 Course blueprint (every published course must have)
- Category + Subject, course type, audience, level
- At least one verified author; reviewer for Academic and AI courses
- Cover meeting spec, 1-line subtitle, outcomes (≥ 4), prerequisites, audience
- Hours estimate, language, captions on all videos
- Module quizzes, final exam, certificate settings
- "In simple words" summary on every lesson
- One free preview lesson

### 7.2 Completeness score in admin
Each course shows a score out of 100 and the missing items. Below 70 → cannot be published (admin override with reason). Shown on the course list in admin so weak courses are obvious.

### 7.3 Audit of the existing 31 courses (Phase 0)
For each course: completeness score, lesson count, real enrolments, completion rate, overlaps. Decision per course: **Keep · Improve · Merge · Retire (unpublish)**. Likely merges to look at: GenAI + GenAI Essentials, Python + Python for AI, DSA + ADS. The owner makes the final call on every Retire/Merge — nothing is deleted, only unpublished.

---

## 8. Analysis — see how the library is doing

Admin "Library" dashboard:
- **Coverage map** — grid of Categories × Levels showing course counts, so gaps are visible (e.g. "Biotech: 0 beginner courses").
- Per Category / Subject / Author: enrolments, completion %, average progress, revenue, ratings.
- Per course: **drop-off lesson** (where learners stop), quiz pass rates, time spent, search terms that found it.
- **Search with no results** list — what learners want that we do not have.
- Author view: the same numbers for their own courses only.

All from real progress data already stored; no estimated numbers.

---

## 9. New subjects asked for

| Subject | Category | Status |
|---|---|---|
| Neural Networks | AI (+ Academic secondary) | Can be split out of the existing Deep Learning course as its own subject page; a dedicated course needs an author. |
| Psychology | Mind & Behaviour | Needs author + content. |
| Biotech | Life Sciences & Biotech | Needs author + content. |
| Professional Development (communication, leadership, workplace skills) | Professional Development | Resume + Aptitude move here; more courses need authors. |

The structure, pages and empty-state are built now; **no placeholder or invented course content is published**. Subjects stay hidden (or "Coming soon + notify me") until a real course is ready.

---

## 10. Going further — what makes it world-class, not just organised

### 10.1 Finding the right course in 30 seconds
- **"Find my course" guide** — 3 questions (What do you want? Where are you now? How much time per week?) → one recommended course + a path. Reuses the existing `CourseWizard` on `/courses`, rebuilt around Categories and Audience.
- **Smart search** — typo-tolerant, searches course titles, subjects, lesson titles, author names and glossary terms ("backprop" finds the Neural Networks lesson). Results grouped: Courses · Lessons · Authors · Subjects.
- **"Start here" per Category** — every Category page names one beginner course as the front door.
- **Prerequisite map** — on the Subject page, a simple visual of which course comes before which (data already exists: `prerequisite_course_id`).

### 10.2 Credentials beyond single courses
- **Category certificates** — finish a set of courses in one Category (e.g. 4 AI courses) → a signed "AI Foundations" certificate. Uses the existing Ed25519 certificate system; a new certificate style only.
- **Bundles** — buy a Subject or a path as one bundle at a lower price (existing combo/coupon logic).
- **Skill badges** on the learner profile per Subject completed; shareable to LinkedIn (existing `linkedin_share`).

### 10.3 Learning together
- **Q&A under every lesson** — learners ask, others answer; the author's answers are marked "Author". Moderated by admin; reported posts hidden.
- **Ask the author** — authors can pin the best answers into the lesson as an FAQ.
- **Live office hours** — optional monthly live session per author (reuse the Masterclass events system), recording added to the course.
- **Study groups by course** (existing `/study-groups`, linked from the course page).

### 10.4 Videos that sell the course
- **60–90 sec trailer** per course (author on camera: what you will learn, who it is for), shown in the course page hero.
- **Author intro video** (1 min) on the author page.
- Both optional; the page works without them.

### 10.5 Learn anywhere
- **Lite mode** for slow internet — text-first lessons, images on tap (Drops already has a lite mode to reuse).
- **Download lesson as PDF** for offline reading and printing (helps older learners who like paper).
- **Resume exactly where you stopped** on any device, already partly there through progress; make the "Continue" button the first thing on home and course page.
- **Gift a course** — buy a course for a parent, grandparent or friend; they get an email with a simple sign-up link.

### 10.6 Trust — why people should believe the content
- **"How we make courses" page** — the process: author writes → subject expert reviews → editor checks plain language → published. Linked from every course page.
- **Editorial standards** — sources cited in lessons where facts or research are claimed (very important for Psychology and Biotech).
- **Corrections log** — "Updated Nov 2026: fixed example in Lesson 4". Learners can report a mistake from any lesson; admin sees a queue.
- **Course editions** — Academic courses are labelled with the syllabus year ("AKTU 2026–27 syllabus"); when the syllabus changes, a new edition, and enrolled learners are told.

### 10.7 Author pipeline — so the library keeps growing
- **"Teach on TiEEdu" page** — apply with subject, credentials, sample lesson. Admin review queue: Applied → Sample reviewed → Approved → Contract → Writing → In review → Published.
- **Author kit** — a course template (the blueprint in §7.1 as a ready-to-fill structure), a style guide for plain language, cover and photo specs, a sample great lesson.
- **Content calendar** in admin — which course is being written by whom, expected date, status. Shows the owner the pipeline for each Category.

### 10.8 Measuring success (targets to review monthly)
| Measure | Why it matters |
|---|---|
| Search → course opened rate | Is the library easy to find things in? |
| Visitor → first lesson started | Is the course page convincing? |
| Lesson 1 → lesson 5 retention | Are courses engaging at the start? |
| Course completion rate per Category | Which areas are working? |
| Certificates issued per month | The outcome learners came for |
| Searches with no result | What to build next |
| Learner rating (once reviews are on) | Quality |

Targets are set after one month of baseline data from Phase 8 — no invented targets before that.

---

## 11. Phases

Order changed so visible improvement comes first.

| Phase | What | Output |
|---|---|---|
| **Quick wins (first)** | Same 16:9 cover box everywhere, Category-themed generated covers, fix inconsistent category labels on the existing page, show "Updated" date and hours on cards | Library already looks better before the big work |
| **0. Audit** | Course audit (§7.3), image audit (§5.1), category/branch mapping table | Report for owner: keep/merge/retire list |
| **1. Taxonomy** | `CourseCategory`, `CourseSubject`, new Course fields, migration of 31 courses, admin taxonomy manager, catalogue API facets | Every course has Category + Subject |
| **2. Authors** | `Author` model, admin author manager, `/authors`, `/authors/[slug]`, byline + cards, author filter, Person schema | Author pages live (once first author is added) |
| **3. Catalogue** | New `/courses` layout, Category and Subject landing pages, new course card, branch redirects, sitemap | New library front page |
| **4. Course page** | Redesigned course page (§4), certificate preview, reviews (gated), related by author | New course page |
| **5. Images** | Cover spec, focal point, single 16:9 box, Category-themed generated covers, lesson image lightbox | No broken / badly cropped images |
| **6. Accessibility & international** | Text size, contrast, read-aloud, glossary block, "In simple words", currency display, captions rule | Reader comfort controls |
| **7. Quality bar** | Completeness score, publish gate, blueprint checklist in course editor | Weak courses cannot go live |
| **8. Analytics** | Library dashboard, coverage map, drop-off, no-result searches, author view | Owner can analyse the library |
| **9. Discovery & credentials** | "Find my course" guide, smart search, prerequisite map, Category certificates, bundles, skill badges (§10.1–10.2) | Learners reach the right course fast |
| **10. Community & trust** | Lesson Q&A, Ask the author, office hours, "How we make courses", corrections log, report-a-mistake, editions (§10.3, §10.6) | Learning together, visible quality |
| **11. Author pipeline** | Teach-on-TiEEdu application, review queue, author kit, content calendar (§10.7) | Library keeps growing without the owner doing everything |
| **12. Anywhere** | Lite mode, PDF download, gift a course, trailers (§10.4–10.5) | Works for every learner and device |
| **13. New content** | Psychology, Biotech, Neural Networks, Everyday Learning, Professional Development | Depends on authors and content from owner |

Quick wins and Phases 0–12 can be built without new content. Phase 13 is content work.

Each phase: own commits, `tsc` + `next lint` before commit, browser check on desktop and 390 px phone, light and dark mode.

---

## 12. Decisions needed from the owner

1. **First author** — exact name spelling ("Surrander Pengupta"?), photo, title, bio, credentials, links, consent, and which courses.
2. **Category list** — approve the 8 Categories in §1.1, or rename/add/remove.
3. **URLs** — `/learn/[category]/[subject]` (recommended) vs `/courses/s/[category]`.
4. **Retire / merge** — approve the Phase 0 audit decisions course by course.
5. **Reviews and ratings** — turn on learner reviews (gated at 30 % progress, shown after 3)?
6. **International** — are international payments on in Razorpay? Which currencies to display?
7. **Translations** — which languages, and who translates?
8. **Authors outside the team** — will outside authors be paid / revenue share? (affects whether an author dashboard is needed early)
9. **Lesson Q&A** — open to all learners, or only enrolled ones? Who moderates?
10. **Category certificates and bundles** — which sets of courses, and bundle prices.
11. **Gift a course** — turn on?
12. **Trailers** — will authors record a 60–90 sec trailer per course?

---

## 13. Notes for building

- Current branch is `feat/agent-playground` with uncommitted changes from another session (including `frontend/src/pages/sitemap.xml.tsx` and `courses/[slug].tsx`). Build this on a fresh branch `feat/course-library` from `main`, and coordinate before touching those two files.
- Keep the honesty rules already in the codebase: no invented authors, stats, ratings, or durations.
- Site copy in English.

---

## 14. Build status (2026-12-01, branch `feat/course-library`, not pushed)

| Phase | Status |
|---|---|
| Quick wins | Done — one 16:9 cover box, category-themed covers, clean category labels |
| 0 Audit | Done — `backend/scripts/course-audit.ts`, first report in `COURSE_AUDIT.md` (run it against the live db.json for real enrolments) |
| 1 Taxonomy | Done — 8 categories, 36 subjects, all 32 shipped courses placed; admin can edit everything |
| 2 Authors | Done — `/authors`, `/authors/[slug]`, bylines, verify + consent gate. **No author added yet** (needs owner's details) |
| 3 Catalogue | Done — library hero, smart search, Categories grid, `/learn/[category]`, `/learn/[category]/[subject]`, branch pages redirect |
| 4 Course page | Done — breadcrumb, byline, trailer, author cards, university papers, trust block, more by author |
| 5 Images | Done — focal point + crop preview, 1200x675 minimum on upload; lesson images already had zoom |
| 6 Accessibility | Done — text size, contrast, easy font, read aloud, Lite mode, print/PDF, "In simple words", glossary, approx foreign prices (rates entered by admin) |
| 7 Quality bar | Done — score /100, publish below 70 needs an audited reason |
| 8 Analytics | Done — Admin → Course library → Overview |
| 9 Discovery & credentials | Done — Find my course (3 questions), typo-tolerant search, prerequisite order, credentials (signed), bundles via scoped coupon, subject badges |
| 10 Community & trust | Done — lesson Q&A + moderation, report a mistake, corrections log, `/how-we-make-courses`, editions |
| 11 Author pipeline | Done — `/teach-on-tieedu`, pipeline board, content calendar |
| 12 Anywhere | Done — Lite mode, print/PDF, trailers, gift a course (**off by default**, Admin → Course library → Settings) |
| 13 New content | Waiting on owner (Design Thinking subject already exists under Professional Development) |

Not built, by decision: email to gift recipients (the buyer gets a link to send — the email system is marketing-only); a new `term` block type (glossary is course-level instead); translated editions (owner to choose languages).
