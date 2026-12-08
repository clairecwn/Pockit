import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { getRate } from "./fx";
import { cacheFx, resetDbForTests } from "./db";

beforeEach(resetDbForTests);
const rate = { from: "JPY", to: "SGD", rate: 0.0089, asOf: "2026-12-12" };

describe("getRate", () => {
  it("uses and caches the live rate", async () => {
    const r = await getRate({ fx: async () => rate }, "JPY", "SGD");
    expect(r).toEqual({ rate, stale: false });
    const offline = await getRate({ fx: async () => { throw new Error("offline"); } }, "JPY", "SGD");
    expect(offline).toEqual({ rate, stale: true });
  });
  it("returns null with no network and no cache", async () => {
    expect(await getRate({ fx: async () => { throw new Error("x"); } }, "JPY", "USD")).toBeNull();
  });
  it("identity pair needs no network", async () => {
    expect((await getRate({ fx: async () => { throw new Error("x"); } }, "JPY", "JPY"))?.rate.rate).toBe(1);
  });
  it("prefers live over a stale cache", async () => {
    await cacheFx({ ...rate, rate: 0.001 });
    expect((await getRate({ fx: async () => rate }, "JPY", "SGD"))?.rate.rate).toBe(0.0089);
  });
});
