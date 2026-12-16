import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { performance } from 'perf_hooks';
import { getSeedCourses } from './seedCourses';
import { getSeedTracks } from './seedTracks';
import { ensureLibrary, LIBRARY_ADMIN_FIELDS } from './library';
import { ensureBookAuthors } from './bookAuthors';
import type { Audience, CourseType, UniversityMapping } from './library';

export interface ReportItem {
  id: string;
  company_id: string;
  company_name?: string;
  user_id?: string | null;
  user_name: string;
  user_role: string;
  rounds: {
    round_name: string;
    difficulty: string;
    summary: string;
    matched_questions: boolean;
  }[];
  accuracy_rating: number | null;
  outcome: 'selected' | 'rejected' | 'pending' | null;
  status: 'pending_review' | 'published' | 'rejected';
  /** Admin-attested proof of a selection (no document stored). */
  verification?: { method: 'offer_letter' | 'college_email'; verified_at: string; verified_by: string } | null;
  salary_lpa?: number;
  created_at: string;
}

export interface BlockContentPayload {
  company_name: string;
  round_title: string;
  question_text: string;
  block_type: 'markdown' | 'code' | 'diagram' | 'callout';
  payload_content: string;
}

export interface ModulePdf {
  id: string;
  file_name: string;
  stored_name: string;
  size_bytes: number;
  title: string;
  uploaded_at: string;
}

/**
 * A big rotating creative in the landing hero. Admin-authored end to end: the
 * image, the overlay copy, the link and the run window are all set from the
 * control plane, so the owner decides which poster is live without a deploy.
 */
export interface HeroPoster {
  id: string;
  /** Headline burned over the image. Empty means image-only creative. */
  title: string;
  /** Supporting line under the title. */
  subtitle: string;
  /** Pill above the title — "NEW", "LIVE DRIVE", "OFFER" and so on. */
  badge: string;
  /** Button copy. Empty hides the button and makes the whole poster the link. */
  cta_label: string;
  /**
   * Where the poster points. An in-app path ("/company/google") stays inside the
   * SPA; an absolute http(s) URL is allowed for partner/external campaigns and
   * gets a target=_blank at render time.
   */
  href: string;
  /** Accessible description — also the image's alt text on the student site. */
  alt_text: string;
  image_stored_name: string;
  image_file_name: string;
  is_active: boolean;
  /** Manual ordering, low number shows first. Ties break on created_at. */
  sort_order: number;
  /** ISO datetimes; null/empty means "no bound". */
  start_at: string | null;
  end_at: string | null;
  /** Rotating ad of the week. When set, the public list returns only this poster. */
  is_featured: boolean;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
  xp?: number;
  streak?: number;
  /** Year the student graduates; drives the Today route and Drops audience targeting. */
  grad_year?: number;
  /** Placement Passport (lib/passport): off unless the student turns it on. */
  passport?: { public: boolean; handle: string | null };
  /** Private read-only link for a parent (lib/parentView); null when turned off. */
  parent_link?: { token: string; created_at: string } | null;
  college?: string;
  badge?: string;
  avatar?: string;
  license_id?: string;
  roll_no?: string;
  disabled?: boolean;
  /** Per-user UI preferences (notification toggles etc.), persisted as JSON. */
  preferences?: Record<string, any>;
  /** True once the student clicked the verification link, signed in with Google, or reset their password. */
  email_verified?: boolean;
  /** Google account id ("sub") when the account is linked to Sign in with Google. */
  google_sub?: string;
  /** Onboarding answers (PROFESSIONAL_PLATFORM_PLAN §1.3). */
  branch?: string;
  interests?: string[];
  /** Messaging opt-ins chosen at onboarding / in settings. */
  notify?: { email: boolean; push: boolean; whatsapp: boolean };
  /** WhatsApp number in E.164 (+91…). Confirmed by code in Phase 6; until then unverified. */
  whatsapp?: { number: string; verified: boolean } | null;
  /** When onboarding was finished or skipped; absent = show onboarding. */
  onboarded_at?: string;
  /** True once any order of theirs was paid; paying students see no ads. */
  has_paid?: boolean;
  /** 'track' = a Campus Track account: it may use /track and /api/track only (CAMPUS_TRACK_PLAN.md §4). */
  portal_scope?: 'track';
  /** Created by a Campus Track roster import (not signed up on TiEEdu). */
  track_created?: boolean;
  /** Belongs to a Campus Track programme; the main site shows a "My training" link. */
  track_member?: boolean;
  created_at: string;
}

// ============================================================================
// INSTALL REGISTRY
// One row per *install*, not per user, and never per browser tab.
//
// A visitor can install the PWA long before they sign in, so this cannot be keyed
// on `user_id`: `user_id` is null until the install is claimed at login, and only
// then is it attached. Counting installs is therefore possible for anonymous
// traffic, which is the number that actually matters for a PWA — nobody is
// signed in when they decide to install.
//
// `install_surface` is what keeps the counts honest. A browser tab is recorded as
// `'browser_tab'` and is never an install; only a row that has transitioned to
// `'pwa'` counts towards "installed". Mixing the two is how a dashboard ends up
// reporting 40,000 installs when 400 people tapped the button.
// ============================================================================

/** Derived from the UA plus `display-mode: standalone`. */
export type DevicePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'other';

export type InstallSurface = 'pwa' | 'browser_tab';

/**
 * How the install happened.
 *
 * `auto_prompt` is the only one with a trustworthy funnel denominator, because
 * only Chromium fires `beforeinstallprompt`. iOS and desktop installs are always
 * manual, which is why the admin console reports them as counts and never as a
 * conversion rate.
 */
export type InstallKind =
  | 'auto_prompt'
  | 'manual_home_screen'
  | 'ios_home_screen'
  | 'manual_desktop';

/** Captured once, on the first hit that carried the params, and never rewritten. */
export interface FirstTouch {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  ts: string;
}

export interface Device {
  /** Stable client-generated install id. The identity of a row. */
  id: string;
  user_id: string | null;
  platform: DevicePlatform;
  install_surface: InstallSurface;
  /** From `manifest.json`'s version. One release channel: PWA-only. */
  app_version: string;
  install_kind: InstallKind | null;
  os: string | null;
  os_version: string | null;
  browser: string | null;
  user_agent: string | null;
  locale: string | null;
  timezone: string | null;
  screen: string | null;
  /**
   * Salted hash, never the raw address. Enough to bucket a user for abuse
   * mitigation without turning the install table into a location log.
   */
  ip_hash: string | null;
  first_seen_at: string;
  last_seen_at: string;
  last_active_at: string;
  /** An admin killed this install: no push, no sessions. */
  is_blocked: boolean;
  pwa_prompt_shown: number;
  pwa_prompt_dismissed: number;
  pwa_prompt_accepted: number;
  first_touch: FirstTouch | null;
  telemetry_enabled: boolean;
}

/**
 * One row per push endpoint, not per user: three installs means three
 * subscriptions, and a user who removes the app from one phone must not lose
 * notifications on another.
 */
export interface PushSubscription {
  id: string;
  user_id: string | null;
  device_id: string;
  provider: 'vapid';
  endpoint: string;
  keys_json: { p256dh: string; auth: string };
  created_at: string;
  last_success_at: string | null;
  failure_count: number;
  disabled_at: string | null;
  disable_reason: string | null;
  /**
   * Optional client context. These are the columns the push store actually writes
   * and the table actually has, so they belong here rather than being reached
   * through `as any` at every call site — a type that omits fields the store
   * persists is a type that cannot be used to catch a field being dropped.
   *
   * Optional because rows recorded before the store existed have no value for
   * them, and because nothing reads them on a delivery path where they would be
   * noise.
   */
  user_agent?: string | null;
  platform?: string | null;
  last_seen_at?: string | null;
}

export type NotificationChannel = 'inapp' | 'push';

/**
 * The server is authoritative. The client only renders the opt-in UI — a
 * preference honoured from local state is a preference the user can lose by
 * clearing site data.
 */
export interface NotificationPreference {
  user_id: string;
  channels: Record<NotificationChannel, boolean>;
  /** Local wall-clock, e.g. { start: '22:00', end: '07:00', tz: 'Asia/Kolkata' }. */
  quiet_hours: { start: string; end: string; tz: string } | null;
  topics: Record<string, boolean>;
  /** Caps *non-critical* pushes only. Critical safety notices are exempt. */
  daily_push_cap: number;
  updated_at: string;
}

export type ReleaseStatus =
  | 'draft'
  | 'scheduled'
  | 'rolling'
  | 'live'
  | 'paused'
  | 'rolled_back';

/**
 * What is deployed, and the floor everyone must be on.
 *
 * There is no artefact here: a PWA-only release *is* a deploy plus a manifest
 * version bump plus a service-worker cache-version bump. The record exists
 * because "which build is live" and "who is still below minimum" need an
 * answer, and neither can be derived from a git tag.
 */
export interface Release {
  id: string;
  version: string;
  /** Bumped to evict stale service workers. Mandatory with every release. */
  sw_cache_version: number;
  notes: string;
  /** Blocking update for installs below `min_supported_version`. */
  min_supported_version: string | null;
  status: ReleaseStatus;
  created_by: string | null;
  created_at: string;
  published_at: string | null;
}

/**
 * A staff grant: which admin surfaces this account may touch.
 *
 * `user.role === 'admin'` stays the coarse gate that the existing
 * `requireAdmin` checks. This is the fine-grained authority underneath it, so
 * "full admin access" stops being all-or-nothing against one seeded account.
 */
export interface Staff {
  id: string;
  user_id: string;
  role: StaffRole;
  /** Explicit list. `'*'` means every permission, used only by super_admin. */
  permissions: string[];
  status: 'active' | 'suspended';
  created_by: string | null;
  created_at: string;
}

export type StaffRole =
  | 'super_admin'
  | 'admin'
  | 'finance'
  | 'content_editor'
  | 'moderator'
  | 'instructor'
  | 'support'
  | 'analyst'
  | 'viewer';

// ============================================================================
// COURSES ENGINE
// A real, admin-authored learning path: Course -> Module -> Lesson.
// Every lesson carries its own content blocks, an optional video and an
// optional server-graded quiz. Nothing here is seeded as "fake": a course only
// appears on the student catalog once an admin publishes it.
// ============================================================================

export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';
export type VideoProvider = 'youtube' | 'vimeo';

/**
 * Adoption dimensions (see COURSE_EXPANSION_PLAN.md). These are additive and
 * optional on purpose: records written before the fields existed stay valid, and
 * `withCourseDimensions` backfills a sensible value on load.
 */

/** Branch/audience a course belongs to. `year1`/`career`/`tools` cover the
 *  cross-branch buckets. */
export const COURSE_BRANCHES = [
  'year1',
  'cse',
  'ai-ds',
  'ece',
  'eee',
  'mech',
  'civil',
  'career',
  'tools',
] as const;
export type CourseBranch = (typeof COURSE_BRANCHES)[number];

/** Why a student would take the course. */
export const COURSE_BUCKETS = ['A', 'B', 'C', 'D', 'E'] as const;
export type CourseBucket = (typeof COURSE_BUCKETS)[number];

/** Certificate tier; derived from level/bucket unless explicitly overridden. */
export const CERT_TIERS = ['foundation', 'professional', 'premium', 'career_track'] as const;
export type CertTier = (typeof CERT_TIERS)[number];

/** Difficulty tag on an exam-bank question; drives the per-attempt mix. */
export const EXAM_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type ExamDifficulty = (typeof EXAM_DIFFICULTIES)[number];

/**
 * A question in a final-exam bank, carrying the same answer-key discipline as a
 * lesson quiz: `correct_index` never leaves the server before a submitted
 * attempt, and only the exam engine reads it when grading.
 */
export interface ExamQuestion {
  id: string;
  prompt: string;
  options: string[];
  correct_index: number;
  explanation: string;
  difficulty: ExamDifficulty;
  /** Optional module/unit tag, for targeted revision and the difficulty mix. */
  topic?: string;
}

/**
 * Final-exam configuration on a course.
 *
 * The bank lives here rather than in a shared collection so it travels with the
 * course definition (see the plan's JSON-store scaling note). It is stripped by
 * `sanitizeCourse` before the student API sees the course, so publishing the
 * course never publishes its answers.
 */
export interface CourseExamConfig {
  /** Questions drawn per attempt; never more than the bank holds. */
  question_count: number;
  duration_minutes: number;
  /** Percent needed to pass an attempt. */
  passing_percent: number;
  /** Hours a failed learner must wait before a retake. */
  retake_cooldown_hours: number;
  /** First-attempt percent that earns "with Distinction". */
  distinction_percent: number;
  bank: ExamQuestion[];
}

