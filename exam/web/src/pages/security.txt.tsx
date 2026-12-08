import type { GetServerSideProps } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * /security.txt (also served at /.well-known/security.txt, RFC 9116): where to
 * report a security problem. The contact comes from NEXT_PUBLIC_SECURITY_CONTACT
 * (default security@tieedu.in: that mailbox must exist before launch).
 */
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const contact = process.env.NEXT_PUBLIC_SECURITY_CONTACT || 'mailto:security@tieedu.in';
  const expires = new Date(Date.now() + 330 * 24 * 3600_000).toISOString();
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400');
  res.write(
    [
      `Contact: ${contact}`,
      `Expires: ${expires}`,
      `Policy: ${SITE_URL}/security`,
      'Preferred-Languages: en, hi',
      `Canonical: ${SITE_URL}/.well-known/security.txt`,
      '',
    ].join('\n')
  );
  res.end();
  return { props: {} };
};

export default function SecurityTxt() {
  return null;
}
