/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./index.tsx",
    "./App.tsx",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6366F1', // Indigo 500
          light: '#818CF8',
          dark: '#4F46E5',
        },
        magic: {
          DEFAULT: '#F59E0B', // Amber 500
          light: '#FBBF24',
          dark: '#D97706',
        },
      },
      fontFamily: {
        sans: ['Quicksand', 'Noto Sans SC', 'system-ui', 'sans-serif'],
        story: ['Noto Sans SC', 'system-ui', 'sans-serif'],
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
