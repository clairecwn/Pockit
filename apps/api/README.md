# Pockit API

Hono on Cloudflare Workers (free tier). Contract types and schemas come from `@pockit/shared`.

| Route | Provider |
|---|---|
| `POST /api/identify` | Open Beauty/Food/Products Facts (barcode), then Gemini (image/text) |
| `GET /api/jp-prices?q=&qJa=&brand=` | Rakuten Ichiba Item Search (cached 15 min) |
| `GET /api/sg-links?q=&category=` | Static URL table in `src/data/sg-stores.ts` (no scraping) |
| `GET /api/fx?from=JPY&to=SGD` | Frankfurter v2 (cached 1 h, stale copy served if upstream fails) |
| `POST /api/translate` | MyMemory, then Gemini if `GEMINI_API_KEY` is set |
| `GET /api/deals` | `/data/deals.json` at the repo root, validated with the `Deal` schema |

Errors are JSON: `{ "error": { "code", "message" } }`. Missing keys give 503, not fake data.

## Run locally

```sh
cp apps/api/.dev.vars.example apps/api/.dev.vars   # fill in keys
npm run dev -w apps/api                            # http://localhost:8787
npm test -w apps/api
npm run typecheck -w apps/api
```

`/data/deals.json` must exist (a JSON array, `[]` is fine) or the Worker will not bundle.

## Keys

- `GEMINI_API_KEY`: free key from Google AI Studio. Model is the `GEMINI_MODEL` constant in `src/adapters/gemini.ts`.
- `RAKUTEN_APP_ID` and `RAKUTEN_ACCESS_KEY`: register an app at the Rakuten Web Service developer portal. The current API (`openapi.rakuten.co.jp`) needs both. If your app is registered with an allowed website, set `RAKUTEN_REFERER` to that URL.
- `ALLOWED_ORIGIN`: web app origin for CORS (comma-separated for several; default `*`, set in `wrangler.toml`).

## Deploy

```sh
cd apps/api
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put RAKUTEN_APP_ID
npx wrangler secret put RAKUTEN_ACCESS_KEY
npx wrangler secret put RAKUTEN_REFERER      # optional
# set ALLOWED_ORIGIN in wrangler.toml [vars] to the deployed web origin
npx wrangler deploy
```
