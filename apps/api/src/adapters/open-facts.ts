import { z } from "zod";
import type { ProductGuess } from "@pockit/shared";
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
    })
    .optional(),
});

const MAKEUP = /makeup|lipstick|mascara|foundation|eye-?shadow|eyeliner|nail-polish|blush/;

/** Returns null when no source knows the barcode or the sources fail; never throws. */
export async function lookupBarcode(barcode: string, f: Fetcher = defaultFetch): Promise<ProductGuess | null> {
  for (const { host, kind } of SOURCES) {
    const url = `https://${host}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,quantity,categories_tags`;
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
    };
  }
  return null;
}
