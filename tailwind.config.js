/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#ecfeff",
          100: "#d5fbfb",
          200: "#b6f2f2",
          300: "#83e3e1",
          400: "#41c8c5",
          500: "#0aa5a1",
          600: "#008f8b",
          700: "#0a706f",
          800: "#0d5959",
          900: "#104a4a",
        },
        ink: "#071f35",
        muted: "#587087",
      },
      boxShadow: {
        soft: "0 12px 30px rgba(7, 31, 53, 0.08)",
        button: "0 8px 16px rgba(0, 143, 139, 0.18)",
      },
    },
  },
  plugins: [],
};
