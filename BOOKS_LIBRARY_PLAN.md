# TiEEdu Books Library — Full Plan

> **Goal:** every TiEEdu book, brochure and help guide lives at **tieedu.in/books**. Each one opens as a premium 3D flipbook with page-turn sound, and each one has a **Download PDF** button. Every number in every book is correct on the day it is published, and every book looks like it came from the same professional publisher.
>
> Written 2026-12-02. Builds on what already exists: the flipbook engine and `/books` shelf (pushed to main `49ec43e`), the atlas and booklet generator (`TIEEDU_INDEX_AND_BOOKLET_PLAN.md`), and the seven help guides in `docs/helpbooks/`.

---

## 0 · Principles (non-negotiable)

1. **One source, two outputs.** A book is written once, as pages. The flipbook and the PDF are both made from those same pages, so they can never disagree.
2. **No hand-typed facts.** Counts, prices, dates and feature lists come from data: the atlas, the course catalogue, the Agent Lab kit, the company list. A number that has no source does not go in a book.
3. **A book cannot publish with a gap.** A `[FILL]`, a stale fact, a broken link or a dead QR code fails the build.
4. **Honest labels.** Every feature carries Live, Beta, Next or Later. Nothing "coming" is written as if it exists. No invented numbers, testimonials or results.
5. **No prices.** No book shows a rupee amount (owner decision, 2026-12-02). Institutions see "Plans on request" with the contact line.
6. **One look.** Every book uses the TiEEdu Edition kit (§4): emerald, antique gold and ivory, Instrument Serif headings, Poppins and Mukta text, A4 pages, the same cover, chapter opener, folio and back cover.
7. **Brand rules.** Visible text says **TiEEdu**; the domain is **tieedu.in**; the logo colour never changes; copy is in English (Hindi editions are separate books, not mixed pages).
8. **Internal stays internal.** The admin handbook and the Team edition appendix never appear on the public shelf.

---

## 1 · What exists today

| Book | Audience | Pages | Today | Source |
|---|---|---|---|---|
| Agent Lab for Schools | School leaders, teachers, parents | 38 | **Flipbook + PDF**, on main (`49ec43e`) | `frontend/src/books/agentLabForSchools.tsx` |
| The TiEEdu Book 2026–27 | Everyone (7 audiences) | 46 | Draft PDF only, 6 `[FILL]` left | `docs/booklet/` from the atlas |
| The TiEEdu Book — Team edition | Internal | 49 | Draft PDF | same, plus appendix |
| Student guide | Students, freshers | — | PDF in `/downloads` | `docs/helpbooks/student-guide.html` |
| Parent guide | Parents | — | PDF in `/downloads` | `docs/helpbooks/parent-guide.html` |
| TPO handbook | Placement cells | — | PDF in `/downloads` | `docs/helpbooks/tpo-handbook.html` |
| College leadership guide | Principals, directors | — | PDF in `/downloads` | `docs/helpbooks/college-leadership-guide.html` |
| Recruiter guide | Recruiters | — | PDF in `/downloads` | `docs/helpbooks/recruiter-guide.html` |
| Project Pulse — teacher guide | Teachers | — | PDF in `/downloads` | `docs/helpbooks/pulse-guide.html` |
| Project Pulse — student guide | Students in a Pulse class | — | PDF in `/downloads` | `docs/helpbooks/pulse-student-guide.html` |
| Admin handbook | Internal only | — | PDF, never public | `docs/helpbooks/admin-handbook.html` |
| A4 poster | Notice boards | 1 | PDF + PNG | `docs/share-kit/` |

Tools already in the repo: the flipbook engine (`components/flipbook/FlipBook.tsx`), page-turn sound (`lib/flipbook/sound.ts`), `pdfjs-dist` (can show any existing PDF), and the Chrome-based PDF builders used by the help guides and the booklet.

---

## 2 · Accuracy problems found on 2026-12-02 (fix before anything is published)

