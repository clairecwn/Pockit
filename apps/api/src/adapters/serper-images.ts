import { z } from "zod";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

// Google Images via serper.dev, used to find one clean product photo (pack shot) for a product name.
const ENDPOINT = "https://google.serper.dev/images";

const Img = z.object({
  imageUrl: z.string().url(),
  imageWidth: z.number().optional(),
  imageHeight: z.number().optional(),
  domain: z.string().optional(),
  title: z.string().optional(),
});
const Reply = z.object({ images: z.array(z.unknown()).default([]) });

// Social sites and forums show hands, faces and rooms, not the product on its own.
const NOT_PACKSHOT = /reddit|pinterest|instagram|facebook|tiktok|youtube|twitter|x\.com|blog|note\.com|ameblo|lemon8|quora|wikipedia/i;
// Retailers and brand sites usually serve a centred product on white.
const SHOP = /amazon|rakuten|yahoo|sephora|watsons|guardian|cosme|matsukiyo|shopee|lazada|qoo10|uniqlo|muji|stylevana|yesstyle|olive|official|shop|store/i;

/** Score each candidate: big, near-square, from a shop; the first result breaks ties. */
export function pickPackshot(items: z.infer<typeof Img>[]): string | null {
  let best: { url: string; score: number } | null = null;
  items.forEach((i, rank) => {
    if (NOT_PACKSHOT.test(i.domain ?? i.imageUrl)) return;
    if (!/\.(jpe?g|png|webp)(\?|$)|images|media|cdn/i.test(i.imageUrl)) return;
    const w = i.imageWidth ?? 0;
    const h = i.imageHeight ?? 0;
    if (w < 300 || h < 300) return;
    const ratio = w / h;
    if (ratio < 0.7 || ratio > 1.4) return;
    const score = (SHOP.test(i.domain ?? "") ? 3 : 0) + (Math.abs(1 - ratio) < 0.1 ? 2 : 0) + (w >= 600 ? 1 : 0) - rank * 0.3;
    if (!best || score > best.score) best = { url: i.imageUrl, score };
  });
  return best ? (best as { url: string }).url : null;
}

export async function findProductImage(apiKey: string, q: string, f: Fetcher = defaultFetch): Promise<string | null> {
  const body = Reply.parse(
    await fetchJson(f, "Serper", ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q, gl: "sg", hl: "en", num: 20 }),
    }),
  );
  const items = body.images.flatMap((raw) => {
    const r = Img.safeParse(raw);
    return r.success ? [r.data] : [];
  });
  // Must be https: the app is served over https and would block mixed content.
  return pickPackshot(items.filter((i) => i.imageUrl.startsWith("https://")));
}
