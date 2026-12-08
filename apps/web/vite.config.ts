import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const ocrCache = (name: string, pattern: RegExp) => ({
  urlPattern: pattern,
  handler: "CacheFirst" as const,
  options: { cacheName: name, cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 20 } },
});

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Pockit",
        short_name: "Pockit",
        description: "Is it cheaper here or at home? Quick price checks while travelling.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f4efe6",
        theme_color: "#f4efe6",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"],
        // OCR engine + language data are fetched from CDNs on first use, then served from cache.
        runtimeCaching: [
          ocrCache("ocr-engine", /^https:\/\/cdn\.jsdelivr\.net\/.*/),
          ocrCache("ocr-lang", /^https:\/\/tessdata\.projectnaptha\.com\/.*/),
        ],
      },
    }),
  ],
  server: { host: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
