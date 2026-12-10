import { z } from "zod";

export const Category = z.enum(["shoes", "clothing", "bags", "makeup", "skincare", "food", "electronics", "other"]);
export type Category = z.infer<typeof Category>;

/** What the user is looking at. Produced by /api/identify or typed by hand. */
/** What the product is and is made of: read from the label where visible, otherwise inferred. Drives similar products. */
export const ProductProfile = z.object({
  purpose: z.string().nullable().default(null), // e.g. "adds a natural flush to cheeks"
  form: z.string().nullable().default(null), // e.g. "liquid blush", "round cheek brush", "running shoe"
  finish: z.string().nullable().default(null), // e.g. "dewy", "matte", "suede upper"
  materials: z.array(z.string()).default([]), // e.g. "goat hair", "leather", "nylon"
  keyIngredients: z.array(z.string()).default([]),
  claims: z.array(z.string()).default([]), // e.g. "12-hour wear", "fragrance-free"
  priceTier: z.enum(["budget", "mid", "premium", "luxury"]).nullable().default(null),
});
export type ProductProfile = z.infer<typeof ProductProfile>;

export const ProductGuess = z.object({
  brand: z.string().nullable(),
  name: z.string(),
  category: Category,
  attributes: z.array(z.string()).default([]), // colour, size, model no., shade
  barcode: z.string().nullable().default(null),
  searchQuery: z.string(), // best English query for price search
  searchQueryJa: z.string().nullable().default(null), // Japanese query for Rakuten
  confidence: z.number().min(0).max(1),
  profile: ProductProfile.default({}),
  tagPriceYen: z.number().positive().nullable().default(null), // read off the shelf tag or sticker, tax-included when shown
});
export type ProductGuess = z.infer<typeof ProductGuess>;

export const IdentifyRequest = z.object({
  imageBase64: z.string().optional(), // JPEG, no data: prefix, max ~1MB
  images: z.array(z.string()).max(4).optional(), // extra angles: back label, price tag
  text: z.string().optional(),
  barcode: z.string().optional(),
}).refine((v) => v.imageBase64 || v.images?.length || v.text || v.barcode, "one input required");
export type IdentifyRequest = z.infer<typeof IdentifyRequest>;

export const PriceHit = z.object({
  title: z.string(),
  price: z.number(), // in `currency`
  currency: z.string(), // ISO 4217
  shop: z.string(),
  url: z.string().url(),
  imageUrl: z.string().url().nullable(),
  matchTier: z.enum(["exact", "same-brand", "similar"]),
  storeType: z.enum(["store", "online"]).nullable().default(null), // store: chain with physical shops in that country
  sameStore: z.boolean().default(false), // same chain as the shop the user is standing in
  brandStore: z.boolean().optional(), // the brand's own shop (Apple for an AirTag)
});
export type PriceHit = z.infer<typeof PriceHit>;

/** A different product that does the same job, with a real local listing. */
export const SimilarItem = z.object({
  brand: z.string(),
  name: z.string(),
  reason: z.string(), // why it is comparable, in one sentence
  score: z.number().int().min(0).max(100), // weighted similarity, see similarityScore
  matches: z.array(z.string()).default([]), // properties it shares
  differences: z.array(z.string()).default([]), // properties that differ
  hit: PriceHit,
});
export type SimilarItem = z.infer<typeof SimilarItem>;

export const SimilarRequest = z.object({ guess: ProductGuess, store: z.string().max(80).optional() });
export type SimilarRequest = z.infer<typeof SimilarRequest>;

export const StoreLink = z.object({ store: z.string(), country: z.enum(["SG", "JP"]), url: z.string().url() });
export type StoreLink = z.infer<typeof StoreLink>;

export const FxRate = z.object({ from: z.string(), to: z.string(), rate: z.number(), asOf: z.string() });
export type FxRate = z.infer<typeof FxRate>;

export const TranslateRequest = z.object({ text: z.string().min(1).max(2000), from: z.string(), to: z.string() });
export const TranslateResponse = z.object({ text: z.string() });
export const TranscribeRequest = z.object({ audio: z.string().min(1).max(4_000_000), mime: z.string().max(60), lang: z.string().max(12) });
export const SpeakRequest = z.object({ text: z.string().min(1).max(600), lang: z.string().max(12) });
export const TranscribeResponse = z.object({ text: z.string() });
export const SpeakResponse = z.object({ wav: z.string(), mime: z.string().default("audio/wav") });

/** Where the user was, rounded to about 100 m so history never holds an exact position. */
export const Place = z.object({ area: z.string(), lat: z.number(), lng: z.number() });
export type Place = z.infer<typeof Place>;

