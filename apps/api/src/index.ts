import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { Category, ENDPOINTS, IdentifyRequest, NearbyQuery, OutletsQuery, SimilarRequest, similarityScore, SpeakRequest, TranscribeRequest, TranslateRequest, type BestBuy, type PriceHit, type ProductGuess, type SimilarItem } from "@pockit/shared";
import { GeminiClient } from "./adapters/gemini";
import { lookupBarcode } from "./adapters/open-facts";
import { searchRakuten } from "./adapters/rakuten";
import { searchShopping } from "./adapters/serper";
import { searchNearby, searchOutlets } from "./adapters/serper-maps";
import { findProductImage } from "./adapters/serper-images";
import { englishJpHits } from "./lib/jp-names";
import { BUY_CANDIDATES } from "./data/best-buys";
import { sortHits } from "./lib/match";
import { keepRetail } from "./lib/merchants";
import { retailerFor } from "./data/sg-retailers";
import { searchSg } from "./lib/sg-search";
import { fetchRate } from "./adapters/frankfurter";
import { translateMyMemory } from "./adapters/my-memory";
import { cached, defaultStore } from "./lib/cache";
import type { Env } from "./lib/env";
import { AppError, parseOrThrow } from "./lib/errors";
import { buildSgLinks } from "./lib/sg-links";

const MAX_IMAGE_B64 = 1_500_000; // ~1 MB of JPEG
const FX_TTL = 3600;
const JP_TTL = 900;

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", (c, next) => {
  const allowed = (c.env?.ALLOWED_ORIGIN ?? "*").split(",").map((s) => s.trim());
  return cors({ origin: allowed.includes("*") ? "*" : allowed })(c, next);
});

app.onError((err, c) => {
  if (err instanceof AppError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
  console.error("unhandled error:", err instanceof Error ? err.name : "unknown");
  return c.json({ error: { code: "internal_error", message: "Internal error" } }, 500);
});

app.notFound((c) => c.json({ error: { code: "not_found", message: "Unknown route" } }, 404));

function gemini(env: Env | undefined): GeminiClient | null {
  return env?.GEMINI_API_KEY ? new GeminiClient(env.GEMINI_API_KEY) : null;
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "invalid_request", "Body must be JSON");
  }
}

app.post(ENDPOINTS.identify, async (c) => {
  const input = parseOrThrow(IdentifyRequest, await readJson(c.req.raw));
  const images = [input.imageBase64, ...(input.images ?? [])].filter((x): x is string => !!x);
  if (images.some((i) => i.length > MAX_IMAGE_B64)) {
    throw new AppError(413, "image_too_large", "Image must be under about 1 MB");
  }
  if (input.barcode !== undefined && !/^\d{8,14}$/.test(input.barcode)) {
    throw new AppError(400, "invalid_request", "barcode must be 8 to 14 digits");
  }
  const ai = gemini(c.env);

  if (input.barcode) {
    const found = await lookupBarcode(input.barcode);
    if (found) {
      if (!ai) return c.json(found);
      // Ask Gemini for the Japanese query and a better category; keep the database record if that fails.
      try {
        // The camera frame sent with the barcode often shows the shelf tag, so the price is read in the same call.
        const enriched = await ai.identify({ text: `${found.searchQuery} (${found.category})`, images });
        return c.json<ProductGuess>({ ...found, searchQueryJa: enriched.searchQueryJa, tagPriceYen: enriched.tagPriceYen, confidence: found.confidence });
      } catch {
        return c.json(found);
      }
    }
    if (!images.length && !input.text) {
      throw new AppError(404, "barcode_not_found", "Barcode not found in Open Beauty/Food/Products Facts; send text or an image");
    }
  }

  if (!ai) throw new AppError(503, "gemini_not_configured", "GEMINI_API_KEY is not set on the server");
  const guess = await ai.identify({ images, text: input.text });
  return c.json<ProductGuess>(input.barcode ? { ...guess, barcode: input.barcode } : guess);
});

const JpQuery = z.object({
  q: z.string().trim().min(1).max(200),
  qJa: z.string().trim().min(1).max(200).optional(),
  brand: z.string().trim().min(1).max(100).optional(),
});

