/**
 * Same Warm Paper palette as tieedu.in (frontend/src/styles/globals.css), so
 * the exam portal reads as a TiEEdu product. Fonts are self-hosted
 * (@fontsource, imported in _app) because the CSP allows fonts from 'self' only.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FFF8EE',
        sand: '#FBF1E2',
        card: '#FFFFFF',
        ink: { DEFAULT: '#2A1E14', soft: '#5C4A3A', faint: '#7D6B5B' },
        rule: '#EBDDC6',
        teal: { DEFAULT: '#0B4F4A', deep: '#083D39', mid: '#1D6B64', soft: '#E3F0EE', tint: '#F2F8F6' },
        signal: { DEFAULT: '#FFA41B', deep: '#9A5B00', soft: '#FFF0D6' },
        danger: { DEFAULT: '#B42318', soft: '#FCE3DF' },
        ok: { DEFAULT: '#1B6B3A', soft: '#DFF3E6' },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
        display: ['Poppins', '"Inter Variable"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(42, 30, 20, 0.04), 0 2px 8px -2px rgba(42, 30, 20, 0.06)',
        lift: '0 2px 4px rgba(42, 30, 20, 0.05), 0 16px 40px -12px rgba(42, 30, 20, 0.18)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: { 'fade-up': 'fade-up .35s ease-out both', shimmer: 'shimmer 1.4s infinite' },
    },
  },
  plugins: [],
};
