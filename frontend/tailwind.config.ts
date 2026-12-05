import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        eoc: {
          bg: "#070d1a",
          panel: "#0f172a",
          border: "#1e293b",
        },
      },
    },
  },
  plugins: [],
};

export default config;
