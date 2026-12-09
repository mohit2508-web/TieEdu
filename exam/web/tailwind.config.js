/**
 * TiEEdu Exam design "Midnight & Brass" (chosen by the owner, Dec 2026): navy
 * for structure, brass for the main actions, ivory pages. Token names are
 * kept from the earlier palette (teal = the primary/structural colour,
 * signal = the accent) so every page picks the new look up at once.
 * Fonts are self-hosted (@fontsource, imported in _app): the CSP allows fonts
 * from 'self' only.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F5F3EE',
        sand: '#EFEBE3',
        card: '#FFFFFF',
        ink: { DEFAULT: '#101828', soft: '#556070', faint: '#7D8696' },
        rule: '#E4DED2',
        // primary / structure: navy
        teal: { DEFAULT: '#14284B', deep: '#0C1A33', mid: '#22324D', soft: '#E8ECF4', tint: '#F3F5FA' },
        navy: { DEFAULT: '#0C1A2E', 950: '#081325', 900: '#0C1A2E', 800: '#13264A', 700: '#1D3A6E', line: 'rgba(255,255,255,0.08)' },
        // accent: brass
        signal: { DEFAULT: '#B07D26', deep: '#8A5F14', soft: '#F8F0E0', light: '#E9C27A' },
        brass: { DEFAULT: '#C9943A', light: '#E9C27A', pale: '#F3D28E', deep: '#8A5F14' },
        danger: { DEFAULT: '#B42318', soft: '#FCE9E6' },
        ok: { DEFAULT: '#1C6B43', soft: '#E5F2EA', light: '#7FD1A2' },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
        display: ['Fraunces', 'Georgia', '"Times New Roman"', 'serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 40, 0.05), 0 1px 3px rgba(16, 24, 40, 0.07)',
        lift: '0 2px 4px rgba(16, 24, 40, 0.06), 0 18px 44px -14px rgba(16, 24, 40, 0.28)',
        brass: '0 10px 30px -8px rgba(201, 148, 52, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.45)',
        glass: '0 30px 70px -25px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'word-in': { from: { opacity: '0', filter: 'blur(12px)', transform: 'translateY(18px)' }, to: { opacity: '1', filter: 'none', transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        sheen: { to: { backgroundPosition: '-220% 0' } },
        glint: { '0%': { left: '-60%' }, '35%, 100%': { left: '130%' } },
        drift1: { to: { transform: 'translate(-12%, 10%) scale(1.15)' } },
        drift2: { to: { transform: 'translate(-18%, -14%) scale(0.85)' } },
        drift3: { to: { transform: 'translate(14%, -8%) scale(1.2)' } },
        floaty: { '50%': { translate: '0 -8px' } },
        ping2: { '70%': { boxShadow: '0 0 0 8px rgba(255,107,94,0)' }, '100%': { boxShadow: '0 0 0 0 rgba(255,107,94,0)' } },
        scan: { '0%': { top: '-30px' }, '100%': { top: '100%' } },
      },
      animation: {
        'fade-up': 'fade-up .55s cubic-bezier(.2,.7,.2,1) both',
        shimmer: 'shimmer 1.4s infinite',
        sheen: 'sheen 5s linear infinite',
        floaty: 'floaty 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
