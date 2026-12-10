import type { PriceHit } from "@pockit/shared";
import { retailerFor } from "../data/sg-retailers";

// Resale, auction, flea-market and cross-border proxy sellers, or a listing that says it is not new.
const RESALE_SHOP =
  /mercari|メルカリ|ラクマ|rakuma|ヤフオク|オークション|フリマ|auction|ebay|stockx|snkrdunk|スニダン|goat\b|grailed|depop|vestiaire|carousell|buyee|zenmarket|wafuu|desertcart|2nd ?street|セカンドストリート|ブランディア|brandear|komehyo|コメ兵|trefac|bookoff|ブックオフ|novelship|kream/i;
const NOT_NEW_TITLE = /中古|used|pre-?owned|second ?hand|refurbished|再生品|vintage|ヴィンテージ|ジャンク|tester|テスター|sample/i;

const SG_MARKER = /\b(singapore|sg)\b|\.sg\b/i;

export const isResale = (h: Pick<PriceHit, "shop" | "title">): boolean => RESALE_SHOP.test(h.shop) || NOT_NEW_TITLE.test(h.title);

/** Japan: keep new-condition retail listings. */
// Shops named in Arabic, Persian, Hebrew or Cyrillic script are overseas sellers, not Japanese retailers.
const FOREIGN_SCRIPT = /[\u0590-\u08FF\u0400-\u04FF]/;
export const isJpRetail = (h: Pick<PriceHit, "shop" | "title">): boolean => !isResale(h) && !FOREIGN_SCRIPT.test(h.shop);

/** Singapore: keep new-condition listings from a known local retailer, or a seller that marks itself as Singapore. */
export const isSgRetail = (h: Pick<PriceHit, "shop" | "title">): boolean =>
  !isResale(h) && (retailerFor(h.shop) !== undefined || SG_MARKER.test(h.shop));

/** Filter to retail listings and, for Singapore, tag whether the seller has physical shops. */
export function keepRetail(country: "jp" | "sg", hits: PriceHit[]): PriceHit[] {
  if (country === "jp") return hits.filter(isJpRetail);
  return hits.filter(isSgRetail).map((h) => ({ ...h, storeType: retailerFor(h.shop)?.kind ?? null }));
}
