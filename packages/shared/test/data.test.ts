import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Category } from "../src/index";
import brands from "../../../data/catalog/brands.json";

const Country = z.string().regex(/^[A-Z]{2}$/);
const BrandsFile = z.object({
  version: z.number(),
  note: z.string(),
  brands: z.array(
    z.object({ name: z.string().min(1), category: Category, origin: Country, segment: z.string().min(1), usuallyCheaperIn: Country.optional() }).strict(),
  ),
});

describe("data/catalog/brands.json", () => {
  it("matches the brand list shape with shared categories and unique names", () => {
    const parsed = BrandsFile.parse(brands);
    const names = parsed.brands.map((b) => b.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("priceHereVsElsewhere", async () => {
  const { priceHereVsElsewhere } = await import("../src/index");
  it("compares the shelf price with the median elsewhere", () => {
    expect(priceHereVsElsewhere(1100, [880, 638, 880, 1780])).toEqual({ typical: 880, lowest: 638, diff: 220, position: "above", count: 4 });
    expect(priceHereVsElsewhere(900, [880, 880, 900])?.position).toBe("usual");
    expect(priceHereVsElsewhere(500, [880])?.position).toBe("below");
    expect(priceHereVsElsewhere(500, [])).toBeNull();
  });
});
