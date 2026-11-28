/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        lumeo: {
          amber: '#FF9A1F',
          gold: '#FFDD4A',
          ink: '#1B1303',
          bg: '#0B0C10',
          bgLight: '#ECEEF3',
          glassDark: 'rgba(255,255,255,0.08)',
          glassLight: 'rgba(255,255,255,0.72)',
          borderDark: 'rgba(255,255,255,0.13)',
          borderLight: 'rgba(22,22,28,0.10)',
        },
      },
      fontFamily: {
        display: ['RedHatDisplay_800ExtraBold'],
        bold: ['RedHatDisplay_700Bold'],
        semibold: ['RedHatDisplay_600SemiBold'],
        medium: ['RedHatDisplay_500Medium'],
        regular: ['RedHatDisplay_400Regular'],
      },
    },
  },
  plugins: [],
};
