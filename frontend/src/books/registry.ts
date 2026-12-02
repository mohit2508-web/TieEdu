/**
 * Every book on tieedu.in/books (BOOKS_LIBRARY_PLAN.md).
 *
 * - kind "designed": pages written in src/books, shown as a flipbook; the PDF
 *   in public/books is printed from the same pages (?print=1).
 * - kind "pdf": an existing PDF shown as a flipbook inside a TiEEdu Edition
 *   cover, endpapers and back cover; the download is the PDF itself.
 *
 * Rules every entry keeps: no prices, no GLA Fellowship, nothing internal.
 */

export type BookGroup = 'everyone' | 'schools' | 'colleges' | 'students' | 'parents' | 'teachers' | 'recruiters';

export const BOOK_GROUPS: { id: BookGroup; label: string; accent: string }[] = [
  { id: 'everyone', label: 'For everyone', accent: '#C9A24A' },
  { id: 'schools', label: 'For schools', accent: '#C38A26' },
  { id: 'colleges', label: 'For colleges', accent: '#A5452D' },
  { id: 'students', label: 'For students', accent: '#2B7660' },
  { id: 'parents', label: 'For parents', accent: '#7A1E2B' },
  { id: 'teachers', label: 'For teachers', accent: '#6B2D5E' },
  { id: 'recruiters', label: 'For recruiters', accent: '#0D3A2F' },
];

export interface BookEntry {
  slug: string;
  kind: 'designed' | 'pdf';
  title: string;
  /** One line under the title on the cover and the shelf. */
  subtitle: string;
  description: string;
  /** Who it is for, in the book's own words. */
  audience: string;
  group: BookGroup;
  /** Pages in the PDF. */
  pages: number;
  pdf: string;
  /** File name offered on download. */
  downloadName: string;
  /** Date the PDF was last built (YYYY-MM-DD). */
  updated: string;
  edition: string;
}

