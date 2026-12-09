# Deploy Pockit (free tier, MacBook + iPhone)

Finish before 12 Dec. Everything below uses free plans. Steps marked **(unverified)** could not be checked against the live site when this was written (Rakuten's site returned 503); screens may differ.

You need Node 22 (`node -v`) and a terminal in the repo root, with `npm ci` already run.

## 1. Get API keys

**Gemini (photo/text identification, translation fallback)**
1. Go to https://aistudio.google.com/apikey and sign in with a Google account.
2. Create an API key and copy it.
3. Privacy: on the free tier Google may use your inputs and outputs to improve its products. Photos you scan are sent there. Do not photograph people, documents or anything private.

**Yahoo! Shopping Japan (Japan prices, alternative to Rakuten)** (unverified)
1. Get a free Yahoo! JAPAN ID (https://developer.yahoo.co.jp/start/), then register an app at https://e.developer.yahoo.co.jp/register. The issued Application ID is `YAHOO_APP_ID`.
2. Not confirmed: whether the Yahoo! JAPAN ID signup works from Singapore (it may ask for a phone number). Apps that use the API must show a Yahoo credit (https://developer.yahoo.co.jp/attribution/).
3. Set it with `npx wrangler secret put YAHOO_APP_ID` from `apps/api`. The API uses Yahoo, Rakuten or both, depending on which keys are set.

**Rakuten (Japan prices)** (unverified)
1. Go to https://webservice.rakuten.co.jp/ and register or log in with a Rakuten account.
2. Register a new app. The current API (`openapi.rakuten.co.jp`) needs two values: **applicationId** (`RAKUTEN_APP_ID`) and **accessKey** (`RAKUTEN_ACCESS_KEY`).
3. If the app form asks for an allowed website, enter your Pages URL from step 3 (you can edit it later) and set the secret `RAKUTEN_REFERER` to that same URL.
4. The portal is in Japanese; use browser translation. Approval may not be instant, so do this first.

## 2. Deploy the API (Cloudflare Workers)

1. Create a free account at https://dash.cloudflare.com/sign-up and verify your email.
2. In the terminal:
   ```sh
   cd apps/api
   npx wrangler login                      # opens the browser, click Allow
   npx wrangler secret put GEMINI_API_KEY  # paste when prompted
   npx wrangler secret put RAKUTEN_APP_ID
   npx wrangler secret put RAKUTEN_ACCESS_KEY
   npx wrangler secret put RAKUTEN_REFERER # optional
   npx wrangler deploy
   ```
3. If `secret put` says the Worker does not exist yet, run `npx wrangler deploy` first, then put the secrets.
4. Copy the printed URL, like `https://pockit-api.<your-subdomain>.workers.dev`. Check `<url>/api/fx?from=JPY&to=SGD` in a browser; it should return JSON. A 503 on other routes means a key is missing.

## 3. Deploy the web app (Cloudflare Pages)

`VITE_API_URL` is baked in at build time, so set it to the API URL from step 2 (no trailing slash).

**Option A: direct upload (simplest)**
```sh
cd /path/to/Pockit                         # repo root
VITE_API_URL=https://pockit-api.<your-subdomain>.workers.dev npm run build -w apps/web
npx wrangler pages deploy apps/web/dist --project-name pockit-web
```
On first run, accept creating the project; use `main` as the production branch if asked. The output URL looks like `https://pockit-web.pages.dev`. Re-run both commands to update.

**Option B: connect Git (auto-deploys on push)**
1. Push the repo to GitHub. In the Cloudflare dashboard go to Workers & Pages, Create, Pages, Connect to Git (the menu wording changes; **unverified**).
2. Root directory: leave empty (repo root). Build command: `npm ci && npm run build -w apps/web`. Output directory: `apps/web/dist`.
3. Environment variables: `VITE_API_URL` = your API URL, and `NODE_VERSION` = `22`.

If the dashboard only offers Workers static assets for new projects, use Option A.

You can also change the API URL later in the app's Settings, without rebuilding.

## 4. Lock CORS to your web app

1. Edit `apps/api/wrangler.toml`: set `ALLOWED_ORIGIN = "https://pockit-web.pages.dev"` (your real origin, no trailing slash; comma-separate several).
2. `cd apps/api && npx wrangler deploy`.
3. Open the web app and run a lookup. If the browser console shows a CORS error, the origin string does not match exactly.

## 5. Install on iPhone

1. Open the Pages URL in **Safari** (HTTPS is required for camera, mic and offline).
2. Share, then **Add to Home Screen**, then Add.
3. Launch Pockit from the home screen, allow camera and microphone when asked.

## 6. Pre-trip checklist (do on Wi-Fi, before 13 Dec)

1. Open the home-screen app online once so the offline shell caches.
2. Run one photo OCR online so the Japanese and English OCR data (tens of MB) are cached.
3. Fetch the JPY to SGD rate once; the last saved rate is used offline.
4. Scan a real barcode (a Singapore product is fine) and confirm it decodes.
5. Test voice input; if unavailable, check Settings > Siri & Search and Dictation, or use the keyboard mic key.
6. Test a photo identify and confirm Japan prices and SG links load.
7. Test translation (text and camera).
8. Put the phone in airplane mode and confirm the app opens and the converter works.
9. Export history from Settings (JSON) as a backup.
10. Check mobile data or eSIM works in Japan, since identify, listings, deals and translation need a connection.

## Costs and limits

Cloudflare Workers, Pages, Gemini free tier and Rakuten are free at personal volume, but quotas and terms change; check each dashboard. Nothing here requires a card, except that Cloudflare may ask for one for some features (**unverified**).
