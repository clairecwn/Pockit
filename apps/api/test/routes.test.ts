import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import type { Env } from "../src/lib/env";
import { json, mockFetch } from "./helpers";

vi.mock("../src/data/deals-source", () => ({
  rawDeals: [
    { id: "1", title: "Tax-free", country: "JP", category: "all", url: "https://example.com/a" },
    { id: "bad" },
  ],
}));

const guess = {
  brand: "Asics", name: "Gel-Kayano 14", category: "shoes", attributes: [], barcode: null,
  searchQuery: "Asics Gel-Kayano 14", searchQueryJa: "アシックス ゲルカヤノ 14", confidence: 0.8,
};
const gem = (obj: unknown) => json({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });
const env: Env = { GEMINI_API_KEY: "G", RAKUTEN_APP_ID: "A", RAKUTEN_ACCESS_KEY: "K" };
const post = (path: string, body: unknown, e: Env = env) =>
  app.request(path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }, e);

afterEach(() => vi.unstubAllGlobals());

describe("POST /api/identify", () => {
  it("returns 400 for empty input and bad barcodes", async () => {
    expect((await post("/api/identify", {})).status).toBe(400);
    expect((await post("/api/identify", { barcode: "abc" })).status).toBe(400);
  });
  it("returns 503 without a Gemini key", async () => {
    const res = await post("/api/identify", { text: "shoe" }, {});
    expect(res.status).toBe(503);
    expect((await res.json()) as unknown).toMatchObject({ error: { code: "gemini_not_configured" } });
  });
  it("identifies text and images via Gemini", async () => {
    vi.stubGlobal("fetch", mockFetch({ generateContent: () => gem(guess) }));
    const res = await post("/api/identify", { text: "asics kayano", imageBase64: "AAAA" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ brand: "Asics", searchQueryJa: "アシックス ゲルカヤノ 14" });
  });
  it("rejects oversized images", async () => {
    expect((await post("/api/identify", { imageBase64: "A".repeat(1_500_001) })).status).toBe(413);
  });
  it("uses the barcode database and enriches the Japanese query", async () => {
    vi.stubGlobal("fetch", mockFetch({
      "openfoodfacts": () => json({ status: 1, product: { product_name: "Nutella", brands: "Ferrero" } }),
      "openbeautyfacts": () => json({ status: 0 }),
      generateContent: () => gem({ ...guess, searchQueryJa: "ヌテラ" }),
    }));
    const body = (await (await post("/api/identify", { barcode: "3017620422003" })).json()) as Record<string, unknown>;
    expect(body).toMatchObject({ name: "Nutella", category: "food", barcode: "3017620422003", searchQueryJa: "ヌテラ" });
  });
  it("returns the plain database record without a Gemini key, and 404 for unknown barcodes", async () => {
    vi.stubGlobal("fetch", mockFetch({
      "openfoodfacts": () => json({ status: 1, product: { product_name: "Nutella" } }),
      "openbeautyfacts": () => json({ status: 0 }),
    }));
    expect(await (await post("/api/identify", { barcode: "3017620422003" }, {})).json()).toMatchObject({ name: "Nutella", searchQueryJa: null });
    vi.stubGlobal("fetch", mockFetch({ "facts.org": () => json({ status: 0 }), "foodfacts.org": () => json({ status: 0 }) }));
    expect((await post("/api/identify", { barcode: "00000000" })).status).toBe(404);
  });
  it("falls back to text when the barcode is unknown", async () => {
    vi.stubGlobal("fetch", mockFetch({ "facts.org": () => json({ status: 0 }), generateContent: () => gem(guess) }));
    const body = (await (await post("/api/identify", { barcode: "00000000", text: "asics" })).json()) as Record<string, unknown>;
    expect(body.barcode).toBe("00000000");
  });
});

describe("GET /api/jp-prices", () => {
  const item = { itemName: "アシックス ゲルカヤノ 14", itemPrice: 20000, itemUrl: "https://item.rakuten.co.jp/s/1", shopName: "S", mediumImageUrls: [] };
  it("validates and reports missing configuration", async () => {
    expect((await app.request("/api/jp-prices", {}, env)).status).toBe(400);
    expect((await app.request("/api/jp-prices?q=x", {}, {})).status).toBe(503);
  });
  it("prefers the Japanese query", async () => {
    const f = mockFetch({ "openapi.rakuten.co.jp": () => json({ Items: [item] }) });
    vi.stubGlobal("fetch", f);
    const res = await app.request("/api/jp-prices?q=asics%20kayano&qJa=アシックス", {}, env);
    expect(await res.json()).toMatchObject([{ currency: "JPY", price: 20000, matchTier: "exact" }]);
    expect(String(f.mock.calls[0]?.[0])).toContain(`keyword=${encodeURIComponent("アシックス")}`);
  });
  it("surfaces upstream failures as 502", async () => {
    vi.stubGlobal("fetch", mockFetch({ "openapi.rakuten.co.jp": () => json({}, 500) }));
    const res = await app.request("/api/jp-prices?q=x", {}, env);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("accessKey");
  });
});

