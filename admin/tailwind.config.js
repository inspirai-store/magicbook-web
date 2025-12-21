/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./index.tsx",
    "./App.tsx",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#4F46E5', // Deep Indigo
          light: '#6366F1',
          dark: '#4338CA',
        },
        magic: {
          DEFAULT: '#FF8C42', // Magic Orange
          light: '#FFA66B',
          dark: '#E6762E',
        },
        slate: {
          900: '#0F172A',
          600: '#475569',
          400: '#94A3B8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        geist: ['Geist', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'magic': '0 20px 25px -5px rgb(0 0 0 / 0.05)',
        'magic-hover': '0 25px 30px -5px rgb(0 0 0 / 0.08)',
      },
      animation: {
        'magic-shimmer': 'shimmer 2s linear infinite',
        'magic-float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
}
