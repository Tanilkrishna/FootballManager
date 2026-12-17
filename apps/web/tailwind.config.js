/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/features/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#0a0d14',
        card: {
          DEFAULT: '#10141e',
          hover: '#161c2c',
          active: '#1c2438',
        },
        border: {
          DEFAULT: '#1f293d',
          subtle: '#162030',
          accent: '#2f3d5c',
        },
        accent: {
          emerald: '#10b981',
          'emerald-dark': '#059669',
          cyan: '#06b6d4',
          'cyan-dark': '#0891b2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
