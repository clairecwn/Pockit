import { z } from "zod";
import { PriceHit } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";
import { matchTier, sortHits } from "../lib/match";

// Yahoo! Shopping Japan item search v3 (free Client ID, about 1 request/second).
const ENDPOINT = "https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch";

const Item = z.object({
  name: z.string(),
  price: z.number(),
  url: z.string(),
  seller: z.object({ name: z.string() }).optional(),
  image: z.object({ medium: z.string().optional() }).optional(),
});
const Reply = z.object({ hits: z.array(z.unknown()) });

export async function searchYahoo(
  appId: string,
  opts: { keyword: string; matchQueries: string[]; brand: string | null },
  f: Fetcher = defaultFetch,
): Promise<PriceHit[]> {
  const params = new URLSearchParams({ appid: appId, query: opts.keyword, results: "30" });
  const body = Reply.parse(await fetchJson(f, "Yahoo Shopping", `${ENDPOINT}?${params}`));

  const hits: PriceHit[] = [];
  for (const raw of body.hits) {
    const item = Item.safeParse(raw);
    if (!item.success) continue;
    const i = item.data;
    const hit = PriceHit.safeParse({
      title: i.name,
      price: i.price,
      currency: "JPY",
      shop: i.seller?.name ?? "Yahoo! Shopping",
      url: i.url,
      imageUrl: i.image?.medium && z.string().url().safeParse(i.image.medium).success ? i.image.medium : null,
      matchTier: matchTier(i.name, opts.matchQueries, opts.brand),
    });
    if (hit.success) hits.push(hit.data);
  }
  return sortHits(hits);
}