| # | Problem | Where | Fix |
|---|---|---|---|
| A1 | Course count says **32 (23 free)**; main has since gained *Design Thinking and Agile Methodology* (`5d8584c`) | atlas `courses`, FAQ, chapter 6 | Count from the catalogue at build time, never typed |
| A2 | The **Agent Lab is missing entirely**: Playground, Arcade, Agent Store, Pro Studio, Maker Certificate, `/books` | atlas features, chapters 4, 13 | Add the features; rewrite chapter 13 "For schools" around the Agent Lab |
| A3 | Course library pages added after 2026-11-24 are not in the atlas | atlas | Re-run the Phase 0 audit of live routes |
| A4 | Cover says **Updated 2026-11-24** | booklet cover | Stamp the build date automatically |
| A5 | **Phone** is a `[FILL]` | back cover | +91 90272 32332 (given by the owner on 2026-12-02) |
| A6 | **WhatsApp** and **postal address** are `[FILL]` | back cover | Owner to give, or remove the lines |
| A7 | **College, Project Pulse, school and Fellowship pricing lines** are `[FILL]` | ch 11, 12, 13 | No prices (decided) → "Plans on request · contact@tieedu.in"; Fellowship removed from public books |
| A10 | **Prices are printed** across the TiEEdu Book (course table, company prep, AI.FIRST, FAQ) | ch 4, 6, 7, 18 | Remove every amount (decided 2026-12-02) |
| A11 | **GLA Fellowship** appears in the atlas and Team edition | atlas `fellowship` | Keep out of every public book (decided 2026-12-02) |
| A8 | "Tags show the price…" and price columns assume prices are shown | contents page, tables | Follow the per-book price rule (§0.5) |
| A9 | The help guides were last built 2026-11-28 | `/downloads` | Rebuild from the same data in Phase 3 |

No book goes on the shelf until its rows here are closed.

**Phase 4 result (2026-12-02):** a shared engine (`components/flipbook/EditionEngine.tsx`) now packs every designed book; the TiEEdu Book moved onto it unchanged (66 pages). The Student guide (14 pp), Parent guide (10, bilingual), Recruiter guide (10) and TPO handbook (16) are designed flipbooks: `scripts/build-guide-content.mjs` turns `docs/helpbooks/<id>.html` into structured blocks (the guide’s own words, unchanged; it refuses ₹ and the Fellowship), and `src/books/guideBook.tsx` lays them out with the Edition cover, contents, section headers and back cover, ending with “Everything for you on TiEEdu” drawn live from the atlas. Their PDFs are reprinted into `/downloads/` (so every existing link gets the new design). **Open question for the owner:** the Parent guide says weekly updates come by WhatsApp and/or email; parent WhatsApp sending is off until an admin enables it — confirm it is on, or the guide text should say email only. College leadership guide and both Project Pulse guides stay PDF books until redesigned.

**Phase 3 result (2026-12-02):** the TiEEdu Book is a designed flipbook (`frontend/src/books/tieeduBook.tsx`, 66 pages) generated from the atlas and `src/lib/atlas/bookContent.ts` (the story, method and glossary, shared with the Chrome booklet). Pages are packed by **measured** height in the browser after fonts load, so nothing overflows; the print view sets `data-ready` when final. QR codes are pre-built by `scripts/build-book-qr.mjs` into `src/books/generated/bookQr.json`. PDFs of designed books are printed by `scripts/build-book-pdfs.mjs` (site running; `--only <slug>`). The public PDF is `/books/tieedu-book-2026-27.pdf`; the old printed copy in /downloads is removed and `docs/booklet/build.mjs --publish` no longer copies there.

