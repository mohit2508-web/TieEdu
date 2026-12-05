import type { GetServerSideProps } from 'next';
import { SITE_URL } from '@/lib/site';

/** /robots.txt: public pages may be indexed; consoles, exams and personal pages may not. */
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400');
  res.write(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /ops',
      'Disallow: /org',
      'Disallow: /exams',
      'Disallow: /certificates',
      'Disallow: /verify-',
      'Disallow: /side-cam',
      'Disallow: /sso',
      'Disallow: /admit',
      'Disallow: /account',
      'Disallow: /profile',
      'Disallow: /v1/',
      `Sitemap: ${SITE_URL}/sitemap.xml`,
      '',
    ].join('\n')
  );
  res.end();
  return { props: {} };
};

export default function Robots() {
  return null;
}
