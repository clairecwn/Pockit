import type { Category } from "@pockit/shared";

export interface SgStore {
  name: string;
  /** Search URL with {q} replaced by the URL-encoded query. */
  searchUrl: string;
  categories: readonly Category[];
  /** Brand stores only: shown when the query matches this pattern. */
  brand?: RegExp;
}

const ALL: readonly Category[] = ["shoes", "clothing", "bags", "makeup", "skincare", "food", "electronics", "other"];

// URL patterns checked against the live sites on 2026-12-08 (HTTP 200, or 403 from bot protection on
// Watsons, Sephora, Carousell). Amazon.sg and Adidas.com.sg did not answer the check (503 / timeout);
// their patterns are the sites' well-known search URLs.
export const SG_STORES: readonly SgStore[] = [
  { name: "Shopee SG", searchUrl: "https://shopee.sg/search?keyword={q}", categories: ALL },
  { name: "Lazada SG", searchUrl: "https://www.lazada.sg/catalog/?q={q}", categories: ALL },
  { name: "Zalora SG", searchUrl: "https://www.zalora.sg/search?q={q}", categories: ["shoes", "clothing", "bags"] },
  { name: "Carousell SG (second-hand)", searchUrl: "https://www.carousell.sg/search/{q}", categories: ["shoes", "clothing", "bags", "electronics", "other"] },
  { name: "Sephora SG", searchUrl: "https://www.sephora.sg/search?q={q}", categories: ["makeup", "skincare"] },
  { name: "Watsons SG", searchUrl: "https://www.watsons.com.sg/search?text={q}", categories: ["makeup", "skincare", "food"] },
  { name: "Guardian SG", searchUrl: "https://guardian.com.sg/search?q={q}", categories: ["makeup", "skincare"] },
  { name: "FairPrice", searchUrl: "https://www.fairprice.com.sg/search?query={q}", categories: ["food"] },
  { name: "Amazon SG", searchUrl: "https://www.amazon.sg/s?k={q}", categories: ["electronics", "other"] },
  { name: "Nike SG", searchUrl: "https://www.nike.com/sg/w?q={q}", categories: ["shoes", "clothing", "bags"], brand: /\bnike\b/i },
  { name: "Adidas SG", searchUrl: "https://www.adidas.com.sg/search?q={q}", categories: ["shoes", "clothing", "bags"], brand: /\badidas\b/i },
];