/**
 * Pre-course readiness test. A secure, timed, module-tagged paper taken BEFORE
 * the course: modules answered perfectly are tested out (credited in progress)
 * and enough of them earn a cheaper personalised path. Graded only on the
 * server; the bank is stripped by `sanitizeCourse` like every other key.
 */
export interface CourseReadinessConfig {
  /** Questions drawn per testable module. */
  per_module: number;
  duration_minutes: number;
  retake_cooldown_hours: number;
  max_attempts: number;
  /** Below this overall percent the learner is pointed at foundations first. */
  foundation_below_percent: number;
  /** Slug of the free course recommended to a not-yet-ready learner. */
  foundation_course_slug?: string;
  /** Modules that can never be tested out (e.g. the capstone defence). */
  untestable_module_ids: string[];
  /** Personalised-path price by number of modules tested out, highest `min` first wins. */
  offer_tiers: { min_tested_out: number; price_inr: number }[];
  /** Each question's `topic` is the module id it tests. */
  bank: ExamQuestion[];
  /**
   * E8b/E8c: run the paper on TiEEdu Exam (exam.tieedu.in) instead. Off unless
   * an admin turns it on; each Exam section's key must be a module id.
   */
  examPortal?: { enabled: boolean; providerExamId: string; providerCode?: string } | null;
}

/** One readiness attempt. Written only by the server readiness engine. */
export interface ReadinessAttempt {
  id: string;
  started_at: string;
  submitted_at: string | null;
  question_ids: string[];
  graded: boolean;
  score_percent: number | null;
  /** module_id -> { correct, total } */
  per_module: Record<string, { correct: number; total: number }>;
  tested_out_module_ids: string[];
  strikes: number;
  /** True when integrity strikes voided the module credits. */
  credits_voided: boolean;
  /** Set when the paper was sat on TiEEdu Exam (lib/readinessExamPortal). */
  exam_portal?: { provider_attempt_id: string; unmatched_sections: string[]; flagged: boolean };
}

/**
 * A course's teaching framework, shown when the course opens: lettered pillars
 * mapped to real module ids (so the counts are derived, never typed), the
 * steps every module runs through, and the principles behind them.
 */
export interface CourseFramework {
  title: string;
  intro: string;
  pillars: { letter: string; name: string; tagline: string; color: string; module_ids: string[] }[];
  steps: { title: string; text: string }[];
  principles: { title: string; text: string }[];
}

/** Capstone project config for Premium / track courses. */
export interface CourseProjectConfig {
  title: string;
  brief: string;
  /** What the learner is expected to submit (repo URL, doc URL, …). */
  submission_hint?: string;
  /** When true, a submitted project is required before the certificate issues. */
  required_for_certificate: boolean;
}

/** A reward a course promises, so copy never claims a perk the course lacks. */
export interface CoursePerk {
  key: string;
  label: string;
  detail?: string;
}

/** LinkedIn sharing step shown after a certificate is issued. */
export interface CourseLinkedInShare {
  /** When true, the PDF download waits until a LinkedIn post link is submitted. */
  required: boolean;
  /** Issuing organisation as it should appear on LinkedIn. */
  organization_name: string;
  /** Company page, for the @mention instructions. */
  organization_url: string;
  /** Ready-made post text; {verify_url} is replaced with the certificate link. */
  post_text: string;
}

/** Printed wording for a course's certificate PDF. */
export interface CourseCertificateStyle {
  /** Top-right band text, e.g. "CERTIFICATE OF EXAM READINESS". */
  header: string;
  /** Large title, e.g. "Certificate of Exam Readiness". */
  title: string;
  /** Line between the name and the course title. */
  body: string;
  /** Line under the course title, e.g. "and is ready for the exam." */
  closing?: string;
  /**
   * Badge shown on the public profile, e.g. "Exam Ready". When the course has
   * a required LinkedIn step it appears only once the post link is saved.
   */
  badge?: string;
  /** Show the final-exam score instead of XP in the stats row. */
  show_score?: boolean;
}

/** One previous-year question. `solution` is optional — many boards never publish one. */
export interface CourseExamPrepPyq {
  year: string;
  question: string;
  solution?: string;
}

/** One unit in the Semester Exam Mode payload. */
export interface CourseExamPrepUnit {
  title: string;
  /** Condensed unit summary — the one-screen-per-unit revision notes. */
  summary?: string;
  /** Important questions for this unit, checkable by the learner. */
  questions: string[];
  /** Previous-year questions that belong to this unit specifically. */
  pyqs?: CourseExamPrepPyq[];
}

/** Semester Exam Mode: university/board units, important Qs and PYQs. */
export interface CourseExamPrep {
  /** Board/course this prep targets, e.g. "AKTU · CSE Semester 3". */
  target?: string;
  units: CourseExamPrepUnit[];
  important_questions?: string[];
  previous_year_questions?: CourseExamPrepPyq[];
}

/** One final-exam attempt. Written only by the server exam engine. */
export interface ExamAttempt {
  id: string;
  started_at: string;
  submitted_at: string | null;
  /** The questions drawn for this attempt, in the order they were shown. */
  question_ids: string[];
  score_percent: number | null;
  passed: boolean;
  /** False while an attempt is started but not yet submitted/graded. */
  graded: boolean;
}

/** One module-test attempt. Same shape rules as ExamAttempt, scoped to a module. */
export interface ModuleTestAttempt {
  id: string;
  module_id: string;
  started_at: string;
  submitted_at: string | null;
  question_ids: string[];
  score_percent: number | null;
  passed: boolean;
  graded: boolean;
}

export interface LessonVideo {
  provider: VideoProvider;
  /** Normalised watch page URL, exactly as the admin pasted it. */
  url: string;
  /** Extracted provider id, used to build the embed src. */
  video_id: string;
  title: string;
  channel: string;
  /** Author estimate, shown as "~N min". Never used for the completion gate. */
  duration_minutes: number;
  added_at: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Never leaves the server until the learner has submitted an attempt. */
  correct_index: number;
  explanation: string;
}

export interface LessonQuiz {
  id: string;
  passing_percent: number;
  questions: QuizQuestion[];
}

export interface CourseLesson {
  id: string;
  module_id: string;
  title: string;
  summary: string;
  sort_order: number;
  /** Estimated reading/viewing time for the card grid. Author-supplied. */
  duration_minutes: number;
  /** Server-authoritative XP for finishing this lesson. The client cannot set it. */
  xp_reward: number;
  video?: LessonVideo | null;
  /** "In simple words": a plain-language 2-3 line summary shown at the top. */
  simple_summary?: string;
  blocks: ContentBlockRecord[];
  quiz?: LessonQuiz | null;
}

export interface CourseModule {
  id: string;
  course_id: string;
  title: string;
  summary: string;
  sort_order: number;
  /**
   * End-of-module test. Randomised draw from `bank`, graded on the server —
   * the same discipline as the final exam, but untimed and scoped to one
   * module. Absent means the module has no test.
   */
  test?: CourseModuleTest;
  lessons: CourseLesson[];
}

/** A module test: a small bank drawn from at the end of a module. */
export interface CourseModuleTest {
  /** Questions drawn per attempt; clamped to the bank on draw. */
  question_count: number;
  /** Percent needed to pass. */
  passing_percent: number;
  /** Hours a failed learner must wait before a retake. 0 = immediate. */
  retake_cooldown_hours: number;
  bank: ExamQuestion[];
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  /** Markdown. Rendered on the course overview page. */
  description: string;
  category: string;
  level: CourseLevel;
  is_free: boolean;
  price_inr: number;
  thumbnail_url: string;
  /**
   * Optional wide picture for the course page hero, uploaded by admin. Its left
   * side fades into the page, so it is a separate image from the 16:9 cover.
   */
  hero_image_url?: string;
  /**
   * Place on the /courses bookshelf showcase: 1 shows first. Empty or 0 keeps
   * the course off the shelf. Set by an admin in the course's library settings.
   */
  showcase_rank?: number | null;
  /**
   * On a paid course, how many leading modules a signed-in learner may take
   * without buying (lessons, quick checks and module tests; never the final
   * exam or the certificate). 0 or empty: none.
   */
  free_preview_modules?: number | null;
  /**
   * Accessibility text for the cover. Optional: cards fall back to a generic
   * "Cover for <title>" when it is absent, so a missing value degrades rather
   * than breaking the page.
   */
  thumbnail_alt?: string | null;
  /**
   * Whether catalogue cards may overlay the live offer badge ("25% OFF") when
   * an active public coupon targets this course. Absent means allowed — the
   * badge is always driven by a real coupon, never hard-coded, and this flag
   * only lets an admin take it off a specific course.
   */
  offer_badge_enabled?: boolean;
  tags: string[];
  outcomes: string[];
  /** Gate: this course can only be opened once that course is 100% complete. */
  prerequisite_course_id: string | null;
  /** When false, completing the course still does not issue a certificate. */
  certificate_eligible: boolean;
    published: boolean;
    created_at: string;
    updated_at: string;
    /**
     * The person who teaches this course.
     *
     * Optional and nullable on purpose: the course pages render an instructor
     * block only when this resolves, so a course with no instructor assigned
     * shows nothing rather than a placeholder portrait or an invented name.
     */
    instructor_id?: string | null;
    /**
     * The long-form "About this course" prose that sits below the outcomes.
     *
     * Distinct from `description`: that is the one-line summary used on cards,
     * this is the multi-paragraph block that carries the page's search traffic.
     * Markdown, same as `description`. Optional — absent means no section.
     */
    about_course?: string;
    /** Bullets for a "What you need before you start" section. */
    prerequisites?: string[];
    /** Bullets for a "Who is this for" section. */
    audience?: string[];
    /**
     * Spoken language of the lesson recordings, as a display string ("English").
     *
     * Only truthful values belong here. Leave it empty rather than filling in a
     * language the lessons were not actually recorded in.
     */
    audio_language?: string;
    /** Subtitle language, if the lessons carry captions. */
    caption_language?: string;
    /**
     * Branch/audience this course belongs to. Optional for back-compat: the
     * catalogue filters and branch landing pages read it, and
     * `withCourseDimensions` fills it on load when absent.
     */
    branch?: CourseBranch;
    /** Author's display label for the branch ("Computer Science & IT"). */
    branch_label?: string;
    /** Adoption bucket ('A' year-1 common … 'E' micro-course). */
    bucket?: CourseBucket;
    /** Learning-path / combo this course belongs to, if any. */
    track_id?: string | null;
    /** Certificate tier override; when absent it is derived from level/bucket. */
    certificate_tier?: CertTier;
    /** Author estimate of total hours. Optional — never invented on read. */
    estimated_hours?: number;
    /**
     * Final-exam config. Absent means the course has no exam yet. The bank's
     * answer keys are stripped by `sanitizeCourse` before any student response.
     */
    exam?: CourseExamConfig;
    /** Capstone project config; absent means the course has no project. */
    project?: CourseProjectConfig;
    /**
     * Seed content version. When the bundled seed's value is higher than the
     * stored copy's, the stored course's content is refreshed on load (admin-
     * owned fields kept). Absent means the stored copy is never overwritten.
     */
    seed_version?: number;
    /** Teaching framework shown on the course page; absent means none. */
    framework?: CourseFramework;
    /** Pre-course readiness test; absent means the course has none. */
    readiness?: CourseReadinessConfig;
    /** Rewards this course issues, so copy only promises what it grants. */
    perks?: CoursePerk[];
    /** Semester Exam Mode payload (units / important Qs / PYQs). */
    exam_prep?: CourseExamPrep;
    /**
     * Optional wording for this course's certificate PDF (e.g. an exam-readiness
     * course). Absent means the standard "Certificate of Completion" text. Only
     * the printed wording changes — the signed fields are the same either way.
     */
    certificate_style?: CourseCertificateStyle;
    /** LinkedIn add-to-profile / share step for this course's certificate. */
    linkedin_share?: CourseLinkedInShare;
    /** Library placement (COURSE_LIBRARY_PLAN.md §1). Filled by `ensureLibrary` when absent. */
    category_id?: string;
    subject_id?: string;
    /** Up to 3 more subjects the course also appears under. */
    secondary_subject_ids?: string[];
    course_type?: CourseType;
    audiences?: Audience[];
    /** Academic courses: which university papers this course covers. */
    university_map?: UniversityMapping[];
    /** Authors (Instructor ids), in byline order. Supersedes `instructor_id`. */
    author_ids?: string[];
    /** Subject experts who reviewed the course ("Reviewed by"). */
    reviewer_ids?: string[];
    /** Set by an admin when the content was last reviewed — the honest "Updated" date. */
    last_reviewed_at?: string | null;
    /** Focal point of the cover, 0-100 each, applied as object-position. */
    cover_focus?: { x: number; y: number } | null;
    /** 60-90 sec trailer (YouTube URL), shown in the course hero. */
    trailer_url?: string | null;
    /** Edition label, e.g. "AKTU 2026-27 syllabus". */
    edition?: string | null;
    /** Corrections log, newest first. */
    changelog?: { date: string; note: string }[];
    /** Why an admin published a course below the quality bar. */
    publish_override_reason?: string | null;
    /** Course glossary: hard words with a one-line meaning, shown under lessons that use them. */
    glossary?: { term: string; meaning: string }[];
    modules: CourseModule[];
  }

  /**
   * A learning track — an ordered path through several courses that awards a
   * Career Track certificate when every member course is genuinely finished.
   *
   * Tracks are seed-authored, not admin-authored: each one is a curated
   * recommendation ("this is the order to take these in"), and the membership
   * list references courses by id so a track survives a course being renamed.
   * A member course that is unpublished simply shows as "coming soon" and
   * keeps the track unclaimable until it is available — the track never
   * silently shrinks to whatever happens to be live today.
   */
  export interface LearningTrack {
    id: string;
    slug: string;
    title: string;
    /** One line the catalogue card shows under the title. */
    tagline: string;
    /** Longer pitch for the track detail page. */
    description: string;
    /** Audience branch, same enum the catalogue filters on. */
    branch: CourseBranch;
    /** Ordered member course ids — order is the recommended path order. */
    course_ids: string[];
    published: boolean;
    created_at: string;
    updated_at: string;
  }

  /**
   * Someone who teaches one or more courses.
   *
   * Kept as its own record rather than a name typed onto each course, so a
   * learner's question ("who is this?") has one answer across the catalogue and
   * a course can be reassigned without rewriting a biography.
   *
   * Every field here is a real, checkable claim. `students_taught` and
   * `hours_lectured` in particular must come from the platform's own records —
   * they are the numbers a reader is most likely to check, and a placeholder
   * like "1000+ students" on an empty platform is a lie.
   */
  export interface Instructor {
    id: string;
    name: string;
    /** Job title, e.g. "Software Engineer & Instructor". */
    title: string;
    /** Long first-person or third-person biography. Markdown. */
    bio: string;
    /** Portrait. Optional; the block falls back to initials when absent. */
    photo_url?: string;
    /** Real enrolment count across their courses. Omit rather than estimate. */
    students_taught?: number;
    /** Real delivered lecture hours. Omit rather than estimate. */
    hours_lectured?: number;
    /** Mean learner rating, 1-5. Omit rather than estimate. */
    rating?: number;
    /** Author profile (COURSE_LIBRARY_PLAN.md §2). All optional for back-compat. */
    slug?: string;
    /** 1-2 lines for cards. */
    short_bio?: string;
    credentials?: string[];
    expertise_subject_ids?: string[];
    languages?: string[];
    links?: { linkedin?: string; website?: string; youtube?: string; scholar?: string };
    /** Admin has checked identity and credentials. */
    verified?: boolean;
    /** When the author agreed to be listed publicly. Public pages need this AND verified. */
    consent_at?: string | null;
    /** Hidden from public pages without deleting. */
    hidden?: boolean;
    /** 1-minute intro video (YouTube URL). */
    intro_video_url?: string | null;
    /** Focal point for the portrait crop. */
    photo_focus?: { x: number; y: number } | null;
    created_at: string;
  }


