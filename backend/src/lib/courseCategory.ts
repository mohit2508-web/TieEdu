// ============================================================================
// Course category labels — one consistent set until the full taxonomy lands.
//
// `Course.category` is free text, and the seed files grew 11 different strings
// for 31 courses ("AI & Data Science" next to "Artificial Intelligence",
// "Programming" next to "Computer Science", "Mechanical" next to "Electrical
// Engineering"). The catalogue showed every one of them as its own filter.
//
// This maps the known strings to one clean label at READ time. Stored data is
// left exactly as it is: an admin's value is never rewritten, and the mapping
// can be deleted once COURSE_LIBRARY_PLAN.md Phase 1 gives every course a real
// Category + Subject. An unknown string passes through unchanged (trimmed), so
// a new admin-typed category still shows up rather than vanishing.
// ============================================================================

const ALIASES: Record<string, string> = {
  'ai & data science': 'AI & Data Science',
  'artificial intelligence': 'AI & Data Science',
  'computer science': 'Computer Science',
  programming: 'Software Development',
  databases: 'Software Development',
  'web development': 'Software Development',
  electronics: 'Electronics Engineering',
  'electrical engineering': 'Electrical Engineering',
  mechanical: 'Mechanical Engineering',
  mathematics: 'Mathematics',
  tools: 'Tools & Software',
  'design & cad': 'Tools & Software',
  career: 'Career & Placement',
};

/** The display label for a stored category string. */
export function courseCategoryLabel(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  return ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

/** Lower-cased key for filtering and facet counting; old URL values still match. */
export function courseCategoryKey(raw: string | null | undefined): string {
  return courseCategoryLabel(raw).toLowerCase();
}
