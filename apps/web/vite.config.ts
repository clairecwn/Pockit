import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const cacheFirst = (name: string, pattern: RegExp, maxEntries = 20) => ({
  urlPattern: pattern,
  handler: "CacheFirst" as const,
  options: { cacheName: name, cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries } },
});

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png"],
      manifest: {
        name: "Pockit",
        short_name: "Pockit",
        description: "Is it cheaper here or at home? Quick price checks while travelling.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f6f4f0",
        theme_color: "#f6f4f0",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,svg,png,webp,webmanifest}"],
        // OCR engine + language data are fetched from CDNs on first use, then served from cache.
        runtimeCaching: [
          cacheFirst("ocr-engine", /^https:\/\/cdn\.jsdelivr\.net\/.*/),
          cacheFirst("ocr-lang", /^https:\/\/tessdata\.projectnaptha\.com\/.*/),
          // Product photos, shop logos and map tiles: keep what was seen so Saved and Nearby work with weak signal.
          cacheFirst("product-images", /^https:\/\/encrypted-tbn\d\.gstatic\.com\/.*/, 300),
          cacheFirst("shop-logos", /^https:\/\/www\.google\.com\/s2\/favicons.*/, 200),
          cacheFirst("map-tiles", /^https:\/\/tiles\.openfreemap\.org\/.*/, 600),
        ],
      },
    }),
  ],
  server: { host: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
