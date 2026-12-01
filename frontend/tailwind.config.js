/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#03161A',
          900: '#061A1E',
          800: '#0B2528',
          700: '#0F3336',
        },
        electric: {
          500: '#2DD4BF',
          600: '#0D9488',
        },
        cyanpulse: {
          400: '#38BDF8',
          500: '#2DD4BF',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
