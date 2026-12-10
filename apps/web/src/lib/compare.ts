import { computeVerdict, type PriceHit, type ProductGuess, type ScanLog, ProductProfile } from "@pockit/shared";

export type Verdict = ScanLog["verdict"];

export interface ComparisonInput {
  jpYen: number | null;
  homePrice: number | null; // in home currency
  jpyToHome: number | null; // home currency per 1 JPY
  taxFreeRate: number; // 0 when not assuming tax-free
}

export interface Comparison {
  verdict: Verdict;
  effectiveJpHome: number | null;
  savingHome: number | null;
}

export function compare(i: ComparisonInput): Comparison {
  if (i.jpYen == null || i.homePrice == null || i.jpyToHome == null || i.homePrice <= 0) {
    return { verdict: "unknown", effectiveJpHome: null, savingHome: null };
  }
  const r = computeVerdict({ jpPrice: i.jpYen * i.jpyToHome, homePrice: i.homePrice, taxFreeRate: i.taxFreeRate });
  return { verdict: r.verdict, effectiveJpHome: r.effectiveJpPrice, savingHome: r.saving };
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  "buy-in-japan": "Buy in Japan",
  "buy-at-home": "Buy at home",
  close: "Close call",
  unknown: "Add both prices",
};

export const TIER_LABEL: Record<PriceHit["matchTier"], string> = {
  exact: "Exact match",
  "same-brand": "Same brand",
  similar: "Similar product",
};

/** Guess built locally when the API is unreachable or the user typed it themselves. */
export function manualGuess(text: string, barcode: string | null = null): ProductGuess {
  const name = text.trim() || (barcode ? `Barcode ${barcode}` : "Unknown item");
  return { brand: null, name, category: "other", attributes: [], barcode, searchQuery: name, searchQueryJa: null, confidence: 0, profile: ProductProfile.parse({}), tagPriceYen: null };
}

export function sameGuess(a: ProductGuess, b: ProductGuess): boolean {
  return a.brand === b.brand && a.name === b.name && a.category === b.category && a.searchQuery === b.searchQuery;
}
