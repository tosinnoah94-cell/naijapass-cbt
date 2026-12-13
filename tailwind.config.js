/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          carbon: '#09090B',
          zinc: '#121216',
          mist: '#F4F4F5',
          emerald: '#10B981',
          emeraldBright: '#00E599',
          emeraldDeep: '#059669',
          gold: '#F59E0B',
          goldDeep: '#D97706',
          crimson: '#EF4444',
          // Legacy aliases remapped cleanly to Carbon/Emerald so no navy haze leaks
          navy: '#121216',
          navyDark: '#09090B',
          cobalt: '#10B981',
          green: '#10B981',
          greenBright: '#00E599',
          greenDark: '#059669',
          bg: '#09090B',
          surface: '#121216',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'glass': '0 20px 50px -12px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
        'glass-elevated': '0 24px 60px -14px rgba(0, 0, 0, 0.84), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
        'emerald-glow': '0 8px 24px -6px rgba(16, 185, 129, 0.45)',
        'glow-emerald': '0 8px 24px -6px rgba(16, 185, 129, 0.45)',
        'gold-glow': '0 8px 24px -6px rgba(245, 158, 11, 0.38)',
      },
    },
  },
  plugins: [],
};