**Phase 2 result (2026-12-02):** A1–A11 closed. Atlas courses are synced from the live catalogue by `node scripts/sync-atlas-courses.mjs` (33 courses, 24 free; `--check` fails if they drift). Agent Lab, Agent Arcade, Pro Studio, Agent Store and Books and guides added; the schools chapter now leads with the Agent Lab. Fellowship is `hidden` (out of /everything and every book). The book prints no prices (no price columns, no pricing box, no ₹ anywhere; `docs/booklet/build.mjs` refuses a public edition with ₹ or Fellowship). Cover date is the build date. The final public edition (46 pages, no [FILL]) is published to `/downloads/TiEEdu_Book_2026-27.pdf` and is on the shelf under **For everyone**. Every typed number left in the atlas was checked against the live site on 2026-12-02 (112 skill tests, 50 interview modules, 5 tracks, 7 hubs, 11 DSA topics and 65 problems).

---

## 3 · How the library works

### 3.1 The shelf — `tieedu.in/books`
- Books grouped by reader: **Schools · Colleges · Students · Parents · Teachers · Recruiters · Everyone**.
- Each card shows the cover, title, who it is for, page count, **Updated** date and edition, with two buttons: **Open the book** and **Download PDF**.
- A search box and reader filter once there are more than about 8 books.
- The shelf is in the sitemap, and each book has its own share image (OG), title and description.

### 3.2 One book page — `tieedu.in/books/<slug>`
- The 3D flipbook: closed cover on a table, opens on tap, two-page spreads on wide screens, one page on phones.
- Toolbar: Contents, page slider, sound on or off, full screen, **Download PDF**, and later **Share**.
- `#page-N` links open on a given page; the print view `?print=1` is what the PDF is made from.

### 3.3 Two kinds of book, one engine
| Kind | Used for | How it is made |
|---|---|---|
| **Designed book** (best) | Brochures and the TiEEdu Book | Page components in `frontend/src/books/`, filled from data. The PDF is printed from the same pages. Real text, sharp at any zoom. |
| **PDF book** (bridge) | Existing help guides, until they are redesigned | `FlipBook` shows each page of an existing PDF (rendered with `pdfjs-dist`). Same sound, same toolbar, same download. |

The PDF-book mode lets all seven existing guides go on the shelf in Phase 1, before each is redesigned.

### 3.4 The data a book reads
- **Atlas** (`frontend/src/lib/atlas/tieeduAtlas.ts`): features, audiences, routes, statuses, FAQ.
- **Course catalogue**: course count, free count, hours, levels, certificate tier.
- **Company list**: hubs, guides, which are checked.
- **Agent Lab kit** (`shared/agent-kit`): bands, worlds, mission count, badges, Glitches, concept lessons.
- **Contact block**: one file for email, phone, WhatsApp and address, used by every back cover.
- **Book registry** (`frontend/src/books/registry.ts`): slug, title, audience, category, edition, updated date, pages, PDF path, public or internal.

---

## 4 · The TiEEdu Edition design kit

Every book is assembled from the same parts, so new books look professional from day one.

| Part | What it is |
|---|---|
| Cover | Emerald board, double gold frame, TiEEdu wordmark, title in Instrument Serif with a gold italic accent, one illustration |
| Endpapers | Emerald with a soft gold dot pattern and the TiEEdu Agent Lab / TiEEdu mark |
| Title page | Wordmark, title, one-line promise, "A guide for …" |
| Contents | Gold italic chapter numbers, page numbers that match the folios |
| Chapter opener | Gold numeral, kicker, serif headline with a gold italic phrase |
| Feature card | Name, what it is, who it is for, three steps, status label, and a QR code to the live page |
| Data table | Ivory rows, emerald header, numbers in tabular figures |
| Callouts | "What you can hold us to", "Sample", "Coming next" |
| Running head and folio | Book name left, chapter right; page number at the bottom |
| Back cover | Contact block, website, QR to the book's own page |

**Reader accents** (on chapter openers and cards): Schools saffron, Colleges terracotta, Students jade, Parents wine, Teachers plum, Recruiters deep emerald.

**Illustrations:** hand-drawn vector art in the book's palette, sharp in print. AI-made images can be added once the owner supplies them; they go in through the same `Art` slot.

---

## 5 · The book list

