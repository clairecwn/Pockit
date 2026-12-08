import { describe, expect, it, vi } from "vitest";
import { cached, type CacheStore } from "../src/lib/cache";
import { fetchJson } from "../src/lib/http";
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
  it("maps timeouts, rate limits and http errors without leaking the URL", async () => {
    const timeout = vi.fn().mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" }));
    await expect(fetchJson(timeout, "P", "https://x/?key=SECRET")).rejects.toMatchObject({ status: 504 });
    await expect(fetchJson(async () => json({}, 429), "P", "https://x/?key=SECRET")).rejects.toMatchObject({ status: 429 });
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
