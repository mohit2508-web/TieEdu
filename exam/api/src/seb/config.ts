import crypto from 'node:crypto';

/**
 * TiEEdu Exam E5a: Safe Exam Browser (SEB) for L3 exams
 * (TIEEDU_EXAM_PORTAL_PLAN.md §7.5; SEB developer docs: "SEB Config Key",
 * "SEB File Format", "SEB Integration").
 *
 * - We generate one SEB config (.seb, plain XML plist) per sitting: start URL
 *   on exam.tieedu.in, send the keys in HTTP headers, only our site allowed.
 * - SEB sends `X-SafeExamBrowser-ConfigKeyHash` on every request:
 *   SHA-256 (hex) of  <absolute request URL without #fragment> + <Config Key>.
 *   SEB 3.3.2+ (Windows) / 3.0+ (macOS, iOS) also exposes the same value to the
 *   page as `SafeExamBrowser.security.configKey` (hashed with the PAGE URL).
 * - The Config Key = SHA-256 (hex) of the settings as "SEB-JSON": keys sorted
 *   case-insensitively at every level, originatorVersion removed, empty dicts
 *   removed, no whitespace, no escaping.
 * - Because the docs leave small details open, staff can also paste the
 *   Config Key (or Browser Exam Key) that SEB shows; any listed key is accepted.
 *
 * Pure: no I/O.
 */

export type PlistValue = string | number | boolean | PlistValue[] | { [k: string]: PlistValue };
export type SebSettings = { [k: string]: PlistValue };

export const SEB_DOWNLOAD_URL = 'https://safeexambrowser.org/download_en.html';

/** The settings for one sitting. Only well-known keys; values avoid quotes and backslashes on purpose. */
export function buildSettings(webUrl: string, sittingId: string): SebSettings {
  const origin = new URL(webUrl);
  return {
    originatorVersion: 'TiEEdu_Exam_E5a',
    startURL: `${origin.origin}/login?next=${encodeURIComponent(`/exams/${sittingId}`)}`,
    sendBrowserExamKey: true,
    allowQuit: true,
    quitURL: `${origin.origin}/exams/seb-quit`,
    quitURLConfirm: false,
    browserWindowAllowReload: true,
    URLFilterEnable: true,
    URLFilterEnableContentFilter: false,
    URLFilterRules: [{ action: 1, active: true, expression: `${origin.host}/*`, regex: false }],
  };
}

/** Keys sorted case-insensitively (culture invariant), as SEB does. */
const sortKeys = (o: Record<string, unknown>) => Object.keys(o).sort((a, b) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
});

/** "SEB-JSON": no whitespace, no escaping, sorted keys, empty dicts and originatorVersion removed. */
export function sebJson(v: PlistValue, top = true): string {
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e12) / 1e12);
  if (typeof v === 'string') return `"${v}"`;
  if (Array.isArray(v)) return `[${v.map((x) => sebJson(x, false)).join(',')}]`;
  const parts: string[] = [];
  for (const k of sortKeys(v)) {
    if (top && k === 'originatorVersion') continue;
    const val = v[k];
    if (val && typeof val === 'object' && !Array.isArray(val) && Object.keys(val).length === 0) continue;
    parts.push(`"${k}":${sebJson(val, false)}`);
  }
  return `{${parts.join(',')}}`;
}

export const sha256hex = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
export const configKey = (s: SebSettings) => sha256hex(sebJson(s));

/** What SEB sends for one request URL and one key (Config Key or Browser Exam Key). */
export const keyHashFor = (url: string, key: string) => sha256hex(url.split('#')[0] + key.toLowerCase());

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function plistValue(v: PlistValue, pad: string): string {
  if (typeof v === 'boolean') return `${pad}<${v}/>`;
  if (typeof v === 'number') return Number.isInteger(v) ? `${pad}<integer>${v}</integer>` : `${pad}<real>${v}</real>`;
  if (typeof v === 'string') return `${pad}<string>${xmlEsc(v)}</string>`;
  if (Array.isArray(v)) return `${pad}<array>\n${v.map((x) => plistValue(x, `${pad}\t`)).join('\n')}\n${pad}</array>`;
  return `${pad}<dict>\n${sortKeys(v).map((k) => `${pad}\t<key>${xmlEsc(k)}</key>\n${plistValue(v[k], `${pad}\t`)}`).join('\n')}\n${pad}</dict>`;
}

/** The .seb file: an unencrypted Apple XML plist (no password; nothing secret is in it). */
export function plistXml(s: SebSettings): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plistValue(s, '')}\n</plist>\n`;
}

/** The sebs:// link that opens SEB with our config (https → sebs). */
export const sebLaunchUrl = (configUrl: string) => configUrl.replace(/^https:/, 'sebs:').replace(/^http:/, 'seb:');

/** A valid 64-hex key someone pasted (SEB shows keys as hex). */
export const cleanKey = (k: unknown) => (typeof k === 'string' && /^[0-9a-f]{64}$/i.test(k.trim()) ? k.trim().toLowerCase() : null);

export interface SebProof {
  /** Absolute URL the browser requested (what SEB hashed for the header). */
  requestUrl: string;
  configKeyHash?: string | null;
  requestHash?: string | null;
  /** From the SEB JavaScript API: the page URL and SafeExamBrowser.security.configKey / browserExamKey. */
  js?: { pageUrl?: unknown; configKey?: unknown; browserExamKey?: unknown } | null;
  userAgent?: string | null;
}

/**
 * Is this request from SEB with one of the allowed keys?
 * Header check: SHA-256(request URL + key). JS-API check: SHA-256(page URL + key),
 * where the page URL must be on our own site.
 */
export function verifySeb(p: SebProof, keys: string[], origin: string): { ok: boolean; via: 'header' | 'js' | null; inSeb: boolean } {
  const inSeb = !!(p.configKeyHash || p.requestHash || p.js?.configKey || p.js?.browserExamKey || /SEB\//.test(p.userAgent || ''));
  const eq = (a: unknown, b: string) => typeof a === 'string' && a.length === 64 && crypto.timingSafeEqual(Buffer.from(a.toLowerCase()), Buffer.from(b));
  for (const k of keys) {
    const h = keyHashFor(p.requestUrl, k);
    if (eq(p.configKeyHash, h) || eq(p.requestHash, h)) return { ok: true, via: 'header', inSeb };
  }
  const pageUrl = typeof p.js?.pageUrl === 'string' ? p.js.pageUrl : '';
  if (pageUrl && pageUrl.startsWith(`${origin}/`)) {
    for (const k of keys) {
      const h = keyHashFor(pageUrl, k);
      if (eq(p.js?.configKey, h) || eq(p.js?.browserExamKey, h)) return { ok: true, via: 'js', inSeb };
    }
  }
  return { ok: false, via: null, inSeb };
}