describe("GET /api/sg-links", () => {
  it("returns links for the category", async () => {
    const res = await app.request("/api/sg-links?q=cushion%20foundation&category=makeup", {}, env);
    const links = (await res.json()) as { store: string }[];
    expect(links.map((l) => l.store)).toContain("Sephora SG");
  });
  it("rejects unknown categories", async () => {
    expect((await app.request("/api/sg-links?q=x&category=cars", {}, env)).status).toBe(400);
  });
});

describe("GET /api/fx", () => {
  it("defaults to JPY to SGD", async () => {
    vi.stubGlobal("fetch", mockFetch({ "/v2/rate/JPY/SGD": () => json({ date: "2026-12-08", base: "JPY", quote: "SGD", rate: 0.008 }) }));
    expect(await (await app.request("/api/fx", {}, env)).json()).toEqual({ from: "JPY", to: "SGD", rate: 0.008, asOf: "2026-12-08" });
  });
  it("rejects bad currency codes", async () => {
    expect((await app.request("/api/fx?from=../x", {}, env)).status).toBe(400);
  });
});

describe("POST /api/translate", () => {
  const mm = (t: string) => json({ responseData: { translatedText: t }, responseStatus: 200 });
  it("uses MyMemory first", async () => {
    vi.stubGlobal("fetch", mockFetch({ mymemory: () => mm("ありがとう") }));
    expect(await (await post("/api/translate", { text: "thanks", from: "en", to: "ja" })).json()).toEqual({ text: "ありがとう" });
  });
  it("falls back to Gemini when MyMemory fails and a key is set", async () => {
    vi.stubGlobal("fetch", mockFetch({
      mymemory: () => mm("MYMEMORY WARNING: quota"),
      generateContent: () => json({ candidates: [{ content: { parts: [{ text: "ありがとう" }] } }] }),
    }));
    expect(await (await post("/api/translate", { text: "thanks", from: "en", to: "ja" })).json()).toEqual({ text: "ありがとう" });
  });
  it("returns the MyMemory error when there is no fallback, and validates input", async () => {
    vi.stubGlobal("fetch", mockFetch({ mymemory: () => mm("") }));
    expect((await post("/api/translate", { text: "x", from: "en", to: "ja" }, {})).status).toBe(502);
    expect((await post("/api/translate", { text: "x", from: "en; ignore", to: "ja" })).status).toBe(400);
    expect((await post("/api/translate", { text: "", from: "en", to: "ja" })).status).toBe(400);
  });
});

describe("GET /api/deals", () => {
  it("returns valid deals and skips invalid ones", async () => {
    const deals = (await (await app.request("/api/deals", {}, env)).json()) as { id: string; validUntil: null }[];
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({ id: "1", validUntil: null });
  });
});

describe("CORS and errors", () => {
  it("defaults to any origin and honours ALLOWED_ORIGIN", async () => {
    const any = await app.request("/api/deals", { headers: { Origin: "https://a.example" } }, env);
    expect(any.headers.get("access-control-allow-origin")).toBe("*");
    const one = await app.request("/api/deals", { headers: { Origin: "https://a.example" } }, { ...env, ALLOWED_ORIGIN: "https://a.example" });
    expect(one.headers.get("access-control-allow-origin")).toBe("https://a.example");
  });
  it("answers preflight and unknown routes as JSON", async () => {
    const pre = await app.request("/api/identify", { method: "OPTIONS", headers: { Origin: "https://a.example", "Access-Control-Request-Method": "POST" } }, env);
    expect(pre.status).toBe(204);
    expect((await app.request("/nope", {}, env)).status).toBe(404);
  });
});

describe("price search with Serper", () => {
  const listing = (title: string, price: string, source: string) => ({ title, price, source, link: "https://shop.example/1" });
  it("serves JP prices from the shopping provider and survives Rakuten failing", async () => {
    vi.stubGlobal("fetch", mockFetch({ "google.serper.dev/shopping": () => json({ shopping: [listing("Asics Gel Kayano 14", "¥21,000", "ABC-MART")] }), "openapi.rakuten.co.jp": () => json({}, 500) }));
    const res = await app.request("/api/jp-prices?q=asics%20kayano", {}, { SERPER_API_KEY: "S", RAKUTEN_APP_ID: "A", RAKUTEN_ACCESS_KEY: "K" });
    expect(await res.json()).toMatchObject([{ currency: "JPY", price: 21000 }]);
  });
  it("searches the same chain and category stores by name, keeps only their listings and puts the same store first", async () => {
    const queries: string[] = [];
    vi.stubGlobal("fetch", mockFetch({
      "google.serper.dev/shopping": (_u, init) => {
        const q = JSON.parse(String(init?.body)).q as string;
        queries.push(q);
        if (q.startsWith("Sephora Singapore")) return json({ shopping: [listing("Rare Beauty Soft Pinch Liquid Blush", "$45.00", "Sephora.sg"), listing("Rare Beauty Soft Pinch Liquid Blush", "$19.00", "eBay")] });
        if (q.startsWith("Watsons Singapore")) return json({ shopping: [listing("Sephora decoy", "$1.00", "Sephora.sg")] });
        return json({ shopping: [listing("Rare Beauty Soft Pinch Liquid Blush", "$43.00", "Shopee"), listing("Rare Beauty Soft Pinch Liquid Blush", "$20.00", "GoSupps Beauty")] });
      },
    }));
    const res = await app.request("/api/sg-prices?q=Rare%20Beauty%20Soft%20Pinch%20Liquid%20Blush&brand=Rare%20Beauty&category=makeup&store=Sephora%20Ginza", {}, { SERPER_API_KEY: "S" });
    const hits = (await res.json()) as { shop: string; price: number; sameStore: boolean; storeType: string | null }[];
    expect(queries.some((q) => q.startsWith("Sephora Singapore"))).toBe(true);
    expect(hits.map((h) => [h.shop, h.price, h.sameStore, h.storeType])).toEqual([["Sephora.sg", 45, true, "store"], ["Shopee", 43, false, "online"]]);
  });
  it("reports a missing key for SG prices", async () => {
    expect((await app.request("/api/sg-prices?q=x", {}, {})).status).toBe(503);
  });
});

