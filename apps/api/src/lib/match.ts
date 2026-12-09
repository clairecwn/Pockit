import type { PriceHit } from "@pockit/shared";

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

export const sortHits = (hits: PriceHit[]): PriceHit[] =>
  [...hits].sort((a, b) => ORDER[a.matchTier] - ORDER[b.matchTier] || a.price - b.price);