async function jpHits(c: { env?: Env }, q: string, qJa: string | undefined, brand: string | undefined, english = true) {
  const { SERPER_API_KEY, RAKUTEN_APP_ID, RAKUTEN_ACCESS_KEY, RAKUTEN_REFERER } = c.env ?? {};
  const keyword = qJa ?? q;
  const opts = { keyword, matchQueries: qJa ? [q, qJa] : [q], brand: brand ?? null };
  const sources: (() => Promise<PriceHit[]>)[] = [];
  if (SERPER_API_KEY) sources.push(() => searchShopping(SERPER_API_KEY, { country: "jp", ...opts }));
  if (RAKUTEN_APP_ID && RAKUTEN_ACCESS_KEY) {
    sources.push(() => searchRakuten({ appId: RAKUTEN_APP_ID, accessKey: RAKUTEN_ACCESS_KEY, referer: RAKUTEN_REFERER }, opts));
  }
  if (sources.length === 0) {
    throw new AppError(503, "price_source_not_configured", "SERPER_API_KEY is not set on the server");
  }
  const ai = english ? gemini(c.env) : null;
  return cached(defaultStore(), `v4:jp:${english ? "en" : "ja"}:${keyword}|${q}|${brand ?? ""}`, JP_TTL, async () => {
    const results = await Promise.allSettled(sources.map((run) => run()));
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (ok.length === 0 && failed) throw failed.reason;
    const hits = sortHits(keepRetail("jp", ok.flat())).slice(0, 25);
    return englishJpHits(hits, ai ? (t) => ai.toEnglish(t) : undefined);
  });
}

app.get(ENDPOINTS.jpPrices, async (c) => {
  const { q, qJa, brand } = parseOrThrow(JpQuery, c.req.query());
  return c.json(await jpHits(c, q, qJa, brand));
});

const SgPriceQuery = z.object({
  q: z.string().trim().min(1).max(200),
  brand: z.string().trim().min(1).max(100).optional(),
  category: Category.default("other"),
  store: z.string().trim().min(1).max(80).optional(),
});

const serperKey = (env?: Env) => {
  if (!env?.SERPER_API_KEY) throw new AppError(503, "price_source_not_configured", "SERPER_API_KEY is not set on the server");
  return env.SERPER_API_KEY;
};

app.get(ENDPOINTS.sgPrices, async (c) => {
  const { q, brand, category, store } = parseOrThrow(SgPriceQuery, c.req.query());
  const key = serperKey(c.env);
  const hits = await cached(defaultStore(), `v4:sg:${q}|${brand ?? ""}|${category}|${store ?? ""}`, JP_TTL, () =>
    searchSg(key, { q, brand: brand ?? null, category, store }),
  );
  return c.json(hits);
});

const SIMILAR_TTL = 86_400;
/** Below this weighted score a suggestion is not shown. */
const MIN_SIMILARITY = 55;

app.post(ENDPOINTS.similar, async (c) => {
  const { guess, store } = parseOrThrow(SimilarRequest, await c.req.json().catch(() => ({})));
  if (!c.env?.GEMINI_API_KEY) throw new AppError(503, "gemini_not_configured", "GEMINI_API_KEY is not set on the server");
  const key = serperKey(c.env);
  const ai = new GeminiClient(c.env.GEMINI_API_KEY);
  const items = await cached(defaultStore(), `v2:similar:${guess.brand ?? ""}|${guess.name}|${store ?? ""}`, SIMILAR_TTL, async () => {
    const candidates = await ai.similar(guess, store);
    // Keep a candidate only if a local retailer lists it; a chain with physical shops beats a marketplace seller.
    const found = await Promise.all(
      candidates.map(async (cand) => {
        const hits = await searchSg(key, { q: `${cand.brand} ${cand.name}`, brand: cand.brand, category: guess.category, chains: 0 }).catch(() => []);
        const hit = hits.find((h) => h.storeType === "store") ?? hits[0];
        if (!hit) return null;
        const { scores, ...rest } = cand;
        return { ...rest, score: similarityScore(scores), hit };
      }),
    );
    return found.filter((x): x is SimilarItem => x !== null && x.score >= MIN_SIMILARITY).sort((a, b) => b.score - a.score);
  });
  return c.json(items);
});

