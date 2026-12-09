import { describe, expect, it } from "vitest";
import { lookupBarcode } from "../src/adapters/open-facts";
import { GeminiClient, GEMINI_MODEL } from "../src/adapters/gemini";
import { searchRakuten } from "../src/adapters/rakuten";
import { searchYahoo } from "../src/adapters/yahoo";
import { matchTier } from "../src/lib/match";
import { fetchRate } from "../src/adapters/frankfurter";
import { translateMyMemory } from "../src/adapters/my-memory";
import { json, mockFetch } from "./helpers";

const geminiReply = (obj: unknown) => json({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });
const guess = {
  brand: "Asics", name: "Gel-Kayano 14", category: "shoes", attributes: ["white"], barcode: null,
  searchQuery: "Asics Gel-Kayano 14", searchQueryJa: "アシックス ゲルカヤノ 14", confidence: 0.8,
};

describe("openFacts", () => {
  it("falls through sources until one knows the barcode", async () => {
    const f = mockFetch({
      "openbeautyfacts": () => json({ status: 0 }),
      "openfoodfacts": () => json({ status: 1, product: { product_name: "Nutella", brands: "Ferrero, Nutella", quantity: "400 g" } }),
    });
    expect(await lookupBarcode("3017620422003", f)).toMatchObject({
      brand: "Ferrero", name: "Nutella", category: "food", attributes: ["400 g"], barcode: "3017620422003", searchQuery: "Ferrero Nutella",
    });
  });
  it("classifies beauty products and tolerates failing sources", async () => {
    const f = mockFetch({
      "openbeautyfacts": () => json({ status: 1, product: { product_name: "Lip", brands: "X", categories_tags: ["en:lipsticks"] } }),
    });
    expect((await lookupBarcode("12345678", f))?.category).toBe("makeup");
    const down = mockFetch({ "openbeautyfacts": () => json({}, 500), "openfoodfacts": () => json({}, 500), "openproductsfacts": () => json({ status: 0 }) });
    expect(await lookupBarcode("12345678", down)).toBeNull();
  });
});

describe("GeminiClient", () => {
  it("sends the key in a header, the image inline, and validates the output", async () => {
    let seen: RequestInit | undefined;
    let seenUrl = "";
    const f = mockFetch({ "generateContent": (u, init) => ((seenUrl = u), (seen = init), geminiReply(guess)) });
    const out = await new GeminiClient("KEY", f).identify({ imageBase64: "AAAA", text: "shoe" });
    expect(out.searchQueryJa).toBe("アシックス ゲルカヤノ 14");
    expect(seenUrl).toContain(GEMINI_MODEL);
    expect(seenUrl).not.toContain("KEY");
    expect((seen?.headers as Record<string, string>)["x-goog-api-key"]).toBe("KEY");
    expect(String(seen?.body)).toContain('"inlineData"');
  });
  it("rejects output that is not a valid ProductGuess", async () => {
    const f = mockFetch({ "generateContent": () => geminiReply({ name: "x" }) });
    await expect(new GeminiClient("K", f).identify({ text: "x" })).rejects.toMatchObject({ code: "invalid_model_output" });
  });
  it("strips code fences and translates", async () => {
    const fenced = json({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(guess) + "\n```" }] } }] });
    expect((await new GeminiClient("K", mockFetch({ generateContent: () => fenced })).identify({ text: "x" })).name).toBe("Gel-Kayano 14");
    const t = json({ candidates: [{ content: { parts: [{ text: " こんにちは \n" }] } }] });
    expect(await new GeminiClient("K", mockFetch({ generateContent: () => t })).translate("hello", "en", "ja")).toBe("こんにちは");
  });
});

