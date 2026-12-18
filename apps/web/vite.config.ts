import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  // Where the API runs: port 3000, unless API_URL says otherwise (the
  // end-to-end tests start their own API on another port).
  const apiUrl = loadEnv(mode, ".", "API_").API_URL ?? "http://localhost:3000";
  // The API runs on its own port. Requests to /api go through Vite to it, so
  // the browser only ever talks to one address, as it will in production.
  const proxy = { "/api": apiUrl };

  return {
    plugins: [react(), tailwindcss()],
    // `vite` (development) and `vite preview` (the built app).
    server: { proxy },
    preview: { proxy },
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.{ts,tsx}"],
      // Don't fail while the app has no unit tests yet.
      passWithNoTests: true,
    },
  };
});
