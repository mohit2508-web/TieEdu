import type { GetServerSideProps } from 'next';
import { serverGet } from '@/lib/server';
import { SITE_URL } from '@/lib/site';

interface Data { contests: { slug: string; updatedAt: string }[]; orgs: { slug: string; updatedAt: string }[]; drives: { slug: string; updatedAt: string }[] }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** /sitemap.xml: public pages only (contests, verified organisations, open public drives). */
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const r = await serverGet<Data>('/public/sitemap');
  const d = r.data ?? { contests: [], orgs: [], drives: [] };
  const url = (loc: string, mod?: string, freq = 'weekly') => `<url><loc>${esc(SITE_URL + loc)}</loc>${mod ? `<lastmod>${new Date(mod).toISOString()}</lastmod>` : ''}<changefreq>${freq}</changefreq></url>`;
  const body = [
    url('/', undefined, 'daily'),
    url('/contests', undefined, 'daily'),
    url('/companies', undefined, 'daily'),
    ...d.contests.flatMap((c) => [url(`/contests/${c.slug}`, c.updatedAt), url(`/contests/${c.slug}/leaderboard`, c.updatedAt, 'hourly')]),
    ...d.orgs.map((o) => url(`/c/${o.slug}`, o.updatedAt)),
    ...d.drives.map((x) => url(`/drives/${x.slug}`, x.updatedAt, 'daily')),
  ].join('');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.write(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
  res.end();
  return { props: {} };
};

export default function Sitemap() {
  return null;
}
