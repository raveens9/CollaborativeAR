import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./features/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        paper: "#f6f8ff",
        ink: "#24366a",
        accent: "#ff7d54",
        calm: "#43b8a8"
      }
    }
  },
  plugins: []
};

export default config;