const NEARBY_TTL = 86_400;

app.get(ENDPOINTS.nearby, async (c) => {
  const q = parseOrThrow(NearbyQuery, c.req.query());
  const key = serperKey(c.env);
  // Round to about 100 m: nearby phones share a cache entry and no exact position is kept.
  const lat = Math.round(q.lat * 1000) / 1000;
  const lng = Math.round(q.lng * 1000) / 1000;
  const shops = await cached(defaultStore(), `v2:nearby:${lat},${lng}|${q.category}|${q.brand ?? ""}`, NEARBY_TTL, () =>
    searchNearby(key, { lat, lng, category: q.category, brand: q.brand }),
  );
  return c.json(shops);
});

const SgQuery = z.object({ q: z.string().trim().min(1).max(200), category: Category.default("other") });

app.get(ENDPOINTS.sgLinks, (c) => {
  const { q, category } = parseOrThrow(SgQuery, c.req.query());
  return c.json(buildSgLinks(q, category));
});

const FxQuery = z.object({
  from: z.string().toUpperCase().regex(/^[A-Z]{3}$/).default("JPY"),
  to: z.string().toUpperCase().regex(/^[A-Z]{3}$/).default("SGD"),
});

app.get(ENDPOINTS.fx, async (c) => {
  const { from, to } = parseOrThrow(FxQuery, c.req.query());
  return c.json(await cached(defaultStore(), `fx:${from}:${to}`, FX_TTL, () => fetchRate(from, to)));
});

const LangCode = z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$/, "invalid language code");

app.post(ENDPOINTS.translate, async (c) => {
  const { text, from, to } = parseOrThrow(
    TranslateRequest.extend({ from: LangCode, to: LangCode }),
    await readJson(c.req.raw),
  );
  try {
    return c.json({ text: await translateMyMemory(text, from, to) });
  } catch (e) {
    const ai = gemini(c.env);
    if (!ai) throw e;
    return c.json({ text: await ai.translate(text, from, to) });
  }
});

app.post(ENDPOINTS.transcribe, async (c) => {
  const { audio, mime, lang } = parseOrThrow(TranscribeRequest, await readJson(c.req.raw));
  const ai = gemini(c.env);
  if (!ai) throw new AppError(503, "unavailable", "Speech is not set up");
  return c.json({ text: await ai.transcribe(audio, mime, lang) });
});

app.post(ENDPOINTS.speak, async (c) => {
  const { text, lang } = parseOrThrow(SpeakRequest, await readJson(c.req.raw));
  const ai = gemini(c.env);
  if (!ai) throw new AppError(503, "unavailable", "Speech is not set up");
  return c.json({ wav: await ai.speak(text, lang) });
});

app.get(ENDPOINTS.outlets, async (c) => {
  const q = parseOrThrow(OutletsQuery, c.req.query());
  const key = serperKey(c.env);
  const lat = q.lat != null ? Math.round(q.lat * 100) / 100 : undefined; // about 1 km: enough to sort branches
  const lng = q.lng != null ? Math.round(q.lng * 100) / 100 : undefined;
  const list = await cached(defaultStore(), `v1:outlets:${q.country}:${q.shop.toLowerCase()}|${lat ?? ""},${lng ?? ""}`, 7 * 86_400, () =>
    searchOutlets(key, { shop: q.country === "sg" ? (retailerFor(q.shop)?.name ?? q.shop) : q.shop, country: q.country, lat, lng }),
  );
  return c.json(list);
});

const ImageQuery = z.object({ q: z.string().trim().min(2).max(200) });

app.get(ENDPOINTS.productImage, async (c) => {
  const { q } = parseOrThrow(ImageQuery, c.req.query());
  const key = serperKey(c.env);
  const url = await cached(defaultStore(), `v1:img:${q.toLowerCase()}`, 30 * 86_400, () => findProductImage(key, q));
  return c.json({ url });
});

const BUYS_TTL = 7 * 86_400; // prices of these staples move slowly, and each refresh costs about 7 searches
/** Listed only when Japan's tag price is at least this much below the best Singapore price. */
const MIN_SAVING = 0.12;
const MARKETPLACE = /shopee|lazada|qoo10|amazon|carousell|ebay|aliexpress|temu|zalora market|yesstyle|stylevana/i;

