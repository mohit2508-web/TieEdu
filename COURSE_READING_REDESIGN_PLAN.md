# Course reading redesign: phone first, professional on desktop

Status (2026-12-14): owner picked **Phone A** and **Desktop A**. Phases 1 and 2 built on branch `feat/course-reader` (worktree `TieEdu-reader`); phases 3–7 to follow. D2 (font default), D4 (free lesson 1) and D5 (follow author) not answered yet: Mukta stays the default, lesson access rules are unchanged.
Mock-ups to choose from: https://claude.ai/artifact/LR9WzSdKsdPWMYYX9jzns3

## 0. Decisions the owner makes first

| # | Question | Options on the canvas | My suggestion |
|---|---|---|---|
| D1 ✅ Phone A | Phone lesson look | **A** Calm reader (Warm Paper, slim top bar, Previous / Next lesson) · **B** Book page (white, serif Literata, floating pill with contents / Aa / progress / Next) · **C** Step cards (night, one idea per screen, single Continue) | **A** as the default for everyone. Add **C** as a "Step by step" mode that learners can switch on. |
| D2 | Reading font for lesson text | Mukta (today) · Literata · Source Sans 3 · Atkinson Hyperlegible (easy to read) | Keep Mukta as the default, because it has Hindi built in. Offer Literata and Atkinson in the Aa sheet. |
| D3 ✅ Desktop A | Desktop course page | **A** Publisher (cream, serif title, book cover, authors section) · **B** Author-led (teal band, big author portrait, credentials up top) | **A** for every course. Use **B** only for flagship courses that have a strong, consenting lead author (a per-course switch). |
| D4 | Free first lesson without sign-up | yes / no | Yes. It sells better than any badge. |
| D5 | "Follow author" (notify when the next course launches) | yes / later | Later (phase 5). It needs the email lists that already exist. |

## 1. What is wrong today (from the code)

1. **The lesson lives inside the sales page.** `frontend/src/pages/courses/[slug].tsx` (1924 lines) renders the player at line 1324. Above it on a phone: the hero, cover, chips, stats, share and trailer buttons, coupon, readiness, exam card and the outline button. Below it: about 8 marketing sections and the footer. There is no focused lesson view.
2. **Too many buttons.** `components/library/ReaderComfort.tsx:181-236` shows 9–11 controls at once: A, A+, A++, High contrast, Easy font, Lite, Print, Read aloud, Stop, Speed and Report. On a 360px phone they wrap to 2–3 rows, and they scroll away.
3. **Two "Next step" buttons.** `MobileSegmentReader.tsx:148-167` and the fixed bar in `LessonPlayer.tsx:509-519` show the same action.
4. **A scroll inside a scroll.** The step card is `max-h-[calc(100dvh-15rem)] overflow-y-auto` inside a page that also scrolls.
5. **Text size uses CSS `zoom`.** `ReaderComfort.tsx:244` scales video, tables and code too, which can overflow on phones.
6. **No way back to the outline mid-lesson.** The syllabus button is only above the lesson.
7. **Small text:** 11px badges in `LessonQa.tsx`, `text-xs` uppercase eyebrows, and a tiny "Expand all" tap target in `CourseSyllabusNav.tsx:256`.
8. **The easy-read font loads from Google at runtime** (`ReaderComfort.tsx:59`). This breaks the self-hosted font rule.
9. **Authors are shown, but far down the page.** The byline is small (`LibraryUi.tsx:91-128`, 40px avatars that truncate). The "About the author" cards come after about 8 sections, and "More by author" is at the very bottom. On desktop the hero is a dark rounded box that feels like an app promo, not a professional course.

## 2. Principles

- **One job per screen.** The course page sells. The lesson page teaches. They are separate routes.
- **On a phone, the lesson text gets about 80% of the screen.** Show at most 3 visible controls (back, Aa, contents) plus one primary action.
- **Everything else goes behind one menu**: Aa for reading settings, and ⋯ for read aloud, print and report a mistake.
- **The reading measure is 60–70 characters.** Lesson text is 18px on phones and 19px on desktop, with line-height 1.7. No text is under 13px, and labels are sentence case, not uppercase eyebrows.
- **Authors are the trust signal.** Show the real photo, title and credentials near the top, and the full profile one tap away.
- No invented numbers. Ratings and learner counts show only when real data exists.

