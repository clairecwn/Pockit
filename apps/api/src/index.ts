import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { Category, Deal, ENDPOINTS, IdentifyRequest, TranslateRequest, type PriceHit, type ProductGuess } from "@pockit/shared";
import { GeminiClient } from "./adapters/gemini";
import { lookupBarcode } from "./adapters/open-facts";
import { searchRakuten } from "./adapters/rakuten";
import { searchYahoo } from "./adapters/yahoo";
import { sortHits } from "./lib/match";
import { fetchRate } from "./adapters/frankfurter";
import { translateMyMemory } from "./adapters/my-memory";
import { rawDeals } from "./data/deals-source";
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
  if (input.imageBase64 && input.imageBase64.length > MAX_IMAGE_B64) {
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
        const enriched = await ai.identify({ text: `${found.searchQuery} (${found.category})` });
        return c.json<ProductGuess>({ ...found, searchQueryJa: enriched.searchQueryJa, confidence: found.confidence });
      } catch {
        return c.json(found);
      }
    }
    if (!input.imageBase64 && !input.text) {
      throw new AppError(404, "barcode_not_found", "Barcode not found in Open Beauty/Food/Products Facts; send text or an image");
    }
  }

  if (!ai) throw new AppError(503, "gemini_not_configured", "GEMINI_API_KEY is not set on the server");
  const guess = await ai.identify({ imageBase64: input.imageBase64, text: input.text });
  return c.json<ProductGuess>(input.barcode ? { ...guess, barcode: input.barcode } : guess);
});

const JpQuery = z.object({
  q: z.string().trim().min(1).max(200),
  qJa: z.string().trim().min(1).max(200).optional(),
  brand: z.string().trim().min(1).max(100).optional(),
});

app.get(ENDPOINTS.jpPrices, async (c) => {
  const { q, qJa, brand } = parseOrThrow(JpQuery, c.req.query());
  const { YAHOO_APP_ID, RAKUTEN_APP_ID, RAKUTEN_ACCESS_KEY, RAKUTEN_REFERER } = c.env ?? {};
  const keyword = qJa ?? q;
  const opts = { keyword, matchQueries: qJa ? [q, qJa] : [q], brand: brand ?? null };
  const sources: (() => Promise<PriceHit[]>)[] = [];
  if (YAHOO_APP_ID) sources.push(() => searchYahoo(YAHOO_APP_ID, opts));
  if (RAKUTEN_APP_ID && RAKUTEN_ACCESS_KEY) {
    sources.push(() => searchRakuten({ appId: RAKUTEN_APP_ID, accessKey: RAKUTEN_ACCESS_KEY, referer: RAKUTEN_REFERER }, opts));
  }
  if (sources.length === 0) {
    throw new AppError(503, "price_source_not_configured", "Set YAHOO_APP_ID or RAKUTEN_APP_ID and RAKUTEN_ACCESS_KEY on the server");
  }
  const hits = await cached(defaultStore(), `jp:${keyword}|${q}|${brand ?? ""}`, JP_TTL, async () => {
    const results = await Promise.allSettled(sources.map((run) => run()));
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (ok.length === 0 && failed) throw failed.reason;
    return sortHits(ok.flat());
  });
  return c.json(hits);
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

app.get(ENDPOINTS.deals, (c) => {
  const list = Array.isArray(rawDeals) ? rawDeals : [];
  const deals = list.flatMap((d) => {
    const r = Deal.safeParse(d);
    return r.success ? [r.data] : [];
  });
  if (deals.length < list.length) console.warn(`deals.json: skipped ${list.length - deals.length} invalid entries`);
  return c.json(deals);
});

export default app;