export const BOOKS: BookEntry[] = [
  {
    slug: 'tieedu-book-2026-27',
    kind: 'designed',
    title: 'The TiEEdu Book 2026–27',
    subtitle: 'Everything TiEEdu does, and what to do next.',
    description: 'Everything TiEEdu does, who each part is for, and exactly what to do next, for students, freshers, parents, colleges, teachers, schools and recruiters.',
    audience: 'For students, freshers, parents, colleges, teachers, schools and recruiters',
    group: 'everyone',
    pages: 66,
    pdf: '/books/tieedu-book-2026-27.pdf',
    downloadName: 'TiEEdu-Book-2026-27.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'agent-lab-for-schools',
    kind: 'designed',
    title: 'Agent Lab for Schools',
    subtitle: 'Every child can build an AI agent. Safely.',
    description: 'How the TiEEdu Agent Lab teaches children from Class 3 to 12 to build safe AI agents: the stages, lessons, worlds, safety, benefits for schools and parents, and how to start a pilot.',
    audience: 'For school leaders, teachers and parents',
    group: 'schools',
    pages: 38,
    pdf: '/books/agent-lab-for-schools.pdf',
    downloadName: 'TiEEdu-Agent-Lab-for-Schools.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'tieedu-for-colleges',
    kind: 'designed',
    title: 'TiEEdu for Colleges',
    subtitle: 'Your batch’s readiness in one screen.',
    description: 'What TiEEdu gives a college: batch readiness for every company, the TPO portal, reports for management and NAAC, training tools, and how students’ privacy is protected.',
    audience: 'For Vice-Chancellors, Directors, Deans, Principals, T&P Heads and HoDs',
    group: 'colleges',
    pages: 14,
    pdf: '/books/tieedu-for-colleges.pdf',
    downloadName: 'TiEEdu-for-Colleges.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'college-leadership-guide',
    kind: 'pdf',
    title: 'College Leadership Guide',
    subtitle: 'What TiEEdu gives your institution.',
    description: 'What TiEEdu gives your institution, what you can see as management, how to read it, and how your students’ privacy is protected.',
    audience: 'For Vice-Chancellors, Directors, Deans, Principals and Heads of Department',
    group: 'colleges',
    pages: 5,
    pdf: '/downloads/college-leadership-guide.pdf',
    downloadName: 'TiEEdu-College-Leadership-Guide.pdf',
    updated: '2026-11-28',
    edition: 'Edition 1',
  },
  {
    slug: 'tpo-handbook',
    kind: 'designed',
    title: 'TPO Portal Handbook',
    subtitle: 'Your batch’s readiness, results and reports.',
    description: 'How your placement cell uses TiEEdu: see your batch’s readiness, record placement results, nudge students, and produce reports for management and NAAC.',
    audience: 'For T&P Heads, T&P Officers, Placement Data Officers, trainers and mentors',
    group: 'colleges',
    pages: 16,
    pdf: '/downloads/tpo-handbook.pdf',
    downloadName: 'TiEEdu-TPO-Handbook.pdf',
    updated: '2026-12-02',
    edition: 'Edition 2',
  },
  {
    slug: 'student-guide',
    kind: 'designed',
    title: 'Student Guide',
    subtitle: 'One company and one day at a time.',
    description: 'Everything TiEEdu does to get you placed, and how to use it, one company and one day at a time.',
    audience: 'For students preparing for campus placements',
    group: 'students',
    pages: 14,
    pdf: '/downloads/student-guide.pdf',
    downloadName: 'TiEEdu-Student-Guide.pdf',
    updated: '2026-12-02',
    edition: 'Edition 2',
  },
  {
    slug: 'company-prep-handbook',
    kind: 'designed',
    title: 'Company Prep Handbook',
    subtitle: 'Know every round before you walk into it.',
    description: '21 hiring programmes, company by company: who can apply, every round in order, the test pattern and syllabus, and how to reach the higher role.',
    audience: 'For students and freshers preparing for campus and off-campus hiring',
    group: 'students',
    pages: 44,
    pdf: '/books/company-prep-handbook.pdf',
    downloadName: 'TiEEdu-Company-Prep-Handbook.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'course-catalogue',
    kind: 'designed',
    title: 'Course Catalogue',
    subtitle: 'A course for every branch, most of them free.',
    description: 'Every TiEEdu course by branch, with its level, hours and certificate, plus the career tracks and how to prove what you learned.',
    audience: 'For students of every branch, and freshers',
    group: 'students',
    pages: 16,
    pdf: '/books/course-catalogue.pdf',
    downloadName: 'TiEEdu-Course-Catalogue.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'ai-first',
    kind: 'designed',
    title: 'AI.FIRST',
    subtitle: 'Understand AI, verify it, build with it, answer for it.',
    description: 'The flagship AI course in one guide: the F.I.R.S.T. framework, twelve modules, the readiness test, three pathways, the exam, the capstone and the credential.',
    audience: 'For students of every branch, freshers and professionals',
    group: 'students',
    pages: 16,
    pdf: '/books/ai-first.pdf',
    downloadName: 'TiEEdu-AI-FIRST.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'project-pulse-student-guide',
    kind: 'pdf',
    title: 'Project Pulse: Student Guide',
    subtitle: 'Join your class and submit your work.',
    description: 'Join your class, link your GitHub repo once, and push each C task to its own folder. Your teacher reads your code and marks it.',
    audience: 'For students in a Project Pulse class',
    group: 'students',
    pages: 5,
    pdf: '/downloads/pulse-student-guide.pdf',
    downloadName: 'TiEEdu-Project-Pulse-Student-Guide.pdf',
    updated: '2026-11-28',
    edition: 'Edition 1',
  },
  {
    slug: 'parent-guide',
    kind: 'designed',
    title: 'Parent Guide',
    subtitle: 'Follow your child’s preparation.',
    description: 'How to follow your child’s placement preparation through the private link they share, and get a weekly update.',
    audience: 'For parents and guardians',
    group: 'parents',
    pages: 10,
    pdf: '/downloads/parent-guide.pdf',
    downloadName: 'TiEEdu-Parent-Guide.pdf',
    updated: '2026-12-02',
    edition: 'Edition 2',
  },
  {
    slug: 'agent-lab-for-parents',
    kind: 'designed',
    title: 'Agent Lab for Parents',
    subtitle: 'Your child builds AI agents. Safely.',
    description: 'What your child does in the Agent Lab, the five stages and the worlds, the safety built into every lesson, what you see as a parent, and how to try it at home.',
    audience: 'For parents and guardians of children in Class 3 to 12',
    group: 'parents',
    pages: 10,
    pdf: '/books/agent-lab-for-parents.pdf',
    downloadName: 'TiEEdu-Agent-Lab-for-Parents.pdf',
    updated: '2026-12-02',
    edition: 'Edition 1',
  },
  {
    slug: 'project-pulse-guide',
    kind: 'pdf',
    title: 'Project Pulse: Teacher Guide',
    subtitle: 'Know who really did the work.',
    description: 'How teachers use Project Pulse to give C programming tasks, follow every student’s GitHub work, and review it, screen by screen.',
    audience: 'For teachers and students',
    group: 'teachers',
    pages: 29,
    pdf: '/downloads/pulse-guide.pdf',
    downloadName: 'TiEEdu-Project-Pulse-Teacher-Guide.pdf',
    updated: '2026-11-28',
    edition: 'Edition 1',
  },
  {
    slug: 'recruiter-guide',
    kind: 'designed',
    title: 'Recruiter Guide',
    subtitle: 'Hire on verified, tested skills.',
    description: 'Find students by verified, tested skills, and reach the ones who want to hear from you.',
    audience: 'For hiring managers and HR at small and growing companies',
    group: 'recruiters',
    pages: 10,
    pdf: '/downloads/recruiter-guide.pdf',
    downloadName: 'TiEEdu-Recruiter-Guide.pdf',
    updated: '2026-12-02',
    edition: 'Edition 2',
  },
];

export const findBook = (slug: string): BookEntry | undefined => BOOKS.find((b) => b.slug === slug);
export const groupOf = (id: BookGroup) => BOOK_GROUPS.find((g) => g.id === id)!;
export const formatUpdated = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