## 3. Phases

### Phase 1: a dedicated lesson route (biggest win)
- New route `pages/courses/[slug]/learn/[lessonId].tsx`. It renders only the reader, with no hero, marketing sections or site footer. On a phone it hides the global tab bar.
- `[slug].tsx` keeps the sales page. "Start learning" and the outline rows link to the new route. The old `?lesson=` links redirect (301 on the server side) to keep bookmarks and emails working.
- The reader shell (new `components/reader/ReaderShell.tsx`):
  - Phone top bar, 56px: Back to course, "Module 3 · Lesson 1 of 4" plus the module name, Aa, Contents. It has a 3px progress line under it. It hides on scroll down and shows on scroll up.
  - Phone bottom bar: Previous (small) and one primary button. The label is "Next lesson", or "Finish this lesson to continue", or "Enrol to continue". Delete the inline step nav in `MobileSegmentReader`, so there is only one Next.
  - Desktop: a 300px contents rail, a reading column of at most 680px, a 260px "On this page" rail with the author mini-card, a slim top bar (course name, progress, Aa, ⋯) and a bottom bar with Previous / Next: (title).
  - Contents opens as a bottom sheet on phones, reusing `CourseSyllabusNav`'s sheet. It opens on the current module and scrolls to the current lesson.
- SEO: the lesson pages for free lessons stay indexable, and locked ones are `noindex`.

### Phase 2: reading settings (the Aa sheet)
- Replace the `ReaderComfort` toolbar with `ReaderSettingsSheet`. It is a bottom sheet on phones and a popover on desktop, with these settings:
  - **Font:** Mukta / Literata / Source Sans 3 / Easy to read (Atkinson). Self-host all four through `next/font/local` from @fontsource. Load only the face the reader picked.
  - **Text size:** 16–24px in 1px steps, through a CSS variable `--reader-size` on the article. No more `zoom`.
  - **Line spacing:** Compact 1.5 / Normal 1.7 / Relaxed 1.9.
  - **Page colour:** Paper / White / Night. These apply to the reader only, and the site theme stays as it is. High contrast becomes part of Night and White, which have darker muted text.
- The ⋯ menu holds Read aloud (with speed), Lite mode (hide images and video), Print / save PDF and Report a mistake.
- Keep the localStorage key `tieedu.reader.v1` and convert old values: size 1 → 18, 1.15 → 20, 1.3 → 22, and `easyFont` → atkinson. Users keep their settings.
- Logged-in users' settings are also saved to their profile, so they follow them across devices (one small JSON column).

### Phase 3: lesson content styling (`ContentBlockRenderer` and the lesson CSS)
- Heading scale: lesson title 26/38px, h2 20/24px, h3 18/20px (phone/desktop). Headings use Poppins, except Literata when the reader picks it.
- "In this lesson you will" becomes a quiet white box. "In simple words" (`SimpleSummary`) becomes a "Key idea" figure. Glossary words become underlined terms that open a small sheet, not a separate block.
- Tables scroll sideways inside their own box. On phones under 480px, two-column tables turn into stacked rows.
- Mermaid diagrams fit the width and can be tapped to open full screen.
- Quiz: one question per screen on phones (already done). Options get a 48px minimum height on all sizes.
- Q&A moves below the lesson, behind a "Questions (12)" row, closed by default.
- Fix the 11px badges and uppercase `text-xs` eyebrows across `LessonQa`, `LessonPlayer`, `CourseMobileActionBar` and `MobileSegmentReader`.

### Phase 4: Step-by-step mode (if D1 = A + C)
- `MobileSegmentReader` becomes a full-screen mode (option C on the canvas). It has a segmented progress bar at the top, one step per screen, a single Continue button, swipe, and the link "Read the whole lesson on one page".
- The page scrolls normally (no nested scroll box). There is one Continue, and the bottom bar is hidden in this mode.
- Learners turn it on from the Aa sheet ("Show lessons step by step"). It is off by default on desktop.

