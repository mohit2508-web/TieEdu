import React from 'react';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import type { GetStaticPaths, GetStaticProps } from 'next';
import { BOOKS, findBook, type BookEntry } from '@/books/registry';

/**
 * /books/[slug]: one flipbook, full screen, with page-turn sound.
 * "designed" books have their own page modules (and a ?print=1 view the PDF
 * is printed from); "pdf" books show an existing PDF inside Edition covers.
 */

function BookLoading() {
  return <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#24180F', color: '#E9CF86', fontWeight: 600 }}>Opening the book…</div>;
}

const DESIGNED: Record<string, React.ComponentType<{ mode?: 'book' | 'print' }>> = {
  'agent-lab-for-schools': dynamic(() => import('@/books/agentLabForSchools'), { loading: () => <BookLoading /> }),
  'tieedu-book-2026-27': dynamic(() => import('@/books/tieeduBook'), { loading: () => <BookLoading /> }),
  'student-guide': dynamic(() => import('@/books/guideBook').then((m) => m.StudentGuide), { loading: () => <BookLoading /> }),
  'parent-guide': dynamic(() => import('@/books/guideBook').then((m) => m.ParentGuide), { loading: () => <BookLoading /> }),
  'recruiter-guide': dynamic(() => import('@/books/guideBook').then((m) => m.RecruiterGuide), { loading: () => <BookLoading /> }),
  'tpo-handbook': dynamic(() => import('@/books/guideBook').then((m) => m.TpoHandbook), { loading: () => <BookLoading /> }),
  'tieedu-for-colleges': dynamic(() => import('@/books/brochureBook').then((m) => m.CollegesBrochure), { loading: () => <BookLoading /> }),
  'company-prep-handbook': dynamic(() => import('@/books/brochureBook').then((m) => m.CompanyHandbook), { loading: () => <BookLoading /> }),
  'course-catalogue': dynamic(() => import('@/books/brochureBook').then((m) => m.CourseCatalogue), { loading: () => <BookLoading /> }),
  'ai-first': dynamic(() => import('@/books/brochureBook').then((m) => m.AiFirstGuide), { loading: () => <BookLoading /> }),
  'agent-lab-for-parents': dynamic(() => import('@/books/brochureBook').then((m) => m.AgentLabParents), { loading: () => <BookLoading /> }),
};

// pdf.js runs in the browser only
const PdfBook = dynamic(() => import('@/components/flipbook/PdfBook'), { ssr: false, loading: () => <BookLoading /> });

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tieedu.in').replace(/\/$/, '');

export default function BookPage({ book }: { book: BookEntry }) {
  const Designed = DESIGNED[book.slug];
  const print = useRouter().query.print === '1';
  const url = `${SITE}/books/${book.slug}`;
  return (
    <>
      <Head>
        <title>{`${book.title} | TiEEdu`}</title>
        <meta name="description" content={book.description} />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#24180F" />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="book" />
        <meta property="og:title" content={`${book.title} | TiEEdu`} />
        <meta property="og:description" content={book.description} />
        <meta property="og:url" content={url} />
        {print && <meta name="robots" content="noindex" />}
      </Head>
      {book.kind === 'designed' && Designed ? <Designed mode={print ? 'print' : 'book'} /> : book.kind === 'pdf' ? <PdfBook book={book} /> : <BookLoading />}
    </>
  );
}

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: BOOKS.map((b) => ({ params: { slug: b.slug } })),
  fallback: false,
});

export const getStaticProps: GetStaticProps = async ({ params }) => {
  const book = findBook(String(params?.slug || ''));
  if (!book) return { notFound: true };
  return { props: { book } };
};
