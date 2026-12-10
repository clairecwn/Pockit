import { z } from "zod";
import { ProductProfile, type ProductGuess } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

/** Open Beauty / Food / Products Facts share one API shape; queried in this order. */
const SOURCES = [
  { host: "world.openbeautyfacts.org", kind: "beauty" },
  { host: "world.openfoodfacts.org", kind: "food" },
  { host: "world.openproductsfacts.org", kind: "other" },
] as const;

const Response_ = z.object({
  status: z.number(),
  product: z
    .object({
      product_name: z.string().optional(),
      brands: z.string().optional(),
      quantity: z.string().optional(),
      categories_tags: z.array(z.string()).optional(),
      ingredients_text: z.string().optional(),
    })
    .optional(),
});

/** First ingredients carry most of the formula; brackets and percentages are dropped. */
export function splitIngredients(text: string | undefined, max = 12): string[] {
  if (!text) return [];
  return text
    .replace(/\([^)]*\)|\[[^\]]*\]|\d+(\.\d+)?\s*%/g, "")
    .split(/[,;、，]/)
    .map((s) => s.replace(/^ingredients?\s*:\s*/i, "").trim())
    .filter((s) => s.length > 1)
    .slice(0, max);
}

const MAKEUP = /makeup|lipstick|mascara|foundation|eye-?shadow|eyeliner|nail-polish|blush/;

/** Returns null when no source knows the barcode or the sources fail; never throws. */
export async function lookupBarcode(barcode: string, f: Fetcher = defaultFetch): Promise<ProductGuess | null> {
  for (const { host, kind } of SOURCES) {
    const url = `https://${host}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,quantity,categories_tags,ingredients_text`;
    let body: z.infer<typeof Response_>;
    try {
      body = Response_.parse(await fetchJson(f, host, url, {}, 5000));
    } catch {
      continue;
    }
    const p = body.product;
    const name = p?.product_name?.trim();
    if (body.status !== 1 || !name) continue;
    const brand = p?.brands?.split(",")[0]?.trim() || null;
    const tags = (p?.categories_tags ?? []).join(" ");
    const category = kind === "beauty" ? (MAKEUP.test(tags) ? "makeup" : "skincare") : kind === "food" ? "food" : "other";
    return {
      brand,
      name,
      category,
      attributes: p?.quantity ? [p.quantity.trim()] : [],
      barcode,
      searchQuery: [brand, name].filter(Boolean).join(" "),
      searchQueryJa: null,
      confidence: 0.9,
      // Ingredients from the database are real label data, unlike model guesses.
      profile: ProductProfile.parse({ keyIngredients: splitIngredients(p?.ingredients_text) }),
      tagPriceYen: null,
    };
  }
  return null;
}
