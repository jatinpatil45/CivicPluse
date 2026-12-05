/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#071426",
          900: "#0B1E36",
          800: "#102948",
          700: "#17375E",
          600: "#204A7A",
        },
        civic: {
          50: "#ECFEFF",
          100: "#CFFAFE",
          200: "#A5F3FC",
          400: "#22D3EE",
          500: "#06B6D4",
          600: "#0D9488",
          700: "#0F766E",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(11, 30, 54, 0.05), 0 8px 24px -12px rgba(11, 30, 54, 0.08)",
        elevated: "0 12px 32px -12px rgba(11, 30, 54, 0.16)",
      },
    },
  },
  plugins: [],
};
