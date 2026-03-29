import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/content/injector.tsx",
      output: {
        entryFileNames: "content.js",
        assetFileNames: "content[extname]",
        format: "iife",
        inlineDynamicImports: true,
      },
    },
  },
});
