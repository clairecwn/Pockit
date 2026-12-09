import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { ScanLog } from "@pockit/shared";
import { cacheFx, exportScansJson, getCachedFx, getHomePrice, listScans, listSightings, productKey, putScan, resetDbForTests, saveHomePrice } from "./db";
import { manualGuess } from "./compare";

const log = (id: string, at: string): ScanLog => ({ id, at, guess: manualGuess("Soap"), jpPriceJpy: 500, homePrice: 6, verdict: "buy-in-japan", userCorrectedGuess: null, store: null, place: null, imageUrl: null, homeShop: null, liked: false });

beforeEach(resetDbForTests);

describe("db", () => {
  it("stores scans newest first and upserts by id", async () => {
    await putScan(log("a", "2026-12-13T01:00:00Z"));
    await putScan(log("b", "2026-12-13T02:00:00Z"));
    await putScan({ ...log("a", "2026-12-13T01:00:00Z"), jpPriceJpy: 450 });
    const all = await listScans();
    expect(all.map((s) => s.id)).toEqual(["b", "a"]);
    expect(all[1].jpPriceJpy).toBe(450);
  });
  it("exports valid JSON including scans", async () => {
    await putScan(log("a", "2026-12-13T01:00:00Z"));
    const parsed = JSON.parse(await exportScansJson());
    expect(parsed.app).toBe("pockit");
    expect(parsed.scans).toHaveLength(1);
  });
  it("saves home prices per product, keyed by barcode first", async () => {
    const g = { ...manualGuess("Soap"), barcode: "4901" };
    await saveHomePrice(g, 6.5, "SGD");
    expect((await getHomePrice(g))?.amount).toBe(6.5);
    expect(await getHomePrice(manualGuess("Soap"))).toBeUndefined();
    expect(productKey({ brand: "Nike ", name: "Air  Max", barcode: null })).toBe(productKey({ brand: "nike", name: "air max", barcode: null }));
  });
  it("caches fx rates by pair", async () => {
    await cacheFx({ from: "JPY", to: "SGD", rate: 0.009, asOf: "2026-12-12" });
    expect((await getCachedFx("JPY", "SGD"))?.rate).toBe(0.009);
    expect(await getCachedFx("JPY", "USD")).toBeUndefined();
  });
  it("lists earlier shelf prices for the same product", async () => {
    await putScan({ ...log("a", "2026-12-13T01:00:00Z"), store: "Matsukiyo", place: { area: "Ginza, Tokyo", lat: 35.671, lng: 139.765 } });
    await putScan({ ...log("b", "2026-12-14T01:00:00Z"), jpPriceJpy: null });
    await putScan({ ...log("c", "2026-12-15T01:00:00Z"), guess: manualGuess("Shampoo") });
    expect(await listSightings(manualGuess("Soap"), "z")).toEqual([{ yen: 500, store: "Matsukiyo", area: "Ginza, Tokyo", at: "2026-12-13T01:00:00Z" }]);
    expect(await listSightings(manualGuess("Soap"), "a")).toEqual([]);
  });
});
