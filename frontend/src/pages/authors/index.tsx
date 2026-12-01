// /authors — the people who write TiEEdu courses (COURSE_LIBRARY_PLAN.md §2.2).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { GetServerSideProps } from 'next';
import { Footer } from '@/components/layout/Footer';
import { AuthorCard, LibraryBreadcrumbs } from '@/components/library/LibraryUi';
import { serverApiBase } from '@/lib/companyPagesApi';
import type { AuthorsResponse } from '@/lib/libraryApi';

const SITE_URL = 'https://tieedu.in';

export default function AuthorsPage({ data, cat }: { data: AuthorsResponse | null; cat: string }) {
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const authors = (data?.authors || []).filter((a) => !q.trim() || a.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <Head>
        <title>Our authors · TiEEdu</title>
        <meta name="description" content="Meet the teachers, engineers and experts who write TiEEdu courses. Every author is verified before their courses are listed." />
        <link key="canonical" rel="canonical" href={`${SITE_URL}/authors`} />
      </Head>
      <main className="mx-auto w-full max-w-[1180px] px-5 pb-24 pt-10 sm:px-8">
        <LibraryBreadcrumbs items={[{ label: 'Courses', href: '/courses' }, { label: 'Authors' }]} />
        <header className="mt-6 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest text-link">Real people, real expertise</p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">Our authors</h1>
          <p className="mt-4 text-lg leading-relaxed text-body">
            Every course in the library is written by a named person. We check who they are and what they know before
            their courses are listed, and every number on an author&apos;s page comes from real learners.
          </p>
        </header>

        {(data?.categories.length || 0) > 0 && (
          <nav aria-label="Filter authors by category" className="mt-8 flex flex-wrap gap-2">
            {[{ id: '', slug: '', name: 'All' }, ...(data?.categories || [])].map((c) => {
              const active = c.slug === cat;
              return (
                <button
                  key={c.slug || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void router.push(c.slug ? `/authors?cat=${c.slug}` : '/authors')}
                  className={`min-h-[44px] rounded-full border px-4 text-sm font-bold transition-colors focus-ring ${
                    active ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line bg-card text-heading hover:border-[var(--brand-sky)]'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </nav>
        )}

        {(data?.authors.length || 0) > 6 && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find an author by name"
            aria-label="Find an author by name"
            className="mt-5 w-full max-w-md rounded-[var(--radius-sm)] border border-line bg-card px-4 py-2.5 text-sm text-heading outline-none focus:border-[var(--brand-sky)]"
          />
        )}

        {authors.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {authors.map((a) => (
              <AuthorCard key={a.id} author={a} />
            ))}
          </div>
        ) : (
          <div className="mt-10 rounded-card border border-dashed border-line px-6 py-16 text-center">
            <p className="text-lg font-bold text-heading">
              {data?.authors.length ? 'No author matches that name.' : 'Our authors are being introduced.'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Author profiles appear here once each author is verified and has agreed to be listed.
              Want to teach? <Link href="/teach-on-tieedu" className="font-bold text-link hover:underline">Apply to write a course</Link>.
            </p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ query }) => {
  const cat = typeof query.cat === 'string' ? query.cat : '';
  try {
    const res = await fetch(`${serverApiBase()}/authors${cat ? `?cat=${encodeURIComponent(cat)}` : ''}`);
    const data = res.ok ? await res.json() : null;
    return { props: { data, cat } };
  } catch {
    return { props: { data: null, cat } };
  }
};
