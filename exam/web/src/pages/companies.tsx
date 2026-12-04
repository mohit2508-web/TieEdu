import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState, type FormEvent } from 'react';
import { Empty, Wordmark } from '@/components/ui';
import { serverGet } from '@/lib/server';

interface Row { slug: string; name: string; type: string; tagline: string; industry: string; headquarters: string; roles: number }
interface Props { orgs: Row[]; type: string; q: string; down: boolean }

export const getServerSideProps: GetServerSideProps<Props> = async ({ query, res }) => {
  const type = query.type === 'college' ? 'college' : query.type === 'company' ? 'company' : '';
  const q = typeof query.q === 'string' ? query.q.slice(0, 60) : '';
  const p = new URLSearchParams();
  if (type) p.set('type', type);
  if (q) p.set('q', q);
  const r = await serverGet<{ orgs: Row[] }>(`/public/orgs?${p}`);
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  return { props: { orgs: r.data?.orgs ?? [], type, q, down: !r.data } };
};

/** The directory of verified organisations (plan §4.1). */
export default function Companies({ orgs, type, q, down }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState(q);
  const go = (e: FormEvent) => {
    e.preventDefault();
    router.push({ pathname: '/companies', query: { ...(type ? { type } : {}), ...(search ? { q: search } : {}) } });
  };
  return (
    <>
      <Head>
        <title>Verified companies and colleges · TiEEdu Exam</title>
        <meta name="description" content="Companies and colleges verified by TiEEdu that run hiring drives and exams on TiEEdu Exam." />
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/">
            <Wordmark />
          </Link>
          <Link href="/login" className="text-sm font-semibold text-teal underline">
            Candidate sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-3xl font-bold">Verified organisations</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">Every organisation listed here was checked by the TiEEdu team (official domain, registration documents) before its page went public. Applying to their drives is free.</p>
        <form onSubmit={go} className="mt-6 flex flex-wrap gap-2">
          {[['', 'All'], ['company', 'Companies'], ['college', 'Colleges']].map(([k, v]) => (
            <Link key={k || 'all'} href={{ pathname: '/companies', query: { ...(k ? { type: k } : {}), ...(q ? { q } : {}) } }} className={type === k ? 'btn-primary' : 'btn-ghost'}>
              {v}
            </Link>
          ))}
          <input className="input max-w-xs" aria-label="Search" placeholder="Search name, industry or city" value={search} onChange={(e) => setSearch(e.target.value)} />
        </form>
        <div className="mt-6">
          {down && <Empty>The directory is not available right now. Try again in a minute.</Empty>}
          {!down && orgs.length === 0 && <Empty>No organisations match yet.</Empty>}
          <div className="grid gap-4 md:grid-cols-2">
            {orgs.map((o) => (
              <Link key={o.slug} href={`/c/${o.slug}`} className="card block hover:ring-2 hover:ring-signal/40">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-teal text-lg font-bold text-white">
                    {o.name.slice(0, 1)}
                  </span>
                  <div>
                    <p className="font-bold">{o.name}</p>
                    <p className="text-sm text-ink-soft">{o.tagline}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {[o.industry, o.headquarters].filter(Boolean).join(' · ')}
                      {o.roles > 0 && ` · ${o.roles} fresher role${o.roles > 1 ? 's' : ''}`}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