/** A course lesson reuses the same block vocabulary as the company reader. */
export interface ContentBlockRecord {
  id: string;
  block_type: ContentBlockType;
  block_order: number;
  payload: Record<string, any>;
}

export type ContentBlockType =
  | 'markdown'
  | 'code'
  | 'image'
  | 'diagram'
  | 'animation'
  | 'callout'
  | 'audio'
  | 'table'
  | 'video'
  | 'checklist'
  | 'resources'
  | 'steps'
  | 'video_link'
  /* --- the 9-block lesson standard (COURSE_EXPANSION_PLAN.md Part C.1) --- */
  | 'objective'
  | 'worked_example'
  | 'try_it'
  | 'mistakes'
  | 'exam_angle'
  | 'summary'
  /* --- hands-on practice (Part C.2) --- */
  | 'numerical'
  | 'sim';

/**
 * The single source of truth for the block vocabulary, as a runtime list.
 *
 * Every write path that filters `block_type` must derive its allow-list from
 * here rather than retyping the union. The lists used to be maintained by hand
 * and drifted: the course admin API was missing `checklist` and `resources`, so
 * the lesson editor could offer a block the API silently dropped on save
 * (HTTP 200, block gone on reload), while the study-plan API rejected `steps`
 * and `video_link` that the renderer happily drew.
 *
 * The `satisfies` clause only proves every entry is a *valid* type — it happily
 * accepts a list that is missing members, which is exactly the drift we are
 * guarding against. The assertion below closes that hole: add a type to the
 * union without adding it here, and `Exhaustive` stops being `never` and the
 * build fails. Delete an entry that is still in the union and it fails too.
 */
export const ALL_BLOCK_TYPES = [
  'markdown',
  'code',
  'image',
  'diagram',
  'animation',
  'callout',
  'audio',
  'table',
  'video',
  'checklist',
  'resources',
  'steps',
  'video_link',
  'objective',
  'worked_example',
  'try_it',
  'mistakes',
  'exam_angle',
  'summary',
  'numerical',
  'sim',
] as const satisfies readonly ContentBlockType[];

/** Compile-time proof that the runtime list and the union are the same set. */
type MissingBlockTypes = Exclude<ContentBlockType, (typeof ALL_BLOCK_TYPES)[number]>;

/**
 * If a type is added to the union but not to the list, `MissingBlockTypes` stops
 * being `never`, the annotation below becomes that string, and assigning `true`
 * fails to compile. Exported so it is never flagged as dead code.
 */
export const ALL_BLOCK_TYPES_EXHAUSTIVE: MissingBlockTypes extends never
  ? true
  : MissingBlockTypes = true;

export type StudyPlanStatus = 'draft' | 'published' | 'archived';

