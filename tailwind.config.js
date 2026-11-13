// tailwind.config.js – custom palette for the CREDITIQ premium dark UI
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class", // enable explicit class toggling if needed
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "primary-bg": "#101010",
        "secondary-bg": "#181818",
        "surface": "#202020",
        "accent-primary": "#D62839",
        "accent-secondary": "#648CFF",
        "text-primary": "#F5F5F5",
        "text-secondary": "#A3A3A3",
      },
      fontFamily: {
        // Using modern, clean sans‑serif fonts suitable for fintech UI
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

