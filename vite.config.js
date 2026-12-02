import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api/assistant": {
        target: "http://127.0.0.1:8000",
        timeout: 60000,
        proxyTimeout: 60000,
      },
      "/api/insights": {
        target: "http://127.0.0.1:8000",
        timeout: 60000,
        proxyTimeout: 60000,
      },
      "/api/prescriptions": {
        target: "http://127.0.0.1:8000",
        timeout: 600000,
        proxyTimeout: 600000,
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          icons: ["lucide-react"],
          react: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setupTests.js",
    globals: true,
  },
});
