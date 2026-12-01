// /authors/[slug] — one author and every course they wrote (COURSE_LIBRARY_PLAN.md §2.2).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowRight, BadgeCheck, Globe, Languages, Linkedin, PlayCircle, Youtube, GraduationCap } from 'lucide-react';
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

  const stats = [
    { label: author.stats.courses === 1 ? 'Course' : 'Courses', value: author.stats.courses },
    author.stats.learners > 0 && { label: 'Learners', value: author.stats.learners.toLocaleString('en-IN') },
    author.stats.completions > 0 && { label: 'Completions', value: author.stats.completions.toLocaleString('en-IN') },
    author.stats.rating_avg !== null && { label: `Rating (${author.stats.rating_count})`, value: `${author.stats.rating_avg}/5` },
  ].filter(Boolean) as { label: string; value: string | number }[];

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
        <section className="border-b border-line bg-card">
          <div className="mx-auto w-full max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
            <LibraryBreadcrumbs items={[{ label: 'Courses', href: '/courses' }, { label: 'Authors', href: '/authors' }, { label: author.name }]} />
            <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center">
              <AuthorAvatar author={author} size={128} className="shadow-[var(--shadow-pop)]" />
              <div className="min-w-0">
                <h1 className="flex flex-wrap items-center gap-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">
                  {author.name}
                  <BadgeCheck size={28} className="text-link" aria-label="Verified author" />
                </h1>
                {author.title && <p className="mt-2 text-lg text-body">{author.title}</p>}
                {author.short_bio && <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">{author.short_bio}</p>}
                {links.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {links.map((l) => (
                      <a
                        key={l.label}
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-bold text-heading hover:border-[var(--brand-sky)] hover:text-link"
                      >
                        <l.icon size={15} aria-hidden /> {l.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {stats.length > 0 && (
              <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-card border border-line bg-[var(--bg-surface)] px-4 py-3">
                    <dt className="text-xs font-bold uppercase tracking-widest text-muted">{s.label}</dt>
                    <dd className="mt-1 font-display text-2xl font-bold text-heading">{s.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>

        <div className="mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-10 px-5 pt-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {author.intro_video_url && (
              <section aria-labelledby="intro-heading" className="mb-10">
                <h2 id="intro-heading" className="mb-4 inline-flex items-center gap-2 font-display text-2xl font-bold text-heading">
                  <PlayCircle size={22} aria-hidden className="text-link" /> Meet {author.name.split(' ')[0]}
                </h2>
                <VideoFacade url={author.intro_video_url} title={`${author.name} — introduction`} />
              </section>
            )}
            {author.bio && (
              <section aria-labelledby="about-heading">
                <h2 id="about-heading" className="font-display text-2xl font-bold text-heading">About {author.name}</h2>
                <MarkdownContent className="mt-4">{author.bio}</MarkdownContent>
              </section>
            )}
          </div>
          <aside className="space-y-6">
            {first && (
              <Link
                href={`/courses/${first.slug}`}
                className="group block rounded-card border border-line bg-card p-5 shadow-edge-neutral hover:border-[var(--brand-sky)] focus-ring"
              >
                <p className="text-xs font-bold uppercase tracking-widest text-link">Start with</p>
                <p className="mt-2 font-display text-lg font-bold text-heading group-hover:text-link">{first.title}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-link">
                  Open the course <ArrowRight size={15} aria-hidden />
                </span>
              </Link>
            )}
            {author.credentials.length > 0 && (
              <div className="rounded-card border border-line bg-card p-5">
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Credentials</h2>
                <ul className="mt-3 space-y-2 text-sm text-body">
                  {author.credentials.map((c) => (
                    <li key={c} className="flex gap-2">
                      <BadgeCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-success" /> {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {author.languages.length > 0 && (
              <div className="rounded-card border border-line bg-card p-5">
                <h2 className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted">
                  <Languages size={14} aria-hidden /> Teaches in
                </h2>
                <p className="mt-2 text-sm text-body">{author.languages.join(', ')}</p>
              </div>
            )}
            {reviewed.length > 0 && (
              <div className="rounded-card border border-line bg-card p-5">
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Also reviewed</h2>
                <ul className="mt-3 space-y-1.5 text-sm">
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

        <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
          {groups.map((g) => (
            <section key={g.category.id} aria-labelledby={`g-${g.category.id}`} className="mt-14">
              <SectionHeading id={`g-${g.category.id}`} kicker={`${author.name.split(' ')[0]}'s courses in`} title={g.category.name} href={`/learn/${g.category.slug}`} linkLabel={`All ${g.category.name}`} />
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {g.courses.map((c) => (
                  <CourseGridCard key={c.id} course={c} />
                ))}
              </div>
            </section>
          ))}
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