/** An admin-authored, reusable preparation plan. Phases hold the same block vocabulary. */
export interface StudyPlanTemplate {
  id: string;
  title: string;
  /**
   * URL-safe identifier for this template. Unique across templates and used in
   * admin deep links. Nullable because templates created before slugs existed
   * have none; the routes derive and persist one on first write.
   */
  slug: string | null;
  company_id: string | null;
  company_name: string | null;
  role: string | null;
  status: StudyPlanStatus;
  version: number;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export interface StudyPlanPhase {
  id: string;
  template_id: string;
  phase_order: number;
  title: string;
  day_from: number;
  /** null means open-ended, e.g. "Day 12 onwards". */
  day_to: number | null;
  summary: string;
  blocks: ContentBlockRecord[];
}

/** A student's personal copy of a plan, resolved from a template at a point in time. */
export interface StudyPlanEnrollment {
  id: string;
  user_id: string | null;
  template_id: string | null;
  target_company: string;
  target_role: string;
  interview_date: string | null;
  total_days: number;
  source: 'template' | 'fallback';
  generated_at: string;
}

export interface StudyPlanPhaseProgress {
  id: string;
  enrollment_id: string;
  phase_id: string;
  completed: boolean;
  completed_at: string | null;
}

/** Per-user, per-course learning state. Persisted, never inferred client-side. */
export interface CourseProgress {
  user_id: string;
  course_id: string;
  enrolled_at: string;
  updated_at: string;
  completed_at: string | null;
  /** lesson_id -> cumulative distinct watched seconds (server-clamped) */
  video_watch_seconds: Record<string, number>;
  /** lesson_id -> highest reported player duration, so % is stable across loads */
  video_duration_seconds: Record<string, number>;
  /**
   * lesson_id -> last playhead position, so reopening a lesson resumes where the
   * learner stopped. Purely a convenience: the watch gate divides by duration
   * and credits only server-clamped elapsed time, so seeking the player to the
   * end grants nothing on its own.
   */
  video_position_seconds: Record<string, number>;
  /**
   * lesson_id -> ISO timestamp of the previous accepted heartbeat. Lets the
   * server refuse to credit watch time faster than real time, so the client
   * cannot farm a lesson by firing requests in a tight loop.
   */
  last_heartbeat_at: Record<string, string>;
  /** lesson_id -> true once the server accepted the completion */
  completed_lesson_ids: string[];
  /** quiz_id -> best percentage score achieved */
  quiz_best_percent: Record<string, number>;
  /** quiz_id -> true once passed */
  passed_quiz_ids: string[];
  /**
   * Final-exam state. Optional so records written before exams existed stay
   * valid; the exam engine backfills them on first use.
   */
  exam_attempts?: ExamAttempt[];
  /**
   * Module-test attempts, newest appended. Optional for the same reason as
   * exam_attempts: rows written before module tests existed stay valid.
   */
  module_test_attempts?: ModuleTestAttempt[];
  /** Best percentage across submitted attempts, null until one is graded. */
  best_exam_percent?: number | null;
  /** True once any submitted attempt passed. */
  exam_passed?: boolean;
  /** Percentage on the very first submitted attempt, for the Distinction rule. */
  first_attempt_percent?: number | null;
  last_attempt_at?: string | null;
  /** Submitted capstone project URL, if the course has a project. */
  project_url?: string | null;
}

/**
 * XP is an append-only ledger, never a mutable counter. `xp` on the user
 * record is a cached sum of these rows; these rows are the source of truth.
 * A negative row is an explicit reversal, never a silent decrement.
 */
export interface XpEvent {
  id: string;
  user_id: string;
  course_id: string | null;
  lesson_id: string | null;
  /** Unique idempotency key — prevents double-awarding the same achievement. */
  key: string;
  reason: 'lesson_complete' | 'quiz_pass' | 'course_complete' | 'feedback_reward' | 'review' | 'reversal' | 'legacy_opening_balance' | 'exam_pass' | 'exam_distinction' | 'project_submit' | 'daily_challenge' | 'peer_mock';
  xp: number;
  created_at: string;
  note: string;
}

export interface Certificate {
  id: string;
  /** Human-facing + verification key, e.g. TIEEDU-2026-7QK4M2XB. */
  serial: string;
  user_id: string;
  course_id: string;
  course_title: string;
  /** Frozen at issue time so a later profile rename cannot rewrite history. */
  recipient_name: string;
  recipient_email: string;
  issued_at: string;
  xp_at_issue: number;
  lessons_completed: number;
  lessons_required: number;
  /** Ed25519 signature over the canonical payload — see lib/certificate.ts. */
  signature: string;
  /**
   * Fingerprint of the public key that produced `signature`.
   *
   * Recorded per certificate so the verifier knows which key to check against,
   * which is what makes a private-key rotation survivable: old certificates keep
   * verifying against the retired key instead of all failing at once.
   */
  signing_key_id: string;
  status: 'active' | 'revoked';
  revoked_reason: string;
  revoked_at: string | null;
  /**
   * Tiered-certificate fields. Optional so records issued before tiering stay
   * valid; `signedFieldsOf` derives defaults for them. Covered by the v4
   * signature — a v3 record simply has none of these.
   */
  tier?: CertTier;
  /** Final-exam percentage, null until a course has an exam. */
  score_percent?: number | null;
  /** Frozen skills/outcomes shown on the certificate. */
  skills?: string[];
  project_title?: string | null;
  project_url?: string | null;
  exam_passed_at?: string | null;
  /**
   * LinkedIn post the learner shared about this certificate (courses with
   * `linkedin_share.required`). NOT part of the signed payload: it is a
   * presentation/unlock flag, and adding it never invalidates a signature.
   */
  linkedin_post_url?: string | null;
  linkedin_shared_at?: string | null;
  /**
   * "With Distinction" honour — first attempt cleared the course's distinction
   * threshold. Presentation only, derived from the signed `score_percent` and
   * the course config, so it is deliberately NOT part of the signed payload
   * (which stays frozen at v4). Absent on records issued before exams.
   */
  distinction?: boolean;
  /**
   * Fellowship certificates only: the date the agent layer must be renewed by
   * (12 months, extended on renewal). NOT signed, like `status`: renewing must
   * not invalidate the signature over the evidence.
   */
  layer_valid_until?: string | null;
  /** Which signing version produced `signature`. Absent on pre-v4 records. */
  signing_version?: number;
}

export interface CourseFeedback {
  id: string;
  user_id: string;
  user_name: string;
  course_id: string;
  rating: number;
  what_learned: string;
  would_recommend: boolean;
  /** Feedback is only accepted after the course is genuinely complete. */
  xp_awarded: number;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  token_hash: string;
  created_at: string;
  expires_at: string;
  /**
   * Set when this refresh token was exchanged for a new one. The row is kept
   * for a short grace window so a response the browser never stored (tab
   * closed, page navigated mid-refresh, two refreshes racing) does not sign
   * the student out — see REFRESH_GRACE_MS in routes/auth.routes.ts.
   */
  rotated_at?: string;
  /** The session that replaced this one at rotation. */
  replaced_by?: string;
  /** First session of this sign-in; every rotation inherits it, so logout can end them all. */
  family?: string;
  /** "Chrome on Windows" — from the browser at sign-in; rotations inherit it. */
  device_name?: string;
  /** When this sign-in began (rotations inherit it; created_at is the last refresh). */
  signed_in_at?: string;
  /** 'track' = a Campus Track portal sign-in, kept apart from the main app's (own cookie). */
  portal?: 'track';
}

// ============================================================================
// DROPS
//
// The vertical career feed. One drop is one swipe-sized update — a hiring
// drive, a new vault, a deadline, a placement — that routes the student back
// into a real product surface (company vault, course, skill test, application).
//
// Admin-authored end to end, like HeroPoster: type, copy, image, CTA and run
// window are all set from the control plane. The one difference is that a drop
// is also an event source — `source` records which platform action generated it
// so an auto-created draft can be traced back (and never double-created).
// ============================================================================

/** The twelve categories. Each maps to a chip colour and a default CTA label. */
export type DropType =
  | 'company'
  | 'job'
  | 'vault'
  | 'skilltest'
  | 'course'
  | 'contest'
  | 'deadline'
  | 'selected'
  | 'tip'
  | 'scholarship'
  | 'college'
  | 'tieedu'
  | 'quiz';

export const ALL_DROP_TYPES: DropType[] = [
  'company', 'job', 'vault', 'skilltest', 'course', 'contest',
  'deadline', 'selected', 'tip', 'scholarship', 'college', 'tieedu', 'quiz',
];

/** One tap-to-answer practice question on a quiz drop. */
export interface DropQuiz {
  question: string;
  /** 2–4 options. */
  options: string[];
  /** Index into options. */
  answer: number;
  explain?: string;
}

/**
 * Lifecycle. `scheduled` is a real status, not just a future publish_at, so an
 * admin can see in the list what is waiting — a timestamp alone makes "why is
 * this not live" a query instead of a glance.
 */
export type DropStatus = 'draft' | 'scheduled' | 'published' | 'archived';

/**
 * Who sees the drop. An empty audience (every field absent) means everyone.
 * `user_id` is for personal drops — "your certificate is ready" — which are
 * written against one account and never appear in anyone else's feed.
 */
export interface DropAudience {
  /** College names, matched case-insensitively against user.college. */
  colleges?: string[];
  /** Graduation years, e.g. [2027]. Matched against user.grad_year. */
  batches?: number[];
  /** Branch/major, e.g. "CSE". Matched against user.branch. */
  branches?: string[];
  /** Interest skills, e.g. ["java"]. Overlap with user.skills counts. */
  skills?: string[];
  /** A drop only this account can see. */
  user_id?: string;
}

export interface DropStats {
  views: number;
  unique_viewers: number;
  cta_clicks: number;
  shares: number;
  saves: number;
  dwell_ms_total: number;
  likes?: number;
  /** Views shorter than SKIP_DWELL_MS — swiped past. */
  skips?: number;
  /** Story-page opens. */
  reads?: number;
  /** Continued to the external site from the leave-site page. */
  outbound?: number;
  quiz_answers?: number;
}

export interface Drop {
  id: string;
  type: DropType;
  /** 40–100 chars. The one line that decides whether the swipe stops. */
  headline: string;
  /** 1–3 bullets, each ≤120 chars, one new fact apiece. */
  bullets: string[];
  image_stored_name?: string;
  image_file_name?: string;
  image_alt?: string;
  /** Defaults to the type's CTA label when empty. */
  cta_label?: string;
  /** In-app target, e.g. "/company/tcs". Preferred over cta_url. */
  cta_route?: string;
  /** External target (apply links, scholarships). Opened new-tab. */
  cta_url?: string;
  /** YouTube or direct .mp4 link; the card plays it in place of the image. */
  video_url?: string;
  /** Uploaded clip (uploads/drops), plays muted + looped in place of the image. */
  video_stored_name?: string;
  /** Uploaded sound (uploads/drops); used when `sound` is 'custom'. */
  audio_stored_name?: string;
  /**
   * Generated animated creative (routes/covers.routes.ts) used when there is
   * no upload. `art_text`/`art_sub` are the big poster words on it.
   */
  art?: string;
  art_text?: string;
  art_sub?: string;
  /** "Key facts" box on the story page — CTC, eligibility, last date… (≤ 6). */
  facts?: { label: string; value: string }[];
  /** Who the external link belongs to, shown on the leave-site page. */
  source_name?: string;
  /** Official page for the story (careers site, notice). Opened via the leave-site page. */
  source_url?: string;
  quiz?: DropQuiz;
  /** Media motion (Ken Burns, zoom…), overlay effect, headline entrance, sound. */
  motion?: string;
  effect?: string;
  text_anim?: string;
  sound?: string;
  /** The entity this drop points at — company/course/skill slug. */
  target_slug?: string;
  /** Read More full article, rendered as markdown. */
  body_md?: string;
  /** Countdown source for deadline-type drops. ISO datetime. */
  deadline_at?: string;
  sponsored?: boolean;
  sponsor_name?: string;
  pinned: boolean;
  /** 0 normal, 1 important, 2 urgent. Higher sorts first within status. */
  priority: 0 | 1 | 2;
  status: DropStatus;
  publish_at?: string;
  expires_at?: string;
  audience: DropAudience;
  tags: string[];
  author_id?: string;
  /** Set when a platform event auto-created this drop, for dedupe + traceability. */
  source?: { kind: 'manual' | 'auto'; event?: string; entity_id?: string };
  stats: DropStats;
  created_at: string;
  updated_at: string;
}

/** A user's read state for one drop. Feeds unseen-first and counts unique viewers. */
export interface DropView {
  user_id: string;
  drop_id: string;
  seen_at: string;
  dwell_ms: number;
}

export interface DropBookmark {
  user_id: string;
  drop_id: string;
  created_at: string;
}

export type DropEventKind = 'view' | 'cta_click' | 'share' | 'bookmark' | 'read_more' | 'quiz_answer' | 'outbound';

/** One viewer's like on one drop. */
export interface DropLike {
  user_id: string;
  drop_id: string;
  created_at: string;
}

export interface DropEvent {
  id: string;
  drop_id: string;
  /** Null for anonymous views. */
  user_id: string | null;
  event: DropEventKind;
  created_at: string;
}

/**
 * A user's "don't show me this" signal. Separate from the drop itself because
 * it is per-user state — one student muting a category must not hide it for
 * everyone, which is exactly the bug a boolean on the drop would ship.
 */
export interface DropMute {
  id: string;
  user_id: string;
  kind: 'drop' | 'type' | 'company';
  value: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Email marketing subsystem. Leads are imported (CSV) cold addresses — they are
// NOT User rows and never become one; a lead that later signs up links to a
// user only through the identity cookie. Seeded empty like every other
// admin-authored collection: a placeholder subscriber would be a fabricated
// consent record.
// ---------------------------------------------------------------------------

export type EmailLeadStatus = 'active' | 'unsubscribed' | 'bounced' | 'complained' | 'converted';

export interface EmailLead {
  id: string;
  email: string;
  name?: string;
  college?: string;
  /** '2' for second-year students — segment filter, free-form string on purpose. */
  year?: string;
  status: EmailLeadStatus;
  /** Where this address entered the list — 'csv:<filename>' or 'manual'. */
  source: string;
  tags: string[];
  /** DPDP/CAN-SPAM: when consent for this address was recorded. */
  consent_at: string;
  /**
   * 'fellowship': a college contact or roll-list student added by Fellowship HQ.
   * Such leads get only Fellowship mail: general campaigns and automations skip them.
   */
  scope?: 'fellowship';
  last_activity_at?: string;
  created_at: string;
  updated_at: string;
}

export type EmailTemplateId =
  | 'welcome'
  | 'course-buy'
  | 'course-buy-later'
  | 'vault'
  | 'skill-test'
  | 'proof'
  | 'offer'
  | 'reengage'
  | 'drive-update'
  | 'infosys-se'
  | 'infosys-se-15'
  | 'fellowship-note'
  | 'agentlab-consent'
  | 'agentlab-weekly'
  | 'school-lead';

export interface EmailCampaign {
  id: string;
  name: string;
  kind: 'blast' | 'drip';
  template_id: EmailTemplateId;
  segment: { tags?: string[]; year?: string; statuses?: EmailLeadStatus[] };
  status: 'draft' | 'scheduled' | 'sending' | 'paused' | 'sent';
  scheduled_at?: string;
  /** kind='drip' only: materialised into sends by day offsets from campaign start. */
  drip_steps?: { day: number; template_id: EmailTemplateId }[];
  stats: {
    queued: number;
    sent: number;
    delivered: number;
    opened: number;
    clicked: number;
    bounced: number;
    unsubscribed: number;
  };
  created_at: string;
}

export interface EmailMessage {
  id: string;
  campaign_id?: string;
  /** Set for automated (behaviour-triggered) sends. */
  automation_id?: string;
  /** Empty string for admin test sends, which have no lead. */
  lead_id: string;
  email: string;
  template_id: EmailTemplateId;
  subject: string;
  /** Resend's message id — absent until the provider accepted the send. */
  provider_id?: string;
  status: 'queued' | 'sent' | 'delivered' | 'opened' | 'clicked' | 'bounced' | 'failed' | 'skipped';
  skip_reason?: string;
  /** Queue time — present on rows created from here on; older rows may lack it. */
  created_at?: string;
  opened_at?: string;
  clicked_at?: string;
  sent_at?: string;
  error?: string;
  /** Extra render props frozen at queue time (automation nudges personalise here). */
  vars?: Record<string, string>;
}

export type EmailActivityKind = 'identify' | 'email_click' | 'page_view';

export interface EmailActivity {
  id: string;
  lead_id: string;
  type: EmailActivityKind;
  path?: string;
  /** 'course' | 'vault' | 'skill_test' | 'other' — what kind of page was viewed. */
  category?: string;
  ts: string;
}

/**
 * One automation email that has been queued for a lead. The pair
 * (rule_id, lead_id) is unique per rule semantics: `a1:<slug>` fires at most
 * once per course view per lead, `a5:<campaign>:<day>` at most once per drip
 * step per lead. Rows are the dedupe ledger — losing one means a re-send, so
 * they are written in the same save as the message they guard.
 */
export interface EmailAutomationFire {
  id: string;
  /** `a1:<slug>` | 'a2' | 'a3' | `a4:<campaignId>` | `a5:<campaignId>:<day>` */
  rule_id: string;
  lead_id: string;
  /** The queued message this fire produced. */
  message_id: string;
  ts: string;
}

const DATA_DIR = path.join(__dirname, '../../data');
// DB_FILE lets an integration test point the store at a scratch file instead of
// the install's real db.json. Unset in normal operation.
const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.join(DATA_DIR, 'db.json');

const initialDbData = {
  companies: [
    {
      id: 'comp-1',
      slug: 'zscaler',
      name: 'Zscaler',
      logo_url: '',
      industry: 'Cybersecurity & Cloud Security',
      tags: ['Network Security', 'Zero Trust', 'Cloud SaaS'],
      difficulty_rating: 4,
      avg_process_days: 14,
      avg_rounds: 4,
      ctc_min: 18,
      ctc_max: 32,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 2,
      status: 'published',
      seo_title: 'Zscaler Interview Questions & Vault | TiEEdu',
      seo_description: 'Round-by-round interview intelligence, HR Qs, Technical DSA bank, and Zero Trust system design guides for Zscaler.',
      trust_stats: {
        rating: 0,
        rating_count: 0,
        weekly_unlocks: 0,
        verified_by_role: null,
        last_report_at: null,
        accuracy_rate: 0
      },
      rounds_pipeline: [
        { step_number: 1, title: 'Round 1: Online Assessment', subtitle: '90 Mins • 2 DSA + 10 MCQs', round_type: 'OA', difficulty: 'medium', module_count: 3 },
        { step_number: 2, title: 'Round 2: Technical R1', subtitle: 'Core OS, Networks & Kernel', round_type: 'Technical', difficulty: 'hard', module_count: 4 },
        { step_number: 3, title: 'Round 3: System Design R2', subtitle: 'Zero Trust Proxy & Rate Limiter', round_type: 'SystemDesign', difficulty: 'hard', module_count: 2 },
        { step_number: 4, title: 'Round 4: HR & Behavioral', subtitle: 'STAR Model & Cultural Fit', round_type: 'HR', difficulty: 'easy', module_count: 2 }
      ],
      modules: [
        {
          id: 'mod-1-1',
          company_id: 'comp-1',
          module_type: 'preparation_guide',
          round_type: 'OA',
          title: 'Zscaler Recruitment Overview & Preparation Strategy',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-1-1-1',
              module_id: 'mod-1-1',
              question_text: 'What is Zscaler hiring pattern & round breakdown?',
              is_free_preview: true,
              difficulty: 'easy',
              role_tag: 'SDE-1 Security',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 8,
              upvotes_count: 45,
              blocks: [
                {
                  id: 'b-1-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Zscaler Hiring Process\nZscaler recruits for Security Software Engineer, Cloud Network Engineer, and Frontend/Backend SDE roles. Process takes ~14 days.\n\n- **Stage 1:** Online Assessment (2 DSA Questions - 90 mins)\n- **Stage 2:** Technical Round 1 (Core OS, Computer Networks, Linux Kernel)\n- **Stage 3:** Technical Round 2 (System Design & Distributed Systems)\n- **Stage 4:** HR & Culture Fit Round`
                  }
                },
                {
                  id: 'b-1-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart LR\n  A[Online Assessment] --> B[Technical Round 1: OS & Networking]\n  B --> C[Technical Round 2: System Design]\n  C --> D[HR & Culture Fit]`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-1-2',
          company_id: 'comp-1',
          module_type: 'technical_question',
          title: 'Technical Round 1: Core Networking & Operating Systems',
          sort_order: 2,
          is_premium: true,
          items: [
            {
              id: 'item-1-2-1',
              module_id: 'mod-1-2',
              question_text: 'How does Zscaler Zero Trust Exchange differ from traditional VPN architecture?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'SDE-1 Security',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 14,
              upvotes_count: 89,
              blocks: [
                {
                  id: 'b-1-2-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Core Concept Breakdown\nTraditional VPNs grant network-level access. **Zscaler Zero Trust Exchange (ZTE)** reverses this model completely by enforcing identity-based proxy connections outbound to ZEN nodes.`
                  }
                },
                {
                  id: 'b-1-2-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart TD\n  Client[User Laptop] -->|TLS Proxy| ZEN[Zscaler Enforcement Node]\n  ZEN -->|Policy Validation| ZPA[App Connector]\n  ZPA -->|TLS Tunnel| App[Internal App]`
                  }
                }
              ]
            },
            {
              id: 'item-1-2-2',
              module_id: 'mod-1-2',
              question_text: 'Implement a Thread-Safe LRU Cache in C++ / Java with O(1) ops',
              is_free_preview: false,
              difficulty: 'hard',
              role_tag: 'Systems Engineer',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 6,
              upvotes_count: 34,
              blocks: [
                {
                  id: 'b-1-2-3',
                  block_type: 'code',
                  block_order: 1,
                  payload: {
                    language: 'cpp',
                    code: `class ThreadSafeLRUCache {\n    int capacity;\n    std::mutex mtx;\n    std::list<pair<int, int>> items;\n    unordered_map<int, decltype(items.begin())> cache;\npublic:\n    ThreadSafeLRUCache(int cap) : capacity(cap) {}\n    int get(int key) {\n        std::lock_guard<std::mutex> lock(mtx);\n        auto it = cache.find(key);\n        if (it == cache.end()) return -1;\n        items.splice(items.begin(), items, it->second);\n        return it->second->second;\n    }\n};`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-1-3',
          company_id: 'comp-1',
          module_type: 'hr_question',
          title: 'HR & Behavioral Round Questions',
          sort_order: 3,
          is_premium: false,
          items: [
            {
              id: 'item-1-3-1',
              module_id: 'mod-1-3',
              question_text: 'Why do you want to work in cloud security at Zscaler?',
              is_free_preview: true,
              difficulty: 'easy',
              role_tag: 'All Roles',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 3,
              upvotes_count: 22,
              blocks: [
                {
                  id: 'b-1-3-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Winning STAR Model Answer\n- **Situation:** Noticed traditional perimeters fail with remote work during internship.\n- **Task:** Wanted to specialize in cloud-native inline zero trust proxies.\n- **Action:** Studied Zscaler ZEN architecture, proxy forwarding, and TLS inspection at scale.\n- **Result:** Ready to solve zero-trust scale challenges directly at Zscaler.`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-2',
      slug: 'palo-alto-networks',
      name: 'Palo Alto Networks',
      logo_url: '',
      industry: 'Enterprise Security & Firewall',
      tags: ['Prisma Cloud', 'PAN-OS', 'Threat Intelligence'],
      difficulty_rating: 4,
      avg_process_days: 18,
      avg_rounds: 5,
      ctc_min: 20,
      ctc_max: 36,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 4,
      status: 'published',
      seo_title: 'Palo Alto Networks Interview Intelligence | TiEEdu',
      seo_description: 'Complete Palo Alto Networks interview vault including PAN-OS architecture questions, DSA problems, and compensation insights.',
      modules: [
        {
          id: 'mod-2-1',
          company_id: 'comp-2',
          module_type: 'preparation_guide',
          title: 'Palo Alto Networks Complete Preparation Guide',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-2-1-1',
              module_id: 'mod-2-1',
              question_text: 'How to prepare for Palo Alto Networks Technical & Systems Rounds?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'SDE-1 Security',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 12,
              upvotes_count: 55,
              blocks: [
                {
                  id: 'b-2-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Overview & Strategy\nPalo Alto Networks tests Linux Kernel Internals, Packet Inspection, socket programming, graph algorithms, and rate limiters.\nFocus areas:\n1. Socket Programming & Linux epoll\n2. Graph algorithms & Trie structures for IP matching\n3. Distributed Log Analytics system design`
                  }
                },
                {
                  id: 'b-2-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart TD\n  A[OA: 3 Graph/DP Questions] --> B[Tech 1: C++/Linux Socket Programming]\n  B --> C[Tech 2: Data Plane & Rate Limiting]\n  C --> D[System Design: Prisma Log Stream]\n  D --> E[Managerial & Behavioral]`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-2-2',
          company_id: 'comp-2',
          module_type: 'system_design',
          title: 'System Design: Distributed Threat Intelligence & Log Aggregator',
          sort_order: 2,
          is_premium: true,
          items: [
            {
              id: 'item-2-2-1',
              module_id: 'mod-2-2',
              question_text: 'Design a Real-Time Threat Intelligence Feed Collector handling 500,000 logs/sec',
              is_free_preview: true,
              difficulty: 'hard',
              role_tag: 'Backend / Systems SDE',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 9,
              upvotes_count: 76,
              blocks: [
                {
                  id: 'b-2-2-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### System Architecture Breakdown\n1. **Ingestion Layer:** Kafka cluster partitioned by IP Subnet Hash.\n2. **Processing Layer:** Flink streaming pipeline performing CIDR subnet lookup using compressed Trie.\n3. **Storage Layer:** ClickHouse for real-time analytics + S3 cold storage.`
                  }
                },
                {
                  id: 'b-2-2-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart LR\n  Firewall[PAN-OS Firewall] -->|Syslog| Ingest[Kafka Ingest Cluster]\n  Ingest --> Flink[Apache Flink Analytics]\n  Flink --> Trie[Prefix Trie IP Lookup]\n  Flink --> DB[(ClickHouse Analytics)]`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-3',
      slug: 'razorpay',
      name: 'Razorpay',
      logo_url: '',
      industry: 'Fintech & Payment Gateway',
      tags: ['Payment Infrastructure', 'Microservices', 'Distributed Systems'],
      difficulty_rating: 4,
      avg_process_days: 12,
      avg_rounds: 4,
      ctc_min: 16,
      ctc_max: 28,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 1,
      status: 'published',
      seo_title: 'Razorpay Interview Vault & System Design | TiEEdu',
      seo_description: 'Razorpay hiring process questions, idempotent payment system design, and SDE interview breakdowns.',
      modules: [
        {
          id: 'mod-3-1',
          company_id: 'comp-3',
          module_type: 'preparation_guide',
          title: 'Razorpay Hiring Guide & Machine Coding Blueprint',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-3-1-1',
              module_id: 'mod-3-1',
              question_text: 'What to expect in Razorpay Machine Coding Round?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'SDE-1 / SDE-2',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 18,
              upvotes_count: 112,
              blocks: [
                {
                  id: 'b-3-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Razorpay Machine Coding Guidelines\nYou will be asked to code a clean, working object-oriented application in 90 minutes (e.g. Splitwise, Rate Limiter, Payment Gateway Router).\n- Code must run with unit tests.\n- Use OOP design patterns (Strategy, Factory, Singleton).\n- Handle edge cases and concurrency.`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-3-2',
          company_id: 'comp-3',
          module_type: 'system_design',
          title: 'System Design: Idempotent Payment Settlement Gateway',
          sort_order: 2,
          is_premium: true,
          items: [
            {
              id: 'item-3-2-1',
              module_id: 'mod-3-2',
              question_text: 'Design an Idempotent Payment Webhook Processing Handler',
              is_free_preview: true,
              difficulty: 'hard',
              role_tag: 'Backend SDE-2',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 15,
              upvotes_count: 98,
              blocks: [
                {
                  id: 'b-3-2-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: "### Idempotency Key Pattern\nTo prevent double debits during network retries:\n- Client sends unique Idempotency-Key header.\n- Redis stores key with atomic SETNX lock.\n- If key exists, return cached response directly."
                  }
                },
                {
                  id: 'b-3-2-2',
                  block_type: 'code',
                  block_order: 2,
                  payload: {
                    language: 'typescript',
                    code: `async function processPayment(req, res) {\n  const idempotencyKey = req.headers['idempotency-key'];\n  const isNew = await redis.set(idempotencyKey, 'LOCKED', 'NX', 'EX', 60);\n  if (!isNew) {\n    const existingResult = await redis.get(\`result:\${idempotencyKey}\`);\n    return res.status(200).json(JSON.parse(existingResult));\n  }\n  // Perform actual charge...\n  const result = await bankApi.charge(req.body);\n  await redis.set(\`result:\${idempotencyKey}\`, JSON.stringify(result));\n  res.json(result);\n}`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-4',
      slug: 'tcs',
      name: 'TCS (Tata Consultancy Services)',
      logo_url: '',
      industry: 'IT Services & Consulting',
      tags: ['TCS NQT', 'Digital', 'Prime', 'Ninja'],
      difficulty_rating: 2,
      avg_process_days: 10,
      avg_rounds: 3,
      ctc_min: 3.36,
      ctc_max: 9.0,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 1,
      status: 'published',
      seo_title: 'TCS NQT & Digital Interview Preparation Guide 2026 | TiEEdu',
      seo_description: 'Crack TCS NQT Ninja, Digital & Prime cadres with repeated coding questions, aptitude patterns, and HR questions.',
      modules: [
        {
          id: 'mod-4-1',
          company_id: 'comp-4',
          module_type: 'preparation_guide',
          title: 'TCS NQT Test Pattern & Cadre Selection',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-4-1-1',
              module_id: 'mod-4-1',
              question_text: 'What is the difference between TCS Ninja, Digital, and Prime cadres?',
              is_free_preview: true,
              difficulty: 'easy',
              role_tag: 'Freshers 2025/2026',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 42,
              upvotes_count: 210,
              blocks: [
                {
                  id: 'b-4-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### TCS Cadres Breakdown\n- **Ninja Cadre:** 3.36 - 3.6 LPA (Foundation NQT cleared)\n- **Digital Cadre:** 7.0 - 7.5 LPA (Advanced NQT cleared)\n- **Prime Cadre:** 9.0 - 11.5 LPA (Top percentile in Advanced Coding + AI/ML Qs)`
                  }
                },
                {
                  id: 'b-4-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart TD\n  NQT[TCS NQT Test] -->|Foundation Score| Ninja[Ninja Offer: 3.6 LPA]\n  NQT -->|Advanced Coding Score| Digital[Digital Offer: 7.0 LPA]\n  NQT -->|Top 1% Score| Prime[Prime Offer: 9.0 LPA]`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-4-2',
          company_id: 'comp-4',
          module_type: 'dsa_question',
          title: 'TCS Digital/Prime Advanced Coding Questions',
          sort_order: 2,
          is_premium: false,
          items: [
            {
              id: 'item-4-2-1',
              module_id: 'mod-4-2',
              question_text: 'Find the Minimum Number of Swaps required to Sort an Array',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'Digital / Prime',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 19,
              upvotes_count: 88,
              blocks: [
                {
                  id: 'b-4-2-1',
                  block_type: 'code',
                  block_order: 1,
                  payload: {
                    language: 'java',
                    code: `import java.util.*;\npublic class MinSwaps {\n    public static int minSwaps(int[] arr) {\n        int n = arr.length;\n        ArrayList<Pair<Integer, Integer>> list = new ArrayList<>();\n        for (int i = 0; i < n; i++) list.add(new Pair<>(arr[i], i));\n        list.sort(Comparator.comparingInt(a -> a.getKey()));\n        boolean[] vis = new boolean[n];\n        int ans = 0;\n        for (int i = 0; i < n; i++) {\n            if (vis[i] || list.get(i).getValue() == i) continue;\n            int cycle_size = 0, j = i;\n            while (!vis[j]) {\n                vis[j] = true;\n                j = list.get(j).getValue();\n                cycle_size++;\n            }\n            if (cycle_size > 0) ans += (cycle_size - 1);\n        }\n        return ans;\n    }\n}`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-5',
      slug: 'infosys',
      name: 'Infosys',
      logo_url: '',
      industry: 'IT Services & Consulting',
      tags: ['InfyTQ', 'HackWithInfy', 'SP / DSE'],
      difficulty_rating: 3,
      avg_process_days: 12,
      avg_rounds: 3,
      ctc_min: 3.6,
      ctc_max: 9.5,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 2,
      status: 'published',
      seo_title: 'Infosys HackWithInfy & Specialist Programmer Guide | TiEEdu',
      seo_description: 'Infosys SP (Specialist Programmer - 9.5 LPA) and DSE (Digital Specialist Engineer - 6.2 LPA) interview vaults.',
      modules: [
        {
          id: 'mod-5-1',
          company_id: 'comp-5',
          module_type: 'preparation_guide',
          title: 'Infosys HackWithInfy & SP Role Roadmap',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-5-1-1',
              module_id: 'mod-5-1',
              question_text: 'How to crack Infosys Specialist Programmer (9.5 LPA) round?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'Specialist Programmer',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 24,
              upvotes_count: 140,
              blocks: [
                {
                  id: 'b-5-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Specialist Programmer (SP) Prep Strategy\n1. Master Dynamic Programming (Knapsack, LCS, Matrix Chain Multiplication).\n2. Graph algorithms: Dijkstra, Disjoint Set Union (DSU).\n3. Expect 3 questions in 3 hours during HackWithInfy Round 2.`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-6',
      slug: 'google',
      name: 'Google',
      logo_url: '',
      industry: 'Big Tech & Cloud',
      tags: ['FAANG', 'Google L3', 'Google L4', 'System Design'],
      difficulty_rating: 5,
      avg_process_days: 35,
      avg_rounds: 6,
      ctc_min: 32,
      ctc_max: 65,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 1,
      status: 'published',
      seo_title: 'Google SDE L3/L4 Interview Questions & Vault | TiEEdu',
      seo_description: 'Google coding rounds, Googliness & Leadership scenarios, and Large Scale Distributed System Design diagrams.',
      modules: [
        {
          id: 'mod-6-1',
          company_id: 'comp-6',
          module_type: 'preparation_guide',
          title: 'Google Hiring Process & Round Breakdown (L3/L4)',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-6-1-1',
              module_id: 'mod-6-1',
              question_text: 'What is Google 6-round hiring flow and HC (Hiring Committee) evaluation?',
              is_free_preview: true,
              difficulty: 'hard',
              role_tag: 'Software Engineer L3/L4',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 38,
              upvotes_count: 340,
              blocks: [
                {
                  id: 'b-6-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Google Recruitment Flow\n- **Phone Screen (45 mins):** 1 LeetCode Hard DSA problem.\n- **Onsite Round 1 & 2:** Algorithms & Data Structures (Graphs, DP, Trees).\n- **Onsite Round 3:** System Design & Scalability (L4+) or Advanced DSA (L3).\n- **Googliness & Leadership:** Behavioral scenarios evaluated against 4 Google core principles.`
                  }
                },
                {
                  id: 'b-6-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart LR\n  A[Phone Screen] --> B[Onsite 1: Algorithms]\n  B --> C[Onsite 2: Algorithms]\n  C --> D[Onsite 3: System Design]\n  D --> E[Googliness & Leadership]\n  E --> F[Hiring Committee HC Approval]`
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-6-2',
          company_id: 'comp-6',
          module_type: 'dsa_question',
          title: 'Google Recent DSA Problem Bank',
          sort_order: 2,
          is_premium: true,
          items: [
            {
              id: 'item-6-2-1',
              module_id: 'mod-6-2',
              question_text: 'Design a Distributed Rate Limiter for Google Search API (Sliding Window Log)',
              is_free_preview: true,
              difficulty: 'hard',
              role_tag: 'SDE L4',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 22,
              upvotes_count: 185,
              blocks: [
                {
                  id: 'b-6-2-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Sliding Window Log Algorithm\nStore timestamps in Redis Sorted Set (\`ZADD\`). Remove elements older than \`current_time - window_size\` (\`ZREMRANGEBYSCORE\`).`
                  }
                },
                {
                  id: 'b-6-2-2',
                  block_type: 'code',
                  block_order: 2,
                  payload: {
                    language: 'python',
                    code: "import time, redis\nr = redis.Redis()\ndef is_allowed(user_id, limit=100, window=60):\n    now = time.time()\n    key = f'rate:{user_id}'\n    pipe = r.pipeline()\n    pipe.zremrangebyscore(key, 0, now - window)\n    pipe.zcard(key)\n    pipe.zadd(key, {now: now})\n    pipe.expire(key, window)\n    res = pipe.execute()\n    return res[1] < limit"
                  }
                }
              ]
            }
          ]
        },
        {
          id: 'mod-6-3',
          company_id: 'comp-6',
          module_type: 'hr_question',
          title: 'Googliness & Leadership Round Scenarios',
          sort_order: 3,
          is_premium: false,
          items: [
            {
              id: 'item-6-3-1',
              module_id: 'mod-6-3',
              question_text: 'Tell me about a time you pushed back against a senior colleague product decision.',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'All Google Candidates',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 14,
              upvotes_count: 95,
              blocks: [
                {
                  id: 'b-6-3-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Googliness Evaluation Rubric\nGoogle looks for **intellectual humility, psychological safety, and data-driven debate**.\n- Framework: State disagreement respectfully, present data/benchmarks, test hypothesis with A/B experiment, align on user impact.`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-7',
      slug: 'microsoft',
      name: 'Microsoft',
      logo_url: '',
      industry: 'Enterprise Tech & Cloud',
      tags: ['Azure', 'SDE-1', 'SDE-2', 'AA Round'],
      difficulty_rating: 4,
      avg_process_days: 20,
      avg_rounds: 5,
      ctc_min: 24,
      ctc_max: 48,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 3,
      status: 'published',
      seo_title: 'Microsoft SDE Interview Questions & As-Appropriate Round | TiEEdu',
      seo_description: 'Microsoft hiring rounds, AA (As-Appropriate) Bar Raiser interview questions, and Azure Cloud system design.',
      modules: [
        {
          id: 'mod-7-1',
          company_id: 'comp-7',
          module_type: 'preparation_guide',
          title: 'Microsoft Hiring Process & AA (As-Appropriate) Round Strategy',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-7-1-1',
              module_id: 'mod-7-1',
              question_text: 'What is Microsoft AA (As-Appropriate / Bar Raiser) Round?',
              is_free_preview: true,
              difficulty: 'hard',
              role_tag: 'SDE-1 / SDE-2',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 16,
              upvotes_count: 130,
              blocks: [
                {
                  id: 'b-7-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Understanding Microsoft AA Round\nThe AA interviewer is a Senior Partner/Principal SDE outside your prospective team who holds veto power. They assess long-term growth, culture fit, and systemic problem solving.`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-8',
      slug: 'amazon',
      name: 'Amazon',
      logo_url: '',
      industry: 'E-commerce & AWS Cloud',
      tags: ['16 Leadership Principles', 'Bar Raiser', 'AWS SDE'],
      difficulty_rating: 4,
      avg_process_days: 25,
      avg_rounds: 5,
      ctc_min: 28,
      ctc_max: 52,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 1,
      status: 'published',
      seo_title: 'Amazon 16 Leadership Principles & SDE Vault | TiEEdu',
      seo_description: 'Master Amazon 16 Leadership Principles with STAR stories, Bar Raiser interview questions, and AWS system design guides.',
      modules: [
        {
          id: 'mod-8-1',
          company_id: 'comp-8',
          module_type: 'preparation_guide',
          title: 'Amazon 16 Leadership Principles Masterclass',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-8-1-1',
              module_id: 'mod-8-1',
              question_text: 'How to map STAR stories to Amazon 16 Leadership Principles (Customer Obsession, Ownership, Bias for Action)?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'AWS / Retail SDE',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 45,
              upvotes_count: 290,
              blocks: [
                {
                  id: 'b-8-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Amazon 16 Leadership Principles Framework\nEvery single technical interviewer at Amazon reserves 15-20 minutes for Leadership Principle STAR questions.\n- Top LPs tested: Customer Obsession, Ownership, Dive Deep, Bias for Action, Have Backbone; Disagree & Commit.`
                  }
                },
                {
                  id: 'b-8-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart TD\n  Situation[1. Situation: Set context & metrics]\n  Task[2. Task: Your specific responsibility]\n  Action[3. Action: Deep-dive steps you took]\n  Result[4. Result: Quantifiable business outcome]`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-9',
      slug: 'adobe',
      name: 'Adobe',
      logo_url: '',
      industry: 'Creative Cloud & Document Cloud',
      tags: ['C++', 'Graphics Engine', 'SDE-1'],
      difficulty_rating: 4,
      avg_process_days: 15,
      avg_rounds: 4,
      ctc_min: 22,
      ctc_max: 42,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 3,
      status: 'published',
      seo_title: 'Adobe Interview Questions & C++ DSA Vault | TiEEdu',
      seo_description: 'Adobe Member of Technical Staff (MTS) interview questions, C++ memory optimization, and tree/graph DSA bank.',
      modules: [
        {
          id: 'mod-9-1',
          company_id: 'comp-9',
          module_type: 'preparation_guide',
          title: 'Adobe MTS-1 Preparation & Technical Focus',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-9-1-1',
              module_id: 'mod-9-1',
              question_text: 'What topics are heavily asked in Adobe MTS technical interviews?',
              is_free_preview: true,
              difficulty: 'medium',
              role_tag: 'MTS-1',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 11,
              upvotes_count: 67,
              blocks: [
                {
                  id: 'b-9-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Adobe Core Technical Focus\n- C++ Smart Pointers & Memory Management\n- Segment Trees & Quad Trees (Spatial Indexing for Graphics)\n- Multi-threaded rendering pipelines.`
                  }
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'comp-10',
      slug: 'capgemini',
      name: 'Capgemini',
      logo_url: '',
      industry: 'IT Consulting & Services',
      tags: ['Exceller Program', 'Senior Analyst', 'Consulting'],
      difficulty_rating: 2,
      avg_process_days: 7,
      avg_rounds: 3,
      ctc_min: 4.2,
      ctc_max: 7.5,
      unlock_count: 0,
      accuracy_score: null,
      last_updated_days_ago: 1,
      status: 'published',
      seo_title: 'Capgemini Exceller Interview Questions & Pseudo Code Guide | TiEEdu',
      seo_description: 'Crack Capgemini Exceller drive with pseudo-code MCQs, coding questions, and technical interview questions.',
      modules: [
        {
          id: 'mod-10-1',
          company_id: 'comp-10',
          module_type: 'preparation_guide',
          title: 'Capgemini Exceller Drive Pattern & Round Breakdown',
          sort_order: 1,
          is_premium: false,
          items: [
            {
              id: 'item-10-1-1',
              module_id: 'mod-10-1',
              question_text: 'What is Capgemini Exceller recruitment pattern and test syllabus?',
              is_free_preview: true,
              difficulty: 'easy',
              role_tag: 'Analyst / Senior Analyst',
              frequency_tag: 'high',
              status: 'published',
              comments_count: 29,
              upvotes_count: 175,
              blocks: [
                {
                  id: 'b-10-1-1',
                  block_type: 'markdown',
                  block_order: 1,
                  payload: {
                    text: `### Capgemini Exceller Pattern\n1. **Technical Pseudocode & MCQ (30 mins)**\n2. **English Communication Test (Interactive Speaking)**\n3. **Coding Test (2 Questions - 45 mins)**\n4. **Technical + HR Interview**`
                  }
                },
                {
                  id: 'b-10-1-2',
                  block_type: 'diagram',
                  block_order: 2,
                  payload: {
                    source: `flowchart LR\n  A[Pseudocode & MCQs] --> B[English Communication]\n  B --> C[Coding Test]\n  C --> D[Tech + HR Interview]`
                  }
                }
              ]
            }
          ]
        }
      ]
    }
  ],
  reports: [],
  leaderboard: [],
  orders: [],
  coupons: [
    { id: 'coup-1', code: 'TIEEDU20', discount_percent: 20, discount_flat: 0, is_active: true, max_uses: 0, uses: 0, label: '20% Placement Discount' },
    { id: 'coup-2', code: 'FIRST50', discount_percent: 0, discount_flat: 50, is_active: true, max_uses: 0, uses: 0, label: 'Flat ₹50 Early Bird' }
  ],
  unlocks: [],
  users: [],
  sessions: [],
  // Hero posters are admin-authored creatives. Seeded EMPTY on purpose: the
  // landing hero falls back to the company orbit when there is nothing live, and
  // auto-seeding fake "sale" creatives would put invented offers on the homepage.
  posters: [],
  progress: {},
  interview_progress: {},
  courses: getSeedCourses(),
  // Learning tracks are seed-authored curated paths (see LearningTrack).
  tracks: getSeedTracks(),
  // Instructors are real people, so this starts EMPTY rather than seeded. A
  // placeholder "Tarun Luthra"-style profile on a course that has never been
  // taught would be a fabricated claim about a named human being, which is worse
  // than showing no instructor block at all. Populate from the admin API once
  // there is someone real to describe.
  instructors: [],
  course_progress: {},
  xp_ledger: [],
  // Perks and badges. Seeded EMPTY: a grant is an audit row for a real
  // achievement, so there is nothing to seed until a learner earns it.
  reward_grants: [],
  user_badges: [],
  certificates: [],
  course_feedback: [],
  study_plan_templates: [],
  study_plan_phases: [],
  study_plan_enrollments: [],
  study_plan_progress: [],
  audit: [],
  // Install registry. Seeded EMPTY like every other admin-authored collection:
  // an install is a real person's real browser, so a placeholder row would be a
  // fabricated claim about a device that does not exist. The bootstrap admin is
  // the one exception and it is a `staff` row, not a device row.
  devices: [],
  push_subscriptions: [],
  notification_preferences: [],
  releases: [],
  staff: [],
  // Drops. Seeded EMPTY like every other admin-authored collection: the feed
  // falls back to an honest empty state, and a fake "TCS is hiring" placeholder
  // would put an invented drive in front of every student on first boot.
  drops: [],
  drop_views: [],
  drop_bookmarks: [],
  drop_events: [],
  drop_mutes: [],
  drop_likes: [],
  // Email marketing — EMPTY until a real CSV import or automation writes rows.
  // No synthetic subscribers: consent records must be true.
  email_leads: [],
  email_campaigns: [],
  email_messages: [],
  email_activities: [],
  email_automation_fires: [],
  settings: {
    platform_name: 'TiEEdu',
    support_email: 'contact@tieedu.in',
    demo_mode: true
  }
};

/**
 * Fill in the branch/bucket/certificate-tier/hours dimensions for a course that
 * predates them. Purely additive — an explicit author/admin value always wins,
 * and every derived value comes from the course's own stored fields (category,
 * level, price, lesson durations), never from a guess about the course's worth.
 */
export function withCourseDimensions<T extends Course>(course: T): T {
  const c = course as any;
  if (typeof c.branch !== 'string' || !c.branch) {
    c.branch = /data|machine|ai|analytics/i.test(String(c.category || '')) ? 'ai-ds' : 'cse';
  }
  if (typeof c.bucket !== 'string' || !c.bucket) {
    const level = String(c.level || '');
    c.bucket = c.is_free === false || level === 'advanced' ? 'C' : level === 'intermediate' ? 'B' : 'A';
  }
  if (typeof c.certificate_tier !== 'string' || !c.certificate_tier) {
    const level = String(c.level || '');
    c.certificate_tier = level === 'advanced' ? 'premium' : level === 'intermediate' ? 'professional' : 'foundation';
  }
  if (typeof c.estimated_hours !== 'number') {
    const mins = (Array.isArray(c.modules) ? c.modules : []).reduce(
      (total: number, m: any) =>
        total +
        (Array.isArray(m && m.lessons) ? m.lessons : []).reduce(
          (s: number, l: any) => s + (Number(l && l.duration_minutes) || 0),
          0
        ),
      0
    );
    if (mins > 0) c.estimated_hours = Math.max(1, Math.round(mins / 60));
  }
  return course;
}

// ---------------------------------------------------------------------------
// In-memory store (STORE_3D_SHOWCASE_AND_SPEED_PLAN.md Part A)
//
// loadDb() used to read and JSON.parse the whole db.json on every call (85 ms+
// for 14 MB, and every API request calls it), which blocked Node's single
// thread for every user. Now the parsed object stays in memory and is re-read
// only when the file changes on disk (mtime, size or inode differ: another
// process, a test or a manual restore). saveDb() refreshes the copy.
//
// Callers share one object. That also ends lost updates between overlapping
// requests (each used to save its own stale copy). A request that fails after a
// partial change has its unsaved edits dropped: server.ts calls
// invalidateDbCache() on 400/409/422/5xx responses. DB_CACHE=0 restores the old
// read-every-time behaviour.
// ---------------------------------------------------------------------------
const DB_CACHE_ON = process.env.DB_CACHE !== '0';
let dbCache: { data: any; key: string } | null = null;
const fileKey = () => {
  try { const s = fs.statSync(DB_FILE); return `${s.mtimeMs}:${s.size}:${s.ino}`; } catch { return ''; }
};

/** Per-request store timings for the Server-Timing header (set by server.ts). */
export const dbTimings = new AsyncLocalStorage<{ load: number; save: number; disk: number }>();
export const dbStats = { diskLoads: 0, lastDiskLoadMs: 0, lastSaveMs: 0, bytes: 0 };

export function loadDb() {
  const t0 = performance.now();
  try {
    if (!DB_CACHE_ON) { dbStats.diskLoads++; return loadDbFromDisk(); }
    const key = fileKey();
    if (dbCache && key && dbCache.key === key) return dbCache.data;
    const data = loadDbFromDisk();
    dbStats.diskLoads++;
    dbStats.lastDiskLoadMs = Math.round(performance.now() - t0);
    const t = dbTimings.getStore(); if (t) t.disk++;
    dbCache = { data, key: fileKey() };
    return data;
  } finally {
    const t = dbTimings.getStore(); if (t) t.load += performance.now() - t0;
  }
}

/** Drop the in-memory copy; the next loadDb() reads the file again. */
export function invalidateDbCache() { dbCache = null; }

function loadDbFromDisk() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  // If db.json exists, load it and auto-upgrade modules missing section_data
  if (fs.existsSync(DB_FILE)) {
    try {
      let raw = readFileWithRetry(DB_FILE);
      if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1); // strip BOM
      const data = JSON.parse(raw);
      let upgraded = false;
      if (!Array.isArray(data.orders)) { data.orders = []; upgraded = true; }
      if (!Array.isArray(data.unlocks)) { data.unlocks = []; upgraded = true; }
      if (!Array.isArray(data.users)) { data.users = []; upgraded = true; }
      if (!Array.isArray(data.sessions)) { data.sessions = []; upgraded = true; }
      if (!data.progress) { data.progress = {}; upgraded = true; }
      if (!data.interview_progress) { data.interview_progress = {}; upgraded = true; }
      if (!data.audit) { data.audit = []; upgraded = true; }
      if (!Array.isArray(data.courses)) { data.courses = []; upgraded = true; }
      if (!data.course_progress) { data.course_progress = {}; upgraded = true; }
      if (!Array.isArray(data.xp_ledger)) { data.xp_ledger = []; upgraded = true; }
      if (!Array.isArray(data.reward_grants)) { data.reward_grants = []; upgraded = true; }
      if (!Array.isArray(data.user_badges)) { data.user_badges = []; upgraded = true; }
      if (!Array.isArray(data.certificates)) { data.certificates = []; upgraded = true; }
      // Certificates predate per-record key ids. Backfilled to '' rather than
      // the active key: guessing would attribute an old signature to a key that
      // may never have signed it. An empty id just means "check every trusted
      // key", which is the honest reading of a record that does not say.
      if (Array.isArray(data.certificates) && data.certificates.some((c: any) => c && typeof c.signing_key_id !== 'string')) {
        for (const c of data.certificates as any[]) {
          if (c && typeof c.signing_key_id !== 'string') c.signing_key_id = '';
        }
        upgraded = true;
      }
      if (!Array.isArray(data.course_feedback)) { data.course_feedback = []; upgraded = true; }
      if (!Array.isArray(data.study_plan_templates)) { data.study_plan_templates = []; upgraded = true; }
      if (!Array.isArray(data.study_plan_phases)) { data.study_plan_phases = []; upgraded = true; }
      if (!Array.isArray(data.study_plan_enrollments)) { data.study_plan_enrollments = []; upgraded = true; }
      if (!Array.isArray(data.study_plan_progress)) { data.study_plan_progress = []; upgraded = true; }
      if (!Array.isArray(data.posters)) { data.posters = []; upgraded = true; }
      // Install registry + RBAC. Auto-created rather than left undefined so that
      // every existing install picks them up on its next boot without a migration
      // step — and so a deployment that predates this code cannot crash on
      // `db.devices.length`.
      if (!Array.isArray(data.devices)) { data.devices = []; upgraded = true; }
      if (!Array.isArray(data.push_subscriptions)) { data.push_subscriptions = []; upgraded = true; }
      if (!Array.isArray(data.notification_preferences)) { data.notification_preferences = []; upgraded = true; }
      if (!Array.isArray(data.releases)) { data.releases = []; upgraded = true; }
      if (!Array.isArray(data.staff)) { data.staff = []; upgraded = true; }
      // Per-record defaults for rows written before these fields existed. An old
      // device row with no `is_blocked` is `undefined`, which is falsy and would
      // silently read as "not blocked" — correct by accident, but only by
      // accident. Same reasoning as the `signing_key_id` backfill above: normalise
      // to the explicit value so later code can rely on the field being present.
      if (Array.isArray(data.devices) && data.devices.some((d: any) => d && typeof d.is_blocked !== 'boolean')) {
        for (const d of data.devices as any[]) {
          if (d && typeof d.is_blocked !== 'boolean') d.is_blocked = false;
          if (d && typeof d.telemetry_enabled !== 'boolean') d.telemetry_enabled = true;
          if (d && typeof d.install_surface !== 'string') d.install_surface = 'pwa';
        }
        upgraded = true;
      }
      // One-time: flag students who already paid, so they never see ads.
      if (!data.has_paid_backfilled_at) {
        const paid = new Set((data.orders || []).filter((o: any) => o && o.status === 'paid').map((o: any) => o.user_id));
        for (const u of data.users || []) if (paid.has(u.id)) u.has_paid = true;
        data.has_paid_backfilled_at = new Date().toISOString();
        upgraded = true;
      }
      // The old study plan was retired (PROFESSIONAL_PLATFORM_PLAN §9); its
      // study_plan_* collections are left in place, untouched, as the backup.
      if (!data.settings) { data.settings = initialDbData.settings; upgraded = true; }
      if (!Array.isArray(data.coupons) || data.coupons.length === 0) {
        data.coupons = initialDbData.coupons;
        upgraded = true;
      }
      // Skill Test collections
      if (!Array.isArray(data.skills)) { data.skills = []; upgraded = true; }
      if (!Array.isArray(data.topics)) { data.topics = []; upgraded = true; }
      if (!Array.isArray(data.questions)) { data.questions = []; upgraded = true; }
      if (!Array.isArray(data.assessments)) { data.assessments = []; upgraded = true; }
      if (!Array.isArray(data.attempts)) { data.attempts = []; upgraded = true; }
      if (!Array.isArray(data.skillCertificates)) { data.skillCertificates = []; upgraded = true; }
      if (!Array.isArray(data.recommendations)) { data.recommendations = []; upgraded = true; }
      if (!Array.isArray(data.skillBadges)) { data.skillBadges = []; upgraded = true; }
      if (!Array.isArray(data.skillUserBadges)) { data.skillUserBadges = []; upgraded = true; }
      // Drops collections. Auto-created like devices/staff above so an install
      // that predates the feature boots into an empty feed rather than crashing
      // on `db.drops.length`.
      if (!Array.isArray(data.drops)) { data.drops = []; upgraded = true; }
      if (!Array.isArray(data.drop_views)) { data.drop_views = []; upgraded = true; }
      if (!Array.isArray(data.drop_bookmarks)) { data.drop_bookmarks = []; upgraded = true; }
      if (!Array.isArray(data.drop_events)) { data.drop_events = []; upgraded = true; }
      if (!Array.isArray(data.drop_mutes)) { data.drop_mutes = []; upgraded = true; }
      if (!Array.isArray(data.drop_likes)) { data.drop_likes = []; upgraded = true; }
      // Email subsystem collections. Auto-created like the rest so an install
      // that predates email marketing boots with empty lists instead of
      // crashing on `db.email_leads.length`.
      if (!Array.isArray(data.email_leads)) { data.email_leads = []; upgraded = true; }
      if (!Array.isArray(data.email_campaigns)) { data.email_campaigns = []; upgraded = true; }
      if (!Array.isArray(data.email_messages)) { data.email_messages = []; upgraded = true; }
      if (!Array.isArray(data.email_activities)) { data.email_activities = []; upgraded = true; }
      if (!Array.isArray(data.email_automation_fires)) { data.email_automation_fires = []; upgraded = true; }
      // Per-record defaults for rows written before these fields existed, same
      // reasoning as the device `is_blocked` backfill: normalise to the explicit
      // value so later code can rely on the field being present.
      if (Array.isArray(data.drops) && data.drops.some((d: any) => d && (!d.stats || typeof d.pinned !== 'boolean'))) {
        for (const d of data.drops as any[]) {
          if (!d || typeof d !== 'object') continue;
          if (typeof d.pinned !== 'boolean') d.pinned = false;
          if (!d.stats || typeof d.stats !== 'object') {
            d.stats = { views: 0, unique_viewers: 0, cta_clicks: 0, shares: 0, saves: 0, dwell_ms_total: 0 };
          } else {
            d.stats.views = Number(d.stats.views) || 0;
            d.stats.unique_viewers = Number(d.stats.unique_viewers) || 0;
            d.stats.cta_clicks = Number(d.stats.cta_clicks) || 0;
            d.stats.shares = Number(d.stats.shares) || 0;
            d.stats.saves = Number(d.stats.saves) || 0;
            d.stats.dwell_ms_total = Number(d.stats.dwell_ms_total) || 0;
          }
          if (!Array.isArray(d.bullets)) d.bullets = [];
          if (!d.audience || typeof d.audience !== 'object') d.audience = {};
          if (!Array.isArray(d.tags)) d.tags = [];
          if (typeof d.priority !== 'number') d.priority = 0;
        }
        upgraded = true;
      }
      // The bundled courses are the launch catalogue for an install that
      // predates the course engine. Without this, loadDb() would happily return
      // an empty course list forever: initialDbData is only consulted when
      // db.json does not exist yet, and every existing install has one.
      //
      // Merge by slug rather than replacing the whole list. The old code only
      // installed the catalogue when `courses` was empty, so a store created
      // before a course existed (for example the C course) never received it.
      // Matching on slug — not id — also means a course seeded under an older
      // id is recognised, and an admin's edits to a seeded course are preserved:
      // this only ever ADDS a missing slug, it never overwrites existing rows.
      const seededCourseSlugs = new Set<string>(
        (Array.isArray(data.courses) ? data.courses : [])
          .map((c: any) => (c && typeof c.slug === 'string' ? c.slug : null))
          .filter((s: string | null): s is string => !!s)
      );
      for (const seedCourse of initialDbData.courses) {
        if (!seedCourse || typeof seedCourse.slug !== 'string') continue;
        if (seededCourseSlugs.has(seedCourse.slug)) {
          // Opt-in content refresh: a seed that carries a higher `seed_version`
          // than the stored copy replaces its content, keeping the fields an
          // admin owns (price, cover, publish state, instructor, offer badge)
          // and the id. Lesson and module ids are stable, so learner progress
          // is untouched. Courses without a seed_version are never overwritten.
          const at = data.courses.findIndex((c: any) => c && c.slug === seedCourse.slug);
          const stored = at >= 0 ? data.courses[at] : null;
          const want = Number((seedCourse as any).seed_version) || 0;
          if (stored && want > (Number(stored.seed_version) || 0)) {
            data.courses[at] = {
              ...seedCourse,
              id: stored.id,
              price_inr: stored.price_inr,
              is_free: stored.is_free,
              published: stored.published,
              thumbnail_url: stored.thumbnail_url,
              hero_image_url: stored.hero_image_url,
              thumbnail_alt: stored.thumbnail_alt ?? (seedCourse as any).thumbnail_alt,
              instructor_id: stored.instructor_id ?? null,
              offer_badge_enabled: stored.offer_badge_enabled,
              // Library placement and authorship are admin-owned too.
              ...Object.fromEntries(
                LIBRARY_ADMIN_FIELDS.filter((k) => stored[k] !== undefined).map((k) => [k, stored[k]])
              ),
              created_at: stored.created_at || (seedCourse as any).created_at,
            };
            upgraded = true;
          }
          continue;
        }
        data.courses.push(seedCourse);
        seededCourseSlugs.add(seedCourse.slug);
        upgraded = true;
      }
      // Learning tracks ride along with the same merge-by-slug contract as the
      // courses: an existing install receives any track it does not have yet,
      // and a track that was edited in place is never overwritten.
      if (!Array.isArray(data.tracks)) {
        data.tracks = [];
        upgraded = true;
      }
      const seededTrackSlugs = new Set<string>(
        data.tracks
          .map((t: any) => (t && typeof t.slug === 'string' ? t.slug : null))
          .filter((s: string | null): s is string => !!s)
      );
      for (const seedTrack of initialDbData.tracks) {
        if (!seedTrack || typeof seedTrack.slug !== 'string') continue;
        if (seededTrackSlugs.has(seedTrack.slug)) continue;
        data.tracks.push(seedTrack);
        seededTrackSlugs.add(seedTrack.slug);
        upgraded = true;
      }
      // NOTE: modules are deliberately NOT auto-filled with placeholder section_data.
      // A module with no admin-authored section_data stays empty and the reader
      // renders an honest "content not published yet" state. Generating generic
      // DBMS/OS/HR filler here made invented questions look like verified company
      // intelligence. Admin must write it — see PUT /api/admin/modules/:id/section.
      // XP ledger migration. Students who earned XP before the ledger existed
      // have a balance in users[].xp with no ledger rows behind it. Left alone,
      // the first new award would recompute their total from the ledger alone
      // and silently delete their history. Record it once as an opening balance
      // so the ledger is a faithful superset of the old counter.
      //
      // Only the portion the ledger does NOT already explain is recorded. Without
      // that subtraction this migration reads its own output: every award ends
      // with syncUserXp writing the ledger total into users[].xp, so on the very
      // next load the freshly-awarded XP looks like unexplained pre-ledger history
      // and a duplicate opening balance is minted - silently doubling a user's
      // first award of the session.
      const openingBalances: any[] = [];
      for (const u of data.users || []) {
        const legacyXp = Math.max(0, Number(u.xp) || 0);
        if (legacyXp <= 0) continue;
        const key = `legacy-opening-balance:${u.id}`;
        const alreadyMigrated = (data.xp_ledger || []).some((e: any) => e && e.key === key);
        if (alreadyMigrated) continue;
        const ledgerXp = (data.xp_ledger || [])
          .filter((e: any) => e && e.user_id === u.id)
          .reduce((s: number, e: any) => s + (Number(e.xp) || 0), 0);
        const unexplained = legacyXp - ledgerXp;
        if (unexplained <= 0) continue;
        openingBalances.push({
          id: `xp_legacy_${u.id}`,
          user_id: u.id,
          course_id: null,
          lesson_id: null,
          key,
          reason: 'legacy_opening_balance',
          xp: unexplained,
          created_at: new Date().toISOString(),
          note: `Opening balance migrated from the pre-ledger XP counter (${unexplained} XP not explained by existing ledger rows).`,
        });
      }
      if (openingBalances.length > 0) {
        data.xp_ledger = [...(data.xp_ledger || []), ...openingBalances];
        upgraded = true;
      }
      // Adoption dimensions (branch/bucket/tier/hours) for any course that
      // predates them. Additive: only fills a value that is missing, so an
      // admin's chosen branch is never overwritten on the next boot.
      if (Array.isArray(data.courses) && data.courses.some((c: any) => c && !c.branch)) {
        for (const c of data.courses as any[]) withCourseDimensions(c as Course);
        upgraded = true;
      }
      // Course Library taxonomy + course placement (additive, idempotent).
      if (ensureLibrary(data)) upgraded = true;
      // Book authors and the owner-approved author profiles (additive, once).
      if (ensureBookAuthors(data)) upgraded = true;
      if (upgraded) {
        saveDb(data);
      }
      return data;
    } catch (err: any) {
      // Never fall through to the seed write below. This used to: a db.json that
      // existed but could not be read or parsed — a half-copied backup, a
      // transient Windows lock that outlived the retries — was silently replaced
      // with the launch catalogue, deleting every user, order and unlock. A
      // request that fails loudly is recoverable; a wiped ledger is not.
      const e = new Error(
        `db.json exists but could not be loaded (${err?.message || err}). ` +
          'Refusing to overwrite it with seed data — fix or restore the file from a backup.'
      );
      (e as any).cause = err;
      throw e;
    }
  }
  for (const c of initialDbData.courses) withCourseDimensions(c as Course);
  ensureLibrary(initialDbData);
  ensureBookAuthors(initialDbData);
  writeFileAtomic(DB_FILE, JSON.stringify(initialDbData, null, 2));
  return initialDbData;
}

/**
 * Windows filesystems fail a write for reasons that have nothing to do with the
 * request: an antivirus scanner or indexer holding the file open surfaces as
 * EBUSY, EPERM, EACCES or a bare UNKNOWN. Writing straight onto db.json made
 * every one of those a 500 to the client, which looked like an application bug
 * but was really a transient lock.
 *
 * Writing to a sibling temp file and renaming it over the target fixes both
 * problems at once: the rename is atomic on the same volume, so an interrupted
 * write can never leave a half-written db.json behind, and a transient lock is
 * retried instead of thrown at the caller.
 */
const TRANSIENT_WRITE_ERRORS = new Set(['EBUSY', 'EPERM', 'EACCES', 'UNKNOWN']);

/** Same transient-lock tolerance as the write path, for reads. */
function readFileWithRetry(file: string, attempts = 5): string {
  let lastErr: any;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return fs.readFileSync(file, 'utf-8');
    } catch (err: any) {
      lastErr = err;
      if (!TRANSIENT_WRITE_ERRORS.has(err?.code)) break;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
    }
  }
  throw lastErr;
}

function writeFileAtomic(file: string, contents: string, attempts = 5): void {
  // Same directory on purpose: a rename across volumes is not atomic.
  const tmp = `${file}.${process.pid}.tmp`;
  let lastErr: any;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      fs.writeFileSync(tmp, contents, 'utf-8');
      fs.renameSync(tmp, file);
      return;
    } catch (err: any) {
      lastErr = err;
      if (!TRANSIENT_WRITE_ERRORS.has(err?.code)) break;
      try {
        fs.unlinkSync(tmp);
      } catch {
        // best effort
      }
      // Synchronous backoff — saveDb is called from request handlers and has to
      // stay synchronous. Atomics.wait is the only clean way to sleep here.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
    }
  }
  try {
    fs.unlinkSync(tmp);
  } catch {
    // best effort
  }
  throw lastErr;
}

export function saveDb(data: any) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const t0 = performance.now();
  // Compact JSON: about 30% smaller and faster to write than pretty-printed.
  const json = JSON.stringify(data);
  writeFileAtomic(DB_FILE, json);
  if (DB_CACHE_ON) dbCache = { data, key: fileKey() };
  dbStats.bytes = json.length;
  dbStats.lastSaveMs = Math.round(performance.now() - t0);
  const t = dbTimings.getStore(); if (t) t.save += performance.now() - t0;
  // Async waterfall to the CockroachDB replica (if enabled). Never blocks the sync API.
  if (mirrorHook) {
    try {
      const r = mirrorHook(data);
      if (r && typeof (r as any).catch === 'function') (r as any).catch(() => {});
    } catch {
      // mirror must never break the file commit
    }
  }
}

let mirrorHook: ((data: any) => void | Promise<void>) | null = null;

/** server.ts wires the storage facade here once at boot. */
export function setMirrorHook(fn: ((data: any) => void | Promise<void>) | null) {
  mirrorHook = fn;
}

// Cautious write: refuses to destroy the store on obviously-broken payloads.
export function safeSaveDb(data: any) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.companies)) {
    throw new Error('Refusing to write a corrupt database state');
  }
  saveDb(data);
}

