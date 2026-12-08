/**
 * TiEEdu Exam web (exam.tieedu.in). Calls to /v1/* go to the exam API on the
 * same origin, so session cookies stay httpOnly + SameSite=Strict. In
 * production Nginx sends /v1 straight to the API; this rewrite covers dev.
 */
const api = process.env.EXAM_API_URL || 'http://127.0.0.1:5100';

const production = process.env.NODE_ENV === 'production';

/**
 * E9a: Content-Security-Policy, REPORT-ONLY first: the browser reports what it
 * would block (to /v1/csp-report, logged by the API) and blocks nothing, so
 * proctoring (camera, on-device AI in WebAssembly, uploads to object storage)
 * cannot break on exam day. Enforce after a clean pilot.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'report-uri /v1/csp-report',
].join('; ');

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), display-capture=(self)' },
  ...(production
    ? [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'Content-Security-Policy-Report-Only', value: csp },
      ]
    : []),
];

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // E9a: no image optimizer (no next/image here); its endpoint has had serious advisories.
  images: { unoptimized: true },
  // Dev only: in production Nginx sends /v1 straight to the API (no rewrite in the request path).
  async rewrites() {
    // /.well-known/security.txt is served by the /security.txt page (same site, no proxying).
    const own = [{ source: '/.well-known/security.txt', destination: '/security.txt' }];
    return production && !process.env.EXAM_WEB_REWRITE_API ? own : [...own, { source: '/v1/:path*', destination: `${api}/v1/:path*` }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/ops/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};
