// Types for the TiEEdu Atlas — the single source for /everything and the TiEEdu Book.
// Keep this file free of imports so the booklet build can compile it on its own.

export type AudienceId =
  | 'student'
  | 'fresher'
  | 'parent'
  | 'college'
  | 'teacher'
  | 'school'
  | 'recruiter'
  | 'fellowship';

/** 3T stages plus the groups that sit around them. */
export type CategoryId =
  | 'plan'
  | 'train'
  | 'test'
  | 'track'
  | 'prove'
  | 'placements'
  | 'community'
  | 'portals';

/**
 * live        opens and works for anyone
 * login       opens; content needs a free account
 * thin        live but little content yet — listed quietly, never featured
 * coming-soon not deployed yet
 */
export type FeatureStatus = 'live' | 'login' | 'thin' | 'coming-soon';

export type Pricing =
  | { kind: 'free' }
  | { kind: 'paid'; fromInr: number; note?: string }
  | { kind: 'mixed'; note: string };

export interface Feature {
  id: string;
  name: string;
  /** One line: what it is. Shown on the card. */
  what: string;
  /** Longer explanation for the drawer and the booklet. */
  detail?: string;
  for: AudienceId[];
  category: CategoryId;
  /** Path on tieedu.in, e.g. '/practice'. */
  href: string;
  status: FeatureStatus;
  pricing: Pricing;
  /** How to start, at most 3 short steps. */
  steps: string[];
  /** Booklet chapter id this feature is printed in. */
  chapter: string;
  /** Picked for the audience "What you get" list and the hero grid. */
  highlight?: boolean;
  /** File under /atlas/ in public, added in Phase 2. */
  screenshot?: string;
  /** Kept out of every public view (page and book), e.g. the GLA Fellowship (owner, 2026-12-02). */
  hidden?: boolean;
}

export interface Download {
  id: string;
  title: string;
  /** Served path, e.g. '/downloads/student-guide.pdf' (copied in Phase 2). */
  href: string;
  /** Where the file lives in the repo today. */
  source: string;
  for: AudienceId[];
}

export interface Audience {
  id: AudienceId;
  label: string;
  /** Headline when this audience is picked. */
  title: string;
  promise: string;
  firstSteps: string[];
  portal: { label: string; href: string };
  featureIds: string[];
  downloadIds: string[];
  /** Hidden from the public page while true (e.g. not deployed yet). */
  hidden?: boolean;
}

export interface Category {
  id: CategoryId;
  label: string;
  line: string;
}

export interface JourneyStage {
  id: string;
  label: string;
  goal: string;
  doThis: string[];
  featureIds: string[];
}

export interface CourseEntry {
  slug: string;
  title: string;
  branch: 'year1' | 'cse' | 'ece' | 'eee' | 'mech' | 'civil' | 'ai-ds' | 'career';
  level: 'beginner' | 'intermediate' | 'advanced';
  hours: number;
  /** null = free */
  priceInr: number | null;
  certificate: 'foundation' | 'professional' | 'premium';
}

export interface CompanyEntry {
  slug: string;
  name: string;
  /** full = hub with prep modules / tests; guide = guide pages only */
  depth: 'full' | 'guide';
  /** Free or priced prep content on the hub; null for guide-only. */
  prep: string | null;
}

export interface Stat {
  id: string;
  label: string;
  value: string;
  source: string;
  /** Printed only when the owner has approved it. */
  approved: boolean;
}

export interface FaqItem {
  q: string;
  a: string;
  for: AudienceId[];
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  pages: number;
  /** Team edition only. */
  internal?: boolean;
}

export interface Atlas {
  asOf: string;
  brand: { name: string; domain: string; tagline: string; framework: string[] };
  /** WhatsApp and address are printed only once the owner gives them. */
  contact: { email: string; phone: string; whatsapp?: string; address?: string };
  categories: Category[];
  audiences: Audience[];
  features: Feature[];
  journey: JourneyStage[];
  courses: CourseEntry[];
  companies: CompanyEntry[];
  stats: Stat[];
  downloads: Download[];
  faq: FaqItem[];
  chapters: Chapter[];
  /** Known open decisions; the page and booklet must not guess these. */
  openDecisions: { id: string; question: string; affects: string[] }[];
}
