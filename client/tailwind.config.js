/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          violet: '#7C3AED',
          pink: '#EC4899',
          orange: '#F97316',
          teal: '#14B8A6',
          ink: '#0F172A',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 20px 60px -15px rgba(15, 23, 42, 0.25)',
      },
      animation: {
        'sky-shift': 'skyShift 22s ease-in-out infinite',
        'road-dash': 'roadDash 1.1s linear infinite',
        'wheel-spin': 'wheelSpin 0.9s linear infinite',
        'scenery-slow': 'sceneryMove 24s linear infinite',
        'scenery-fast': 'sceneryMove 9s linear infinite',
        'cloud-drift': 'sceneryMove 38s linear infinite',
        'bus-bob': 'busBob 1.8s ease-in-out infinite',
      },
      keyframes: {
        skyShift: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        roadDash: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-120px)' },
        },
        wheelSpin: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        sceneryMove: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        busBob: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-3px)' },
        },
      },
    },
  },
  plugins: [],
};
