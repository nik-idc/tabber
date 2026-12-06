/** @type {import("prettier").Config} */
export default {
  plugins: ["prettier-plugin-tailwindcss"],
  // Tells the plugin which CSS file sets up Tailwind.
  tailwindStylesheet: "./apps/web/src/index.css",
  // Also sort classes inside calls to our `cn` helper.
  tailwindFunctions: ["cn"],
};