### 5.1 Public books (in order of release)
| # | Book | For | Pages | Built from | Notes |
|---|---|---|---|---|---|
| 1 | **Agent Lab for Schools** | Schools | 38 | Designed | Live. Add a Hindi edition later. |
| 2 | **The TiEEdu Book 2026–27** | Everyone | ~50 | Atlas → designed book | The master book. Rebuilt in the Edition kit with A1–A9 fixed. |
| 3 | **Student guide** | Students, freshers | ~12 | Atlas (student view) | Year-by-year route, first steps, QR codes |
| 4 | **Parent guide** | Parents | ~8 | Atlas (parent view) | Parent link, weekly email, offer checker, Agent Lab consent |
| 5 | **TiEEdu for Colleges** (brochure) | Principals, TPOs | ~20 | Designed | TPO portal, Campus Track, Project Pulse, mock drives, reports rules. Replaces the college leadership guide as the pitch book. |
| 6 | **TPO handbook** | Placement cells | ~16 | Atlas + portal | How-to manual for the portal |
| 7 | **Project Pulse — teacher guide** | Teachers | — | Existing | Redesign in the kit |
| 8 | **Project Pulse — student guide** | Students | — | Existing | Redesign in the kit |
| 9 | **Recruiter guide** | Recruiters | ~8 | Atlas (recruiter view) | Anonymous talent pool, verified recruiters |
| 10 | **Company Prep Handbook** | Students, freshers | ~24 | Company list | Every hub and guide, round by round, checked or being verified |
| 11 | **Course Catalogue 2026–27** | Students, colleges | ~16 | Catalogue | Every course by branch, level, hours, certificate |
| 12 | **AI.FIRST** (course brochure) | Students | ~12 | Course data | What the course covers, the certificate, the readiness test |
| 13 | **Agent Lab for Parents** | Parents of school children | ~12 | Designed | Safety, consent, what a child learns, the weekly email |
| 14 | **AIQ India** (event booklet) | Schools, colleges | ~8 | AIQ data | Only after the owner confirms the question bank and speakers |

### 5.2 Hindi editions
Agent Lab for Schools, Parent guide and Agent Lab for Parents first, as separate books (`…-hi`), after the English editions are final.

### 5.3 Internal (never on the shelf)
Admin handbook, TiEEdu Book Team edition. Built by the same scripts into `docs/`, not `public/`.

---

## 6 · Accuracy system (how "no wrong information" is enforced)

1. **Facts registry.** Each fact a book prints (for example "68 missions", "36 badges", "33 courses") is read from its source at build time. A book may not contain a digit that is not a page number, a date, a step number or a registry fact. A check scans the rendered text for stray numbers.
2. **Status from the atlas.** A feature marked Next or Later can only appear inside a "Coming" block.
3. **Freshness.** Each book carries an **Updated** date and an edition (for example *Edition 1.2 · 2026-12-10*). The build warns when a source has changed since the last PDF, and the shelf shows the date.
4. **Link and QR check.** Every URL and QR code in a book is checked against the site's routes; a dead link fails the build.
5. **Gate.** `[FILL]`, "lorem", "TODO", old spellings (TieEdu, tieedu.com) or a missing contact field fail the build.
6. **Owner sign-off.** A short checklist per book (facts, prices shown or not, samples labelled, contact block). Only a signed-off book is published to the shelf.
7. **Rebuild on change.** One command rebuilds every PDF: `npm run books:build` (prints each `?print=1` page with Chrome, the same way the help guides are made). Run it whenever a course, price or feature changes.

---

## 7 · Reading experience

**Done:** 3D flipbook, closed-cover opening, spreads and phone mode, contents jump, keyboard, swipe, full screen, `#page-N`, Download PDF, page-turn sound.

**Sound v2 (built 2026-12-02, not yet pushed):** a real page turn in three parts. A short crinkle as the corner lifts, soft paper air that moves across the speakers with the page, small fibre crackles, then a muffled flap as it lands. The cover has a heavier sweep and a soft board knock. Jumping many pages plays a quick riffle instead of one turn. Every turn sounds slightly different. A light compressor keeps fast flipping from getting harsh.

