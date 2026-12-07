/*
 * AIQ India 2027 type (AIQ microsite only, loaded by AiqShell):
 *
 *   display  TASA Orbiter      big, thin, tightly tracked headlines
 *   body     Inter Tight       running text, buttons, labels
 *   serif    Instrument Serif  the odd italic accent
 *
 * Self-hosted from @fontsource like the rest of the site; nothing is fetched
 * from Google at build or run time. Not preloaded: only AIQ pages use them.
 */
import localFont from 'next/font/local';

export const aiqDisplay = localFont({
  src: [
    { path: '../../node_modules/@fontsource/tasa-orbiter/files/tasa-orbiter-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource/tasa-orbiter/files/tasa-orbiter-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource/tasa-orbiter/files/tasa-orbiter-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../../node_modules/@fontsource/tasa-orbiter/files/tasa-orbiter-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--aiq-display',
  display: 'swap',
  preload: false,
  fallback: ['system-ui', 'sans-serif'],
});

export const aiqBody = localFont({
  src: [
    { path: '../../node_modules/@fontsource/inter-tight/files/inter-tight-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource/inter-tight/files/inter-tight-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource/inter-tight/files/inter-tight-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--aiq-body',
  display: 'swap',
  preload: false,
  fallback: ['system-ui', 'sans-serif'],
});

export const aiqSerif = localFont({
  src: [
    { path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--aiq-serif',
  display: 'swap',
  preload: false,
  fallback: ['Georgia', 'serif'],
});

export const aiqFontVars = `${aiqDisplay.variable} ${aiqBody.variable} ${aiqSerif.variable}`;
