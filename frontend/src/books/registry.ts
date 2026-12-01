/**
 * Every flipbook on the site. To publish a new brochure, add a book module
 * in src/books (pages + FlipBook) and one entry here; /books/<slug> and the
 * /books shelf pick it up.
 */

export interface BookEntry {
  slug: string;
  title: string;
  description: string;
  /** Who it is for, shown on the shelf. */
  audience: string;
  /** Cover colours for the shelf. */
  cover: { bg: string; ink: string; accent: string };
  pages: number;
  /** The same book as a PDF in public/, for download. */
  pdf?: string;
}

export const BOOKS: BookEntry[] = [
  {
    slug: 'agent-lab-for-schools',
    title: 'Agent Lab for Schools',
    description: 'How the TiEEdu Agent Lab teaches children from Class 3 to 12 to build safe AI agents: the stages, lessons, worlds, safety, benefits for schools and parents, and how to start a pilot.',
    audience: 'For school leaders, teachers and parents',
    cover: { bg: '#0D3A2F', ink: '#FFF8E6', accent: '#E9CF86' },
    pages: 38,
    pdf: '/books/agent-lab-for-schools.pdf',
  },
];

export const findBook = (slug: string): BookEntry | undefined => BOOKS.find((b) => b.slug === slug);
