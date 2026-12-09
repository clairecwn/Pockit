import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Category, Deal } from "../src/index";
import deals from "../../../data/deals.json";
import brands from "../../../data/catalog/brands.json";

const Country = z.string().regex(/^[A-Z]{2}$/);
const BrandsFile = z.object({
  version: z.number(),
  note: z.string(),
  brands: z.array(
    z.object({ name: z.string().min(1), category: Category, origin: Country, segment: z.string().min(1), usuallyCheaperIn: Country.optional() }).strict(),
  ),
});

describe("data/deals.json", () => {
  it("every entry matches the Deal schema and ids are unique", () => {
    const parsed = z.array(Deal).parse(deals);
    expect(new Set(parsed.map((d) => d.id)).size).toBe(parsed.length);
  });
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
