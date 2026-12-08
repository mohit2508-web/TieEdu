/** The public address of the site, for canonical links, sitemaps and share links. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://exam.tieedu.in').replace(/\/+$/, '');

const ESCAPES: Record<string, string> = { '<': 'u003c', '>': 'u003e', '&': 'u0026', '\u2028': 'u2028', '\u2029': 'u2029' };

/**
 * JSON safe inside a <script> tag. Text from organisations (drive titles,
 * names) ends up here, so anything that could close the script or start
 * markup becomes a JSON unicode escape (a backslash, then uXXXX).
 * E9a fix: the old code put the escape inside a JS string literal, where it
 * turns back into "<" itself, so nothing was escaped.
 */
export const safeJsonForScript = (o: unknown) => JSON.stringify(o).replace(/[<>&\u2028\u2029]/g, (ch) => String.fromCharCode(92) + ESCAPES[ch]);

/** JSON-LD for dangerouslySetInnerHTML on a <script type="application/ld+json">. */
export const ld = (o: unknown) => ({ __html: safeJsonForScript(o) });
