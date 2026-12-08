# Pockit web (PWA)

iPhone-first Vite + React + TypeScript app. Scan or describe a product, type the yen tag price, and see whether it is cheaper in Japan or at home.

## Run

```
cp apps/web/.env.example apps/web/.env   # set VITE_API_URL to the running apps/api
npm run dev -w apps/web                  # http://<your-mac-ip>:5173 (host is exposed for phone testing)
npm test -w apps/web
npm run typecheck -w apps/web
```

The API URL can also be set at runtime in Settings. The app expects the endpoints in `packages/shared` (`ENDPOINTS`). Assumed request shapes: `POST /api/identify` and `POST /api/translate` with JSON bodies; `GET /api/jp-prices?q&qJa&brand`, `GET /api/sg-links?q&category`, `GET /api/fx?from&to`, `GET /api/deals` (filtered on the phone). These match apps/api as of writing.

## Build

```
npm run build -w apps/web      # typecheck + production build in apps/web/dist
npm run preview -w apps/web
```

Deploy `dist/` to any static HTTPS host (Cloudflare Pages, Netlify, etc.). HTTPS is required for camera, microphone and the service worker. The API must allow CORS from the app's origin.

## Install on iPhone

1. Open the deployed HTTPS URL in Safari.
2. Tap Share, then "Add to Home Screen", then Add.
3. Open Pockit from the home screen. Open it once online so the offline shell and the exchange rate are cached.

## Layout

`src/components` UI pieces, `src/screens` one per tab (Scan also hosts the comparison), `src/lib` api client, IndexedDB (idb), fx, ocr, speech, barcode, settings, `src/styles/tokens.css` design tokens (light and dark).

## Known iOS limits

- No BarcodeDetector in Safari, so barcodes are decoded with @zxing/library from camera frames. Glare, curved packaging and tiny codes can fail; use Describe as the fallback.
- Voice uses webkitSpeechRecognition. It needs Siri and Dictation enabled and speech permission, can be unavailable in home-screen apps on some iOS versions, and needs a connection. The app shows a message and you can use the keyboard's microphone key instead.
- Camera permission is asked per session in some iOS versions; if denied, re-enable in Settings > Safari > Camera.
- Offline: the app shell, typed-price comparison, converter (last saved rate) and history work. Identify, listings, deals and translation need a connection.
- OCR (tesseract.js, Japanese + English) downloads its engine and language data (tens of MB) from public CDNs on first use, then the service worker caches them. Run one OCR while online before relying on it.
- iOS may evict site data (IndexedDB, caches) for PWAs unused for a long time. Use Export JSON in Settings to back up history.
- Tax-free is an estimate with an editable rate. Refund rules may have changed; the app never promises a refund.
- Not tested on a physical iPhone from this repo; verify camera, voice and install on a device.
