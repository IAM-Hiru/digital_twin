/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        carbon: {
          950: "#08090B",
          900: "#0B0C0E",
          850: "#101215",
          800: "#14171B",
          750: "#1A1D23",
          700: "#22262E",
        },
        brass: {
          300: "#F6C873",
          400: "#E6A23C",
          500: "#D48B22",
        },
        mineral: {
          300: "#5EEAD4",
          400: "#2DD4BF",
          500: "#14B8A6",
        },
      },
      fontFamily: {
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 0 0 rgba(255, 255, 255, 0.04), 0 12px 32px -16px rgba(0, 0, 0, 0.85)",
        float: "0 20px 50px -12px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.08)",
      },
    },
  },
  plugins: [],
};
