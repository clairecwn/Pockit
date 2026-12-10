import { describe, expect, it, vi } from "vitest";
import { ApiError, createApi, describeError } from "./api";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const guess = { brand: null, name: "Soap", category: "other", attributes: [], barcode: null, searchQuery: "soap", searchQueryJa: null, confidence: 0.5 };

describe("api client", () => {
  it("POSTs identify and validates the response", async () => {
    const f = vi.fn(async () => json(guess));
    const api = createApi({ baseUrl: "http://x", fetchImpl: f as unknown as typeof fetch });
    expect((await api.identify({ text: "soap" })).name).toBe("Soap");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://x/api/identify");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ text: "soap" });
  });
  it("sends query params and skips empty ones", async () => {
    const f = vi.fn(async () => json([]));
    const api = createApi({ baseUrl: "http://x", fetchImpl: f as unknown as typeof fetch });
    await api.jpPrices({ query: "soap", queryJa: null, brand: "Nike" });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("http://x/api/jp-prices?q=soap&brand=Nike");
  });
  it("maps network failure to offline", async () => {
    const api = createApi({ baseUrl: "", fetchImpl: (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch });
    await expect(api.fx("JPY", "SGD")).rejects.toMatchObject({ kind: "offline" });
  });
  it("maps HTTP errors and bad shapes", async () => {
    const bad = createApi({ baseUrl: "", fetchImpl: (async () => json({ nope: 1 })) as typeof fetch });
    await expect(bad.fx("JPY", "SGD")).rejects.toMatchObject({ kind: "bad-response" });
    const http = createApi({ baseUrl: "", fetchImpl: (async () => json({}, 503)) as typeof fetch });
    await expect(http.buysCount()).rejects.toMatchObject({ kind: "http", status: 503 });
  });
  it("surfaces the server's error message", async () => {
    const api = createApi({ baseUrl: "", fetchImpl: (async () => json({ error: { code: "x", message: "Rakuten not configured" } }, 503)) as typeof fetch });
    await expect(api.buysCount()).rejects.toThrow("Rakuten not configured (503)");
  });
  it("times out slow servers", async () => {
    const slow = ((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener("abort", () => rej(new DOMException("a", "AbortError"))))) as unknown as typeof fetch;
    const api = createApi({ baseUrl: "", fetchImpl: slow, timeoutMs: 10 });
    await expect(api.fx("JPY", "SGD")).rejects.toMatchObject({ kind: "timeout" });
  });
  it("describes errors for humans", () => {
    expect(describeError(new ApiError("offline", "x"))).toBe("No connection.");
  });
});
