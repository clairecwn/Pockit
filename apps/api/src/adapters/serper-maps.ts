import { z } from "zod";
import type { Category, NearbyShop, Outlet } from "@pockit/shared";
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
  website: z.string().optional(),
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

async function places(apiKey: string, q: string, ll: string, gl: "jp" | "sg", f: Fetcher) {
  const body = Reply.parse(
    await fetchJson(f, "Serper", ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ q, ll, gl, hl: "en" }),
    }),
  );
  return body.places.flatMap((raw) => {
    const p = Place.safeParse(raw);
    return p.success ? [p.data] : [];
  });
}

type RawPlace = z.infer<typeof Place>;
const toShop = (p: RawPlace, d: number) => ({
  name: p.title,
  type: p.type ?? null,
  address: p.address ?? null,
  distanceM: d,
  mapsUrl: p.cid ? `https://maps.google.com/?cid=${p.cid}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.title} ${p.address ?? ""}`)}`,
  rating: p.rating ?? null,
  lat: p.latitude,
  lng: p.longitude,
  hoursToday: hoursToday(p.openingHours),
  website: p.website ?? null,
});

export async function searchNearby(
  apiKey: string,
  opts: { lat: number; lng: number; category: Category; brand?: string; maxM?: number },
  f: Fetcher = defaultFetch,
): Promise<NearbyShop[]> {
  const here = { lat: opts.lat, lng: opts.lng };
  return (await places(apiKey, nearbyQuery(opts.category, opts.brand), `@${opts.lat},${opts.lng},15z`, "jp", f))
    .map((p) => toShop(p, distanceM(here, { lat: p.latitude, lng: p.longitude })))
    .filter((s) => s.distanceM <= (opts.maxM ?? 2000))
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 6);
}

const SG_CENTRE = { lat: 1.3521, lng: 103.8198 };
/** Listings that carry a chain's name but are not shops a shopper can walk into and buy from. */
const NOT_A_SHOP_TYPE = /office|corporate|headquarter|education|school|college|training|developer|repair|service|warehouse|distribution|wholesale|manufactur|supplier|consult|agency|supermarket|grocery|restaurant|cafe|bank|clinic|hospital|hotel|storage|logistic/i;
const NOT_A_SHOP_NAME = /\b(pte\.? ?ltd|co\.?,? ?ltd|llc|inc\.?|corporation|south asia|head ?office|service provider|reseller)\b|株式会社|有限会社|サービスプロバイダ|修理/i;
export const isShop = (p: { title: string; type?: string | null }): boolean => !NOT_A_SHOP_TYPE.test(p.type ?? "") && !NOT_A_SHOP_NAME.test(p.title);

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9@]+/g, " ").trim().split(" ").filter((w) => w.length > 1);

/**
 * Branches of one chain. Singapore: island-wide, sorted by name of area. Japan: around the given point, nearest first.
 * Places whose name shares no word with the chain are dropped (Maps mixes in other shops).
 */
export async function searchOutlets(
  apiKey: string,
  opts: { shop: string; country: "sg" | "jp"; lat?: number; lng?: number },
  f: Fetcher = defaultFetch,
): Promise<Outlet[]> {
  const sg = opts.country === "sg";
  const centre = !sg && opts.lat != null && opts.lng != null ? { lat: opts.lat, lng: opts.lng } : sg ? SG_CENTRE : null;
  const ll = centre ? `@${centre.lat},${centre.lng},${sg ? 11 : 14}z` : "@35.6812,139.7671,11z";
  const want = words(opts.shop);
  const list = await places(apiKey, sg ? `${opts.shop} Singapore` : opts.shop, ll, opts.country, f);
  // A chain's branches share one business type; anything else carrying the same word is a different business.
  const shops = list.filter(isShop);
  const counts = new Map<string, number>();
  for (const p of shops) if (p.type) counts.set(p.type, (counts.get(p.type) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return shops
    .filter((p) => !top || shops.length < 3 || !p.type || p.type === top)
    .filter((p) => (sg ? /singapore/i.test(p.address ?? "") : true))
    .filter((p) => { const have = words(p.title); return want.some((w) => have.includes(w)); })
    .map((p) => ({ ...toShop(p, 0), distanceM: !sg && centre ? distanceM(centre, { lat: p.latitude, lng: p.longitude }) : null }))
    .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0))
    .slice(0, 12);
}
