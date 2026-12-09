/*
 * Placement Cloud type (TPO_PLACEMENT_CLOUD_PLAN.md §8, decision D11): Geist,
 * the whole portal. Crisp at 13–14 px with true tabular figures, which the
 * workbench tables need. Vendored woff2 (SIL OFL 1.1, see fonts/geist/OFL.txt)
 * so nothing is fetched at build or run time. Not preloaded: only /tpo uses it.
 */
import localFont from 'next/font/local';

export const pcFont = localFont({
  src: [
    { path: './fonts/geist/geist-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/geist/geist-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/geist/geist-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/geist/geist-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--pc-font',
  display: 'swap',
  preload: false,
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
});
