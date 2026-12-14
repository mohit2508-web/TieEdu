// /authors/[slug] — one author and every course they wrote (COURSE_LIBRARY_PLAN.md §2.2).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { BadgeCheck, Globe, Languages, Linkedin, PlayCircle, Youtube, GraduationCap } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { CourseGridCard } from '@/components/courses/CourseUi';
import { AuthorAvatar, LibraryBreadcrumbs, SectionHeading } from '@/components/library/LibraryUi';
import { VideoFacade } from '@/components/library/VideoFacade';
import { MarkdownContent } from '@/components/blocks/MarkdownContent';
import { serverApiBase } from '@/lib/companyPagesApi';
import { apiAssetUrl } from '@/lib/api';
import type { AuthorPageResponse } from '@/lib/libraryApi';

const SITE_URL = 'https://tieedu.in';

export default function AuthorPage({ data }: { data: AuthorPageResponse }) {
  const { author, groups, start_with, reviewed } = data;
  const all = groups.flatMap((g) => g.courses);
  const first = all.find((c) => c.slug === start_with) || null;
  const url = `${SITE_URL}/authors/${author.slug}`;
  const links = [
    author.links.linkedin && { href: author.links.linkedin, label: 'LinkedIn', icon: Linkedin },
    author.links.website && { href: author.links.website, label: 'Website', icon: Globe },
    author.links.youtube && { href: author.links.youtube, label: 'YouTube', icon: Youtube },
    author.links.scholar && { href: author.links.scholar, label: 'Google Scholar', icon: GraduationCap },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Globe }[];

  // Numbers show only once they say something: a new author with 3 learners
  // reads better with no number than with a small one.
  const stats = [
    author.stats.courses > 1 && { label: 'courses', value: author.stats.courses },
    author.stats.learners >= 50 && { label: 'learners', value: author.stats.learners.toLocaleString('en-IN') },
    author.stats.completions >= 50 && { label: 'completions', value: author.stats.completions.toLocaleString('en-IN') },
    author.stats.rating_avg !== null &&
      author.stats.rating_count >= 10 && { label: `rating from ${author.stats.rating_count} reviews`, value: `${author.stats.rating_avg} / 5` },
  ].filter(Boolean) as { label: string; value: string | number }[];
  const firstName = author.name.replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, '').split(' ')[0];

  return (
    <>
      <Head>
        <title>{`${author.name} · TiEEdu author`}</title>
        <meta name="description" content={author.short_bio || `${author.name}${author.title ? `, ${author.title}` : ''}. Courses on TiEEdu.`} />
        <link key="canonical" rel="canonical" href={url} />
        <meta property="og:title" content={`${author.name} · TiEEdu`} />
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={url} />
        {author.photo_url && <meta property="og:image" content={apiAssetUrl(author.photo_url)} />}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'ProfilePage',
              url,
              mainEntity: {
                '@type': 'Person',
                name: author.name,
                ...(author.title ? { jobTitle: author.title } : {}),
                ...(author.photo_url ? { image: apiAssetUrl(author.photo_url) } : {}),
                ...(author.short_bio ? { description: author.short_bio } : {}),
                ...(links.length ? { sameAs: links.map((l) => l.href) } : {}),
                ...(author.credentials.length ? { hasCredential: author.credentials.map((c) => ({ '@type': 'EducationalOccupationalCredential', name: c })) } : {}),
              },
            }),
          }}
        />
      </Head>

      <main className="pb-24">
        {/* Header: a large square portrait beside the name, title and short bio. */}
        <section>
          <div className="mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-8 px-5 py-10 sm:px-8 sm:py-14 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:items-start md:gap-12">
            <AuthorAvatar author={author} size={300} shape="square" eager className="aspect-square h-auto w-full max-w-[300px]" />
            <div className="min-w-0">
              <LibraryBreadcrumbs items={[{ label: 'Courses', href: '/courses' }, { label: 'Authors', href: '/authors' }, { label: author.name }]} />
              <h1 className="mt-4 flex flex-wrap items-center gap-2 font-publisher text-[36px] font-semibold leading-[1.08] tracking-[-0.015em] text-heading sm:text-[48px]">
                {author.name}
                <BadgeCheck size={28} className="text-link" aria-label="Verified author" />
              </h1>
              {author.title && <p className="mt-3 text-xl text-muted">{author.title}</p>}
              {author.short_bio && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-body">{author.short_bio}</p>}
              {links.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {links.map((l) => (
                    <a
                      key={l.label}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-[var(--bg-surface)] px-4 text-[15px] font-semibold text-heading hover:border-[var(--border-strong)] hover:text-link"
                    >
                      <l.icon size={16} aria-hidden /> {l.label}
                    </a>
                  ))}
                </div>
              )}
              {stats.length > 0 && (
                <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-4">
                  {stats.map((st) => (
                    <div key={st.label} className="flex flex-col-reverse">
                      <dt className="text-[15px] text-muted">{st.label}</dt>
                      <dd className="font-display text-xl font-semibold text-heading">{st.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        </section>

        {/* About and credentials. */}
        {(author.bio || author.intro_video_url || author.credentials.length > 0 || author.languages.length > 0 || reviewed.length > 0) && (
          <section className="border-y border-line bg-card">
            <div className="mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0">
                {author.intro_video_url && (
                  <section aria-labelledby="intro-heading" className="mb-10">
                    <h2 id="intro-heading" className="mb-4 inline-flex items-center gap-2 font-publisher text-[28px] font-semibold text-heading">
                      <PlayCircle size={24} aria-hidden className="text-link" /> Meet {firstName}
                    </h2>
                    <VideoFacade url={author.intro_video_url} title={`${author.name} — introduction`} />
                  </section>
                )}
                {author.bio && (
                  <section aria-labelledby="about-heading">
                    <h2 id="about-heading" className="font-publisher text-[28px] font-semibold text-heading">About</h2>
                    <MarkdownContent className="mt-4">{author.bio}</MarkdownContent>
                  </section>
                )}
              </div>
              <aside className="space-y-8">
                {author.credentials.length > 0 && (
                  <div>
                    <h2 className="font-display text-xl font-semibold text-heading">Credentials</h2>
                    <ul className="mt-3">
                      {author.credentials.map((c) => (
                        <li key={c} className="border-b border-line py-3 text-base leading-snug text-body last:border-b-0">
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {author.languages.length > 0 && (
                  <div>
                    <h2 className="inline-flex items-center gap-2 font-display text-xl font-semibold text-heading">
                      <Languages size={18} aria-hidden /> Teaches in
                    </h2>
                    <p className="mt-2 text-base text-body">{author.languages.join(', ')}</p>
                  </div>
                )}
                {reviewed.length > 0 && (
                  <div>
                    <h2 className="font-display text-xl font-semibold text-heading">Also reviewed</h2>
                    <ul className="mt-3 space-y-2 text-base">
                      {reviewed.map((r) => (
                        <li key={r.slug}>
                          <Link href={`/courses/${r.slug}`} className="font-semibold text-link hover:underline">
                            {r.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>
            </div>
          </section>
        )}

        {/* Their courses. One heading when they teach in one category; a heading
            per category when they teach in several. */}
        <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
          {groups.length <= 1 ? (
            <section aria-labelledby="courses-heading" className="mt-14">
              <h2 id="courses-heading" className="font-publisher text-[28px] font-semibold text-heading sm:text-[32px]">
                Courses by {author.name}
              </h2>
              {first && all.length > 1 && (
                <p className="mt-2 text-base text-muted">
                  New here? Start with{' '}
                  <Link href={`/courses/${first.slug}`} className="font-semibold text-link hover:underline">
                    {first.title}
                  </Link>
                  .
                </p>
              )}
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {all.map((c) => (
                  <CourseGridCard key={c.id} course={c} />
                ))}
              </div>
              {all.length === 0 && <p className="mt-4 text-base text-muted">Courses by {firstName} will appear here when they are published.</p>}
            </section>
          ) : (
            <>
              <h2 className="mt-14 font-publisher text-[28px] font-semibold text-heading sm:text-[32px]">Courses by {author.name}</h2>
              {first && (
                <p className="mt-2 text-base text-muted">
                  New here? Start with{' '}
                  <Link href={`/courses/${first.slug}`} className="font-semibold text-link hover:underline">
                    {first.title}
                  </Link>
                  .
                </p>
              )}
              {groups.map((g) => (
                <section key={g.category.id} aria-labelledby={`g-${g.category.id}`} className="mt-10">
                  <SectionHeading id={`g-${g.category.id}`} title={g.category.name} href={`/learn/${g.category.slug}`} linkLabel={`All ${g.category.name}`} />
                  <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {g.courses.map((c) => (
                      <CourseGridCard key={c.id} course={c} />
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const slug = String(params?.slug || '');
  try {
    const res = await fetch(`${serverApiBase()}/authors/${encodeURIComponent(slug)}`);
    if (res.status === 404) return { notFound: true };
    if (!res.ok) throw new Error(String(res.status));
    return { props: { data: await res.json() } };
  } catch {
    return { notFound: true };
  }
};
