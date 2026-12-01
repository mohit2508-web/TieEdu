// /learn/[category] — one category of the Course Library (COURSE_LIBRARY_PLAN.md §3).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowRight, BookOpen, Layers } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { CourseGridCard } from '@/components/courses/CourseUi';
import { AuthorCard, LibraryBreadcrumbs, LibraryIcon, SectionHeading } from '@/components/library/LibraryUi';
import { CredentialsRail } from '@/components/library/CredentialsAndBadges';
import { serverApiBase } from '@/lib/companyPagesApi';
import type { CategoryPageResponse } from '@/lib/libraryApi';

const SITE_URL = 'https://tieedu.in';

export default function CategoryPage({ data }: { data: CategoryPageResponse }) {
  const { category, courses, authors, start_here } = data;
  const startCourse = courses.find((c) => c.slug === start_here) || null;
  const bySubject = category.subjects.map((s) => ({
    subject: s,
    courses: courses.filter((c) => c.library?.subject?.id === s.id),
  }));
  const placed = new Set(bySubject.flatMap((g) => g.courses.map((c) => c.id)));
  const alsoHere = courses.filter((c) => !placed.has(c.id));
  const url = `${SITE_URL}/learn/${category.slug}`;

  return (
    <>
      <Head>
        <title>{`${category.name} courses · TiEEdu Library`}</title>
        <meta name="description" content={`${category.tagline}. ${category.course_count} courses in ${category.subjects.map((s) => s.name).join(', ')}.`} />
        <link key="canonical" rel="canonical" href={url} />
        <meta property="og:title" content={`${category.name} · TiEEdu Library`} />
        <meta property="og:url" content={url} />
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: `${category.name} courses`,
              url,
              about: category.description,
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: courses.length,
                itemListElement: courses.slice(0, 40).map((c, i) => ({
                  '@type': 'ListItem',
                  position: i + 1,
                  url: `${SITE_URL}/courses/${c.slug}`,
                  name: c.title,
                })),
              },
            }),
          }}
        />
      </Head>

      <main className="pb-24">
        <section
          className="relative overflow-hidden text-white"
          style={{ background: `linear-gradient(135deg, ${category.accent}, #111827)` }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgb(255_255_255)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255)_1px,transparent_1px)] [background-size:36px_36px]"
          />
          <div className="relative mx-auto w-full max-w-[1180px] px-5 py-12 sm:px-8 sm:py-16">
            <LibraryBreadcrumbs tone="onDark" items={[{ label: 'Courses', href: '/courses' }, { label: category.name }]} />
            <div className="mt-6 flex items-start gap-4">
              <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <LibraryIcon name={category.icon} size={28} />
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{category.name}</h1>
                <p className="mt-2 text-lg text-white/85">{category.tagline}</p>
              </div>
            </div>
            <p className="mt-6 max-w-3xl text-base leading-relaxed text-white/85">{category.description}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold text-white/85">
              <span className="inline-flex items-center gap-1.5"><BookOpen size={16} aria-hidden /> {category.course_count} {category.course_count === 1 ? 'course' : 'courses'}</span>
              <span className="inline-flex items-center gap-1.5"><Layers size={16} aria-hidden /> {category.subjects.length} {category.subjects.length === 1 ? 'subject' : 'subjects'}</span>
            </div>
            {startCourse && (
              <Link
                href={`/courses/${startCourse.slug}`}
                className="mt-8 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[#111827] transition-transform hover:-translate-y-0.5 focus-ring motion-reduce:hover:translate-y-0"
              >
                Start here: {startCourse.title} <ArrowRight size={18} aria-hidden />
              </Link>
            )}
          </div>
        </section>

        <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
          <section aria-labelledby="subjects-heading" className="mt-12">
            <SectionHeading id="subjects-heading" kicker="Subjects" title={`What you can learn in ${category.name}`} />
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {category.subjects.map((s) => (
                <Link
                  key={s.id}
                  href={`/learn/${category.slug}/${s.slug}`}
                  className="group flex min-h-[96px] flex-col rounded-card border border-line bg-card p-4 shadow-edge-neutral transition-colors hover:border-[var(--brand-sky)] focus-ring"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold text-heading group-hover:text-link">{s.name}</span>
                    <span className="shrink-0 rounded-full bg-signal-soft px-2.5 py-0.5 text-xs font-bold text-link">
                      {s.course_count} {s.course_count === 1 ? 'course' : 'courses'}
                    </span>
                  </span>
                  <span className="mt-1.5 line-clamp-2 text-sm text-body">{s.description}</span>
                </Link>
              ))}
            </div>
          </section>

          {bySubject
            .filter((g) => g.courses.length > 0)
            .map((g) => (
              <section key={g.subject.id} aria-labelledby={`sub-${g.subject.id}`} className="mt-14">
                <SectionHeading
                  id={`sub-${g.subject.id}`}
                  title={g.subject.name}
                  href={`/learn/${category.slug}/${g.subject.slug}`}
                  linkLabel="Learning order"
                />
                <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {g.courses.map((c) => (
                    <CourseGridCard key={c.id} course={c} />
                  ))}
                </div>
              </section>
            ))}

          {alsoHere.length > 0 && (
            <section aria-labelledby="also-heading" className="mt-14">
              <SectionHeading id="also-heading" kicker="From other categories" title={`Also useful for ${category.name}`} />
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {alsoHere.map((c) => (
                  <CourseGridCard key={c.id} course={c} />
                ))}
              </div>
            </section>
          )}

          <CredentialsRail categorySlug={category.slug} title={`Credentials in ${category.name}`} />

          {authors.length > 0 && (
            <section aria-labelledby="cat-authors" className="mt-16">
              <SectionHeading id="cat-authors" kicker="The people who teach it" title={`Authors in ${category.name}`} href="/authors" linkLabel="All authors" />
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {authors.map((a) => (
                  <AuthorCard key={a.id} author={a} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const slug = String(params?.category || '');
  try {
    const res = await fetch(`${serverApiBase()}/library/${encodeURIComponent(slug)}`);
    if (res.status === 404) return { notFound: true };
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json();
    return { props: { data: body } };
  } catch {
    return { notFound: true };
  }
};
