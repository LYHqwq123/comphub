/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: 'rgb(var(--brand-50) / <alpha-value>)',
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
          800: 'rgb(var(--brand-800) / <alpha-value>)',
          900: 'rgb(var(--brand-900) / <alpha-value>)',
        },
        canvas: {
          light: '#EDF4F8',
          surface: '#E4EEF5',
          dark: '#070D14',
          darkSurface: '#0F1826',
          darkCard: '#121E30',
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'Inter',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 4px 24px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
        'card-hover':
          '0 10px 32px rgb(var(--brand-500) / 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        glass:
          '0 8px 32px rgba(15, 23, 42, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
        'glass-hover':
          '0 14px 36px rgb(var(--brand-500) / 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        'glass-glow':
          '0 8px 30px rgb(var(--brand-400) / 0.24), 0 0 0 1px rgba(255, 255, 255, 0.35)',
      },
    },
  },
  plugins: [],
};
