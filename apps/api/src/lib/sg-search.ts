import type { Category, PriceHit } from "@pockit/shared";
import { searchShopping } from "../adapters/serper";
import { retailerFor, retailersFor, sameChain, SG_RETAILERS } from "../data/sg-retailers";
import type { Fetcher } from "./http";
import { keepRetail } from "./merchants";

const ORDER = { exact: 0, "same-brand": 1, similar: 2 } as const;

/** Same store first, then closest match, then the brand's own shop, then other shops you can walk into, then online, by price. */
export const rankSg = (hits: PriceHit[]): PriceHit[] =>
  [...hits].sort(
    (a, b) =>
      Number(b.sameStore) - Number(a.sameStore) ||
      ORDER[a.matchTier] - ORDER[b.matchTier] ||
      Number(!!b.brandStore) - Number(!!a.brandStore) ||
      Number(b.storeType === "store") - Number(a.storeType === "store") ||
      a.price - b.price,
  );

/**
 * Google Shopping buries local chains under overseas sellers, so besides one open search we search each relevant
 * chain by name ("Sephora Singapore <product>") and keep only that chain's own listings.
 */
export async function searchSg(
  apiKey: string,
  opts: { q: string; brand: string | null; category: Category; store?: string; chains?: number },
  f?: Fetcher,
): Promise<PriceHit[]> {
  const chain = sameChain(opts.store);
  // The brand's own shop (Apple for an AirTag, Nike for a Nike shoe) is always searched.
  const brandChain = opts.brand ? SG_RETAILERS.find((r) => r.kind === "store" && r.match.test(opts.brand!)) : undefined;
  const targets = [...new Set([chain, brandChain, ...retailersFor(opts.category, opts.chains ?? 2)].filter((r) => r !== undefined))].slice(0, 3);
  const base = { matchQueries: [opts.q], brand: opts.brand, country: "sg" as const };

  const runs = [
    searchShopping(apiKey, { ...base, keyword: opts.q }, f),
    ...targets.map((r) =>
      searchShopping(apiKey, { ...base, keyword: `${r.query} ${opts.q}` }, f).then((hits) => hits.filter((h) => r.match.test(h.shop))),
    ),
  ];
  const settled = await Promise.allSettled(runs);
  const ok = settled.flatMap((s) => (s.status === "fulfilled" ? s.value : []));
  const failed = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
  if (ok.length === 0 && failed && settled.every((s) => s.status === "rejected")) throw failed.reason;

  const seen = new Set<string>();
  const unique = ok.filter((h) => {
    const key = `${h.shop}|${h.title}|${h.price}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
  // Unrelated listings are not shown here; similar products come from their own search.
  const tagged = keepRetail("sg", unique)
    .filter((h) => h.matchTier !== "similar")
    .map((h) => ({ ...h, sameStore: chain !== undefined && retailerFor(h.shop) === chain, brandStore: brandChain !== undefined && retailerFor(h.shop) === brandChain }));
  return rankSg(tagged);
}
