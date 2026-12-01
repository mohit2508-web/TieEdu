// /learn/[category]/[subject] — one subject, in learning order (COURSE_LIBRARY_PLAN.md §3, §10.1).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowDown, Clock, Lock } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { CourseGridCard } from '@/components/courses/CourseUi';
import { AuthorCard, LibraryBreadcrumbs, SectionHeading } from '@/components/library/LibraryUi';
import { serverApiBase } from '@/lib/companyPagesApi';
import { formatDuration, formatLevel } from '@/lib/courseFormat';
import type { SubjectPageResponse } from '@/lib/libraryApi';

const SITE_URL = 'https://tieedu.in';

export default function SubjectPage({ data }: { data: SubjectPageResponse }) {
  const { category, subject, sibling_subjects, courses, path, edges, authors } = data;
  const titleOf = new Map(path.map((p) => [p.id, p.title]));
  const needs = new Map<string, string[]>();
  for (const e of edges) needs.set(e.to, [...(needs.get(e.to) || []), titleOf.get(e.from) || '']);
  const url = `${SITE_URL}/learn/${category.slug}/${subject.slug}`;

  return (
    <>
      <Head>
        <title>{`${subject.name} courses · ${category.name} · TiEEdu`}</title>
        <meta name="description" content={`${subject.description} ${subject.course_count} ${subject.course_count === 1 ? 'course' : 'courses'}, in the order to take them.`} />
        <link key="canonical" rel="canonical" href={url} />
        <meta property="og:title" content={`${subject.name} · TiEEdu Library`} />
        <meta property="og:url" content={url} />
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Courses', item: `${SITE_URL}/courses` },
                { '@type': 'ListItem', position: 2, name: category.name, item: `${SITE_URL}/learn/${category.slug}` },
                { '@type': 'ListItem', position: 3, name: subject.name, item: url },
              ],
            }),
          }}
        />
      </Head>

      <main className="mx-auto w-full max-w-[1180px] px-5 pb-24 pt-10 sm:px-8">
        <LibraryBreadcrumbs
          items={[
            { label: 'Courses', href: '/courses' },
            { label: category.name, href: `/learn/${category.slug}` },
            { label: subject.name },
          ]}
        />
        <header className="mt-6 max-w-3xl">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest" style={{ color: category.accent }}>
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: category.accent }} />
            {category.name}
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">{subject.name}</h1>
          <p className="mt-4 text-lg leading-relaxed text-body">{subject.description}</p>
        </header>

        {path.length > 1 && (
          <section aria-labelledby="order-heading" className="mt-12">
            <SectionHeading id="order-heading" kicker="Recommended order" title="Where to start, and what comes next">
              <p className="mt-2 max-w-2xl text-sm text-muted">
                Courses that need another course first come after it; the rest go from beginner to advanced.
              </p>
            </SectionHeading>
            <ol className="mt-6 space-y-2">
              {path.map((p, i) => (
                <li key={p.id}>
                  <Link
                    href={`/courses/${p.slug}`}
                    className="group flex min-h-[64px] items-center gap-4 rounded-card border border-line bg-card px-4 py-3 shadow-edge-neutral transition-colors hover:border-[var(--brand-sky)] focus-ring"
                  >
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                      style={{ background: category.accent }}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-lg font-bold text-heading group-hover:text-link">
                        {i === 0 ? 'Start here: ' : ''}
                        {p.title}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                        <span>{formatLevel(p.level)}</span>
                        {p.minutes > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={13} aria-hidden /> {formatDuration(p.minutes)}
                          </span>
                        )}
                        {(needs.get(p.id) || []).length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Lock size={13} aria-hidden /> After {(needs.get(p.id) || []).join(', ')}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                  {i < path.length - 1 && (
                    <span aria-hidden className="ml-[26px] flex h-4 items-center text-muted">
                      <ArrowDown size={14} />
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        <section aria-labelledby="courses-heading" className="mt-14">
          <SectionHeading id="courses-heading" title={`${subject.course_count} ${subject.course_count === 1 ? 'course' : 'courses'} in ${subject.name}`} />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <CourseGridCard key={c.id} course={c} />
            ))}
          </div>
        </section>

        {authors.length > 0 && (
          <section aria-labelledby="sub-authors" className="mt-16">
            <SectionHeading id="sub-authors" kicker="Taught by" title={`Authors in ${subject.name}`} />
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {authors.map((a) => (
                <AuthorCard key={a.id} author={a} />
              ))}
            </div>
          </section>
        )}

        {sibling_subjects.filter((s) => s.id !== subject.id).length > 0 && (
          <section aria-labelledby="more-subjects" className="mt-16">
            <SectionHeading id="more-subjects" title={`More in ${category.name}`} href={`/learn/${category.slug}`} linkLabel={category.name} />
            <div className="mt-5 flex flex-wrap gap-2">
              {sibling_subjects
                .filter((s) => s.id !== subject.id)
                .map((s) => (
                  <Link
                    key={s.id}
                    href={`/learn/${category.slug}/${s.slug}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-bold text-heading hover:border-[var(--brand-sky)] hover:text-link focus-ring"
                  >
                    {s.name} <span className="text-xs font-semibold text-muted">{s.course_count}</span>
                  </Link>
                ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const cat = String(params?.category || '');
  const sub = String(params?.subject || '');
  try {
    const res = await fetch(`${serverApiBase()}/library/${encodeURIComponent(cat)}/${encodeURIComponent(sub)}`);
    if (res.status === 404) return { notFound: true };
    if (!res.ok) throw new Error(String(res.status));
    return { props: { data: await res.json() } };
  } catch {
    return { notFound: true };
  }
};
