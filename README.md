# Pockit

Pockit tells a traveller whether an item they are looking at abroad is cheaper there or at home. The first market is Singapore (SGD) to Japan (JPY), for beauty, electronics and fashion. Scan a barcode, snap a photo, type or speak a description, enter the yen price, and see the Japan price against Singapore listings. It ships as an iPhone-first PWA with a small Cloudflare Workers API. It runs on free tiers and needs no sign-in.

## Layout

```
Pockit/
  apps/
    web/        Vite + React PWA (see apps/web/README.md)
    api/        Hono on Cloudflare Workers (see apps/api/README.md)
  packages/
    shared/     TypeScript types, schemas and endpoint contract used by web and api
  data/         deals.json and catalog/ (brands, SG price entries)
  ml/           Phase 2 plan for in-house models (not needed for the MVP)
  docs/         DEPLOY.md, step-by-step deployment
  .github/workflows/ci.yml   typecheck, test, build
  docs/         deploy guide, roadmap
```

## Quick start

Requires Node 22 and npm.

```sh
npm ci
cp apps/api/.dev.vars.example apps/api/.dev.vars   # add GEMINI_API_KEY, RAKUTEN_APP_ID, RAKUTEN_ACCESS_KEY
cp apps/web/.env.example apps/web/.env             # VITE_API_URL=http://localhost:8787
npm run dev:api                                    # http://localhost:8787
npm run dev:web                                    # http://localhost:5173
npm run typecheck && npm test
npm run build -w apps/web                          # output in apps/web/dist
```

To put it on your phone, follow [docs/DEPLOY.md](docs/DEPLOY.md).

## Roadmap

Decisions, constraints and the roadmap (trip deadline, later accounts, monetisation, in-house models) are in [docs/ROADMAP.md](docs/ROADMAP.md). The ML plan is in [ml/README.md](ml/README.md).
