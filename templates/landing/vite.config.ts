import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 산출물은 스토리지의 projects/{id}/v{n}/ prefix 아래에서 열린다 — 절대경로면 깨진다
  base: "./",
  build: { outDir: "dist", emptyOutDir: true },
  logLevel: "warn",
});
