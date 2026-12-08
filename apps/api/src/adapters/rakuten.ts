import { z } from "zod";
import { PriceHit } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

const ENDPOINT = "https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20220601";

export interface RakutenCreds {
  appId: string;
  accessKey: string;
  /** Website registered for the app; sent as Referer when set. */
  referer?: string;
}

const Image = z.union([z.string(), z.object({ imageUrl: z.string() })]);
const Item = z.object({
  itemName: z.string(),
  itemPrice: z.number(),
  itemUrl: z.string(),
  shopName: z.string(),
  mediumImageUrls: z.array(Image).optional(),
});
// formatVersion=2 returns flat items; older shapes wrap each item as { Item: {...} }.
const Reply = z.object({
  Items: z.array(z.unknown()),
});

const tokenize = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1);

/**
 * exact: nearly all tokens of one query (English or Japanese) appear in the title;
 * same-brand: brand appears in the title; otherwise similar.
 */
export function matchTier(title: string, queries: string[], brand: string | null): PriceHit["matchTier"] {
  const t = title.toLowerCase();
  for (const query of queries) {
    const tokens = [...new Set(tokenize(query))];
    if (tokens.length > 0 && tokens.filter((k) => t.includes(k)).length / tokens.length >= 0.75) return "exact";
  }
  const b = brand?.toLowerCase().trim();
  return b && t.includes(b) ? "same-brand" : "similar";
}

const ORDER = { exact: 0, "same-brand": 1, similar: 2 } as const;

export async function searchRakuten(
  creds: RakutenCreds,
  opts: { keyword: string; matchQueries: string[]; brand: string | null },
  f: Fetcher = defaultFetch,
): Promise<PriceHit[]> {
  const params = new URLSearchParams({
    applicationId: creds.appId,
    accessKey: creds.accessKey,
    keyword: opts.keyword,
    format: "json",
    formatVersion: "2",
    hits: "30",
  });
  const headers: Record<string, string> = creds.referer ? { Referer: creds.referer } : {};
  const body = Reply.parse(await fetchJson(f, "Rakuten", `${ENDPOINT}?${params}`, { headers }));

  const hits: PriceHit[] = [];
  for (const raw of body.Items) {
    const item = Item.safeParse((raw as { Item?: unknown })?.Item ?? raw);
    if (!item.success) continue;
    const i = item.data;
    const img = i.mediumImageUrls?.[0];
    const imgUrl = typeof img === "string" ? img : img?.imageUrl;
    const hit = PriceHit.safeParse({
      title: i.itemName,
      price: i.itemPrice,
      currency: "JPY",
      shop: i.shopName,
      url: i.itemUrl,
      imageUrl: imgUrl && z.string().url().safeParse(imgUrl).success ? imgUrl : null,
      matchTier: matchTier(i.itemName, opts.matchQueries, opts.brand),
    });
    if (hit.success) hits.push(hit.data);
  }
  return hits.sort((a, b) => ORDER[a.matchTier] - ORDER[b.matchTier] || a.price - b.price);
}
