/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#050505',
        surface: '#0f0f0f',
        border: 'rgba(255,255,255,0.063)',
      },
      fontFamily: {
        heading: ['"Archivo Black"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
      },
      borderRadius: {
        sharp: '0px',
        pill: '100px',
      },
    },
  },
  plugins: [],
};
