import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development, the API runs on its own port. Requests to /api go
    // through Vite to it, so the browser only ever talks to one address,
    // as it will in production.
    proxy: { "/api": "http://localhost:3000" },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Don't fail while the app has no unit tests yet.
    passWithNoTests: true,
  },
});
