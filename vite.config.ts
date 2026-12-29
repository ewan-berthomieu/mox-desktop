import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 5175,
    strictPort: true,
    host: "127.0.0.1",
  },
  build: {
    target: "safari17",
    outDir: "dist",
    emptyOutDir: true,
  },
});