async function bestBuy(c: { env?: Env }, cand: (typeof BUY_CANDIDATES)[number], rate: number): Promise<BestBuy | null> {
  const key = serperKey(c.env);
  const q = `${cand.brand} ${cand.name}`;
  return cached(defaultStore(), `v6:buy:${q}`, BUYS_TTL, async () => {
    const [jp, sg, img] = await Promise.all([
      // A failed search throws, so it is retried next time instead of being cached as "not a deal".
      jpHits(c, q, cand.ja, cand.brand),
      searchSg(key, { q, brand: cand.brand, category: cand.category }),
      findProductImage(key, q).catch(() => null),
    ]);
    const jpExact = jp.filter((h) => h.matchTier === "exact" && h.price >= (cand.minYen ?? 0)).map((h) => h.price).sort((a, b) => a - b);
    // Compared with real retailers in Singapore (shops and their own sites); marketplace resellers mark Japanese goods up.
    const sgExact = sg.filter((h) => h.matchTier === "exact" && !MARKETPLACE.test(h.shop) && h.price >= (cand.minSgd ?? 0)).sort((a, b) => a.price - b.price);
    if (!jpExact.length || !sgExact.length) return null;
    const jpYen = jpExact[Math.floor(jpExact.length / 2)]!; // the typical price, not a one-off listing
    const sgBest = sgExact[0]!;
    const saving = 1 - (jpYen * rate) / sgBest.price;
    if (saving < MIN_SAVING) return null;
    const jpShop = jp.find((h) => h.price === jpYen)?.shop ?? "";
    return { name: cand.name, brand: cand.brand, queryJa: cand.ja, category: cand.category, imageUrl: img, jpYen, jpShop, sgPrice: sgBest.price, sgShop: sgBest.shop, savingPct: Math.round(saving * 100) };
  });
}

// One product per request: the free Workers plan allows 50 outbound calls per request, and each product needs about 8.
app.get(`${ENDPOINTS.buys}/:i`, async (c) => {
  const i = Number(c.req.param("i"));
  const cand = Number.isInteger(i) ? BUY_CANDIDATES[i] : undefined;
  if (!cand) throw new AppError(404, "not_found", "No such item");
  const fx = await cached(defaultStore(), "fx:JPY:SGD", FX_TTL, () => fetchRate("JPY", "SGD"));
  return c.json(await bestBuy(c, cand, fx.rate));
});

// Each product is stored under its own key, so overlapping refreshes never overwrite each other.
const buyKey = (i: number) => `buy:v1:${i}`;
const NEXT_KEY = "buys:next";

/** Everything found so far, biggest saving first. Filled by the scheduled refresh, so this is fast. */
app.get(ENDPOINTS.buys, async (c) => {
  const kv = c.env.BUYS;
  const all = kv ? await Promise.all(BUY_CANDIDATES.map((_, i) => kv.get<BestBuy | null>(buyKey(i), "json").catch(() => null))) : [];
  const items = all.filter((b): b is BestBuy => !!b).sort((a, b) => b.savingPct - a.savingPct);
  c.header("Cache-Control", "public, max-age=300");
  return c.json({ count: BUY_CANDIDATES.length, items });
});

const PER_RUN = 3;

/** Refresh the next few candidates in turn. A failed search keeps the previous answer. */
export async function refreshBuys(env: Env, ctx: ExecutionContext): Promise<void> {
  const kv = env.BUYS;
  if (!kv) return;
  const next = Number((await kv.get(NEXT_KEY)) ?? 0) || 0;
  for (let k = 0; k < PER_RUN; k++) {
    const i = (next + k) % BUY_CANDIDATES.length;
    try {
      const res = await app.request(`${ENDPOINTS.buys}/${i}`, {}, env, ctx);
      if (res.ok) await kv.put(buyKey(i), await res.text());
    } catch {
      // keep the previous answer for this one
    }
  }
  await kv.put(NEXT_KEY, String((next + PER_RUN) % BUY_CANDIDATES.length));
}

export default {
  fetch: app.fetch,
  scheduled: (_e: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(refreshBuys(env, ctx)),
};
export { app };