describe("rakuten", () => {
  const item = (name: string, price: number, extra = {}) => ({ itemName: name, itemPrice: price, itemUrl: "https://item.rakuten.co.jp/s/1", shopName: "Shop", mediumImageUrls: ["https://img.example/a.jpg"], ...extra });
  it("maps items to JPY PriceHits, tiers and sorts them", async () => {
    let url = "";
    let headers: Record<string, string> = {};
    const f = mockFetch({
      "openapi.rakuten.co.jp": (u, init) => {
        url = u;
        headers = init?.headers as Record<string, string>;
        return json({ Items: [item("ASICS ケース", 500), item("アシックス ゲルカヤノ 14 ホワイト", 20000), { Item: item("アシックス スニーカー", 9000, { mediumImageUrls: [{ imageUrl: "not a url" }] }) }, { bad: true }] });
      },
    });
    const hits = await searchRakuten({ appId: "APP", accessKey: "AK", referer: "https://pockit.example" }, { keyword: "アシックス ゲルカヤノ 14", matchQueries: ["Asics Gel Kayano", "アシックス ゲルカヤノ 14"], brand: "アシックス" }, f);
    expect(hits.map((h) => [h.matchTier, h.price])).toEqual([["exact", 20000], ["same-brand", 9000], ["similar", 500]]);
    expect(hits[0]).toMatchObject({ currency: "JPY", imageUrl: "https://img.example/a.jpg" });
    expect(hits[1]?.imageUrl).toBeNull();
    expect(url).toContain("applicationId=APP");
    expect(url).toContain("accessKey=AK");
    expect(headers.Referer).toBe("https://pockit.example");
  });
  it("matchTier compares tokens", () => {
    expect(matchTier("Nike Air Max 90", ["nike air max"], "nike")).toBe("exact");
    expect(matchTier("Nike socks", ["nike air max"], "Nike")).toBe("same-brand");
    expect(matchTier("Puma socks", ["nike air max"], "Nike")).toBe("similar");
  });
});

describe("frankfurter", () => {
  it("returns an FxRate", async () => {
    const f = mockFetch({ "api.frankfurter.dev/v2/rate/JPY/SGD": () => json({ date: "2026-12-08", base: "JPY", quote: "SGD", rate: 0.0080529 }) });
    expect(await fetchRate("JPY", "SGD", f)).toEqual({ from: "JPY", to: "SGD", rate: 0.0080529, asOf: "2026-12-08" });
  });
});

describe("myMemory", () => {
  const reply = (t: string, extra = {}) => json({ responseData: { translatedText: t }, responseStatus: 200, quotaFinished: false, ...extra });
  it("translates", async () => {
    const f = mockFetch({ "mymemory": (u) => (expect(u).toContain("langpair=en%7Cja"), reply("こんにちは")) });
    expect(await translateMyMemory("hello", "en", "ja", f)).toBe("こんにちは");
  });
  it("rejects quota warnings, empty results and long text", async () => {
    await expect(translateMyMemory("hi", "en", "ja", mockFetch({ mymemory: () => reply("MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS") }))).rejects.toMatchObject({ status: 502 });
    await expect(translateMyMemory("hi", "en", "ja", mockFetch({ mymemory: () => reply("") }))).rejects.toMatchObject({ status: 502 });
    await expect(translateMyMemory("a".repeat(501), "en", "ja", mockFetch({}))).rejects.toMatchObject({ status: 413 });
  });
});

describe("yahoo", () => {
  it("maps hits to JPY PriceHits and tiers them", async () => {
    let url = "";
    const f = mockFetch({
      "shopping.yahooapis.jp": (u) => {
        url = u;
        return json({ hits: [
          { name: "アシックス ゲルカヤノ 14 ホワイト", price: 21000, url: "https://store.shopping.yahoo.co.jp/s/1.html", seller: { name: "Shop" }, image: { medium: "https://img.example/a.jpg" } },
          { name: "ケース", price: 500, url: "https://store.shopping.yahoo.co.jp/s/2.html" },
          { bad: true },
        ] });
      },
    });
    const hits = await searchYahoo("APP", { keyword: "アシックス ゲルカヤノ 14", matchQueries: ["アシックス ゲルカヤノ 14"], brand: "アシックス" }, f);
    expect(hits.map((h) => [h.matchTier, h.price, h.shop])).toEqual([["exact", 21000, "Shop"], ["similar", 500, "Yahoo! Shopping"]]);
    expect(hits[0]?.imageUrl).toBe("https://img.example/a.jpg");
    expect(url).toContain("appid=APP");
  });
});
