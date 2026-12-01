// Course Library types (COURSE_LIBRARY_PLAN.md). Mirrors backend/src/lib/library.ts.

export interface AuthorChip {
  id: string;
  slug: string;
  name: string;
  title: string;
  photo_url: string | null;
  photo_focus: { x: number; y: number } | null;
}

export interface AuthorStats {
  courses: number;
  learners: number;
  completions: number;
  /** Only from 3 ratings up; null otherwise. */
  rating_avg: number | null;
  rating_count: number;
}

export interface AuthorProfile extends AuthorChip {
  short_bio: string;
  bio: string;
  credentials: string[];
  languages: string[];
  links: { linkedin?: string; website?: string; youtube?: string; scholar?: string };
  intro_video_url: string | null;
  expertise_subject_ids: string[];
  stats: AuthorStats;
  categories?: { id: string; slug: string; name: string }[];
}

export interface LibraryRef {
  id: string;
  slug: string;
  name: string;
  accent?: string;
}

/** The library block on every course card. */
export interface CourseLibraryCard {
  category: (LibraryRef & { accent: string }) | null;
  subject: LibraryRef | null;
  course_type: string | null;
  course_type_label: string | null;
  authors: AuthorChip[];
  last_reviewed_at: string | null;
  cover_focus: { x: number; y: number } | null;
}

export interface UniversityMapping {
  university: string;
  semester?: number;
  code?: string;
  units?: string;
}

/** The library block on the course detail page. */
export interface CourseLibraryDetail extends CourseLibraryCard {
  audiences: { key: string; label: string }[];
  reviewers: AuthorChip[];
  university_map: UniversityMapping[];
  edition: string | null;
  changelog: { date: string; note: string }[];
  trailer_url: string | null;
  glossary?: { term: string; meaning: string }[];
  secondary_subjects: { id: string; slug: string; name: string; category_slug: string }[];
}

export interface SubjectNode {
  id: string;
  slug: string;
  name: string;
  description: string;
  course_count: number;
}

export interface CategoryNode {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  accent: string;
  cover_url: string | null;
  course_count: number;
  subjects: SubjectNode[];
}

export interface LibraryHomeResponse {
  categories: CategoryNode[];
  featured_authors: AuthorProfile[];
  total_courses: number;
}

export interface LibrarySearchResponse {
  q: string;
  courses: {
    slug: string;
    title: string;
    subtitle: string;
    level: string;
    thumbnail_url: string;
    category: (LibraryRef & { accent: string }) | null;
    subject: LibraryRef | null;
    authors: AuthorChip[];
  }[];
  lessons: { course_slug: string; course_title: string; lesson_id: string; title: string; module_title: string }[];
  subjects: { id: string; slug: string; name: string; category_slug: string; category_name: string }[];
  authors: AuthorChip[];
}
