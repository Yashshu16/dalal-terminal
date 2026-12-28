/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        terminal: {
          bg: '#06080c',
          panel: '#0c1017',
          panel2: '#111722',
          hover: '#172030',
          border: '#1e2736',
          borderBright: '#2f3d54',
          amber: '#ff9900',
          amberDim: '#9e5f00',
          cyan: '#00d4ff',
          green: '#00d66f',
          red: '#ff3b5c',
          text: '#e6edf6',
          muted: '#8593a8',
          dim: '#546277',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"IBM Plex Mono"', 'Consolas', 'ui-monospace', 'monospace'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
