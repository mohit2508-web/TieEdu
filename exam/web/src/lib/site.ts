/** The public address of the site, for canonical links, sitemaps and share links. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://exam.tieedu.in').replace(/\/+$/, '');

/** JSON-LD safe inside a <script> tag. */
export const ld = (o: unknown) => ({ __html: JSON.stringify(o).replace(/</g, '\u003c') });
