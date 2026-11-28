import localFont from 'next/font/local';

/**
 * Instrument Serif (SIL OFL 1.1, licence in src/fonts) for the Agent Store's
 * editorial headings. Self-hosted through next/font: nothing is fetched from
 * Google, and only pages that import this file load it.
 */
export const serif = localFont({
  src: [
    { path: '../../fonts/instrument-serif-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/instrument-serif-latin-400-italic.woff2', weight: '400', style: 'italic' },
  ],
  display: 'swap',
  variable: '--font-serif',
  fallback: ['Georgia', 'Times New Roman', 'serif'],
});