### Phase 5: course page that looks professional (D3)
- Rebuild the `[slug].tsx` top as option A: a cream ground, a serif title (Literata 52px on desktop, 30px on phones) and a subtitle. Under it: the author row (48px real photos and full names, each linked), four facts (modules, lessons, language, certificate), one primary button with the price, a "Read lesson 1 free" link, and a book-cover image on the right.
- Move "About the authors" up to the third section, right after outcomes and the outline. Each author card shows a 112px photo, name, title, short bio, up to 3 credential chips and "Profile and courses".
- The per-course setting `hero_style: 'publisher' | 'author_led'` (admin, Course library) switches to option B for flagship courses.
- "More from these authors": when an author has no other course, show a calm "Follow" card rather than an empty grid.
- Phone course page: a teal header with the authors' avatars, then "Meet your lead author" before the outline. The sticky bottom bar shows the price and Start learning.
- Calm the page down. The dark rounded hero box, the row of chips and the stat pills go. Coupon, readiness and exam cards are grouped into one "Your progress" panel, visible only to enrolled learners. Festival overlays (`diwali.css`) never apply to lesson pages.

### Phase 6: author profile page
- `pages/authors/[slug].tsx`: a 300px square photo, a 48px name, title, short bio, LinkedIn, and Follow for new courses.
- Then About (the full bio) with Credentials as a ruled list beside it, then "Courses by X" as cover cards with co-author names.
- Show stats (learners, rating) only when the count passes a threshold (for example, 50 learners or 10 ratings), so new authors do not show "0".
- The admin photo upload already exists (b663e21/b7c0aac). Add a focal-point picker preview for the square crop.

### Phase 7: checks before release
- Phones at 360, 390 and 430px, a tablet at 768px, and desktop at 1280 and 1440px. Test Hindi text in every font.
- Lighthouse accessibility of 95 or more on a lesson page. All targets are at least 44px. Text contrast is at least 4.5:1 in Paper, White and Night.
- `npm run lint` and `next build` must pass before the commit (deploy fails on lint).
- Old `?lesson=` links still land on the right lesson. Saved reader settings survive.

## 4. Files touched (expected)

| Area | Files |
|---|---|
| New lesson route | `frontend/src/pages/courses/[slug]/learn/[lessonId].tsx`, `components/reader/ReaderShell.tsx`, `ReaderTopBar.tsx`, `ReaderBottomBar.tsx` |
| Settings | `components/reader/ReaderSettingsSheet.tsx` (replaces `library/ReaderComfort.tsx`), `styles/fonts.ts` (Literata, Source Sans 3, Atkinson), `styles/globals.css` (reader variables, Night/White) |
| Player | `components/courses/LessonPlayer.tsx` (split out of the sales page), `MobileSegmentReader.tsx`, `ContentBlockRenderer`, `library/LessonQa.tsx` |
| Course page | `pages/courses/[slug].tsx`, `library/LibraryUi.tsx` (`AuthorByline`), `library/CourseLibrarySections.tsx` (`CourseAuthorsSection`, `MoreByAuthor`) |
| Author page | `pages/authors/[slug].tsx` |
| Backend | one `reader_settings` JSON column on users, one `hero_style` on courses, the redirect for old lesson links |

## 5. Order and size

| Phase | Effort | Depends on |
|---|---|---|
| 1 Lesson route + shell | 2–3 days | D1 |
| 2 Aa sheet + fonts | 1–2 days | D2 |
| 3 Content styling | 1–2 days | 1 |
| 4 Step-by-step mode | 1 day | D1 = A+C |
| 5 Course page | 2 days | D3, D4 |
| 6 Author page | 1 day | 5 |
| 7 Checks | 1 day | all |

## 6. Needed from the owner

- Picks for D1–D5.
- Real author photos (square, at least 600px) and consent for all three Design Thinking authors. They are still unverified in admin.
- The book cover image for Design Thinking.
- The course price, to replace [YOUR PRICE] in the mock-ups.

## 7. Build log

