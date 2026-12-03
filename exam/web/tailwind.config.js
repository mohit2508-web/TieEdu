/**
 * Same Warm Paper palette as tieedu.in (frontend/src/styles/globals.css), so
 * the exam portal reads as a TiEEdu product.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FFF8EE',
        card: '#FFFFFF',
        ink: { DEFAULT: '#2A1E14', soft: '#5C4A3A' },
        rule: '#EBDDC6',
        teal: { DEFAULT: '#0B4F4A', soft: '#E3F0EE' },
        signal: { DEFAULT: '#FFA41B', soft: '#FFF0D6' },
        danger: { DEFAULT: '#B42318', soft: '#FCE3DF' },
        ok: { DEFAULT: '#1B6B3A', soft: '#DFF3E6' },
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
