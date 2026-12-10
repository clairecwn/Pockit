import { describe, expect, it, vi } from "vitest";
import { cached, type CacheStore } from "../src/lib/cache";
import { fetchJson } from "../src/lib/http";
import { isJpRetail, isSgRetail } from "../src/lib/merchants";
import { splitIngredients } from "../src/adapters/open-facts";
import { similarityScore } from "@pockit/shared";
import { buildSgLinks } from "../src/lib/sg-links";
import { AppError } from "../src/lib/errors";
import { json } from "./helpers";

function memStore(): CacheStore {
  const m = new Map<string, string>();
  return {
    match: async (k) => (m.has(k) ? new Response(m.get(k)) : undefined),
    put: async (k, r) => void m.set(k, await r.text()),
  };
}

describe("cached", () => {
  it("serves fresh values without calling load again", async () => {
    const store = memStore();
    const load = vi.fn(async () => 1);
    await cached(store, "k", 60, load, () => 0);
    expect(await cached(store, "k", 60, load, () => 30_000)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("reloads when expired and falls back to the stale copy if load fails", async () => {
    const store = memStore();
    await cached(store, "k", 60, async () => "old", () => 0);
    expect(await cached(store, "k", 60, async () => "new", () => 61_000)).toBe("new");
    const fail = async () => {
      throw new Error("down");
    };
    expect(await cached(store, "k", 60, fail, () => 200_000)).toBe("new");
  });
  it("rethrows when there is nothing stale", async () => {
    await expect(cached(memStore(), "x", 60, async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
  });
  it("works without a store", async () => {
    expect(await cached(null, "k", 60, async () => 5)).toBe(5);
  });
});

describe("fetchJson", () => {
  it("retries a rate-limited call before giving up", async () => {
    let n = 0;
    const f = async () => (++n < 3 ? json({}, 429) : json({ ok: true }));
    expect(await fetchJson(f, "P", "https://x/", {}, 8000, [1, 1])).toEqual({ ok: true });
    expect(n).toBe(3);
  });
  it("maps timeouts, rate limits and http errors without leaking the URL", async () => {
    const timeout = vi.fn().mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" }));
    await expect(fetchJson(timeout, "P", "https://x/?key=SECRET")).rejects.toMatchObject({ status: 504 });
    await expect(fetchJson(async () => json({}, 429), "P", "https://x/?key=SECRET", {}, 8000, [])).rejects.toMatchObject({ status: 429 });
    const err = await fetchJson(async () => json({}, 500), "P", "https://x/?key=SECRET").catch((e: AppError) => e);
    expect(err).toMatchObject({ status: 502 });
    expect((err as AppError).message).not.toContain("SECRET");
    await expect(fetchJson(async () => new Response("nope"), "P", "https://x")).rejects.toMatchObject({ code: "upstream_invalid" });
  });
});

describe("buildSgLinks", () => {
  it("returns category stores with encoded queries", () => {
    const links = buildSgLinks("la mer cream", "skincare");
    expect(links.map((l) => l.store)).toEqual(expect.arrayContaining(["Sephora SG", "Watsons SG", "Shopee SG"]));
    expect(links.find((l) => l.store === "Shopee SG")?.url).toBe("https://shopee.sg/search?keyword=la%20mer%20cream");
    expect(links.every((l) => l.country === "SG")).toBe(true);
    expect(links.map((l) => l.store)).not.toContain("Zalora SG");
  });
  it("adds brand stores only for matching brands", () => {
    expect(buildSgLinks("Nike Pegasus 40", "shoes").map((l) => l.store)).toContain("Nike SG");
    expect(buildSgLinks("Asics Gel Kayano", "shoes").map((l) => l.store)).not.toContain("Nike SG");
  });
});

describe("merchant filters", () => {
  const h = (shop: string, title = "Canmake Cream Cheek 05") => ({ shop, title });
  it("keeps local Singapore retailers and drops resale and overseas sellers", () => {
    for (const ok of ["Lazada Singapore", "Shopee", "ZALORA Singapore", "Watsons Singapore", "Sephora.sg", "Guardian Health & Beauty", "Onitsuka Tiger SG", "Gain City Best Electric", "iShopChangi"]) expect(isSgRetail(h(ok)), ok).toBe(true);
    for (const no of ["StockX", "eBay - tiger-japan", "desertcart.com.sa", "farfetch.com", "wafuu.com", "snkrdunk.com/en", "HKairport Shop", "JapanesBeauty", "GoSupps Beauty"]) expect(isSgRetail(h(no)), no).toBe(false);
  });
  it("keeps Japanese shops but not flea markets, auctions or used listings", () => {
    for (const ok of ["コレクトストア - 正規取扱店", "ABC-MART", "Amazon.co.jp", "楽天市場"]) expect(isJpRetail(h(ok)), ok).toBe(true);
    for (const no of ["メルカリ", "Yahoo!オークション", "ラクマ", "セカンドストリート", "eBay"]) expect(isJpRetail(h(no)), no).toBe(false);
    expect(isJpRetail(h("ABC-MART", "【中古】アシックス ゲルカヤノ"))).toBe(false);
    expect(isSgRetail(h("Shopee", "Pre-owned Sony WH-1000XM5"))).toBe(false);
  });
});

describe("similarity formula", () => {
  it("weights purpose most and price tier least", () => {
    expect(similarityScore({ purpose: 1, form: 1, finish: 1, materials: 1, priceTier: 1 })).toBe(100);
    expect(similarityScore({ purpose: 1, form: 0, finish: 0, materials: 0, priceTier: 0 })).toBe(35);
    expect(similarityScore({ purpose: 0, form: 0, finish: 0, materials: 0, priceTier: 1 })).toBe(10);
  });
});

describe("splitIngredients", () => {
  it("keeps label order and drops percentages and notes", () => {
    expect(splitIngredients("Ingredients: Aqua (Water), Glycerin 5%, Dimethicone; Mica [CI 77019]")).toEqual(["Aqua", "Glycerin", "Dimethicone", "Mica"]);
    expect(splitIngredients(undefined)).toEqual([]);
  });
});

describe("nearby helpers", () => {
  it("measures distance and picks the query", async () => {
    const { distanceM, nearbyQuery } = await import("../src/adapters/serper-maps");
    expect(distanceM({ lat: 35.6909, lng: 139.7003 }, { lat: 35.6909, lng: 139.7003 })).toBe(0);
    expect(distanceM({ lat: 35.6909, lng: 139.7003 }, { lat: 35.7009, lng: 139.7003 })).toBeGreaterThan(1100);
    expect(nearbyQuery("makeup", "Canmake")).toBe("Canmake drugstore");
    expect(nearbyQuery("shoes", "Asics")).toBe("Asics");
    expect(nearbyQuery("food")).toBe("supermarket");
    const { hoursToday } = await import("../src/adapters/serper-maps");
    // 2026-12-13 20:00 UTC is Monday 05:00 in Japan
    expect(hoursToday({ Sunday: "Closed", Monday: "10\u202fAM–10\u202fPM" }, new Date("2026-12-13T20:00:00Z"))).toBe("10 AM–10 PM");
    expect(hoursToday(undefined)).toBeNull();
  });
});
