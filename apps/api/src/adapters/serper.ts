import { z } from "zod";
import { PriceHit } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";
import { matchTier, sortHits } from "../lib/match";

// Google Shopping results via serper.dev. The country decides which merchants and currency come back.
const ENDPOINT = "https://google.serper.dev/shopping";
const LOCALE = { jp: { gl: "jp", hl: "ja", currency: "JPY" }, sg: { gl: "sg", hl: "en", currency: "SGD" } } as const;
export type ShopCountry = keyof typeof LOCALE;

const Item = z.object({
  title: z.string(),
  price: z.union([z.string(), z.number()]).optional(),
  source: z.string().optional(),
  link: z.string(),
  imageUrl: z.string().optional(),
});
const Reply = z.object({ shopping: z.array(z.unknown()).default([]) });

/** "¥12,800", "S$129.90" and "12,800円" -> number; null when there is no amount. */
export function parsePrice(raw: string | number | undefined): number | null {
  if (typeof raw === "number") return raw;
  const m = raw?.match(/\d[\d,]*(?:\.\d+)?/);
  return m ? Number(m[0].replace(/,/g, "")) : null;
}

export async function searchShopping(
  apiKey: string,
  opts: { country: ShopCountry; keyword: string; matchQueries: string[]; brand: string | null },
  f: Fetcher = defaultFetch,
): Promise<PriceHit[]> {
  const { gl, hl, currency } = LOCALE[opts.country];
  const body = Reply.parse(
    await fetchJson(f, "Serper", ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q: opts.keyword, gl, hl }),
    }),
  );

  const hits: PriceHit[] = [];
  for (const raw of body.shopping) {
    const item = Item.safeParse(raw);
    const price = item.success ? parsePrice(item.data.price) : null;
    if (!item.success || price == null) continue;
    const i = item.data;
    const hit = PriceHit.safeParse({
      title: i.title,
      price,
      currency,
      shop: i.source ?? "Google Shopping",
      url: i.link,
      imageUrl: i.imageUrl && z.string().url().safeParse(i.imageUrl).success ? i.imageUrl : null,
      matchTier: matchTier(i.title, opts.matchQueries, opts.brand),
    });
    if (hit.success) hits.push(hit.data);
  }
  return sortHits(hits);
}