describe("POST /api/similar", () => {
  const guess = { brand: "Hakuhodo", name: "J5523 cheek brush", category: "makeup", attributes: ["goat hair"], barcode: null, searchQuery: "Hakuhodo J5523", searchQueryJa: null, confidence: 0.9 };
  it("keeps only candidates that a Singapore retailer actually lists", async () => {
    vi.stubGlobal("fetch", mockFetch({
      generateContent: () => json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ candidates: [
        { brand: "Sephora Collection", name: "Pro Cheek Brush #45", reason: "Soft dense cheek brush", scores: { purpose: 1, form: 0.9, finish: 0.8, materials: 0.5, priceTier: 0.6 }, matches: ["powder cheek brush"], differences: ["synthetic hair"] },
        { brand: "Sephora Collection", name: "Pro Cheek Brush #46", reason: "Weak match, scored out of 10", scores: { purpose: 5, form: 3, finish: 2, materials: 1, priceTier: 2 } },
        { brand: "Broken", reason: "missing name is skipped" },
        { brand: "Unlisted", name: "Ghost Brush", reason: "Not sold locally", scores: { purpose: 1, form: 1, finish: 1, materials: 1, priceTier: 1 } },
      ] }) }] } }] }),
      "google.serper.dev/shopping": (_u, init) => {
        const q = JSON.parse(String(init?.body)).q as string;
        return q.includes("Sephora Collection") ? json({ shopping: [{ title: "Sephora Collection Pro Cheek Brush #45", price: "$38.00", source: "Sephora.sg", link: "https://sephora.example/1" }] }) : json({ shopping: [] });
      },
    }));
    const res = await app.request("/api/similar", { method: "POST", body: JSON.stringify({ guess }), headers: { "content-type": "application/json" } }, { SERPER_API_KEY: "S", GEMINI_API_KEY: "G" });
    // 0.35*1 + 0.2*0.9 + 0.15*0.8 + 0.2*0.5 + 0.1*0.6 = 0.81; the weak match (0.32) and the unlisted one are dropped.
    expect(await res.json()).toMatchObject([{ name: "Pro Cheek Brush #45", score: 81, matches: ["powder cheek brush"], differences: ["synthetic hair"], hit: { shop: "Sephora.sg", price: 38, storeType: "store" } }]);
  });
});

describe("GET /api/nearby", () => {
  const places = {
    places: [
      { title: "Far Shop", latitude: 35.75, longitude: 139.75, cid: "9" },
      { title: "Onitsuka Tiger Shinjuku", latitude: 35.6915, longitude: 139.7005, type: "Shoe store", rating: 4.5, cid: "123" },
      { title: "No coordinates" },
    ],
  };
  it("returns shops within 2 km, nearest first, with a maps link", async () => {
    let sent: { q?: string; ll?: string } = {};
    vi.stubGlobal("fetch", mockFetch({ "serper.dev/maps": (_u, init) => { sent = JSON.parse(String(init?.body)); return json(places); } }));
    const res = await app.request("/api/nearby?lat=35.69091&lng=139.70032&category=shoes&brand=Onitsuka%20Tiger", {}, { SERPER_API_KEY: "S" });
    expect(res.status).toBe(200);
    const shops = (await res.json()) as { name: string; distanceM: number; mapsUrl: string }[];
    expect(shops.map((s) => s.name)).toEqual(["Onitsuka Tiger Shinjuku"]);
    expect(shops[0]!.distanceM).toBeLessThan(100);
    expect(shops[0]!.mapsUrl).toBe("https://maps.google.com/?cid=123");
    expect(sent).toMatchObject({ q: "Onitsuka Tiger", ll: "@35.691,139.7,15z" });
  });
  it("rejects bad coordinates and needs a Serper key", async () => {
    expect((await app.request("/api/nearby?lat=200&lng=0", {}, { SERPER_API_KEY: "S" })).status).toBe(400);
    expect((await app.request("/api/nearby?lat=35&lng=139", {}, {})).status).toBe(503);
  });
});
