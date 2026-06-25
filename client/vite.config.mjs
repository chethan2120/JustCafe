import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendTarget = process.env.VITE_API_URL || "http://localhost:3000";

export default defineConfig({
  // Load `.env` / `.env.local` from repo root (parent of `client/`) so one file works for everyone.
  envDir: path.resolve(__dirname, ".."),
  // Explicit root for Vercel / any host (deep links must resolve assets from /)
  base: "/",
  plugins: [react()],
  build: {
    outDir: "dist"
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: backendTarget,
        changeOrigin: true
      },
      "/socket.io": {
        target: backendTarget,
        ws: true
      }
    }
  }
});
