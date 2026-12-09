import type { Category } from "@pockit/shared";

export interface Retailer {
  name: string;
  /** Matches the merchant name Google Shopping reports. */
  match: RegExp;
  /** Prefix used in a store-targeted search, e.g. "Sephora Singapore". */
  query: string;
  /** store: has physical shops in Singapore (online price is usually the shelf price); online: web only. */
  kind: "store" | "online";
  categories: Category[] | "all";
  /** The same chain's name as it appears in Japan, for "same store" comparisons. */
  jp?: RegExp;
}

// Singapore retailers a shopper can walk into or order from locally. Add to this list rather than loosening the filter.
export const SG_RETAILERS: Retailer[] = [
  { name: "Sephora", match: /sephora/i, query: "Sephora Singapore", kind: "store", categories: ["makeup", "skincare"], jp: /sephora|セフォラ/i },
  { name: "Watsons", match: /watsons/i, query: "Watsons Singapore", kind: "store", categories: ["makeup", "skincare", "food"] },
  { name: "Guardian", match: /guardian/i, query: "Guardian Singapore", kind: "store", categories: ["makeup", "skincare"] },
  { name: "Don Don Donki", match: /don don donki|donki/i, query: "Don Don Donki Singapore", kind: "store", categories: "all", jp: /ドン・?キホーテ|don ?quijote|donki/i },
  { name: "Uniqlo", match: /uniqlo/i, query: "Uniqlo Singapore", kind: "store", categories: ["clothing", "bags"], jp: /uniqlo|ユニクロ/i },
  { name: "GU", match: /^gu\b/i, query: "GU Singapore", kind: "store", categories: ["clothing", "shoes", "bags"], jp: /^gu\b|ジーユー/i },
  { name: "Muji", match: /muji|無印/i, query: "Muji Singapore", kind: "store", categories: "all", jp: /muji|無印/i },
  { name: "Onitsuka Tiger", match: /onitsuka/i, query: "Onitsuka Tiger Singapore", kind: "store", categories: ["shoes", "bags", "clothing"], jp: /onitsuka|オニツカ/i },
  { name: "ASICS", match: /\basics\b/i, query: "ASICS Singapore", kind: "store", categories: ["shoes", "clothing"], jp: /asics|アシックス/i },
  { name: "Nike", match: /\bnike\b/i, query: "Nike Singapore", kind: "store", categories: ["shoes", "clothing", "bags"], jp: /nike|ナイキ/i },
  { name: "adidas", match: /adidas/i, query: "adidas Singapore", kind: "store", categories: ["shoes", "clothing", "bags"], jp: /adidas|アディダス/i },
  { name: "New Balance", match: /new balance/i, query: "New Balance Singapore", kind: "store", categories: ["shoes"], jp: /new balance|ニューバランス/i },
  { name: "Salomon", match: /salomon/i, query: "Salomon Singapore", kind: "store", categories: ["shoes", "bags"], jp: /salomon|サロモン/i },
  { name: "JD Sports", match: /jd sports/i, query: "JD Sports Singapore", kind: "store", categories: ["shoes", "clothing"] },
  { name: "Foot Locker", match: /foot locker/i, query: "Foot Locker Singapore", kind: "store", categories: ["shoes"] },
  { name: "Decathlon", match: /decathlon/i, query: "Decathlon Singapore", kind: "store", categories: ["shoes", "clothing", "bags"] },
  { name: "Charles & Keith", match: /charles ?& ?keith/i, query: "Charles & Keith Singapore", kind: "store", categories: ["shoes", "bags"] },
  { name: "Pedro", match: /\bpedro\b/i, query: "Pedro Singapore", kind: "store", categories: ["shoes", "bags"] },
  { name: "Love, Bonito", match: /love,? bonito/i, query: "Love Bonito Singapore", kind: "store", categories: ["clothing", "bags"] },
  { name: "Cotton On", match: /cotton on/i, query: "Cotton On Singapore", kind: "store", categories: ["clothing"] },
  { name: "Zara", match: /\bzara\b/i, query: "Zara Singapore", kind: "store", categories: ["clothing", "shoes", "bags"], jp: /zara|ザラ/i },
  { name: "H&M", match: /h&m/i, query: "H&M Singapore", kind: "store", categories: ["clothing"], jp: /h&m/i },
  { name: "Isetan", match: /isetan/i, query: "Isetan Singapore", kind: "store", categories: "all", jp: /isetan|伊勢丹/i },
  { name: "Takashimaya", match: /takashimaya/i, query: "Takashimaya Singapore", kind: "store", categories: "all", jp: /takashimaya|髙島屋|高島屋/i },
  { name: "Tangs", match: /tangs/i, query: "Tangs Singapore", kind: "store", categories: "all" },
  { name: "Challenger", match: /challenger/i, query: "Challenger Singapore", kind: "store", categories: ["electronics"] },
  { name: "Courts", match: /courts/i, query: "Courts Singapore", kind: "store", categories: ["electronics"] },
  { name: "Harvey Norman", match: /harvey norman/i, query: "Harvey Norman Singapore", kind: "store", categories: ["electronics"] },
  { name: "Gain City", match: /gain city/i, query: "Gain City Singapore", kind: "store", categories: ["electronics"] },
  { name: "Best Denki", match: /best denki/i, query: "Best Denki Singapore", kind: "store", categories: ["electronics"] },
  { name: "Apple", match: /^apple\b/i, query: "Apple Singapore", kind: "store", categories: ["electronics"], jp: /apple/i },
  { name: "FairPrice", match: /fairprice|ntuc/i, query: "FairPrice", kind: "store", categories: ["food"] },
  { name: "Kinokuniya", match: /kinokuniya/i, query: "Kinokuniya Singapore", kind: "store", categories: ["other"], jp: /kinokuniya|紀伊國屋/i },
  { name: "iShopChangi", match: /ishopchangi/i, query: "iShopChangi", kind: "online", categories: "all" },
  { name: "ZALORA", match: /zalora/i, query: "ZALORA Singapore", kind: "online", categories: ["shoes", "clothing", "bags", "makeup", "skincare"] },
  { name: "Lazada", match: /lazada|lazmall/i, query: "Lazada Singapore", kind: "online", categories: "all" },
  { name: "Shopee", match: /shopee/i, query: "Shopee Singapore", kind: "online", categories: "all" },
  { name: "Amazon.sg", match: /amazon\.sg|amazon singapore/i, query: "Amazon.sg", kind: "online", categories: "all" },
];

export const retailerFor = (shop: string): Retailer | undefined => SG_RETAILERS.find((r) => r.match.test(shop));

/** Retailers to search directly for a category: physical chains first, at most `limit`. */
export function retailersFor(category: Category, limit: number): Retailer[] {
  return SG_RETAILERS.filter((r) => r.categories === "all" ? false : r.categories.includes(category))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "store" ? -1 : 1))
    .slice(0, limit);
}

/** The Singapore branch of the chain the user is standing in, if there is one. */
export const sameChain = (jpStore: string | undefined): Retailer | undefined =>
  jpStore ? SG_RETAILERS.find((r) => r.jp?.test(jpStore) || r.match.test(jpStore)) : undefined;
