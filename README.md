# Pockit

Scan or search a product abroad and see whether it is cheaper there or at home. First market: Singapore (SGD) and Japan (JPY), for beauty, electronics and fashion. An iPhone-first PWA with a small Cloudflare Workers API. Free tiers only, no sign-in.

Live: https://getpockit.pages.dev

## What it does

- **Identify:** barcode, photo, typed or spoken description. Gemini reads the product and any price tag.
- **Compare:** the yen price against Singapore listings, ordered brand store, other shops, then online. Tax-free is applied from Settings.
- **Branches:** a map of a chain's real shops with distance, hours and a Directions button.
- **Deals:** products that are usually cheaper in Japan.
- **Convert:** yen and home currency with the daily reference rate.
- **Translate:** type, speak or photograph text; the answer can be read aloud.

## Layout

```
apps/web/       Vite + React PWA
apps/api/       Hono on Cloudflare Workers
packages/shared TypeScript types, schemas and endpoint contract
data/           deals and catalog seed data
ml/             plan for in-house models
docs/           DEPLOY.md, ROADMAP.md
```

## Run it

Requires Node 22.

```sh
npm ci
cp apps/api/.dev.vars.example apps/api/.dev.vars   # add GEMINI_API_KEY and SERPER_API_KEY
cp apps/web/.env.example apps/web/.env             # VITE_API_URL=http://localhost:8787
npm run dev:api                                    # http://localhost:8787
npm run dev:web                                    # http://localhost:5173
npm run typecheck && npm test
```

## Deploy

```sh
# API (from apps/api)
npx wrangler deploy

# Web: build, then publish (from apps/web, then apps/api)
VITE_API_URL=https://pockit-api.clairecwn05.workers.dev npm run build
npx wrangler pages deploy ../web/dist --project-name getpockit --branch version-1
```

Full steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Keys and limits

- `GEMINI_API_KEY` identifies products, reads tags, transcribes speech and speaks answers. The free tier has a daily quota; the app falls back to a lighter model.
- `SERPER_API_KEY` powers prices, shop maps and product photos through serper.dev. Credits are limited; results are cached to save them. The background deals refresh is paused in `apps/api/wrangler.toml` because it spent credits.
- Never commit `.dev.vars` or `.env`.

## More

Decisions and roadmap: [docs/ROADMAP.md](docs/ROADMAP.md). In-house model plan: [ml/README.md](ml/README.md).