**Next:**
- drag the page corner to turn it (follows the finger);
- a thumbnail grid of all pages;
- zoom on phones without leaving the book;
- remember the last page read;
- share button (WhatsApp, copy link to this page);
- read-aloud for the youngest readers (later).

---

## 8 · Distribution

- Shelf link in the site footer and navbar ("Books and brochures"), on `/everything`, and on the school, college and Agent Lab pages.
- Each book: its own OG share image, a short link (`tieedu.in/books/<slug>`), a direct PDF link, and a QR poster.
- Ready-to-send WhatsApp and email messages per book (like `docs/share-kit/MESSAGES.md`).
- Download counts per book, only with analytics consent.
- Email campaigns only after the owner's go-ahead.

---

## 9 · Phases

| Phase | Work | Output |
|---|---|---|
| **1 · Shelf for everything** ✅ 2026-12-02 (a543a0d) | PDF-book mode (existing PDFs as flipbooks); registry fields (category, audience, edition, updated, public); shelf grouped by reader; the 7 public help guides on the shelf with Download; sound v2; `/books` in sitemap and footer | Every existing guide readable and downloadable as a book |
| **2 · Facts first** ✅ 2026-12-02 | Fix A1–A9: add Agent Lab, course library and new course to the atlas; counts from data; contact block file; "Plans on request" lines; re-audit live routes | Atlas you can trust |
| **3 · The TiEEdu Book as a designed book** ✅ 2026-12-02 | Port the booklet chapters into Edition-kit pages generated from the atlas; flipbook + PDF; facts registry, link and gate checks; `npm run books:build` | The master book, correct and premium |
| **4 · Audience guides** ✅ 2026-12-02 | Student guide, Parent guide, Recruiter guide, TPO handbook rebuilt in the kit from the atlas | 4 designed guides |
| **5 · Pitch brochures** ✅ 2026-12-02 | TiEEdu for Colleges (14 pp), Company Prep Handbook (44), Course Catalogue (16), AI.FIRST (16), Agent Lab for Parents (10). Content built from live data by `scripts/build-brochure-content.mjs` (atlas, live course API, AI.FIRST course data, company profiles; salary figures and prices left out, the build refuses ₹ and Fellowship); rendered by the shared `guideEngine.tsx`; `build-book-pdfs.mjs` now retries and stops if the printed page count differs from the registry | 5 new books |
| **6 · Reader upgrades** | Corner drag, thumbnails, last page, share, phone zoom | Better reading |
| **7 · Hindi editions** | Agent Lab for Schools, Parent guide, Agent Lab for Parents | 3 Hindi books |
| **8 · Launch kit** | OG images, posters, messages, footer and page links, owner sign-off per book | Ready to send |

Every phase ends with: tests, a browser check of every page (no page runs past its edge), `next lint`, `next build`, and the owner's yes before pushing.

---

## 10 · Owner decisions

**Decided 2026-12-02:**
- **No prices in any book.** No rupee amounts, no "from ₹99", no price columns or price tags, for students or institutions. Books say "Free" only where a feature is free for everyone, and "Talk to us" or "Plans on request · contact@tieedu.in" for institutions. The build fails on any `₹` in a public book.
- **No GLA Fellowship in public books.** The Fellowship feature, chapter mentions and glossary entries are left out of every public edition (the atlas marks it internal for books).
- **Contact block:** email contact@tieedu.in, phone +91 90272 32332. WhatsApp and postal address are left out until the owner gives them.

**Still open:**
1. **Release order:** §9 phase order by default (existing guides first).
2. **Hindi editions:** which books, and who reviews the Hindi?
3. **Images:** vector illustrations only, or AI or real photos for covers and chapter openers?
4. **Real numbers** (students, schools, offers): none printed until approved.
