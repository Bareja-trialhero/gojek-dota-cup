/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        dota: {
          bg: "#0b0e14",
          card: "#141923",
          border: "#232b3a",
          red: "#e11d48",
          gold: "#f59e0b",
          green: "#10b981",
        }
      }
    },
  },
  plugins: [],
};
