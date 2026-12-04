import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { serverGet } from '@/lib/server';

interface Org {
  slug: string; name: string; type: string; domain: string | null; verified_at: string; tagline: string; about: string; website: string; industry: string; headquarters: string;
  locations: string[]; size_band: string; tech: string[]; roles: { title: string; location: string; note: string }[]; faqs: { q: string; a: string }[]; updated_at: string;
}

interface OpenDrive { slug: string; title: string; roleTitle: string; location: string; registrationClosesAt: string }

export const getServerSideProps: GetServerSideProps<{ org: Org; drives: OpenDrive[] }> = async ({ params, res }) => {
  const slug = encodeURIComponent(String(params?.slug ?? ''));
  const r = await serverGet<Org>(`/public/orgs/${slug}`);
  if (!r.data) return { notFound: true };
  const d = await serverGet<{ drives: OpenDrive[] }>(`/public/drives?org=${slug}`);
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  return { props: { org: r.data, drives: d.data?.drives ?? [] } };
};

const date = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** An organisation's own page, written by them, shown after TiEEdu verified them (plan §4.1). */
export default function OrgPublicPage({ org, drives }: { org: Org; drives: OpenDrive[] }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': org.type === 'college' ? 'CollegeOrUniversity' : 'Organization',
    name: org.name,
    description: org.tagline,
    url: org.website || undefined,
    address: org.headquarters ? { '@type': 'PostalAddress', addressLocality: org.headquarters } : undefined,
  };
  return (
    <>
      <Head>
        <title>{`${org.name}: ${org.tagline || 'on TiEEdu Exam'}`}</title>
        <meta name="description" content={`${org.name}. ${org.tagline}`.slice(0, 160)} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <Link href="/">
            <Wordmark />
          </Link>
          <Link href="/companies" className="text-sm font-semibold text-teal underline">
            All organisations
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-8 px-5 py-10">
        <div className="flex items-start gap-4">
          <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-teal text-2xl font-bold text-white">
            {org.name.slice(0, 1)}
          </span>
          <div>
            <h1 className="text-3xl font-bold">{org.name}</h1>
            <p className="mt-1 text-lg text-ink-soft">{org.tagline}</p>
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-ok-soft px-3 py-1 text-xs font-semibold text-ok">
              ✓ Verified by TiEEdu on {date(org.verified_at)}
              {org.domain && ` · ${org.domain}`}
            </p>
          </div>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 md:grid-cols-4">
          {[['Industry', org.industry], ['Headquarters', org.headquarters], ['Size', org.size_band && `${org.size_band} people`], ['Offices', (org.locations || []).join(', ')]]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="card">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{k}</dt>
                <dd className="mt-1 font-semibold">{v}</dd>
              </div>
            ))}
        </dl>
        <section>
          <h2 className="text-xl font-bold">About</h2>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{org.about}</p>
          {org.website && (
            <a href={org.website} rel="nofollow noopener noreferrer" target="_blank" className="mt-2 inline-block text-sm font-semibold text-teal underline">
              {org.website.replace(/^https:\/\//, '')}
            </a>
          )}
        </section>
        {org.roles?.length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Roles for freshers</h2>
            <ul className="mt-3 space-y-2">
              {org.roles.map((r, i) => (
                <li key={i} className="card">
                  <p className="font-semibold">{r.title}</p>
                  <p className="text-sm text-ink-soft">{[r.location, r.note].filter(Boolean).join(' · ')}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {org.tech?.length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Technology</h2>
            <p className="mt-2 flex flex-wrap gap-2">
              {org.tech.map((t) => (
                <span key={t} className="chip border border-rule bg-card text-ink">
                  {t}
                </span>
              ))}
            </p>
          </section>
        )}
        {org.faqs?.length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Questions</h2>
            <div className="mt-3 space-y-2">
              {org.faqs.map((f, i) => (
                <details key={i} className="card">
                  <summary className="cursor-pointer font-semibold">{f.q}</summary>
                  <p className="mt-2 whitespace-pre-line text-sm">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        )}
        <section className="card text-sm text-ink-soft">
          <p className="font-semibold text-ink">Hiring drives</p>
          {drives.length === 0 ? (
            <p className="mt-1">No open drives right now. Applying is always free for candidates.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {drives.map((d) => (
                <li key={d.slug}>
                  <Link href={`/drives/${d.slug}`} className="font-semibold text-teal underline">
                    {d.title}
                  </Link>
                  <span> · {[d.roleTitle, d.location].filter(Boolean).join(' · ')} · closes {date(d.registrationClosesAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-xs text-ink-soft">This page is written by {org.name}. Last updated {date(org.updated_at)}. Report a problem: tell the TiEEdu team.</p>
      </main>
    </>
  );
}
