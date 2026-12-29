import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: 'rgb(var(--jw-charcoal-950) / <alpha-value>)',
          900: 'rgb(var(--jw-charcoal-900) / <alpha-value>)',
          850: 'rgb(var(--jw-charcoal-850) / <alpha-value>)',
          800: 'rgb(var(--jw-charcoal-800) / <alpha-value>)',
          750: 'rgb(var(--jw-charcoal-750) / <alpha-value>)',
          700: 'rgb(var(--jw-charcoal-700) / <alpha-value>)',
          600: 'rgb(var(--jw-charcoal-600) / <alpha-value>)',
        },
        gold: {
          200: 'rgb(var(--jw-gold-200) / <alpha-value>)',
          300: 'rgb(var(--jw-gold-300) / <alpha-value>)',
          400: 'rgb(var(--jw-gold-400) / <alpha-value>)',
          500: 'rgb(var(--jw-gold-500) / <alpha-value>)',
          600: 'rgb(var(--jw-gold-600) / <alpha-value>)',
          700: 'rgb(var(--jw-gold-700) / <alpha-value>)',
        },
        ivory: {
          DEFAULT: 'rgb(var(--jw-ivory) / <alpha-value>)',
          muted: 'rgb(var(--jw-ivory-muted) / <alpha-value>)',
          dim: 'rgb(var(--jw-ivory-dim) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-cormorant)', 'Georgia', 'serif'],
      },
      boxShadow: {
        luxury: 'var(--jw-shadow-luxury)',
        gold: '0 0 0 1px rgb(var(--jw-gold-500) / 0.24), 0 8px 24px -12px rgb(var(--jw-gold-500) / 0.2)',
      },
    },
  },
  plugins: [],
};

export default config;