- **Phase 1 + 2 (2026-12-14, `feat/course-reader`):**
  - New lesson reader page at `/courses/[slug]/learn/[lessonId]`. It has no site header, footer or tab bar.
  - Top bar: back, module and lesson position, Aa, contents, ⋯. On desktop there is a contents rail on the left and "On this page" plus the authors on the right.
  - One Previous / Next bar.
  - Aa sheet: four self-hosted fonts, 16–24px, line spacing, and Paper / White / Night.
  - ⋯ sheet: read aloud, lite mode, print, report a mistake.
  - Old settings (`tieedu.reader.v1`) carry over.
  - Removed: the old toolbar (`ReaderComfort`), the phone step cards (`MobileSegmentReader`) and the player's own bars.
  - Course page: the embedded player is replaced by a "Continue / Open the lesson" card. On phones, the bottom bar says "Continue: …" for enrolled learners. Enrolling opens the reader. Old `?lesson=` links redirect (308).
  - Phase 3 is partly done: lesson text follows the size, font and spacing settings, and tables scroll sideways.
- **Phase 5 (2026-12-14, `feat/course-reader`):**
  - Course page hero is now publisher style. The dark teal box, chips and stat pills are gone. In their place:
    - a serif Literata title and the subtitle
    - "Written by" with the authors' photos
    - a plain facts row (modules, lessons, time, level, language, certificate; rating and learners only when real)
    - the price and one button, plus "Read the first lesson"
    - the cover set like a book on desktop
  - The section order is now:
    1. outcomes (checklist)
    2. course outline
    3. **About the authors**: cards with a 112px photo, title, short bio, 3 credentials and "Profile and courses". Ratings show only from 10 reviews up.
    4. capstone / certificate
    5. exam prep, about, FAQ, reviews, trust
    6. more by the author
    7. a closing teal band with the button
  - The duplicate facts strip is removed.
  - Not done yet: `hero_style` (author-led B) per course, the "Your progress" grouping, and Follow author (D5).
- **Phase 6 (2026-12-14, `feat/course-reader`):**
  - Author page is now publisher style:
    - a 300px square portrait and a serif name with the verified mark
    - title, short bio and links (44px targets)
    - numbers shown only when they mean something: more than one course, 50 or more learners or completions, a rating with 10 or more reviews
    - a white band with About (and intro video) beside a ruled Credentials list, Teaches in, and Also reviewed
    - "Courses by …" with a "Start with" line; per-category headings only when the author teaches in several categories
  - Admin author editor shows the square crop next to the round one, so the focus sliders fit both.
- **Phase 3 (2026-12-14, `feat/course-reader`):**
  - Inside the reader only, each lesson block follows the text-size setting, small print never goes under 13px, and labels are sentence case. Other pages that use the same blocks are unchanged.
  - Table cells wrap instead of running off the screen.
  - Callouts become soft rounded boxes without the left stripe.
  - Diagrams fit the width, and a tap opens them full size in a sheet. This also applies wherever diagrams appear.
  - Quiz options are 48px tall with 16px text. The question counter is in sentence case.
  - Questions about the lesson sit behind a closed "Questions about this lesson (n)" row.
  - The 11px Q&A badges are now 13px. The phone action bar note is no longer uppercase.
  - Not done: stacking tables into rows on very small phones (they scroll sideways instead).
- **Phase 7 (2026-12-15, `feat/course-reader`):**
  - Ran the built site locally: backend on its JSON store with no database, `next start`, headless Chrome.
  - **Passed:**
    - Reader at 360 and 390 (true widths, in a frame), at 520 and 768, and at 1280 and 1440: no sideways scroll, one bottom bar.
    - Night with Literata at 20px and relaxed spacing.
    - Old saved settings (`xl`, easy font, contrast) open as 22px, Atkinson, White.
    - `?lesson=` returns 308 to the reader; an unknown course returns 404.
    - Course page at 390 and 1440.
  - **Fixed after the check:**
    - Empty gap above the desktop contents rail.
    - Empty right rail border on lessons without headings.
    - Desktop cover cropped at 4:3 (generated covers are 16:9).
    - The old dark "PRICE" sticky card repeating the hero's button; it is now removed.
    - Capstone and certificate cards toned down (no uppercase labels).
  - **Not checked:**
    - Author page and authors section with real data: no local author records.
    - Hindi lesson text: no Hindi lesson locally.
    - Lighthouse score: no Lighthouse on this machine.
    - Real phones.
  - **Seen, not fixed:**
    - The "What you will learn" block looks muddy grey-green in Night. It uses fixed colours from the shared block renderer.
    - The locked lesson row squeezes "12 min" next to the lock reason. This is the existing `LessonRow`.
