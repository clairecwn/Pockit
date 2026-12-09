import { z } from "zod";
import type { Category, NearbyShop } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

// Google Maps places via serper.dev: shops near the user that are likely to stock the item.
const ENDPOINT = "https://google.serper.dev/maps";

/** What kind of shop to look for when the brand has no stores of its own. */
const SHOP_KIND: Record<Category, string> = {
  makeup: "drugstore", skincare: "drugstore", food: "supermarket", shoes: "shoe store",
  clothing: "clothing store", bags: "bag store", electronics: "electronics store", other: "store",
};

const Place = z.object({
  title: z.string(),
  address: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
  rating: z.number().optional(),
  type: z.string().optional(),
  cid: z.string().optional(),
  openingHours: z.record(z.string()).optional(),
});

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Today's opening hours in Japan time, as Google lists them. */
export function hoursToday(hours: Record<string, string> | undefined, now = new Date()): string | null {
  if (!hours) return null;
  const jstDay = new Date(now.getTime() + 9 * 3600_000).getUTCDay();
  return hours[DAYS[jstDay]!]?.replace(/\u202f/g, " ") ?? null;
}
const Reply = z.object({ places: z.array(z.unknown()).default([]) });

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

/** Brand stores for fashion and electronics, shop types for everyday goods. */
export function nearbyQuery(category: Category, brand?: string): string {
  const ownStores = brand && ["shoes", "clothing", "bags", "electronics"].includes(category);
  return ownStores ? brand : `${brand ? `${brand} ` : ""}${SHOP_KIND[category]}`;
}

export async function searchNearby(
  apiKey: string,
  opts: { lat: number; lng: number; category: Category; brand?: string; maxM?: number },
  f: Fetcher = defaultFetch,
): Promise<NearbyShop[]> {
  const body = Reply.parse(
    await fetchJson(f, "Serper", ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q: nearbyQuery(opts.category, opts.brand), ll: `@${opts.lat},${opts.lng},15z`, gl: "jp", hl: "en" }),
    }),
  );
  const here = { lat: opts.lat, lng: opts.lng };
  const shops: NearbyShop[] = [];
  for (const raw of body.places) {
    const p = Place.safeParse(raw);
    if (!p.success) continue;
    const d = distanceM(here, { lat: p.data.latitude, lng: p.data.longitude });
    if (d > (opts.maxM ?? 2000)) continue;
    shops.push({
      name: p.data.title,
      type: p.data.type ?? null,
      address: p.data.address ?? null,
      distanceM: d,
      mapsUrl: p.data.cid ? `https://maps.google.com/?cid=${p.data.cid}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.data.title)}`,
      rating: p.data.rating ?? null,
      lat: p.data.latitude,
      lng: p.data.longitude,
      hoursToday: hoursToday(p.data.openingHours),
    });
  }
  return shops.sort((a, b) => a.distanceM - b.distanceM).slice(0, 6);
}
