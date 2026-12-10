import { describe, expect, it } from "vitest";
import type { PriceHit } from "@pockit/shared";
import { pickPackshot } from "../src/adapters/serper-images";
import { searchOutlets } from "../src/adapters/serper-maps";
import { englishJpHits, knownJpShop } from "../src/lib/jp-names";
import { json, mockFetch } from "./helpers";

const hit = (shop: string, title: string): PriceHit => ({
  title, price: 770, currency: "JPY", shop, url: "https://example.com/x", imageUrl: null, matchTier: "exact", storeType: null, sameStore: false,
});

describe("pickPackshot", () => {
  it("prefers a large square shop photo and skips social sites and odd shapes", () => {
    const url = pickPackshot([
      { imageUrl: "https://preview.redd.it/a.jpg", imageWidth: 1200, imageHeight: 1200, domain: "www.reddit.com" },
      { imageUrl: "https://cdn.example.com/wide.jpg", imageWidth: 1600, imageHeight: 600, domain: "example.com" },
      { imageUrl: "https://m.media-amazon.com/images/I/61S.jpg", imageWidth: 1500, imageHeight: 1500, domain: "www.amazon.sg" },
      { imageUrl: "https://cdn.tiny.com/t.jpg", imageWidth: 120, imageHeight: 120, domain: "tiny.com" },
    ]);
    expect(url).toBe("https://m.media-amazon.com/images/I/61S.jpg");
  });
  it("returns null when nothing qualifies", () => {
    expect(pickPackshot([{ imageUrl: "https://www.pinterest.com/p.jpg", imageWidth: 800, imageHeight: 800, domain: "pinterest.com" }])).toBeNull();
  });
});

describe("englishJpHits", () => {
  it("names known chains in English, marks walk-in chains, and batch-translates the rest", async () => {
    let asked: string[] = [];
    const out = await englishJpHits(
      [hit("Amazon公式サイト", "KOSE Softymo 230mL"), hit("マツモトキヨシ", "Softymo oil"), hit("グラムスキー薬局", "ソフティモ オイル")],
      async (t) => ((asked = t), t.map((x) => `EN:${x}`)),
    );
    expect(out.map((h) => h.shop)).toEqual(["Amazon Japan", "Matsumoto Kiyoshi", "EN:グラムスキー薬局"]);
    expect(out.map((h) => h.storeType)).toEqual(["online", "store", "online"]);
    expect(out[2]!.title).toBe("EN:ソフティモ オイル");
    expect(asked).toEqual(["グラムスキー薬局", "ソフティモ オイル"]);
  });
  it("keeps the Japanese text when translation fails", async () => {
    const out = await englishJpHits([hit("グラムスキー薬局", "x")], async () => { throw new Error("down"); });
    expect(out[0]!.shop).toBe("グラムスキー薬局");
  });
  it("knows marketplace sellers by their marketplace", () => {
    expect(knownJpShop("Yahoo!ショッピング - シャイニングストアNEXT")?.en).toBe("Yahoo! Shopping");
    expect(knownJpShop("楽天市場 - キュー バザール")?.en).toBe("Rakuten");
  });
});

describe("searchOutlets", () => {
  it("keeps Singapore branches of the chain only", async () => {
    const place = (title: string, address: string) => ({ title, address, latitude: 1.3, longitude: 103.8, cid: "1", website: "https://www.guardian.com.sg/" });
    const f = mockFetch({ "serper.dev/maps": () => json({ places: [place("Guardian", "Paradigm Mall, Johor Bahru, Malaysia"), place("Guardian", "68 Orchard Rd, Singapore 238839"), place("Watsons", "Orchard, Singapore")] }) });
    const out = await searchOutlets("K", { shop: "Guardian", country: "sg" }, f);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ address: "68 Orchard Rd, Singapore 238839", website: "https://www.guardian.com.sg/", distanceM: null });
  });
});

import { GeminiClient, GEMINI_FALLBACK, GEMINI_MODEL } from "../src/adapters/gemini";

describe("Gemini fallback", () => {
  it("switches to the lite model when the main one is rate limited", async () => {
    const seen: string[] = [];
    const f = (async (u: string) => {
      seen.push(u);
      return u.includes(`${GEMINI_MODEL}:`) ? json({}, 429) : json({ candidates: [{ content: { parts: [{ text: "hola" }] } }] });
    }) as unknown as typeof fetch;
    expect(await new GeminiClient("K", f).translate("hello", "en", "es")).toBe("hola");
    expect(seen.some((u) => u.includes(`${GEMINI_FALLBACK}:`))).toBe(true);
  });
});
