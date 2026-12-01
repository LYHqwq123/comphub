/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefcf9',
          100: '#d0f7ef',
          200: '#a3eee0',
          300: '#67dfcd',
          400: '#2fc8b5',
          500: '#14aa9a',
          600: '#0d8a80',
          700: '#0f6e68',
          800: '#115754',
          900: '#134846',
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
          '0 10px 32px rgba(20, 170, 154, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        glass:
          '0 8px 32px rgba(15, 23, 42, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
        'glass-hover':
          '0 14px 36px rgba(20, 170, 154, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        'glass-glow':
          '0 8px 30px rgba(45, 212, 191, 0.22), 0 0 0 1px rgba(255, 255, 255, 0.35)',
      },
    },
  },
  plugins: [],
};