export const NearbyQuery = z.object({
  lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180),
  category: Category.default("other"), brand: z.string().trim().max(80).optional(),
});
export const NearbyShop = z.object({
  name: z.string(), type: z.string().nullable(), address: z.string().nullable(),
  distanceM: z.number(), mapsUrl: z.string().url(), rating: z.number().nullable(),
  lat: z.number(), lng: z.number(), hoursToday: z.string().nullable().default(null), // e.g. "10 AM–10 PM" or "Open 24 hours"
  website: z.string().nullable().default(null), // for the shop's logo
});
export type NearbyShop = z.infer<typeof NearbyShop>;

/** Branches of one chain: in Singapore, or around you in Japan. */
export const OutletsQuery = z.object({
  shop: z.string().trim().min(1).max(80), country: z.enum(["sg", "jp"]),
  lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional(),
});
export const Outlet = NearbyShop.extend({ distanceM: z.number().nullable() });
export type Outlet = z.infer<typeof Outlet>;

export const ProductImage = z.object({ url: z.string().url().nullable() });

/** A product that costs clearly less in Japan than in Singapore, with real listings on both sides. */
export const BestBuy = z.object({
  name: z.string(), brand: z.string(), queryJa: z.string(), category: Category, imageUrl: z.string().url().nullable(),
  jpYen: z.number(), jpShop: z.string(), sgPrice: z.number(), sgShop: z.string(), savingPct: z.number(),
});
export type BestBuy = z.infer<typeof BestBuy>;

/** Local-only record of every comparison; exportable later as training data. */
export const ScanLog = z.object({
  id: z.string(), at: z.string(), guess: ProductGuess, jpPriceJpy: z.number().nullable(), homePrice: z.number().nullable(),
  store: z.string().nullable().default(null), place: Place.nullable().default(null),
  imageUrl: z.string().url().nullable().default(null), // product photo from a listing, nicer than the user's snapshot
  homeShop: z.string().nullable().default(null), // where the home price came from
  liked: z.boolean().default(false), // hearted: shows in the wishlist
  verdict: z.enum(["buy-in-japan", "buy-at-home", "close", "unknown"]), userCorrectedGuess: ProductGuess.nullable(),
});
export type ScanLog = z.infer<typeof ScanLog>;

/**
 * How the shelf price here sits against what the item sells for elsewhere in the country.
 * "typical" is the median listing; within +-5% of it counts as the usual price.
 */
export function priceHereVsElsewhere(hereYen: number, elsewhereYen: number[]) {
  const xs = elsewhereYen.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  const typical = xs.length % 2 ? xs[mid]! : Math.round((xs[mid - 1]! + xs[mid]!) / 2);
  const lowest = xs[0]!;
  const diff = hereYen - typical;
  const position = Math.abs(diff) <= typical * 0.05 ? "usual" : diff > 0 ? "above" : "below";
  return { typical, lowest, diff, position: position as "usual" | "above" | "below", count: xs.length };
}

/** Verdict maths lives here so web and api agree. Both prices in the home currency. */
export function computeVerdict(opts: { jpPrice: number; homePrice: number; taxFreeRate: number; closeBand?: number }) {
  const effectiveJpPrice = opts.jpPrice / (1 + opts.taxFreeRate); // tag price is tax-inclusive; taxFreeRate is the consumption tax refunded (0 if not tax-free)
  const saving = opts.homePrice - effectiveJpPrice;
  const band = opts.closeBand ?? 0.05;
  const verdict = Math.abs(saving) <= opts.homePrice * band ? "close" : saving > 0 ? "buy-in-japan" : "buy-at-home";
  return { effectiveJpPrice, saving, verdict } as const;
}

export const ENDPOINTS = { identify: "/api/identify", jpPrices: "/api/jp-prices", sgPrices: "/api/sg-prices", similar: "/api/similar", sgLinks: "/api/sg-links", fx: "/api/fx", translate: "/api/translate", nearby: "/api/nearby", outlets: "/api/outlets", productImage: "/api/product-image", buys: "/api/buys", transcribe: "/api/transcribe", speak: "/api/speak" } as const;

/** Per-property similarity, each 0 to 1, as judged against the scanned product's profile. */
export const SimilarityScores = z.object({
  purpose: z.number().min(0).max(1),
  form: z.number().min(0).max(1),
  finish: z.number().min(0).max(1),
  materials: z.number().min(0).max(1), // materials for goods, ingredients for beauty and food
  priceTier: z.number().min(0).max(1),
});
export type SimilarityScores = z.infer<typeof SimilarityScores>;

/** Fixed weights: doing the same job matters most, price tier least. Sums to 1. */
export const SIMILARITY_WEIGHTS: SimilarityScores = { purpose: 0.35, form: 0.2, finish: 0.15, materials: 0.2, priceTier: 0.1 };

export function similarityScore(s: SimilarityScores): number {
  const total = (Object.keys(SIMILARITY_WEIGHTS) as (keyof SimilarityScores)[]).reduce((sum, k) => sum + SIMILARITY_WEIGHTS[k] * s[k], 0);
  return Math.round(total * 100);
}
