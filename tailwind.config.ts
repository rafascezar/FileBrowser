import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#0d0e11',
          900: '#13151a',
          850: '#181b21',
          800: '#1e222a',
          700: '#282d37',
          600: '#353b48',
        },
        accent: {
          500: '#6366f1',
          400: '#818cf8',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
