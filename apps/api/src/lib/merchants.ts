import type { PriceHit } from "@pockit/shared";

// Resale, auction, flea-market and cross-border proxy sources: not a price a shopper can walk into a shop and pay.
const RESALE =
  /mercari|メルカリ|ラクマ|rakuma|ヤフオク|オークション|フリマ|auction|ebay|stockx|snkrdunk|スニダン|goat\b|grailed|depop|vestiaire|carousell|buyee|zenmarket|wafuu|desertcart|2nd ?street|セカンドストリート|ブランディア|brandear|komehyo|コメ兵|trefac|bookoff|ブックオフ|中古|used|pre-?owned|vintage|ヴィンテージ|refurbished/i;

// Stores a Singapore shopper can actually walk into or order from locally.
const SG_LOCAL =
  /\b(singapore|sg)\b|\.sg\b|lazada|lazmall|shopee|zalora|watsons|guardian|sephora|courts|harvey norman|challenger|best denki|gain city|ishopchangi|changi|fairprice|ntuc|uniqlo|cotton on|charles & keith|pedro|decathlon|nike|adidas|puma|new balance|asics|onitsuka|salomon|apple|samsung|sony|robinsons|tangs|isetan|takashimaya|aeon|don don donki|donki|jd sports|foot locker|sports direct|love,? bonito|muji|ikea|kinokuniya|sasa|beautyfeel|innisfree|laneige|olive young|amazon\.sg|amazon singapore/i;

/** Japan: keep every shop except resale and cross-border proxies. */
export const isJpRetail = (shop: string): boolean => !RESALE.test(shop);

/** Singapore: keep only recognised local retailers, and never resale. */
export const isSgRetail = (shop: string): boolean => SG_LOCAL.test(shop) && !RESALE.test(shop);

export const keepRetail = (country: "jp" | "sg", hits: PriceHit[]): PriceHit[] =>
  hits.filter((h) => (country === "sg" ? isSgRetail(h.shop) : isJpRetail(h.shop)));
