import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, /api/* is served by `npm run dev:api` (wrangler dev) on port 8787.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8787" } },
});
