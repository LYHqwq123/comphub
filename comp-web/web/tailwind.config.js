/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef7f2',
          100: '#d7ece1',
          200: '#b2d9c5',
          300: '#80bfa1',
          400: '#4ea17c',
          500: '#2d8461',
          600: '#23664d',
          700: '#1c533f',
          800: '#184233',
          900: '#14372b',
        },
        canvas: {
          light: '#F6F7F4',
          surface: '#EDF0E9',
          dark: '#0E1411',
          darkSurface: '#151E19',
          darkCard: '#1A251F',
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
        card: '0 1px 2px rgba(16, 32, 24, 0.04), 0 4px 16px rgba(16, 32, 24, 0.04)',
        'card-hover': '0 2px 6px rgba(16, 32, 24, 0.06), 0 10px 26px rgba(35, 102, 77, 0.09)',
      },
    },
  },
  plugins: [],
};
