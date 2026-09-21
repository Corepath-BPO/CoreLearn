/** @type {import("prettier").Config} */
const config = {
  semi: true,
  singleQuote: false,
  trailingComma: "all",
  printWidth: 90,
  tabWidth: 2,
  plugins: ["prettier-plugin-tailwindcss"],
  // Tailwind v4 reads the theme from the stylesheet, not a JS config file.
  tailwindStylesheet: "./apps/webapp/src/app/globals.css",
  tailwindFunctions: ["cn", "cva"],
};

export default config;
